import pkg from 'sequelize';
const { Op } = pkg;
import {
  CustomReportConfig,
  CustomReportEntry,
  Device,
  Instrument,
  Site,
  Project,
  TelemetryRecord,
} from '../models/index.js';
import { inMemoryTelemetryStore } from './telemetryStore.js';

let schedulerTimer = null;
let isTickRunning = false;

export async function ensureCustomReportTables() {
  try {
    await CustomReportConfig.sync();
    await CustomReportEntry.sync();
  } catch (err) {
    console.warn('[CustomReport] Table sync warning:', err?.message || err);
  }
}

function getISTDateAndTime(dateObj = new Date()) {
  const istDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dateObj);

  const hhmm = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(dateObj)
    .replace(/^24:/, '00:');

  return { istDate, hhmm };
}

function toNum(v) {
  if (v === null || v === undefined || v === '' || v === '--') return null;
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? Number(n.toFixed(4)) : null;
}

function normalizeIdList(val) {
  if (!Array.isArray(val)) return [];
  return [...new Set(val.map((v) => String(v ?? '').trim()).filter(Boolean))];
}

function extractDeviceReadings(device, latestRecord) {
  const raw = latestRecord?.rawPayload || device?.rawPayload || {};
  const tilt = raw.tilt || {};
  const disp = raw.displacement || {};
  const env = raw.environment || {};
  const power = raw.power || {};
  const network = raw.network || {};
  const vib = raw.vibration || {};
  const accel = raw.acceleration || {};

  const xTilt = toNum(device?.xTilt ?? latestRecord?.xTilt ?? tilt.roll);
  const yTilt = toNum(device?.yTilt ?? latestRecord?.yTilt ?? tilt.pitch);
  const zTilt = toNum(device?.zTilt ?? latestRecord?.zTilt ?? tilt.yaw);
  const resultantTilt = toNum(
    device?.resultantTilt ??
      latestRecord?.resultantTilt ??
      tilt.tilt ??
      (xTilt !== null && yTilt !== null ? Math.hypot(xTilt, yTilt) : null)
  );
  const xDisplacement = toNum(device?.xDisplacement ?? latestRecord?.xDisplacement ?? disp.xDisplacement_mm);
  const yDisplacement = toNum(device?.yDisplacement ?? latestRecord?.yDisplacement ?? disp.yDisplacement_mm);
  const zDisplacement = toNum(device?.zDisplacement ?? latestRecord?.zDisplacement ?? disp.zDisplacement_mm);
  const totalDisplacement = toNum(
    device?.totalDisplacement ?? latestRecord?.totalDisplacement ?? disp.totalDisplacement_mm
  );
  const temperature = toNum(device?.temperature ?? latestRecord?.temperature ?? env.temperature);
  const batteryVoltage = toNum(device?.batteryVoltage ?? latestRecord?.batteryVoltage ?? power.batteryVoltage);
  const csq = toNum(device?.csq ?? latestRecord?.csq ?? network.csq);
  const vibrationRMS = toNum(latestRecord?.vibrationRMS ?? vib.vibrationRMS ?? vib.vibration);
  const vibrationPeak = toNum(latestRecord?.vibrationPeak ?? vib.vibrationPeak);
  const accelerationMag = toNum(accel.accMag ?? raw.accelerationDelta?.peak);
  const alarmActive = Boolean(device?.alarmActive || latestRecord?.alarmActive || raw.rockfallAlarm?.active);
  const motionClassification =
    latestRecord?.motionClassification || raw.motionEvent?.classification || device?.motionClassification || 'STABLE';

  const status = alarmActive
    ? 'ALARM'
    : device?.status === 'OFFLINE'
    ? 'OFFLINE'
    : 'NORMAL';

  return {
    status,
    readings: {
      xTilt,
      yTilt,
      zTilt,
      resultantTilt,
      xDisplacement,
      yDisplacement,
      zDisplacement,
      totalDisplacement,
      temperature,
      batteryVoltage,
      csq,
      vibrationRMS,
      vibrationPeak,
      accelerationMag,
      alarmActive,
      motionClassification,
      packetTimestamp: latestRecord?.timestamp || device?.lastSeen || null,
    },
  };
}

function extractSensorReadings(inst, parentDevice, latestParentRecord) {
  const instLatest = inst?.latestTelemetry || {};
  const parentSensors =
    latestParentRecord?.rawPayload?.sensors ||
    parentDevice?.rawPayload?.sensors ||
    null;

  let matchedNested = null;
  if (Array.isArray(parentSensors)) {
    const idUpper = String(inst?.id || '').toUpperCase();
    matchedNested =
      parentSensors.find((sp) => {
        const spId = String(sp?.instrumentId ?? sp?.sensorId ?? sp?.id ?? '').toUpperCase();
        return spId && spId === idUpper;
      }) || null;
  }

  const baseDeviceMetrics = extractDeviceReadings(parentDevice, latestParentRecord).readings;
  const sensorValue = toNum(inst?.lastValue ?? instLatest.value ?? matchedNested?.value ?? matchedNested?.reading);
  const sensorUnit = inst?.lastUnit || instLatest.unit || matchedNested?.unit || '';
  const rawValue = toNum(inst?.lastRawValue ?? instLatest.rawValue ?? matchedNested?.rawValue);
  const rawUnit = inst?.lastRawUnit || instLatest.rawUnit || matchedNested?.rawUnit || '';
  const channelCode = instLatest.channelCode || matchedNested?.channelCode || null;
  const temperature = toNum(
    instLatest.temperature ?? matchedNested?.temperature ?? baseDeviceMetrics.temperature
  );
  const alarmActive = Boolean(inst?.alarmActive || instLatest.alarmActive || matchedNested?.alarmActive);
  const status = alarmActive
    ? 'ALARM'
    : inst?.status === 'OFFLINE' || parentDevice?.status === 'OFFLINE'
    ? 'OFFLINE'
    : 'NORMAL';

  return {
    status,
    readings: {
      ...baseDeviceMetrics,
      sensorValue,
      sensorUnit,
      rawValue,
      rawUnit,
      channelCode,
      temperature,
      alarmActive,
      packetTimestamp: inst?.lastReadingAt || instLatest.timestamp || baseDeviceMetrics.packetTimestamp,
    },
  };
}

async function resolveLatestTelemetryMap(deviceIds = []) {
  const map = new Map();
  if (!deviceIds.length) return map;

  for (const id of deviceIds) {
    const mem = inMemoryTelemetryStore?.[id];
    if (Array.isArray(mem) && mem.length > 0) {
      map.set(id, mem[mem.length - 1]);
    }
  }

  try {
    const rows = await TelemetryRecord.findAll({
      where: { deviceId: { [Op.in]: deviceIds } },
      order: [['timestamp', 'DESC']],
      limit: Math.max(20, deviceIds.length * 4),
    });
    for (const r of rows) {
      if (!map.has(r.deviceId)) {
        map.set(r.deviceId, r);
      }
    }
  } catch (err) {
    console.warn('[CustomReport] Telemetry lookup fallback warning:', err?.message || err);
  }

  return map;
}

/**
 * Captures a structured point-in-time snapshot into `custom_report_entries`
 * for every device and sensor configured on `config`.
 */
export async function collectCustomReportSnapshot(
  config,
  { slotKey = null, source = 'SCHEDULED', nowDate = new Date() } = {}
) {
  if (!config) return { insertedCount: 0, entries: [] };

  const deviceIds = normalizeIdList(config.deviceIds);
  const sensorIds = normalizeIdList(config.sensorIds);

  const instruments = sensorIds.length
    ? await Instrument.findAll({ where: { id: { [Op.in]: sensorIds } } })
    : [];
  const instrumentById = new Map(instruments.map((inst) => [String(inst.id), inst]));

  const allLookupDeviceIds = [
    ...new Set([
      ...deviceIds,
      ...instruments.map((inst) => inst.associatedDeviceId).filter(Boolean),
    ]),
  ];

  const devices = allLookupDeviceIds.length
    ? await Device.findAll({ where: { id: { [Op.in]: allLookupDeviceIds } } })
    : [];
  const deviceById = new Map(devices.map((d) => [String(d.id), d]));

  // Fallback: if neither devices nor sensors were explicitly checked, gather all devices for site/project
  if (deviceIds.length === 0 && sensorIds.length === 0) {
    const devWhere = {};
    if (config.siteId) devWhere.siteId = config.siteId;
    else if (config.projectId) devWhere.projectId = config.projectId;
    const scopedDevs = await Device.findAll({ where: devWhere });
    scopedDevs.forEach((d) => {
      deviceById.set(String(d.id), d);
      deviceIds.push(String(d.id));
    });
  }

  const latestTelemetryByDev = await resolveLatestTelemetryMap([...deviceById.keys()]);

  const site = config.siteId
    ? await Site.findByPk(config.siteId).catch(() => null)
    : null;
  const project = config.projectId
    ? await Project.findByPk(config.projectId).catch(() => null)
    : null;
  const resolvedLocation =
    config.locationField ||
    site?.location ||
    site?.address ||
    site?.name ||
    project?.name ||
    '--';

  const effectiveSlotKey = slotKey || `${source.toLowerCase()}_${nowDate.toISOString()}`;
  const rowsToInsert = [];

  for (const devId of deviceIds) {
    const dev = deviceById.get(devId) || null;
    const latestRec = latestTelemetryByDev.get(devId) || null;
    const { status, readings } = extractDeviceReadings(dev, latestRec);

    rowsToInsert.push({
      configId: config.id,
      collectedAt: nowDate,
      slotKey: effectiveSlotKey,
      source,
      projectId: config.projectId ?? dev?.projectId ?? null,
      siteId: config.siteId ?? dev?.siteId ?? null,
      locationField: resolvedLocation,
      deviceId: devId,
      deviceName: dev?.name || devId,
      sensorId: null,
      sensorType: dev?.deviceModel || 'Device',
      status,
      readings,
    });
  }

  for (const sId of sensorIds) {
    const inst = instrumentById.get(sId) || null;
    const parentId = inst?.associatedDeviceId ? String(inst.associatedDeviceId) : null;
    const parentDev = parentId ? deviceById.get(parentId) || null : null;
    const latestParentRec = parentId ? latestTelemetryByDev.get(parentId) || null : null;
    const { status, readings } = extractSensorReadings(inst, parentDev, latestParentRec);

    rowsToInsert.push({
      configId: config.id,
      collectedAt: nowDate,
      slotKey: effectiveSlotKey,
      source,
      projectId: config.projectId ?? inst?.projectId ?? parentDev?.projectId ?? null,
      siteId: config.siteId ?? inst?.siteId ?? parentDev?.siteId ?? null,
      locationField: resolvedLocation,
      deviceId: parentId || sId,
      deviceName: parentDev?.name || parentId || sId,
      sensorId: sId,
      sensorType: inst?.instrumentType || 'Sensor',
      status,
      readings,
    });
  }

  if (rowsToInsert.length === 0) {
    await config.update({
      lastCollectedAt: nowDate,
      lastCollectedSlot: effectiveSlotKey,
    });
    return { insertedCount: 0, entries: [] };
  }

  const created = await CustomReportEntry.bulkCreate(rowsToInsert);
  await config.update({
    lastCollectedAt: nowDate,
    lastCollectedSlot: effectiveSlotKey,
  });

  return { insertedCount: created.length, entries: created };
}

async function runSchedulerTick() {
  if (isTickRunning) return;
  isTickRunning = true;

  try {
    const now = new Date();
    const { istDate, hhmm } = getISTDateAndTime(now);
    const slotKey = `${istDate}_${hhmm}`;

    const activeConfigs = await CustomReportConfig.findAll({
      where: { isActive: true },
    });

    for (const cfg of activeConfigs) {
      const times = normalizeIdList(cfg.collectionTimes);
      if (!times.includes(hhmm)) continue;
      if (cfg.lastCollectedSlot === slotKey) continue;

      const existing = await CustomReportEntry.findOne({
        where: { configId: cfg.id, slotKey },
        attributes: ['id'],
      });
      if (existing) {
        if (cfg.lastCollectedSlot !== slotKey) {
          await cfg.update({ lastCollectedSlot: slotKey });
        }
        continue;
      }

      const res = await collectCustomReportSnapshot(cfg, {
        slotKey,
        source: 'SCHEDULED',
        nowDate: now,
      });
      console.log(
        `📊 [CustomReportScheduler] Collected ${res.insertedCount} snapshot rows for "${cfg.name}" at ${hhmm} IST`
      );
    }
  } catch (err) {
    console.error('[CustomReportScheduler] Tick error:', err?.message || err);
  } finally {
    isTickRunning = false;
  }
}

export function startCustomReportScheduler() {
  if (schedulerTimer) return;
  console.log('⏱️  [CustomReportScheduler] Active — polling daily IST slots every 30s.');
  // Initial check shortly after startup, then every 30 seconds
  setTimeout(() => {
    runSchedulerTick();
  }, 4000);
  schedulerTimer = setInterval(runSchedulerTick, 30000);
}

export function stopCustomReportScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
