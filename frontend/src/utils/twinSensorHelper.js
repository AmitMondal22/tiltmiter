import { INSTRUMENT_TYPES } from '../context/InstrumentationContext';

export function getInstrumentTypeMeta(type) {
  if (!type) return null;
  const lower = String(type).toLowerCase();
  return (
    INSTRUMENT_TYPES.find(t => t.id === type) ||
    INSTRUMENT_TYPES.find(t => String(t.id).toLowerCase() === lower) ||
    null
  );
}

/**
 * Normalizes and merges registered Devices/Dataloggers and Instruments into a unified list
 * compatible with DigitalTwinFormPage and DigitalTwinGlbViewer (`id`, `deviceId`, `name`,
 * `type`, `siteId`, `projectId`, `organizationId`, and live telemetry fields).
 */
export function normalizeLegacyInstrumentId(id) {
  if (id === undefined || id === null) return '';
  const str = String(id);
  return str.startsWith('INST-INST') ? str.slice(5) : str;
}

export function mergeDevicesAndInstruments(devices = [], instruments = []) {
  const safeDevices = Array.isArray(devices) ? devices : [];
  const safeInstruments = Array.isArray(instruments) ? instruments : [];

  const deviceById = new Map();
  const seenIds = new Set();
  const merged = [];

  for (const dev of safeDevices) {
    const devKey = dev?.id ?? dev?.deviceId;
    if (devKey === undefined || devKey === null || devKey === '') continue;
    const idStr = String(devKey);
    const devProjectId = dev.projectId ?? dev.Site?.projectId ?? null;
    const devOrgId = dev.organizationId ?? dev.Site?.Project?.organizationId ?? null;
    const normalized = {
      ...dev,
      id: idStr,
      deviceId: idStr,
      name: dev.name || dev.deviceName || idStr,
      projectId: devProjectId,
      organizationId: devOrgId,
      isInstrument: false,
      sourceType: 'device',
    };
    deviceById.set(idStr, normalized);
    deviceById.set(idStr.toLowerCase(), normalized);
    seenIds.add(idStr);
    merged.push(normalized);
  }

  for (const inst of safeInstruments) {
    const rawId = inst?.instrumentId ?? inst?.id;
    if (rawId === undefined || rawId === null || rawId === '') continue;
    const idStr = String(rawId);
    if (seenIds.has(idStr)) continue;
    seenIds.add(idStr);

    const parent = inst.associatedDeviceId
      ? deviceById.get(String(inst.associatedDeviceId)) ||
        deviceById.get(String(inst.associatedDeviceId).toLowerCase())
      : null;

    const inheritedSiteId = inst.siteId ?? parent?.siteId ?? null;
    const inheritedProjectId = inst.projectId ?? parent?.projectId ?? null;
    const inheritedOrgId = parent?.organizationId ?? inst.organizationId ?? null;
    const instType = inst.instrumentType || inst.sensorType || 'Sensor';
    const instName =
      inst.instrumentName ||
      (inst.instrumentType ? `${inst.instrumentType} (${idStr})` : idStr);
    const unit = inst.lastUnit || inst.measurementUnit || inst.thresholds?.unit || '';
    const parentRawSensors =
      parent?.rawPayload?.sensors ||
      parent?.latestTelemetry?.rawPayload?.sensors ||
      parent?.sensors ||
      null;
    const matchedNestedSensor = Array.isArray(parentRawSensors)
      ? parentRawSensors.find((sp) => {
          const spId = sp?.instrumentId ?? sp?.sensorId ?? sp?.id;
          return spId && String(spId).toUpperCase() === idStr.toUpperCase();
        })
      : null;

    const instLatest = inst.latestTelemetry || matchedNestedSensor || null;
    const resolvedValue =
      inst.lastValue ??
      instLatest?.value ??
      instLatest?.reading ??
      null;
    const resolvedRawValue =
      inst.lastRawValue ??
      instLatest?.rawValue ??
      instLatest?.raw ??
      null;
    const resolvedUnit =
      inst.lastUnit ||
      instLatest?.unit ||
      unit ||
      '';
    const resolvedRawUnit =
      inst.lastRawUnit ||
      instLatest?.rawUnit ||
      inst.calibration?.rawUnit ||
      '';
    const resolvedAlarm = Boolean(
      inst.alarmActive ??
      instLatest?.alarmActive ??
      parent?.alarmActive ??
      false
    );

    merged.push({
      ...(parent
        ? {
            xTilt: parent.xTilt,
            yTilt: parent.yTilt,
            zTilt: parent.zTilt,
            resultantTilt: parent.resultantTilt,
            xDisplacement: parent.xDisplacement,
            yDisplacement: parent.yDisplacement,
            zDisplacement: parent.zDisplacement,
            totalDisplacement: parent.totalDisplacement,
            temperature: instLatest?.temperature ?? parent.temperature,
            batteryVoltage: instLatest?.batteryVoltage ?? parent.batteryVoltage,
            csq: instLatest?.csq ?? parent.csq,
            battery: parent.battery,
            signalStrength: parent.signalStrength,
            tilt: parent.tilt,
            displacement: parent.displacement,
            Site: parent.Site,
          }
        : {}),
      id: idStr,
      deviceId: idStr,
      name: instName,
      type: instType,
      deviceModel: inst.serialNumber || resolvedUnit || instType,
      status: resolvedAlarm ? 'ALARM' : (parent?.status || (inst.status === 'OFFLINE' ? 'OFFLINE' : 'ONLINE')),
      organizationId: inheritedOrgId,
      projectId: inheritedProjectId,
      siteId: inheritedSiteId,
      associatedDeviceId: inst.associatedDeviceId || null,
      parentDeviceName: parent?.name || null,
      channelNumber: instLatest?.channelCode || inst.channelNumber || null,
      channelName: inst.channelName || null,
      measurementUnit: resolvedUnit,
      lastValue: resolvedValue,
      lastRawValue: resolvedRawValue,
      lastUnit: resolvedUnit,
      lastRawUnit: resolvedRawUnit,
      lastReadingAt: inst.lastReadingAt || instLatest?.timestamp || parent?.lastSeen || null,
      alarmActive: resolvedAlarm,
      latestTelemetry: instLatest || parent?.latestTelemetry || null,
      calibration: inst.calibration || null,
      installation: inst.installation || null,
      isInstrument: true,
      sourceType: 'instrument',
    });
  }

  return merged;
}

/**
 * Checks whether a normalized device/sensor belongs to this Digital Twin's project (and site).
 * Strictly excludes devices belonging to other projects.
 */
export function isSensorInTwinScope(sensor, twin) {
  if (!sensor || !twin) return false;

  if (twin.projectId != null) {
    if (sensor.projectId != null) {
      if (Number(sensor.projectId) !== Number(twin.projectId)) return false;
    } else if (twin.siteId != null && sensor.siteId != null) {
      if (String(sensor.siteId) !== String(twin.siteId)) return false;
    } else {
      return false;
    }

    if (twin.siteId != null && sensor.siteId != null && String(sensor.siteId) !== String(twin.siteId)) {
      return false;
    }
    return true;
  }

  if (twin.siteId != null && sensor.siteId != null) {
    return String(sensor.siteId) === String(twin.siteId);
  }
  if (twin.organizationId != null && sensor.organizationId != null) {
    return Number(sensor.organizationId) === Number(twin.organizationId);
  }
  return false;
}
