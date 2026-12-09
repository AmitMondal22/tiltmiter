import pkg from 'sequelize';
const { Op } = pkg;
import { Device, Site, Structure, Project, Organization, TelemetryRecord, Alarm, Incident, MaintenanceRecord, Event } from '../../models/index.js';
import { authenticate, authenticateOptional } from '../../middleware/authMiddleware.js';
import { tenantScopeGuard } from '../../middleware/tenantScopeMiddleware.js';
import { broadcastTelemetry, removeDeviceTelemetry } from '../../websocket/websocket.service.js';
import { inMemoryTelemetryStore } from '../../services/telemetryStore.js';
import { sequelize } from '../../config/sequelize.js';

// Ultra-fast memory cache for /api/devices (TTL: 3 seconds)
const devicesResponseCache = new Map();
const CACHE_TTL_MS = 3000;

export function invalidateDevicesCache() {
  devicesResponseCache.clear();
}
global.__invalidateDevicesCache = invalidateDevicesCache;

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename_dev = fileURLToPath(import.meta.url);
const __dirname_dev = path.dirname(__filename_dev);
const deviceImagesDir = path.join(__dirname_dev, '..', '..', '..', 'uploads', 'device_image');
const MAX_DEVICE_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB max

function deleteOldDeviceImageFile(oldImageUrl) {
  if (!oldImageUrl || typeof oldImageUrl !== 'string') return;
  try {
    const normalized = oldImageUrl.replace(/\\/g, '/');
    if (normalized.includes('/uploads/device_image/') || normalized.includes('uploads/device_image/')) {
      let fileName = normalized.split(/uploads\/device_image\//i).pop();
      if (fileName) {
        fileName = path.basename(fileName.split('?')[0].split('#')[0]);
        const filePath = path.join(deviceImagesDir, fileName);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
    }
  } catch (err) {
    console.error('Error deleting old device image file from disk:', err.message);
  }
}

function saveDeviceImageToDisk(deviceId, base64DataUrl) {
  if (!base64DataUrl || typeof base64DataUrl !== 'string' || !base64DataUrl.startsWith('data:image/')) {
    return base64DataUrl;
  }
  if (!fs.existsSync(deviceImagesDir)) {
    fs.mkdirSync(deviceImagesDir, { recursive: true });
  }

  // Robust regex supporting all mime types and optional parameters (e.g. charset) with multiline/dotAll
  const matches = base64DataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+)(?:;[a-zA-Z0-9=-]+)*;base64,([\s\S]+)$/);
  if (!matches || matches.length < 3) return base64DataUrl;

  let ext = matches[1].toLowerCase();
  if (ext.includes('svg')) ext = 'svg';
  else if (ext === 'jpeg' || ext === 'pjpeg') ext = 'jpg';
  else if (ext === 'png') ext = 'png';
  else if (ext === 'webp') ext = 'webp';
  else if (ext === 'gif') ext = 'gif';
  else ext = 'jpg';

  const cleanBase64 = matches[2].replace(/\s/g, '');
  const buffer = Buffer.from(cleanBase64, 'base64');
  const safeDeviceId = String(deviceId || 'device').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `device_${safeDeviceId}_${Date.now()}.${ext}`;
  const filePath = path.join(deviceImagesDir, filename);
  fs.writeFileSync(filePath, buffer);
  return `/uploads/device_image/${filename}`;
}

export async function devicesRoutes(fastify) {
  // Query devices scoped by organization (supports direct access with authenticateOptional)
  fastify.get('/api/devices', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const cacheKey = req.user?.role !== 'SUPER_ADMIN' ? `org_${req.user?.organizationId || 'none'}` : 'super_all';
      const cached = devicesResponseCache.get(cacheKey);
      const now = Date.now();
      if (cached && (now - cached.timestamp < CACHE_TTL_MS)) {
        return reply.send(cached.data);
      }

      const where = {};
      if (req.user?.role && req.user.role !== 'SUPER_ADMIN') {
        if (req.user.organizationId) {
          where.organizationId = req.user.organizationId;
        } else {
          const emptyResponse = { statusCode: 200, devices: [], statusSummary: { online: 0, offline: 0, alarm: 0, total: 0 } };
          return reply.send(emptyResponse);
        }
      }

      const dbDevices = await Device.findAll({
        where,
        include: [
          {
            model: Site,
            include: [Project, Organization]
          },
          Structure
        ],
        subQuery: false,
        order: [['id', 'ASC']],
      });

      // Fetch ONLY the single latest telemetry point per device (O(1) memory lookup or PostgreSQL DISTINCT ON index scan)
      const deviceIds = dbDevices.map(d => d.id);
      const latestRecordsMap = new Map();

      if (deviceIds.length > 0) {
        const missingDeviceIds = [];

        // Step 1: Fast O(1) in-memory ring buffer lookup
        for (const id of deviceIds) {
          const lowerId = String(id).toLowerCase();
          const inMemHistory = inMemoryTelemetryStore.get(id) || inMemoryTelemetryStore.get(id.toUpperCase()) || inMemoryTelemetryStore.get(lowerId);
          if (inMemHistory && inMemHistory.length > 0) {
            latestRecordsMap.set(lowerId, inMemHistory[inMemHistory.length - 1]);
          } else {
            missingDeviceIds.push(id);
          }
        }

        // Step 2: For any devices not currently in memory, query PostgreSQL with DISTINCT ON
        // Returns ONLY 1 row per missing device in ~1-2ms, instead of 100,000 full rows!
        if (missingDeviceIds.length > 0) {
          try {
            const lowerIds = missingDeviceIds.map(id => String(id).toLowerCase());
            let sqlRows = [];

            if (sequelize?.getDialect && sequelize.getDialect() === 'postgres') {
              sqlRows = await sequelize.query(`
                SELECT DISTINCT ON (LOWER("deviceId"))
                  "id", "deviceId", "timestamp", "xTilt", "yTilt", "zTilt", "yaw", "resultantTilt",
                  "xDisplacement", "yDisplacement", "zDisplacement", "totalDisplacement",
                  "temperature", "batteryVoltage", "csq", "motionClassification", "alarmActive",
                  "tilt", "angleDelta", "displacement", "environment", "power", "network", "rawPayload"
                FROM "telemetry_records"
                WHERE LOWER("deviceId") IN (:lowerIds)
                ORDER BY LOWER("deviceId"), "timestamp" DESC
              `, {
                replacements: { lowerIds },
                type: sequelize.QueryTypes.SELECT
              });
            } else {
              // Universal SQL fallback
              const latestRecs = await TelemetryRecord.findAll({
                attributes: ['deviceId', [sequelize.fn('MAX', sequelize.col('timestamp')), 'maxTs']],
                where: { deviceId: { [Op.in]: missingDeviceIds } },
                group: ['deviceId'],
                raw: true
              });
              if (latestRecs.length > 0) {
                const conditions = latestRecs.map(r => ({
                  deviceId: r.deviceId,
                  timestamp: r.maxTs
                }));
                sqlRows = await TelemetryRecord.findAll({
                  where: { [Op.or]: conditions },
                  raw: true
                });
              }
            }

            for (const rec of sqlRows) {
              const dId = String(rec.deviceId).toLowerCase();
              if (!latestRecordsMap.has(dId)) {
                latestRecordsMap.set(dId, rec);
              }
            }
          } catch (telemetryErr) {
            console.warn('[Fast Device Telemetry Notice]:', telemetryErr.message);
          }
        }
      }

      const enrichedDevices = dbDevices.map(d => {
        const devObj = d.toJSON ? d.toJSON() : { ...d };
        const rec = latestRecordsMap.get(String(d.id).toLowerCase());
        if (rec) {
          const raw = rec.rawPayload || {};
          const xTilt = rec.xTilt ?? raw.tilt?.roll ?? devObj.xTilt;
          const yTilt = rec.yTilt ?? raw.tilt?.pitch ?? devObj.yTilt;
          const zTilt = rec.zTilt ?? rec.yaw ?? raw.tilt?.yaw ?? devObj.zTilt;
          const totalDisp = rec.totalDisplacement ?? raw.displacement?.totalDisplacement_mm ?? devObj.totalDisplacement;
          const tempVal = rec.temperature ?? raw.environment?.temperature ?? devObj.temperature;

          devObj.xTilt = (xTilt !== undefined && xTilt !== null && !isNaN(parseFloat(xTilt))) ? parseFloat(xTilt) : devObj.xTilt;
          devObj.yTilt = (yTilt !== undefined && yTilt !== null && !isNaN(parseFloat(yTilt))) ? parseFloat(yTilt) : devObj.yTilt;
          devObj.zTilt = (zTilt !== undefined && zTilt !== null && !isNaN(parseFloat(zTilt))) ? parseFloat(zTilt) : devObj.zTilt;
          devObj.yaw = devObj.zTilt;
          devObj.totalDisplacement = (totalDisp !== undefined && totalDisp !== null && !isNaN(parseFloat(totalDisp))) ? parseFloat(totalDisp) : devObj.totalDisplacement;
          devObj.temperature = (tempVal !== undefined && tempVal !== null && !isNaN(parseFloat(tempVal))) ? parseFloat(tempVal) : devObj.temperature;
          devObj.lastSeen = rec.timestamp || devObj.lastSeen;
          devObj.rawPayload = rec.rawPayload || raw || null;
          devObj.displacement = rec.displacement || raw.displacement || null;
          devObj.acceleration = rec.acceleration || raw.acceleration || null;
          devObj.gyroscope = rec.gyroscope || raw.gyroscope || null;
          devObj.vibration = rec.vibration || raw.vibration || null;
          devObj.tilt = rec.tilt || raw.tilt || null;
          devObj.angleDelta = rec.angleDelta || raw.angleDelta || null;
          devObj.environment = rec.environment || raw.environment || null;
          devObj.power = rec.power || raw.power || null;
          devObj.network = rec.network || raw.network || null;
          devObj.calibration = rec.calibration || raw.calibration || null;
          devObj.rockfallAlarm = rec.rockfallAlarm || raw.rockfallAlarm || null;
          devObj.motionEvent = rec.motionEvent || raw.motionEvent || null;
          devObj.monitoringSettings = rec.monitoringSettings || raw.monitoringSettings || devObj.monitoringSettings || null;

          devObj.latestTelemetry = {
            timestamp: rec.timestamp,
            xTilt: devObj.xTilt,
            yTilt: devObj.yTilt,
            zTilt: devObj.zTilt,
            temperature: devObj.temperature,
            totalDisplacement: devObj.totalDisplacement,
            rawPayload: rec.rawPayload || raw || null,
            displacement: devObj.displacement,
            acceleration: devObj.acceleration,
            gyroscope: devObj.gyroscope,
            vibration: devObj.vibration,
            tilt: devObj.tilt,
            angleDelta: devObj.angleDelta,
          };
        }
        return devObj;
      });

      const onlineCount = enrichedDevices.filter(d => d.status === 'ONLINE').length;
      const offlineCount = enrichedDevices.filter(d => d.status === 'OFFLINE').length;
      const alarmCount = enrichedDevices.filter(d => d.status === 'ALARM' || d.status === 'WARNING').length;

      const responsePayload = {
        statusCode: 200,
        devices: enrichedDevices || [],
        statusSummary: { online: onlineCount, offline: offlineCount, alarm: alarmCount, total: enrichedDevices.length }
      };

      // Store in high-speed 3s response cache
      devicesResponseCache.set(cacheKey, { timestamp: Date.now(), data: responsePayload });

      return reply.send(responsePayload);
    } catch (err) {
      return reply.send({
        statusCode: 200,
        devices: [],
        statusSummary: { online: 0, offline: 0, alarm: 0, total: 0 }
      });
    }
  });

  // Query individual device by ID with last data from telemetry_records
  fastify.get('/api/devices/:id', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const { id } = req.params;
      let device = await Device.findByPk(id, {
        include: [
          {
            model: Site,
            include: [Project, Organization]
          },
          Structure
        ]
      });
      if (!device) {
        device = await Device.findOne({
          where: {
            [Op.or]: [
              { id },
              { id: id.toUpperCase() },
              { id: id.toLowerCase() }
            ]
          },
          include: [
            {
              model: Site,
              include: [Project, Organization]
            },
            Structure
          ]
        });
      }
      if (!device) {
        return reply.status(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: `Device with ID ${id} not found.`
        });
      }

      if (req.user?.role && req.user.role !== 'SUPER_ADMIN' && device.organizationId && device.organizationId !== req.user.organizationId) {
        return reply.status(403).send({
          statusCode: 403,
          error: 'Forbidden',
          message: 'Access to device denied across tenant boundaries.',
        });
      }

      // Fetch last data directly: check in-memory cache first (0ms), fallback to findOne
      let latestRecord = null;
      const lowerDevId = String(device.id).toLowerCase();
      const inMemHistory = inMemoryTelemetryStore.get(device.id) || inMemoryTelemetryStore.get(device.id.toUpperCase()) || inMemoryTelemetryStore.get(lowerDevId);
      if (inMemHistory && inMemHistory.length > 0) {
        latestRecord = inMemHistory[inMemHistory.length - 1];
      } else {
        try {
          latestRecord = await TelemetryRecord.findOne({
            where: {
              [Op.or]: [
                { deviceId: device.id },
                { deviceId: device.id.toUpperCase() },
                { deviceId: device.id.toLowerCase() }
              ]
            },
            order: [['timestamp', 'DESC']],
          });
        } catch (err) {}
      }

      const devObj = device.toJSON ? device.toJSON() : { ...device };

      if (latestRecord) {
        const raw = latestRecord.rawPayload || {};
        const rawRoll = latestRecord.xTilt ?? raw.tilt?.roll ?? raw.xTilt ?? raw.roll;
        const rawPitch = latestRecord.yTilt ?? raw.tilt?.pitch ?? raw.yTilt ?? raw.pitch;
        const rawYaw = latestRecord.zTilt ?? latestRecord.yaw ?? raw.tilt?.yaw ?? raw.tilt?.zTilt ?? raw.yaw;
        const rawRes = latestRecord.resultantTilt ?? raw.tilt?.tilt ?? raw.resultantTilt ?? raw.tilt;

        const parseNum = (v) => {
          if (v === null || v === undefined || v === '' || v === '--') return null;
          const n = typeof v === 'number' ? v : parseFloat(v);
          return !isNaN(n) ? n : null;
        };

        const xTilt = parseNum(rawRoll) ?? parseNum(devObj.xTilt);
        const yTilt = parseNum(rawPitch) ?? parseNum(devObj.yTilt);
        const zTilt = parseNum(rawYaw) ?? parseNum(devObj.zTilt);
        const resultantTilt = parseNum(rawRes) ?? (xTilt !== null && yTilt !== null ? Math.sqrt(xTilt * xTilt + yTilt * yTilt) : null);

        const rawDisp = latestRecord.displacement || raw.displacement || {};
        const xD = parseNum(rawDisp.xDisplacement_mm ?? latestRecord.xDisplacement ?? devObj.xDisplacement);
        const yD = parseNum(rawDisp.yDisplacement_mm ?? latestRecord.yDisplacement ?? devObj.yDisplacement);
        const zD = parseNum(rawDisp.zDisplacement_mm ?? latestRecord.zDisplacement ?? devObj.zDisplacement);
        const totD = parseNum(rawDisp.totalDisplacement_mm ?? latestRecord.totalDisplacement ?? devObj.totalDisplacement) ?? (xD !== null && yD !== null ? Math.sqrt(xD * xD + yD * yD + (zD || 0) * (zD || 0)) : null);

        const tempVal = parseNum(latestRecord.temperature ?? raw.environment?.temperature ?? devObj.temperature);

        devObj.xTilt = xTilt;
        devObj.yTilt = yTilt;
        devObj.zTilt = zTilt;
        devObj.yaw = zTilt;
        devObj.resultantTilt = resultantTilt;
        devObj.xDisplacement = xD;
        devObj.yDisplacement = yD;
        devObj.zDisplacement = zD;
        devObj.totalDisplacement = totD;
        devObj.temperature = tempVal;
        devObj.lastSeen = latestRecord.timestamp || devObj.lastSeen;
        devObj.rawPayload = raw || latestRecord.rawPayload || null;
        devObj.displacement = latestRecord.displacement || raw.displacement || null;
        devObj.acceleration = latestRecord.acceleration || raw.acceleration || null;
        devObj.gyroscope = latestRecord.gyroscope || raw.gyroscope || null;
        devObj.vibration = latestRecord.vibration || raw.vibration || null;
        devObj.tilt = latestRecord.tilt || raw.tilt || null;
        devObj.angleDelta = latestRecord.angleDelta || raw.angleDelta || null;
        devObj.environment = latestRecord.environment || raw.environment || null;
        devObj.power = latestRecord.power || raw.power || null;
        devObj.network = latestRecord.network || raw.network || null;
        devObj.calibration = latestRecord.calibration || raw.calibration || null;
        devObj.rockfallAlarm = latestRecord.rockfallAlarm || raw.rockfallAlarm || null;
        devObj.motionEvent = latestRecord.motionEvent || raw.motionEvent || null;
        devObj.monitoringSettings = latestRecord.monitoringSettings || raw.monitoringSettings || devObj.monitoringSettings || null;

        devObj.latestTelemetry = {
          timestamp: latestRecord.timestamp,
          deviceId: device.id,
          xTilt,
          yTilt,
          zTilt,
          yaw: zTilt,
          presentX: xTilt,
          presentY: yTilt,
          presentZ: zTilt,
          deltaX: xTilt,
          deltaY: yTilt,
          deltaZ: zTilt,
          deltaThetaX: xTilt,
          deltaThetaY: yTilt,
          deltaThetaZ: zTilt,
          resultantTilt,
          displacement: {
            xDisplacement_mm: xD,
            yDisplacement_mm: yD,
            zDisplacement_mm: zD,
            totalDisplacement_mm: totD,
          },
          xDisplacement: xD,
          yDisplacement: yD,
          zDisplacement: zD,
          totalDisplacement: totD,
          temperature: tempVal,
          acceleration: latestRecord.acceleration || raw.acceleration || null,
          gyroscope: latestRecord.gyroscope || raw.gyroscope || null,
          vibration: latestRecord.vibration || raw.vibration || null,
          power: raw.power || { batteryVoltage: devObj.battery ? parseFloat(devObj.battery) : 0 },
          network: raw.network || { csq: devObj.signalStrength ? parseInt(devObj.signalStrength) : 0 },
          rawPayload: raw,
        };
      }

      return reply.send({
        statusCode: 200,
        device: devObj
      });
    } catch (err) {
      return reply.status(500).send({
        statusCode: 500,
        error: 'Internal Server Error',
        message: err.message
      });
    }
  });

  // Create Device (with minimum sleep_count >= 15 validation)
  fastify.post('/api/devices', { preHandler: [authenticate(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      if (req.user.role !== 'SUPER_ADMIN' && req.user.role !== 'ORG_ADMIN' && req.user.role !== 'TECHNICIAN' && req.user.role !== 'ADMIN') {
        return reply.status(403).send({
          statusCode: 403,
          error: 'Forbidden',
          message: 'Only Administrators or Technicians can register new devices.',
        });
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const {
        id, name, siteId, structureId, projectId, organizationId,
        serialNumber, status, battery, signalStrength, lifecycleStatus,
        imei, simNumber, structureType, floorPierTower, installationPoint,
        elevation, latitude, longitude, baselineTilt, baselineRoll, baselinePitch,
        sleep_count, wake_count, calibrate,
        category, deviceModel, protocol, communicationType, networkIdentity, monitoringSettings
      } = body;

      const safeFloat = (val, fallback = null) => {
        if (val === undefined || val === null || val === '') return fallback;
        const n = parseFloat(val);
        return Number.isFinite(n) ? n : fallback;
      };

      const rawSleep = sleep_count !== undefined && sleep_count !== null && sleep_count !== ''
        ? parseInt(sleep_count, 10)
        : 15;
      const parsedSleep = Number.isFinite(rawSleep) ? rawSleep : 15;
      if (parsedSleep < 15) {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Validation Error',
          message: 'Sleep count must be at least 15 minutes.'
        });
      }

      const rawWake = wake_count !== undefined && wake_count !== null && wake_count !== ''
        ? parseInt(wake_count, 10)
        : 30;
      const parsedWake = Number.isFinite(rawWake) && rawWake > 0 ? rawWake : 30;

      const cleanId = id && String(id).trim() !== ''
        ? String(id).trim()
        : `TILTIND${Date.now().toString().slice(-4)}`;

      const existingDevice = await Device.findByPk(cleanId);
      if (existingDevice) {
        return reply.status(409).send({
          statusCode: 409,
          error: 'Conflict',
          message: `Device ID "${cleanId}" already exists.`,
        });
      }

      let targetOrgId = req.user.role === 'ORG_ADMIN'
        ? req.user.organizationId
        : (organizationId && organizationId !== '' && !isNaN(parseInt(organizationId, 10))
            ? parseInt(organizationId, 10)
            : (req.user.organizationId || null));
      if (targetOrgId !== null) {
        const orgExists = await Organization.findByPk(targetOrgId);
        if (!orgExists) targetOrgId = null;
      }

      let targetProjectId = projectId && projectId !== '' && !isNaN(parseInt(projectId, 10))
        ? parseInt(projectId, 10)
        : null;
      if (targetProjectId !== null) {
        const projExists = await Project.findByPk(targetProjectId);
        if (!projExists) targetProjectId = null;
      }

      let targetSiteId = siteId && String(siteId).trim() !== ''
        ? String(siteId).trim()
        : null;
      if (targetSiteId !== null) {
        const siteExists = await Site.findByPk(targetSiteId);
        if (!siteExists) targetSiteId = null;
      }

      let targetStructureId = structureId && String(structureId).trim() !== ''
        ? String(structureId).trim()
        : null;
      if (targetStructureId !== null) {
        const structExists = await Structure.findByPk(targetStructureId);
        if (!structExists) targetStructureId = null;
      }

      const cleanImageUrl = body.imageUrl && typeof body.imageUrl === 'string' && body.imageUrl.startsWith('data:image/')
        ? saveDeviceImageToDisk(cleanId, body.imageUrl)
        : (body.imageUrl && body.imageUrl !== 'null' && body.imageUrl !== 'undefined' ? body.imageUrl : null);

      const device = await Device.create({
        id: cleanId,
        name: (name && String(name).trim()) || `Tilt Meter ${cleanId}`,
        siteId: targetSiteId,
        structureId: targetStructureId,
        projectId: targetProjectId,
        organizationId: targetOrgId,
        serialNumber: (serialNumber && String(serialNumber).trim()) || `SN-98210-${Date.now().toString().slice(-4)}`,
        status: status || 'ONLINE',
        battery: battery || '100%',
        signalStrength: signalStrength || '-60 dBm',
        lifecycleStatus: lifecycleStatus || 'ACTIVE',
        imei: imei || '',
        simNumber: simNumber || '',
        structureType: structureType || 'Mountain Slope',
        floorPierTower: floorPierTower || 'Section-01',
        installationPoint: installationPoint || 'Point-A',
        elevation: safeFloat(elevation, 18.6),
        latitude: safeFloat(latitude, null),
        longitude: safeFloat(longitude, null),
        baselineTilt: safeFloat(baselineTilt, 0.15),
        baselineRoll: safeFloat(baselineRoll, 0.05),
        baselinePitch: safeFloat(baselinePitch, 0.02),
        sleep_count: parsedSleep,
        wake_count: parsedWake,
        calibrate: calibrate !== undefined ? Boolean(calibrate) : false,
        category: category || 'Standalone device',
        deviceModel: deviceModel || 'InclinoX',
        communicationType: protocol || communicationType || 'LoRaWAN',
        networkIdentity: networkIdentity !== undefined && networkIdentity !== null && String(networkIdentity).trim() !== ''
          ? String(networkIdentity).trim()
          : null,
        monitoringSettings: monitoringSettings && typeof monitoringSettings === 'object' ? monitoringSettings : null,
        imageUrl: cleanImageUrl,
      });

      const loadedDevice = await Device.findByPk(device.id, {
        include: [{ model: Site, include: [Project, Organization] }, Structure]
      });

      invalidateDevicesCache();
      return reply.status(201).send({ statusCode: 201, message: 'Device registered successfully', device: loadedDevice || device });
    } catch (err) {
      const detailMsg = err?.errors?.[0]?.message || err?.parent?.detail || err?.message || 'Bad Request';
      console.error('[POST /api/devices Error]:', detailMsg);
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: detailMsg });
    }
  });

  // Update Device / Configure
  fastify.put('/api/devices/:id', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const { id } = req.params;
      let device = await Device.findByPk(id);
      if (!device && Op) {
        device = await Device.findOne({
          where: {
            [Op.or]: [
              { id },
              { id: String(id).toUpperCase() },
              { id: String(id).toLowerCase() }
            ]
          }
        });
      }
      if (!device) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Device not found' });

      if (req.user?.role && req.user.role !== 'SUPER_ADMIN') {
        if (req.user.role === 'ORG_ADMIN') {
          if (device.organizationId !== req.user.organizationId) {
            return reply.status(403).send({
              statusCode: 403,
              error: 'Forbidden',
              message: 'Cannot modify devices belonging to other organizations.',
            });
          }
        }
      }

      const updateData = { ...req.body };
      delete updateData.id; // Do not update primary key id

      if (updateData.protocol !== undefined) {
        updateData.communicationType = updateData.protocol;
        delete updateData.protocol;
      }

      if (updateData.networkIdentity !== undefined) {
        updateData.networkIdentity = updateData.networkIdentity !== null ? String(updateData.networkIdentity).trim() : null;
      }

      if (updateData.monitoringSettings !== undefined && updateData.monitoringSettings && typeof updateData.monitoringSettings === 'object') {
        const existingSettings = (device.monitoringSettings && typeof device.monitoringSettings === 'object')
          ? device.monitoringSettings
          : {};
        updateData.monitoringSettings = { ...existingSettings, ...updateData.monitoringSettings };
      }

      if (req.user?.role === 'ORG_ADMIN') {
        updateData.organizationId = req.user.organizationId;
      } else if (updateData.organizationId !== undefined) {
        updateData.organizationId = updateData.organizationId !== '' && updateData.organizationId !== null ? parseInt(updateData.organizationId) : null;
      }

      if (updateData.projectId !== undefined) {
        updateData.projectId = updateData.projectId !== '' && updateData.projectId !== null ? parseInt(updateData.projectId) : null;
      }

      if (updateData.structureId !== undefined) {
        updateData.structureId = updateData.structureId !== '' && updateData.structureId !== null ? String(updateData.structureId).trim() : null;
      }

      if (updateData.siteId !== undefined) {
        updateData.siteId = updateData.siteId !== '' && updateData.siteId !== null ? String(updateData.siteId).trim() : null;
      }

      if (updateData.latitude !== undefined) {
        updateData.latitude = updateData.latitude !== '' && updateData.latitude !== null && !isNaN(parseFloat(updateData.latitude))
          ? parseFloat(updateData.latitude)
          : null;
      }

      if (updateData.longitude !== undefined) {
        updateData.longitude = updateData.longitude !== '' && updateData.longitude !== null && !isNaN(parseFloat(updateData.longitude))
          ? parseFloat(updateData.longitude)
          : null;
      }

      if (updateData.elevation !== undefined) {
        updateData.elevation = updateData.elevation !== '' && updateData.elevation !== null && !isNaN(parseFloat(updateData.elevation))
          ? parseFloat(updateData.elevation)
          : null;
      }


      if (updateData.imageUrl !== undefined) {
        if (updateData.imageUrl && typeof updateData.imageUrl === 'string' && updateData.imageUrl.startsWith('data:image/')) {
          deleteOldDeviceImageFile(device.imageUrl);
          updateData.imageUrl = saveDeviceImageToDisk(device.id, updateData.imageUrl);
        } else if (!updateData.imageUrl || updateData.imageUrl === 'null' || updateData.imageUrl === 'undefined' || updateData.imageUrl === '') {
          deleteOldDeviceImageFile(device.imageUrl);
          updateData.imageUrl = null;
        }
      }

      if (updateData.gaugeLength_mm !== undefined) {
        updateData.gaugeLength_mm = updateData.gaugeLength_mm !== '' && updateData.gaugeLength_mm !== null && !isNaN(parseFloat(updateData.gaugeLength_mm))
          ? parseFloat(updateData.gaugeLength_mm)
          : 1000.0;
      }

      if (updateData.sleep_count !== undefined) {
        if (updateData.sleep_count === '' || updateData.sleep_count === null) {
          delete updateData.sleep_count;
        } else {
          const parsedSleep = parseInt(updateData.sleep_count);
          if (!isNaN(parsedSleep)) {
            if (parsedSleep < 15) {
              return reply.status(400).send({
                statusCode: 400,
                error: 'Validation Error',
                message: 'Sleep count must be at least 15 minutes.'
              });
            }
            updateData.sleep_count = parsedSleep;
          } else {
            delete updateData.sleep_count;
          }
        }
      }

      if (updateData.wake_count !== undefined) {
        if (updateData.wake_count === '' || updateData.wake_count === null) {
          delete updateData.wake_count;
        } else {
          const parsedWake = parseInt(updateData.wake_count);
          updateData.wake_count = !isNaN(parsedWake) && parsedWake > 0 ? parsedWake : 30;
        }
      }

      if (updateData.calibrate !== undefined) {
        const isCalibrate = updateData.calibrate === true || updateData.calibrate === 'true' || updateData.calibrate === 1 || updateData.calibrate === '1';
        updateData.calibrate = isCalibrate;
        updateData.hasReferenceZero = isCalibrate;
        if (isCalibrate) {
          if (!device.refThetaX && !device.refThetaY) {
            updateData.refThetaX = parseFloat(device.xTilt || 0.0);
            updateData.refThetaY = parseFloat(device.yTilt || 0.0);
            updateData.refThetaZ = parseFloat(device.zTilt || 0.0);
            updateData.refTimestamp = new Date();
          }
        }
      }

      await device.update(updateData);
      const updated = await Device.findByPk(device.id, {
        include: [{ model: Site, include: [Project, Organization] }, Structure]
      });
      invalidateDevicesCache();
      return reply.send({ statusCode: 200, message: 'Device updated successfully', device: updated || device });
    } catch (err) {
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: err.message });
    }
  });


  // --- Upload or Replace Device Installation Photo ------------------------------
  fastify.post('/api/devices/:id/image', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const { id } = req.params;
      const cleanId = decodeURIComponent(id || '').trim();
      let device = await Device.findByPk(cleanId);
      if (!device) {
        device = await Device.findOne({
          where: {
            [Op.or]: [
              { id: cleanId },
              { id: cleanId.toUpperCase() },
              { id: cleanId.toLowerCase() }
            ]
          }
        });
      }
      if (!device) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Device ${cleanId} not found` });

      let { imageUrl } = req.body || {};
      if (!imageUrl || typeof imageUrl !== 'string' || !imageUrl.trim()) {
        return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: 'imageUrl (base64 data URL) is required.' });
      }
      imageUrl = imageUrl.trim();

      const approxBytes = Math.round((imageUrl.length * 3) / 4);
      if (approxBytes > MAX_DEVICE_IMAGE_BYTES) {
        return reply.status(400).send({ statusCode: 400, error: 'Payload Too Large', message: 'Image exceeds the 5 MB limit. Please upload a smaller file.' });
      }

      // Delete previous disk file if it exists
      deleteOldDeviceImageFile(device.imageUrl);

      // Save new image permanently to uploads/device_image/
      const permanentUrl = saveDeviceImageToDisk(device.id, imageUrl);

      // Persist URL in database
      await device.update({ imageUrl: permanentUrl });

      const reloaded = await Device.findByPk(device.id, {
        include: [{ model: Site, include: [Project, Organization] }, Structure]
      });

      invalidateDevicesCache();

      return reply.send({
        statusCode: 200,
        message: 'Device image saved successfully.',
        imageUrl: permanentUrl,
        device: reloaded || device
      });
    } catch (err) {
      console.error('[Upload Device Image Error]', err);
      return reply.status(500).send({ statusCode: 500, error: 'Internal Server Error', message: err.message });
    }
  });

  // --- Delete Device Installation Photo -----------------------------------------
  fastify.delete('/api/devices/:id/image', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const { id } = req.params;
      const cleanId = decodeURIComponent(id || '').trim();
      let device = await Device.findByPk(cleanId);
      if (!device) {
        device = await Device.findOne({
          where: {
            [Op.or]: [
              { id: cleanId },
              { id: cleanId.toUpperCase() },
              { id: cleanId.toLowerCase() }
            ]
          }
        });
      }
      if (!device) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Device ${cleanId} not found` });

      deleteOldDeviceImageFile(device.imageUrl);
      await device.update({ imageUrl: null });

      const reloaded = await Device.findByPk(device.id, {
        include: [{ model: Site, include: [Project, Organization] }, Structure]
      });

      invalidateDevicesCache();

      return reply.send({
        statusCode: 200,
        message: 'Device image removed successfully.',
        imageUrl: null,
        device: reloaded || device
      });
    } catch (err) {
      console.error('[Delete Device Image Error]', err);
      return reply.status(500).send({ statusCode: 500, error: 'Internal Server Error', message: err.message });
    }
  });
  // Set Zero Reference (ClinoX Method: D = L * tan(delta_theta * pi / 180))
  fastify.post('/api/devices/:id/set-reference', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const { id } = req.params;
      const device = await Device.findByPk(id);
      if (!device) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Device not found' });

      const refThetaX = req.body.refThetaX !== undefined ? parseFloat(req.body.refThetaX) : parseFloat(device.xTilt || 0);
      const refThetaY = req.body.refThetaY !== undefined ? parseFloat(req.body.refThetaY) : parseFloat(device.yTilt || 0);
      const refThetaZ = req.body.refThetaZ !== undefined ? parseFloat(req.body.refThetaZ) : parseFloat(device.zTilt || 0);
      const gaugeLength_mm = req.body.gaugeLength_mm !== undefined ? parseFloat(req.body.gaugeLength_mm) : (parseFloat(device.gaugeLength_mm) || 1000.0);
      const refOperator = req.user?.fullName || req.user?.username || req.body?.refOperator || 'Operator';
      const refTimestamp = new Date();

      await device.update({
        refThetaX,
        refThetaY,
        refThetaZ,
        gaugeLength_mm,
        refTimestamp,
        refOperator,
        hasReferenceZero: true,
        calibrate: true,
      });

      return reply.send({
        statusCode: 200,
        message: 'ClinoX zero reference saved successfully',
        device,
        reference: {
          refThetaX,
          refThetaY,
          refThetaZ,
          gaugeLength_mm,
          refTimestamp,
          refOperator,
        }
      });
    } catch (err) {
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: err.message });
    }
  });

  // Reset Zero Reference
  fastify.post('/api/devices/:id/reset-reference', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const { id } = req.params;
      const device = await Device.findByPk(id);
      if (!device) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Device not found' });

      await device.update({
        refThetaX: 0.0,
        refThetaY: 0.0,
        refThetaZ: 0.0,
        refTimestamp: null,
        hasReferenceZero: false,
      });

      return reply.send({
        statusCode: 200,
        message: 'ClinoX zero reference reset to factory default',
        device,
      });
    } catch (err) {
      return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: err.message });
    }
  });

  // Set Tilt & Displacement to 0 for a specific device (Updating ONLY tilt and displacement data)
  fastify.post('/api/devices/:id/zero-readings', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const id = req.params?.id || req.body?.deviceId;
      const { scope = 'all', setReference = true } = req.body || {};

      if (!id) {
        return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: 'Device ID is required.' });
      }

      let device = await Device.findByPk(id);
      if (!device) {
        device = await Device.findOne({
          where: {
            [Op.or]: [{ id }, { id: String(id).toUpperCase() }, { id: String(id).toLowerCase() }]
          }
        });
      }
      if (!device) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Device ${id} not found.` });

      if (req.user?.role && req.user.role !== 'SUPER_ADMIN') {
        if (req.user.role === 'ORG_ADMIN' && device.organizationId && device.organizationId !== req.user.organizationId) {
          return reply.status(403).send({
            statusCode: 403,
            error: 'Forbidden',
            message: 'Cannot modify devices belonging to other organizations.',
          });
        }
      }

      const previousValues = {
        xTilt: device.xTilt ?? 0.0,
        yTilt: device.yTilt ?? 0.0,
        resultantTilt: device.resultantTilt ?? 0.0,
        xDisplacement: device.xDisplacement ?? 0.0,
        yDisplacement: device.yDisplacement ?? 0.0,
        zDisplacement: device.zDisplacement ?? 0.0,
        totalDisplacement: device.totalDisplacement ?? 0.0,
      };

      const currentRawX = parseFloat(device.xTilt || 0.0);
      const currentRawY = parseFloat(device.yTilt || 0.0);
      const currentRawZ = parseFloat(device.zTilt || 0.0);

      // 1. Update Device current readings and baseline reference (keeping original date/time and non-tilt fields untouched)
      const fieldsToUpdate = {
        xTilt: 0.0,
        yTilt: 0.0,
        zTilt: 0.0,
        resultantTilt: 0.0,
        xDisplacement: 0.0,
        yDisplacement: 0.0,
        zDisplacement: 0.0,
        totalDisplacement: 0.0,
        baselineTilt: 0.0,
        baselineRoll: 0.0,
        baselinePitch: 0.0,
      };

      if (setReference) {
        fieldsToUpdate.refThetaX = currentRawX;
        fieldsToUpdate.refThetaY = currentRawY;
        fieldsToUpdate.refThetaZ = currentRawZ;
        fieldsToUpdate.refTimestamp = device.lastSeen || new Date();
        fieldsToUpdate.refOperator = req.user?.fullName || req.user?.username || req.body?.refOperator || 'Operator';
        fieldsToUpdate.hasReferenceZero = true;
        fieldsToUpdate.calibrate = true;
      }

      await device.update(fieldsToUpdate);

      // 2. Safely update datapoint records in TelemetryRecord WITHOUT CHANGING DATE TIME
      let recordsUpdatedCount = 0;
      try {
        if (scope === 'last') {
          // Find single latest record for this device
          const latestRecord = await TelemetryRecord.findOne({
            where: {
              [Op.or]: [
                { deviceId: device.id },
                { deviceId: device.id.toUpperCase() },
                { deviceId: device.id.toLowerCase() }
              ]
            },
            order: [['timestamp', 'DESC']],
          });

          if (latestRecord) {
            await latestRecord.update({
              xTilt: 0.0,
              yTilt: 0.0,
              resultantTilt: 0.0,
              xDisplacement: 0.0,
              yDisplacement: 0.0,
              zDisplacement: 0.0,
              totalDisplacement: 0.0,
            });
            recordsUpdatedCount = 1;
          } else if (device.lastSeen) {
            await TelemetryRecord.create({
              deviceId: device.id,
              timestamp: device.lastSeen,
              xTilt: 0.0,
              yTilt: 0.0,
              resultantTilt: 0.0,
              xDisplacement: 0.0,
              yDisplacement: 0.0,
              zDisplacement: 0.0,
              totalDisplacement: 0.0,
              temperature: (device.temperature !== undefined && device.temperature !== null && !isNaN(parseFloat(device.temperature))) ? parseFloat(device.temperature) : 0.0,
            });
            recordsUpdatedCount = 1;
          }
        } else {
          // scope === 'all': update all datapoints of the selected device without changing date time
          const [count] = await TelemetryRecord.update(
            {
              xTilt: 0.0,
              yTilt: 0.0,
              resultantTilt: 0.0,
              xDisplacement: 0.0,
              yDisplacement: 0.0,
              zDisplacement: 0.0,
              totalDisplacement: 0.0,
            },
            {
              where: {
                [Op.or]: [
                  { deviceId: device.id },
                  { deviceId: device.id.toUpperCase() },
                  { deviceId: device.id.toLowerCase() }
                ]
              }
            }
          );
          recordsUpdatedCount = count;
        }
      } catch (telemetryErr) {
        console.warn(`[Zero Readings] TelemetryRecord update skipped:`, telemetryErr.message);
      }

      // 3. Update in-memory telemetry points preserving their original timestamp/time
      if (inMemoryTelemetryStore && inMemoryTelemetryStore.has(device.id)) {
        const hist = inMemoryTelemetryStore.get(device.id);
        if (scope === 'last' && hist.length > 0) {
          const lastPt = hist[hist.length - 1];
          lastPt.xTilt = 0.0;
          lastPt.yTilt = 0.0;
          lastPt.resultantTilt = 0.0;
          lastPt.tiltX = 0.0;
          lastPt.tiltY = 0.0;
          lastPt.resultant = 0.0;
          lastPt.xDisplacement = 0.0;
          lastPt.yDisplacement = 0.0;
          lastPt.zDisplacement = 0.0;
          lastPt.totalDisplacement = 0.0;
          lastPt.xDisp = 0.0;
          lastPt.yDisp = 0.0;
          lastPt.totalDisp = 0.0;
        } else {
          hist.forEach(pt => {
            pt.xTilt = 0.0;
            pt.yTilt = 0.0;
            pt.resultantTilt = 0.0;
            pt.tiltX = 0.0;
            pt.tiltY = 0.0;
            pt.resultant = 0.0;
            pt.xDisplacement = 0.0;
            pt.yDisplacement = 0.0;
            pt.zDisplacement = 0.0;
            pt.totalDisplacement = 0.0;
            pt.xDisp = 0.0;
            pt.yDisp = 0.0;
            pt.totalDisp = 0.0;
          });
        }
      }

      // 4. Broadcast live update preserving original lastSeen date time ONLY if records actually exist
      if (recordsUpdatedCount > 0) {
        const originalTime = device.lastSeen ? new Date(device.lastSeen).toISOString() : new Date().toISOString();
        broadcastTelemetry({
          deviceId: device.id,
          xTilt: 0.0,
          yTilt: 0.0,
          resultantTilt: 0.0,
          xDisplacement: 0.0,
          yDisplacement: 0.0,
          totalDisplacement: 0.0,
          roll: 0.0,
          pitch: 0.0,
          tilt: 0.0,
          tempVal: (device.temperature !== undefined && device.temperature !== null && !isNaN(parseFloat(device.temperature))) ? parseFloat(device.temperature) : 0.0,
          temperature: (device.temperature !== undefined && device.temperature !== null) ? `${device.temperature} °C` : null,
          batteryVoltage: (device.battery !== undefined && device.battery !== null && !isNaN(parseFloat(device.battery))) ? parseFloat(device.battery) : 0.0,
          csq: (device.signalStrength !== undefined && device.signalStrength !== null && !isNaN(parseInt(device.signalStrength))) ? parseInt(device.signalStrength) : 0,
          timestamp: originalTime,
          status: device.status,
        });
      }

      const reloadedDevice = await Device.findByPk(device.id, {
        include: [{ model: Site, include: [Project, Organization] }, Structure]
      });

      return reply.send({
        statusCode: 200,
        message: scope === 'last'
          ? `Last data point for device ${device.id} updated to 0.000 without changing date/time.`
          : `All ${recordsUpdatedCount} data point(s) for device ${device.id} updated to 0.000 without changing date/time.`,
        deviceId: device.id,
        scope,
        recordsUpdatedCount,
        device: reloadedDevice || device,
        previousValues,
        updatedFields: fieldsToUpdate,
      });
    } catch (err) {
      return reply.status(500).send({ statusCode: 500, error: 'Internal Server Error', message: err.message });
    }
  });

  // Bulk / All Devices: Set Tilt & Displacement to 0 (Updating ONLY tilt and displacement data without changing date/time)
  fastify.post('/api/devices/bulk/zero-readings', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const { scope = 'all', setReference = true, deviceIds = [] } = req.body || {};
      const where = {};
      if (req.user?.role && req.user.role !== 'SUPER_ADMIN') {
        if (req.user.organizationId) {
          where.organizationId = req.user.organizationId;
        } else {
          return reply.status(403).send({ statusCode: 403, error: 'Forbidden', message: 'No organization assigned.' });
        }
      }
      if (deviceIds && deviceIds.length > 0) {
        where.id = { [Op.in]: deviceIds };
      }

      const devices = await Device.findAll({ where });
      if (!devices || devices.length === 0) {
        return reply.status(404).send({ statusCode: 404, message: 'No matching devices found to update.' });
      }

      const updatedDeviceIds = [];

      for (const dev of devices) {
        const currentRawX = parseFloat(dev.xTilt || 0.0);
        const currentRawY = parseFloat(dev.yTilt || 0.0);
        const currentRawZ = parseFloat(dev.zTilt || 0.0);

        const fieldsToUpdate = {
          xTilt: 0.0,
          yTilt: 0.0,
          zTilt: 0.0,
          resultantTilt: 0.0,
          xDisplacement: 0.0,
          yDisplacement: 0.0,
          zDisplacement: 0.0,
          totalDisplacement: 0.0,
          baselineTilt: 0.0,
          baselineRoll: 0.0,
          baselinePitch: 0.0,
        };

        if (setReference) {
          fieldsToUpdate.refThetaX = currentRawX;
          fieldsToUpdate.refThetaY = currentRawY;
          fieldsToUpdate.refThetaZ = currentRawZ;
          fieldsToUpdate.refTimestamp = dev.lastSeen || new Date();
          fieldsToUpdate.refOperator = req.user?.fullName || req.user?.username || req.body?.refOperator || 'Operator';
          fieldsToUpdate.hasReferenceZero = true;
          fieldsToUpdate.calibrate = true;
        }

        await dev.update(fieldsToUpdate);
        updatedDeviceIds.push(dev.id);

        let hasRecords = false;
        // Safely update datapoint records in TelemetryRecord WITHOUT CHANGING DATE TIME
        try {
          if (scope === 'last') {
            const lastRec = await TelemetryRecord.findOne({
              where: {
                [Op.or]: [
                  { deviceId: dev.id },
                  { deviceId: dev.id.toUpperCase() },
                  { deviceId: dev.id.toLowerCase() }
                ]
              },
              order: [['timestamp', 'DESC']],
            });
            if (lastRec) {
              await lastRec.update({
                xTilt: 0.0,
                yTilt: 0.0,
                resultantTilt: 0.0,
                xDisplacement: 0.0,
                yDisplacement: 0.0,
                zDisplacement: 0.0,
                totalDisplacement: 0.0,
              });
              hasRecords = true;
            }
          } else {
            // scope === 'all': update all datapoints of the device without changing date time
            const [bulkCount] = await TelemetryRecord.update(
              {
                xTilt: 0.0,
                yTilt: 0.0,
                resultantTilt: 0.0,
                xDisplacement: 0.0,
                yDisplacement: 0.0,
                zDisplacement: 0.0,
                totalDisplacement: 0.0,
              },
              {
                where: {
                  [Op.or]: [
                    { deviceId: dev.id },
                    { deviceId: dev.id.toUpperCase() },
                    { deviceId: dev.id.toLowerCase() }
                  ]
                }
              }
            );
            if (bulkCount > 0) hasRecords = true;
          }
        } catch (telemetryErr) {
          console.warn(`[Bulk Zero] TelemetryRecord update skipped:`, telemetryErr.message);
        }

        // Update in-memory telemetry points preserving their original timestamp/time
        if (inMemoryTelemetryStore && inMemoryTelemetryStore.has(dev.id)) {
          const hist = inMemoryTelemetryStore.get(dev.id);
          if (scope === 'last' && hist.length > 0) {
            const lastPt = hist[hist.length - 1];
            lastPt.xTilt = 0.0;
            lastPt.yTilt = 0.0;
            lastPt.resultantTilt = 0.0;
            lastPt.tiltX = 0.0;
            lastPt.tiltY = 0.0;
            lastPt.resultant = 0.0;
            lastPt.xDisplacement = 0.0;
            lastPt.yDisplacement = 0.0;
            lastPt.totalDisplacement = 0.0;
            lastPt.xDisp = 0.0;
            lastPt.yDisp = 0.0;
            lastPt.totalDisp = 0.0;
          } else {
            hist.forEach(pt => {
              pt.xTilt = 0.0;
              pt.yTilt = 0.0;
              pt.resultantTilt = 0.0;
              pt.tiltX = 0.0;
              pt.tiltY = 0.0;
              pt.resultant = 0.0;
              pt.xDisplacement = 0.0;
              pt.yDisplacement = 0.0;
              pt.totalDisplacement = 0.0;
              pt.xDisp = 0.0;
              pt.yDisp = 0.0;
              pt.totalDisp = 0.0;
            });
          }
        }

        if (hasRecords) {
          const originalTime = dev.lastSeen ? new Date(dev.lastSeen).toISOString() : new Date().toISOString();
          broadcastTelemetry({
            deviceId: dev.id,
            xTilt: 0.0,
            yTilt: 0.0,
            resultantTilt: 0.0,
            xDisplacement: 0.0,
            yDisplacement: 0.0,
            totalDisplacement: 0.0,
            roll: 0.0,
            pitch: 0.0,
            tilt: 0.0,
            tempVal: (dev.temperature !== undefined && dev.temperature !== null && !isNaN(parseFloat(dev.temperature))) ? parseFloat(dev.temperature) : 0.0,
            temperature: (dev.temperature !== undefined && dev.temperature !== null) ? `${dev.temperature} °C` : null,
            batteryVoltage: (dev.battery !== undefined && dev.battery !== null && !isNaN(parseFloat(dev.battery))) ? parseFloat(dev.battery) : 0.0,
            csq: (dev.signalStrength !== undefined && dev.signalStrength !== null && !isNaN(parseInt(dev.signalStrength))) ? parseInt(dev.signalStrength) : 0,
            timestamp: originalTime,
            status: dev.status,
          });
        }
      }

      return reply.send({
        statusCode: 200,
        message: scope === 'last'
          ? `Last data point for ${updatedDeviceIds.length} device(s) updated to 0.000 without changing date/time.`
          : `All data points for ${updatedDeviceIds.length} device(s) updated to 0.000 without changing date/time.`,
        scope,
        updatedDeviceCount: updatedDeviceIds.length,
        updatedDeviceIds,
      });
    } catch (err) {
      return reply.status(500).send({ statusCode: 500, error: 'Internal Server Error', message: err.message });
    }
  });

  // Delete Device
  fastify.delete('/api/devices/:id', { preHandler: [authenticateOptional(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const { id } = req.params;
      if (!id) {
        return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: 'Device ID is required.' });
      }

      let device = await Device.findByPk(id);
      if (!device) {
        device = await Device.findOne({
          where: {
            [Op.or]: [
              { id },
              { id: String(id).toUpperCase() },
              { id: String(id).toLowerCase() }
            ]
          }
        });
      }

      if (!device) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: `Device ${id} not found.` });
      }

      if (req.user?.role && req.user.role !== 'SUPER_ADMIN') {
        if (req.user.role === 'ORG_ADMIN') {
          if (device.organizationId && req.user.organizationId && device.organizationId !== req.user.organizationId) {
            return reply.status(403).send({
              statusCode: 403,
              error: 'Forbidden',
              message: 'Cannot delete devices belonging to other organizations.',
            });
          }
        } else {
          return reply.status(403).send({
            statusCode: 403,
            error: 'Forbidden',
            message: 'Only Administrators can delete devices.',
          });
        }
      }

      const targetId = device.id;

      // 1. Clean up related records across all tables referencing this device
      try {
        await TelemetryRecord.destroy({
          where: {
            [Op.or]: [
              { deviceId: targetId },
              { deviceId: targetId.toUpperCase() },
              { deviceId: targetId.toLowerCase() }
            ]
          }
        }).catch(() => {});

        if (Alarm) {
          await Alarm.destroy({
            where: {
              [Op.or]: [
                { deviceId: targetId },
                { deviceId: targetId.toUpperCase() },
                { deviceId: targetId.toLowerCase() }
              ]
            }
          }).catch(() => {});
        }

        if (Incident) {
          await Incident.destroy({
            where: {
              [Op.or]: [
                { deviceId: targetId },
                { deviceId: targetId.toUpperCase() },
                { deviceId: targetId.toLowerCase() }
              ]
            }
          }).catch(() => {});
        }

        if (MaintenanceRecord) {
          await MaintenanceRecord.destroy({
            where: {
              [Op.or]: [
                { deviceId: targetId },
                { deviceId: targetId.toUpperCase() },
                { deviceId: targetId.toLowerCase() }
              ]
            }
          }).catch(() => {});
        }

        if (Event) {
          await Event.destroy({
            where: {
              [Op.or]: [
                { deviceId: targetId },
                { deviceId: targetId.toUpperCase() },
                { deviceId: targetId.toLowerCase() }
              ]
            }
          }).catch(() => {});
        }
      } catch (cleanupErr) {
        console.warn(`[Delete Device] Non-fatal cleanup warning for ${targetId}:`, cleanupErr.message);
      }

      // 2. Remove in-memory telemetry cache
      if (inMemoryTelemetryStore) {
        inMemoryTelemetryStore.delete(targetId);
        inMemoryTelemetryStore.delete(targetId.toUpperCase());
        inMemoryTelemetryStore.delete(targetId.toLowerCase());
      }
      removeDeviceTelemetry(targetId);

      // Delete physical hardware photo from disk
      deleteOldDeviceImageFile(device.imageUrl);

      // 3. Destroy the device
      await device.destroy();
      invalidateDevicesCache();

      return reply.send({
        statusCode: 200,
        message: `Device ${targetId} deleted successfully.`,
        deviceId: targetId
      });
    } catch (err) {
      console.error('[Delete Device Error]', err);
      return reply.status(500).send({ statusCode: 500, error: 'Internal Server Error', message: err.message });
    }
  });
}


