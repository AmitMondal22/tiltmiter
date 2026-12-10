import { Op } from 'sequelize';
import {
  Instrument,
  DataloggerChannel,
  InstrumentCalibration,
  InstrumentInstallation,
  CommissioningChecklist,
  Device,
} from '../../models/index.js';
import { authenticateOptional } from '../../middleware/authMiddleware.js';
import { tenantScopeGuard } from '../../middleware/tenantScopeMiddleware.js';
import { invalidateDevicesCache } from '../devices/devices.routes.js';

const DEFAULT_CHECKS = [
  { checkKey: 'connectivity', label: 'Network connectivity', sampleResult: 'Last packet received' },
  { checkKey: 'raw_reading', label: 'Sensor raw reading', sampleResult: '2450 Hz' },
  { checkKey: 'eng_reading', label: 'Engineering reading', sampleResult: '47.6 kPa' },
  { checkKey: 'baseline', label: 'Baseline record', sampleResult: 'Pending engineer review' },
  { checkKey: 'verified', label: 'Installation verified', sampleResult: 'Location and photos' },
];

// In-memory fallback store used automatically when PostgreSQL is offline
const memInstruments = new Map();
const memChannels = new Map(); // dataloggerDeviceId -> array of 8 channel objects
const memEquipmentLocations = new Map();

function isDbConnectionError(err) {
  if (!err) return false;
  const name = String(err.name || '');
  const msg = String(err.message || '') + ' ' + String(err.errors?.[0]?.message || '');
  return (
    name.includes('SequelizeConnection') ||
    name === 'AggregateError' ||
    msg.includes('ECONNREFUSED') ||
    msg.includes('connect') ||
    msg.includes('Connection')
  );
}

function getErrMsg(err) {
  return err?.errors?.[0]?.message || err?.message || err?.name || 'Unexpected server error';
}

function getOrCreateMemChannels(deviceId) {
  if (!memChannels.has(deviceId)) {
    memChannels.set(
      deviceId,
      Array.from({ length: 8 }, (_, idx) => ({
        id: idx + 1,
        dataloggerDeviceId: deviceId,
        channelCode: `CH ${idx + 1}`,
        interfaceType: null,
        instrumentId: null,
      }))
    );
  }
  return memChannels.get(deviceId);
}

async function ensureChecklist(instrumentId) {
  const existing = await CommissioningChecklist.findAll({
    where: { instrumentId },
    order: [['id', 'ASC']],
  });
  if (existing.length > 0) return existing;

  return await CommissioningChecklist.bulkCreate(
    DEFAULT_CHECKS.map(c => ({
      instrumentId,
      checkKey: c.checkKey,
      label: c.label,
      sampleResult: c.sampleResult,
      confirmed: false,
    })),
    { ignoreDuplicates: true }
  );
}

export async function instrumentationRoutes(fastify) {
  // Ensure interfaceType column allows NULL and multi-sensor live telemetry columns exist
  await DataloggerChannel.sequelize?.query?.(
    'ALTER TABLE datalogger_channels ALTER COLUMN "interfaceType" DROP NOT NULL;'
  ).catch(() => {});
  const instAlterQueries = [
    'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "lastValue" FLOAT;',
    'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "lastRawValue" FLOAT;',
    'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "lastUnit" VARCHAR(32);',
    'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "lastRawUnit" VARCHAR(32);',
    'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "lastReadingAt" TIMESTAMP WITH TIME ZONE;',
    'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "alarmActive" BOOLEAN DEFAULT false;',
    'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "latestTelemetry" JSONB;',
  ];
  for (const sql of instAlterQueries) {
    await Instrument.sequelize?.query?.(sql).catch(() => {});
  }

  // 1. List all instruments (with calibration, installation, commissioningChecks)
  fastify.get('/api/instruments', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const where = {};
      if (req.user?.role && req.user.role !== 'SUPER_ADMIN' && req.user.organizationId) {
        const orgDevices = await Device.findAll({
          where: { organizationId: req.user.organizationId },
          attributes: ['deviceId'],
          raw: true,
        });
        const orgDeviceIds = orgDevices.map((d) => d.deviceId).filter(Boolean);
        if (orgDeviceIds.length > 0) {
          where[Op.or] = [
            { organizationId: req.user.organizationId },
            { associatedDeviceId: { [Op.in]: orgDeviceIds } },
          ];
        } else {
          where.organizationId = req.user.organizationId;
        }
      }
      if (req.query?.siteId) {
        where.siteId = req.query.siteId;
      }

      const instruments = await Instrument.findAll({
        where,
        include: [
          { model: InstrumentCalibration, as: 'calibration' },
          { model: InstrumentInstallation, as: 'installation' },
          { model: CommissioningChecklist, as: 'commissioningChecks' },
        ],
        order: [['createdAt', 'DESC']],
      });

      return reply.send({ statusCode: 200, source: 'PostgreSQL', instruments });
    } catch (err) {
      if (isDbConnectionError(err)) {
        return reply.send({
          statusCode: 200,
          source: 'InMemoryFallback',
          instruments: Array.from(memInstruments.values()),
        });
      }
      return reply.status(500).send({ statusCode: 500, error: 'Internal Server Error', message: getErrMsg(err) });
    }
  });

  // 2. Register a new physical instrument
  fastify.post('/api/instruments', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const {
      id,
      instrumentType,
      type,
      serialNumber,
      manufacturer,
      associatedDeviceId,
      associatedDevice,
      siteId,
      projectId,
      organizationId,
      latitude,
      longitude,
      thresholds,
      rawUnit,
      engineeringUnit,
    } = req.body || {};

    const cleanId = String(id || '').trim().toUpperCase();
    if (!cleanId) {
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: 'Instrument ID is required.' });
    }

    const resolvedType = instrumentType || type || 'Piezometer';
    const resolvedDevice = (associatedDeviceId || associatedDevice || '').trim();
    const validDevice = resolvedDevice && resolvedDevice !== 'Unassigned' && resolvedDevice !== 'Not assigned'
      ? resolvedDevice
      : null;

    const latNum = latitude !== '' && latitude !== null && latitude !== undefined && !isNaN(parseFloat(latitude))
      ? parseFloat(latitude)
      : null;
    const lngNum = longitude !== '' && longitude !== null && longitude !== undefined && !isNaN(parseFloat(longitude))
      ? parseFloat(longitude)
      : null;

    const today = new Date().toISOString().slice(0, 10);

    try {
      const existing = await Instrument.findByPk(cleanId);
      if (existing) {
        return reply.status(409).send({ statusCode: 409, error: 'Conflict', message: `Instrument ${cleanId} already exists.` });
      }

      const cleanSerial = String(serialNumber || '').trim();
      if (cleanSerial) {
        const allInsts = await Instrument.findAll({ attributes: ['id', 'serialNumber'], raw: true });
        const dupSerial = allInsts.find(i => i.id !== cleanId && String(i.serialNumber || '').trim().toLowerCase() === cleanSerial.toLowerCase());
        if (dupSerial) {
          return reply.status(409).send({ statusCode: 409, error: 'Conflict', message: `Serial number "${cleanSerial}" is already assigned to ${dupSerial.id}.` });
        }
      }

      const targetOrgId = req.user?.role === 'ORG_ADMIN'
        ? req.user.organizationId
        : (organizationId ? parseInt(organizationId, 10) : (req.user?.organizationId || null));

      await Instrument.create({
        id: cleanId,
        organizationId: targetOrgId,
        projectId: projectId ? parseInt(projectId, 10) : null,
        siteId: siteId || null,
        instrumentType: resolvedType,
        serialNumber: serialNumber || '',
        manufacturer: manufacturer || '',
        associatedDeviceId: validDevice,
        latitude: latNum,
        longitude: lngNum,
        thresholds: thresholds || { warning: 10, critical: 20, unit: engineeringUnit || 'kPa' },
        status: 'REGISTERED',
      });

      await InstrumentCalibration.create({
        instrumentId: cleanId,
        rawUnit: rawUnit || 'Hz',
        engineeringUnit: engineeringUnit || thresholds?.unit || 'kPa',
        method: 'Manufacturer formula',
        zeroReading: '0.0',
        coefficients: '',
        tempCorrection: 'Disabled',
        calibrationDate: today,
      });

      await InstrumentInstallation.create({
        instrumentId: cleanId,
        siteZone: 'Section A',
        chainage: '',
        depthM: '',
        latitude: latNum,
        longitude: lngNum,
        elevationM: '',
        installationDate: today,
      });

      await ensureChecklist(cleanId);

      const full = await Instrument.findByPk(cleanId, {
        include: [
          { model: InstrumentCalibration, as: 'calibration' },
          { model: InstrumentInstallation, as: 'installation' },
          { model: CommissioningChecklist, as: 'commissioningChecks' },
        ],
      });

      return reply.status(201).send({ statusCode: 201, message: 'Instrument registered successfully.', instrument: full });
    } catch (err) {
      if (isDbConnectionError(err)) {
        if (memInstruments.has(cleanId)) {
          return reply.status(409).send({ statusCode: 409, error: 'Conflict', message: `Instrument ${cleanId} already exists.` });
        }
        const memObj = {
          id: cleanId,
          instrumentType: resolvedType,
          serialNumber: serialNumber || '',
          manufacturer: manufacturer || '',
          associatedDeviceId: validDevice,
          latitude: latNum,
          longitude: lngNum,
          thresholds: thresholds || { warning: 10, critical: 20, unit: engineeringUnit || 'kPa' },
          status: 'REGISTERED',
          calibration: {
            instrumentId: cleanId,
            rawUnit: rawUnit || 'Hz',
            engineeringUnit: engineeringUnit || thresholds?.unit || 'kPa',
            method: 'Manufacturer formula',
            zeroReading: '0.0',
            coefficients: '',
            tempCorrection: 'Disabled',
            calibrationDate: today,
          },
          installation: {
            instrumentId: cleanId,
            siteZone: 'Section A',
            chainage: '',
            depthM: '',
            latitude: latNum,
            longitude: lngNum,
            elevationM: '',
            installationDate: today,
          },
          commissioningChecks: DEFAULT_CHECKS.map(c => ({ ...c, confirmed: false })),
        };
        memInstruments.set(cleanId, memObj);
        return reply.status(201).send({ statusCode: 201, source: 'InMemoryFallback', message: 'Instrument registered (in-memory).', instrument: memObj });
      }
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: getErrMsg(err) });
    }
  });

  // 3. Update instrument thresholds
  fastify.put('/api/instruments/:id/thresholds', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const { id } = req.params;
    const { warning, critical, unit } = req.body || {};
    try {
      const instrument = await Instrument.findByPk(id);
      if (!instrument) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
      }
      await instrument.update({
        thresholds: {
          ...(instrument.thresholds || {}),
          ...(warning !== undefined ? { warning: Number(warning) } : {}),
          ...(critical !== undefined ? { critical: Number(critical) } : {}),
          ...(unit !== undefined ? { unit } : {}),
        },
      });
      return reply.send({ statusCode: 200, message: 'Thresholds updated.', instrument });
    } catch (err) {
      if (isDbConnectionError(err)) {
        const mem = memInstruments.get(id);
        if (!mem) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
        mem.thresholds = {
          ...(mem.thresholds || {}),
          ...(warning !== undefined ? { warning: Number(warning) } : {}),
          ...(critical !== undefined ? { critical: Number(critical) } : {}),
          ...(unit !== undefined ? { unit } : {}),
        };
        return reply.send({ statusCode: 200, source: 'InMemoryFallback', message: 'Thresholds updated.', instrument: mem });
      }
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: getErrMsg(err) });
    }
  });

  // 3b. Update instrument identity / metadata (id is immutable; serialNumber uniqueness enforced)
  fastify.put('/api/instruments/:id', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const { id } = req.params;
    const {
      instrumentType,
      type,
      serialNumber,
      manufacturer,
      associatedDeviceId,
      associatedDevice,
    } = req.body || {};

    try {
      const instrument = await Instrument.findByPk(id);
      if (!instrument) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
      }

      const cleanSerial = serialNumber !== undefined ? String(serialNumber || '').trim() : instrument.serialNumber;
      if (cleanSerial) {
        const allInsts = await Instrument.findAll({ attributes: ['id', 'serialNumber'], raw: true });
        const dupSerial = allInsts.find(
          i => i.id !== id && String(i.serialNumber || '').trim().toLowerCase() === cleanSerial.toLowerCase()
        );
        if (dupSerial) {
          return reply.status(409).send({
            statusCode: 409,
            error: 'Conflict',
            message: `Serial number "${cleanSerial}" is already assigned to ${dupSerial.id}.`,
          });
        }
      }

      let nextDeviceId = instrument.associatedDeviceId;
      if (associatedDeviceId !== undefined || associatedDevice !== undefined) {
        const rawDev = String(associatedDeviceId ?? associatedDevice ?? '').trim();
        nextDeviceId = rawDev && rawDev !== 'Unassigned' && rawDev !== 'Not assigned' ? rawDev : null;
      }

      const prevDeviceId = instrument.associatedDeviceId;
      await instrument.update({
        instrumentType: instrumentType || type || instrument.instrumentType,
        serialNumber: cleanSerial,
        manufacturer: manufacturer !== undefined ? String(manufacturer || '').trim() : instrument.manufacturer,
        associatedDeviceId: nextDeviceId,
      });

      // Clear stale channel mappings on the old datalogger if associatedDeviceId changed
      if (prevDeviceId && prevDeviceId !== nextDeviceId) {
        await DataloggerChannel.update(
          { instrumentId: null, interfaceType: null },
          { where: { dataloggerDeviceId: prevDeviceId, instrumentId: id } }
        ).catch(() => {});
      }

      return reply.send({ statusCode: 200, message: `Instrument ${id} updated.`, instrument });
    } catch (err) {
      if (isDbConnectionError(err)) {
        const mem = memInstruments.get(id);
        if (!mem) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
        const cleanSerial = serialNumber !== undefined ? String(serialNumber || '').trim() : mem.serialNumber;
        if (cleanSerial) {
          for (const other of memInstruments.values()) {
            if (other.id !== id && String(other.serialNumber || '').trim().toLowerCase() === cleanSerial.toLowerCase()) {
              return reply.status(409).send({ statusCode: 409, error: 'Conflict', message: `Serial number "${cleanSerial}" is already assigned to ${other.id}.` });
            }
          }
        }
        mem.instrumentType = instrumentType || type || mem.instrumentType;
        mem.serialNumber = cleanSerial;
        if (manufacturer !== undefined) mem.manufacturer = String(manufacturer || '').trim();
        if (associatedDeviceId !== undefined || associatedDevice !== undefined) {
          const rawDev = String(associatedDeviceId ?? associatedDevice ?? '').trim();
          mem.associatedDeviceId = rawDev && rawDev !== 'Unassigned' && rawDev !== 'Not assigned' ? rawDev : null;
        }
        return reply.send({ statusCode: 200, source: 'InMemoryFallback', message: `Instrument ${id} updated.`, instrument: mem });
      }
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: getErrMsg(err) });
    }
  });

  // 4. Delete instrument
  fastify.delete('/api/instruments/:id', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const { id } = req.params;
    try {
      const instrument = await Instrument.findByPk(id);
      if (!instrument) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
      }
      await DataloggerChannel.update({ instrumentId: null }, { where: { instrumentId: id } }).catch(() => {});
      await instrument.destroy();
      return reply.send({ statusCode: 200, message: `Instrument ${id} deleted.` });
    } catch (err) {
      if (isDbConnectionError(err)) {
        memInstruments.delete(id);
        return reply.send({ statusCode: 200, source: 'InMemoryFallback', message: `Instrument ${id} deleted.` });
      }
      return reply.status(500).send({ statusCode: 500, error: 'Internal Server Error', message: getErrMsg(err) });
    }
  });

  // 5. Get datalogger channels (auto-initializes CH 1..CH 8 if none exist)
  fastify.get('/api/dataloggers/:deviceId/channels', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const { deviceId } = req.params;
    try {
      let channels = await DataloggerChannel.findAll({
        where: { dataloggerDeviceId: deviceId },
        order: [['id', 'ASC']],
      });

      if (channels.length === 0) {
        const defaultRows = Array.from({ length: 8 }, (_, idx) => ({
          dataloggerDeviceId: deviceId,
          channelCode: `CH ${idx + 1}`,
          interfaceType: null,
          instrumentId: null,
        }));
        channels = await DataloggerChannel.bulkCreate(defaultRows, { ignoreDuplicates: true });
      }

      return reply.send({ statusCode: 200, deviceId, channels });
    } catch (err) {
      if (isDbConnectionError(err)) {
        return reply.send({ statusCode: 200, source: 'InMemoryFallback', deviceId, channels: getOrCreateMemChannels(deviceId) });
      }
      return reply.status(500).send({ statusCode: 500, error: 'Internal Server Error', message: getErrMsg(err) });
    }
  });

  // 6. Bulk-update datalogger channel mappings
  fastify.put('/api/dataloggers/:deviceId/channels', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const { deviceId } = req.params;
    const { channels = [] } = req.body || {};
    if (!Array.isArray(channels) || channels.length === 0) {
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: 'channels array is required.' });
    }

    try {
      const previousChannels = await DataloggerChannel.findAll({
        where: { dataloggerDeviceId: deviceId },
      });
      const previouslyAssignedIds = new Set(
        previousChannels.map(c => c.instrumentId).filter(Boolean)
      );
      const newlyAssignedIds = new Set();

      for (const ch of channels) {
        const channelCode = ch.channelCode || ch.channel;
        if (!channelCode) continue;
        const instId = ch.instrumentId && ch.instrumentId !== 'Unassigned' ? String(ch.instrumentId).trim() : null;
        const resolvedInterface = instId ? (ch.interfaceType || 'Vibrating wire') : null;
        if (instId) newlyAssignedIds.add(instId);

        const [row, created] = await DataloggerChannel.findOrCreate({
          where: { dataloggerDeviceId: deviceId, channelCode },
          defaults: {
            dataloggerDeviceId: deviceId,
            channelCode,
            interfaceType: resolvedInterface,
            instrumentId: instId,
          },
        });
        if (!created) {
          await row.update({
            instrumentId: instId,
            interfaceType: resolvedInterface,
          });
        }

        if (instId) {
          await Instrument.update({ associatedDeviceId: deviceId }, { where: { id: instId } }).catch(() => {});
          await Instrument.update({ status: 'MAPPED' }, { where: { id: instId, status: 'REGISTERED' } }).catch(() => {});
        }
      }

      // Clear associatedDeviceId for any instrument unassigned from this datalogger
      for (const oldId of previouslyAssignedIds) {
        if (!newlyAssignedIds.has(oldId)) {
          await Instrument.update(
            { associatedDeviceId: null },
            { where: { id: oldId, associatedDeviceId: deviceId } }
          ).catch(() => {});
          await Instrument.update(
            { status: 'REGISTERED' },
            { where: { id: oldId, associatedDeviceId: null, status: 'MAPPED' } }
          ).catch(() => {});
        }
      }

      const updated = await DataloggerChannel.findAll({
        where: { dataloggerDeviceId: deviceId },
        order: [['id', 'ASC']],
      });
      return reply.send({ statusCode: 200, message: 'Channel mappings saved.', channels: updated });
    } catch (err) {
      if (isDbConnectionError(err)) {
        const existing = getOrCreateMemChannels(deviceId);
        for (const ch of channels) {
          const code = ch.channelCode || ch.channel;
          const target = existing.find(c => c.channelCode === code);
          if (target) {
            target.instrumentId = ch.instrumentId && ch.instrumentId !== 'Unassigned' ? String(ch.instrumentId).trim() : null;
            target.interfaceType = target.instrumentId ? (ch.interfaceType || 'Vibrating wire') : null;
          }
        }
        return reply.send({ statusCode: 200, source: 'InMemoryFallback', message: 'Channel mappings saved (in-memory).', channels: existing });
      }
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: getErrMsg(err) });
    }
  });

  // 7. Save calibration & engineering unit profile
  fastify.put('/api/instruments/:id/calibration', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const { id } = req.params;
    const {
      rawUnit = 'Hz',
      engineeringUnit = 'kPa',
      method = 'Manufacturer formula',
      zeroReading = '0.0',
      coefficients = '',
      tempCorrection = 'Disabled',
      calibrationDate = new Date().toISOString().slice(0, 10),
    } = req.body || {};

    try {
      const instrument = await Instrument.findByPk(id);
      if (!instrument) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
      }

      const calibratedBy = req.user?.fullName || req.user?.username || 'Engineer';
      const [cal, created] = await InstrumentCalibration.findOrCreate({
        where: { instrumentId: id },
        defaults: {
          instrumentId: id,
          rawUnit,
          engineeringUnit,
          method,
          zeroReading: String(zeroReading),
          coefficients: typeof coefficients === 'string' ? coefficients : JSON.stringify(coefficients),
          tempCorrection,
          calibrationDate,
          calibratedBy,
        },
      });
      if (!created) {
        await cal.update({
          rawUnit,
          engineeringUnit,
          method,
          zeroReading: String(zeroReading),
          coefficients: typeof coefficients === 'string' ? coefficients : JSON.stringify(coefficients),
          tempCorrection,
          calibrationDate,
          calibratedBy,
        });
      }

      if (['REGISTERED', 'MAPPED'].includes(instrument.status)) {
        await instrument.update({ status: 'CALIBRATED' });
      }

      return reply.send({ statusCode: 200, message: `Calibration saved for ${id}.`, calibration: cal });
    } catch (err) {
      if (isDbConnectionError(err)) {
        const mem = memInstruments.get(id);
        if (!mem) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
        mem.calibration = { instrumentId: id, rawUnit, engineeringUnit, method, zeroReading: String(zeroReading), coefficients, tempCorrection, calibrationDate };
        return reply.send({ statusCode: 200, source: 'InMemoryFallback', message: `Calibration saved for ${id}.`, calibration: mem.calibration });
      }
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: getErrMsg(err) });
    }
  });

  // 8. Save installation & georeferenced position
  fastify.put('/api/instruments/:id/installation', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const { id } = req.params;
    const {
      siteZone = '',
      chainage = '',
      depthM = '',
      latitude,
      longitude,
      elevationM = '',
      installationDate = new Date().toISOString().slice(0, 10),
      photoUrls,
    } = req.body || {};

    const latNum = latitude !== '' && latitude !== null && latitude !== undefined && !isNaN(parseFloat(latitude))
      ? parseFloat(latitude)
      : null;
    const lngNum = longitude !== '' && longitude !== null && longitude !== undefined && !isNaN(parseFloat(longitude))
      ? parseFloat(longitude)
      : null;

    try {
      const instrument = await Instrument.findByPk(id);
      if (!instrument) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
      }

      const [instRecord, created] = await InstrumentInstallation.findOrCreate({
        where: { instrumentId: id },
        defaults: {
          instrumentId: id,
          siteZone,
          chainage,
          depthM: String(depthM ?? ''),
          latitude: latNum,
          longitude: lngNum,
          elevationM: String(elevationM ?? ''),
          installationDate,
          photoUrls: Array.isArray(photoUrls) ? photoUrls : [],
        },
      });
      if (!created) {
        await instRecord.update({
          siteZone,
          chainage,
          depthM: String(depthM ?? ''),
          latitude: latNum,
          longitude: lngNum,
          elevationM: String(elevationM ?? ''),
          installationDate,
          ...(Array.isArray(photoUrls) ? { photoUrls } : {}),
        });
      }

      const instUpdates = {};
      if (latNum !== null) instUpdates.latitude = latNum;
      if (lngNum !== null) instUpdates.longitude = lngNum;
      if (['REGISTERED', 'MAPPED', 'CALIBRATED'].includes(instrument.status)) {
        instUpdates.status = 'INSTALLED';
      }
      if (Object.keys(instUpdates).length > 0) {
        await instrument.update(instUpdates);
      }

      return reply.send({ statusCode: 200, message: `Installation saved for ${id}.`, installation: instRecord });
    } catch (err) {
      if (isDbConnectionError(err)) {
        const mem = memInstruments.get(id);
        if (!mem) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
        mem.installation = { instrumentId: id, siteZone, chainage, depthM: String(depthM ?? ''), latitude: latNum, longitude: lngNum, elevationM: String(elevationM ?? ''), installationDate };
        if (latNum !== null) mem.latitude = latNum;
        if (lngNum !== null) mem.longitude = lngNum;
        return reply.send({ statusCode: 200, source: 'InMemoryFallback', message: `Installation saved for ${id}.`, installation: mem.installation });
      }
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: getErrMsg(err) });
    }
  });

  // 9. Update equipment (device) coordinates
  fastify.put('/api/equipment/:deviceId/location', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const { deviceId } = req.params;
    const { latitude, longitude } = req.body || {};
    const latNum = parseFloat(latitude);
    const lngNum = parseFloat(longitude);
    if (isNaN(latNum) || isNaN(lngNum)) {
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: 'Valid latitude and longitude are required.' });
    }

    try {
      const device = await Device.findByPk(deviceId);
      if (!device) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Device ${deviceId} not found.` });
      }

      await device.update({ latitude: latNum, longitude: lngNum });
      invalidateDevicesCache();
      return reply.send({ statusCode: 200, message: `Coordinates saved for ${deviceId}.`, device });
    } catch (err) {
      if (isDbConnectionError(err)) {
        memEquipmentLocations.set(deviceId, { deviceId, latitude: latNum, longitude: lngNum });
        return reply.send({ statusCode: 200, source: 'InMemoryFallback', message: `Coordinates saved for ${deviceId} (in-memory).`, device: { id: deviceId, latitude: latNum, longitude: lngNum } });
      }
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: getErrMsg(err) });
    }
  });

  // 10. Get commissioning checklist for an instrument
  fastify.get('/api/instruments/:id/commissioning', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const { id } = req.params;
    try {
      const instrument = await Instrument.findByPk(id);
      if (!instrument) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
      }
      const checklist = await ensureChecklist(id);
      return reply.send({ statusCode: 200, instrumentId: id, status: instrument.status, checklist });
    } catch (err) {
      if (isDbConnectionError(err)) {
        const mem = memInstruments.get(id);
        if (!mem) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
        return reply.send({ statusCode: 200, source: 'InMemoryFallback', instrumentId: id, status: mem.status, checklist: mem.commissioningChecks || [] });
      }
      return reply.status(500).send({ statusCode: 500, error: 'Internal Server Error', message: getErrMsg(err) });
    }
  });

  // 11. Submit commissioning checklist confirmations
  fastify.post('/api/instruments/:id/commissioning', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const { id } = req.params;
    const { checks = [] } = req.body || {};

    try {
      const instrument = await Instrument.findByPk(id);
      if (!instrument) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
      }

      await ensureChecklist(id);
      const actor = req.user?.fullName || req.user?.username || 'Engineer';
      const now = new Date();

      for (const item of checks) {
        const key = item.checkKey || item.id;
        if (!key) continue;
        const confirmed = Boolean(item.confirmed);
        await CommissioningChecklist.update(
          {
            confirmed,
            confirmedBy: confirmed ? actor : null,
            confirmedAt: confirmed ? now : null,
          },
          { where: { instrumentId: id, checkKey: key } }
        );
      }

      const updatedChecklist = await CommissioningChecklist.findAll({
        where: { instrumentId: id },
        order: [['id', 'ASC']],
      });

      const allConfirmed = updatedChecklist.length > 0 && updatedChecklist.every(c => c.confirmed);
      if (allConfirmed) {
        await instrument.update({ status: 'COMMISSIONED' });
      }

      return reply.send({
        statusCode: 200,
        message: allConfirmed ? `Instrument ${id} commissioned.` : `Commissioning checklist saved for ${id}.`,
        status: allConfirmed ? 'COMMISSIONED' : instrument.status,
        checklist: updatedChecklist,
      });
    } catch (err) {
      if (isDbConnectionError(err)) {
        const mem = memInstruments.get(id);
        if (!mem) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Instrument ${id} not found.` });
        mem.commissioningChecks = (mem.commissioningChecks || DEFAULT_CHECKS).map(c => {
          const match = checks.find(x => (x.checkKey || x.id) === c.checkKey);
          return match ? { ...c, confirmed: Boolean(match.confirmed) } : c;
        });
        const allConfirmed = mem.commissioningChecks.every(c => c.confirmed);
        if (allConfirmed) mem.status = 'COMMISSIONED';
        return reply.send({
          statusCode: 200,
          source: 'InMemoryFallback',
          message: allConfirmed ? `Instrument ${id} commissioned (in-memory).` : `Commissioning checklist saved for ${id} (in-memory).`,
          status: mem.status,
          checklist: mem.commissioningChecks,
        });
      }
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: getErrMsg(err) });
    }
  });
}
