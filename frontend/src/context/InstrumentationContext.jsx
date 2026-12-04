import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  getDevices,
  getInstruments,
  createInstrument,
  updateInstrument as apiUpdateInstrument,
  updateInstrumentThresholds as apiUpdateThresholds,
  deleteInstrument as apiDeleteInstrument,
  getDataloggerChannels,
  updateDataloggerChannels,
  updateInstrumentCalibration,
  updateInstrumentInstallation,
  updateEquipmentLocation,
  saveInstrumentCommissioning,
} from '../api/apiClient';

export const INSTRUMENT_TYPES = [
  { id: 'Piezometer', label: 'Piezometer', icon: 'droplet', color: '#0ea5e9', rawUnit: 'Hz', engUnit: 'kPa', compatibleInterfaces: ['Vibrating wire', '4-20 mA'] },
  { id: 'Tiltmeter', label: 'Tiltmeter', icon: 'triangle', color: '#2563eb', rawUnit: 'deg', engUnit: '°', compatibleInterfaces: ['RS485 / Modbus', 'Digital'] },
  { id: 'In-place inclinometer', label: 'In-place inclinometer', icon: 'move-vertical', color: '#3b82f6', rawUnit: 'mV/V', engUnit: 'mm/m', compatibleInterfaces: ['RS485 / Modbus', 'Digital'] },
  { id: 'Crackmeter', label: 'Crackmeter', icon: 'move-horizontal', color: '#8b5cf6', rawUnit: 'Hz', engUnit: 'mm', compatibleInterfaces: ['Vibrating wire', 'Potentiometric'] },
  { id: 'Load cell', label: 'Load cell', icon: 'gauge', color: '#d97706', rawUnit: 'mV/V', engUnit: 'kN', compatibleInterfaces: ['Vibrating wire', 'Wheatstone bridge'] },
  { id: 'Rockfall sensor', label: 'Rockfall sensor', icon: 'alert-triangle', color: '#ea580c', rawUnit: 'g', engUnit: 'g', compatibleInterfaces: ['Digital', 'LoRaWAN'] },
  { id: 'Extensometer', label: 'Extensometer', icon: 'arrow-left-right', color: '#6366f1', rawUnit: 'Hz', engUnit: 'mm', compatibleInterfaces: ['Vibrating wire', 'Digital'] },
  { id: 'Settlement sensor', label: 'Settlement sensor', icon: 'arrow-down-to-line', color: '#0284c7', rawUnit: 'Hz', engUnit: 'mm', compatibleInterfaces: ['Vibrating wire'] },
  { id: 'Strain gauge', label: 'Strain gauge', icon: 'activity', color: '#ec4899', rawUnit: 'Hz', engUnit: 'με', compatibleInterfaces: ['Vibrating wire'] },
  { id: 'Earth pressure cell', label: 'Earth pressure cell', icon: 'circle-dot', color: '#b45309', rawUnit: 'Hz', engUnit: 'kPa', compatibleInterfaces: ['Vibrating wire'] },
  { id: 'Vibration sensor / Geophone', label: 'Vibration sensor / Geophone', icon: 'waves', color: '#ef4444', rawUnit: 'mm/s', engUnit: 'mm/s', compatibleInterfaces: ['Digital', 'Analog'] },
  { id: 'Mesh tension sensor', label: 'Mesh tension sensor', icon: 'grid', color: '#ca8a04', rawUnit: 'mV/V', engUnit: 'kN', compatibleInterfaces: ['Wheatstone bridge', 'Digital'] },
  { id: 'Convergence meter', label: 'Convergence meter', icon: 'minimize-2', color: '#7c3aed', rawUnit: 'mm', engUnit: 'mm', compatibleInterfaces: ['Digital', 'Vibrating wire'] },
  { id: 'Joint meter', label: 'Joint meter', icon: 'git-commit', color: '#9333ea', rawUnit: 'Hz', engUnit: 'mm', compatibleInterfaces: ['Vibrating wire'] },
  { id: 'Rain gauge', label: 'Rain gauge', icon: 'cloud-rain', color: '#0891b2', rawUnit: 'pulses', engUnit: 'mm/hr', compatibleInterfaces: ['Pulse counter', 'Digital'] },
  { id: 'Water level sensor', label: 'Water level sensor', icon: 'waves-ladder', color: '#0284c7', rawUnit: 'mA', engUnit: 'm', compatibleInterfaces: ['4-20 mA', 'RS485 / Modbus'] },
  { id: 'Seepage / V-notch meter', label: 'Seepage / V-notch meter', icon: 'droplets', color: '#0369a1', rawUnit: 'mm', engUnit: 'L/s', compatibleInterfaces: ['4-20 mA', 'Ultrasonic'] },
  { id: 'Temperature sensor', label: 'Temperature sensor', icon: 'thermometer', color: '#dc2626', rawUnit: 'Ohm', engUnit: '°C', compatibleInterfaces: ['Thermistor', 'Digital'] },
  { id: 'Anemometer', label: 'Anemometer', icon: 'wind', color: '#64748b', rawUnit: 'pulses', engUnit: 'm/s', compatibleInterfaces: ['Pulse counter', 'RS485 / Modbus'] },
  { id: 'Soil moisture sensor', label: 'Soil moisture sensor', icon: 'sprout', color: '#16a34a', rawUnit: 'mV', engUnit: '% VWC', compatibleInterfaces: ['SDI-12', 'Analog'] },
  { id: 'Automatic weather station', label: 'Automatic weather station', icon: 'sun', color: '#eab308', rawUnit: 'frame', engUnit: 'multi', compatibleInterfaces: ['RS485 / Modbus'] },
  { id: 'GNSS station', label: 'GNSS station', icon: 'satellite', color: '#4f46e5', rawUnit: 'NMEA', engUnit: 'mm', compatibleInterfaces: ['Ethernet / 4G'] },
  { id: 'Survey prism', label: 'Survey prism', icon: 'target', color: '#7e22ce', rawUnit: 'gon', engUnit: 'mm', compatibleInterfaces: ['Optical / RTS'] },
  { id: 'Slope monitoring radar', label: 'Slope monitoring radar', icon: 'radar', color: '#be185d', rawUnit: 'mm', engUnit: 'mm', compatibleInterfaces: ['Ethernet / 4G'] },
  { id: 'AI / CCTV camera', label: 'AI / CCTV camera', icon: 'camera', color: '#475569', rawUnit: 'RTSP', engUnit: 'events', compatibleInterfaces: ['Ethernet / 4G'] },
  { id: 'LiDAR scanner', label: 'LiDAR scanner', icon: 'scan', color: '#6d28d9', rawUnit: 'pts', engUnit: 'mm', compatibleInterfaces: ['Ethernet / 4G'] },
  { id: 'InSAR measurement', label: 'InSAR measurement', icon: 'ruler', color: '#4338ca', rawUnit: 'rad', engUnit: 'mm', compatibleInterfaces: ['Satellite'] },
  { id: 'Battery monitor', label: 'Battery monitor', icon: 'battery', color: '#16a34a', rawUnit: 'mV', engUnit: 'V', compatibleInterfaces: ['Analog', 'I2C'] },
  { id: 'Solar power unit', label: 'Solar power unit', icon: 'sun-dim', color: '#d97706', rawUnit: 'W', engUnit: 'W', compatibleInterfaces: ['RS485 / Modbus'] },
  { id: 'Emergency warning station', label: 'Emergency warning station', icon: 'siren', color: '#dc2626', rawUnit: 'state', engUnit: 'state', compatibleInterfaces: ['Relay / 4G'] },
];

const DEFAULT_CHANNELS = Array.from({ length: 8 }, (_, idx) => ({
  channel: `CH ${idx + 1}`,
  interfaceType: '',
  instrumentId: 'Unassigned',
}));

const DEFAULT_CHECKLIST = [
  { id: 'connectivity', test: 'Network connectivity', sampleResult: 'Last packet received', confirmed: false },
  { id: 'raw_reading', test: 'Sensor raw reading', sampleResult: '2450 Hz', confirmed: false },
  { id: 'eng_reading', test: 'Engineering reading', sampleResult: '47.6 kPa', confirmed: false },
  { id: 'baseline', test: 'Baseline record', sampleResult: 'Pending engineer review', confirmed: false },
  { id: 'verified', test: 'Installation verified', sampleResult: 'Location and photos', confirmed: false },
];

const InstrumentationContext = createContext(null);

export function InstrumentationProvider({ children }) {
  const [devices, setDevices] = useState([]);
  const [instruments, setInstruments] = useState([]);
  const [selectedDatalogger, setSelectedDataloggerState] = useState('');
  const [selectedInstrument, setSelectedInstrument] = useState('');
  const [channels, setChannels] = useState(DEFAULT_CHANNELS);
  const [calibrations, setCalibrations] = useState({});
  const [installations, setInstallations] = useState({});
  const [checklistsByInstrument, setChecklistsByInstrument] = useState({});
  const [loading, setLoading] = useState(false);

  const hydrateInstruments = useCallback((rows = []) => {
    const calMap = {};
    const instMap = {};
    const chkMap = {};

    const normalized = rows.map(r => {
      if (r.calibration) {
        calMap[r.id] = {
          rawUnit: r.calibration.rawUnit || 'Hz',
          engineeringUnit: r.calibration.engineeringUnit || 'kPa',
          method: r.calibration.method || 'Manufacturer formula',
          zeroReading: r.calibration.zeroReading ?? '0.0',
          coefficients: r.calibration.coefficients || '',
          tempCorrection: r.calibration.tempCorrection || 'Disabled',
          calibrationDate: r.calibration.calibrationDate || new Date().toISOString().slice(0, 10),
        };
      }
      if (r.installation) {
        instMap[r.id] = {
          siteZone: r.installation.siteZone || '',
          chainage: r.installation.chainage || '',
          depthM: r.installation.depthM || '',
          latitude: r.installation.latitude !== null && r.installation.latitude !== undefined ? String(r.installation.latitude) : '',
          longitude: r.installation.longitude !== null && r.installation.longitude !== undefined ? String(r.installation.longitude) : '',
          elevationM: r.installation.elevationM || '',
          installationDate: r.installation.installationDate || new Date().toISOString().slice(0, 10),
        };
      }
      if (Array.isArray(r.commissioningChecks) && r.commissioningChecks.length > 0) {
        chkMap[r.id] = r.commissioningChecks.map(c => ({
          id: c.checkKey,
          test: c.label,
          sampleResult: c.sampleResult || '',
          confirmed: Boolean(c.confirmed),
        }));
      }

      return {
        id: r.id,
        type: r.instrumentType,
        serialNumber: r.serialNumber || '',
        manufacturer: r.manufacturer || '',
        associatedDevice: r.associatedDeviceId || 'Unassigned',
        latitude: r.latitude !== null && r.latitude !== undefined ? String(r.latitude) : '',
        longitude: r.longitude !== null && r.longitude !== undefined ? String(r.longitude) : '',
        thresholds: r.thresholds || { warning: 10, critical: 20, unit: 'kPa' },
        status: r.status || 'REGISTERED',
      };
    });

    setInstruments(normalized);
    setCalibrations(calMap);
    setInstallations(instMap);
    setChecklistsByInstrument(chkMap);
  }, []);

  const loadChannelsForDatalogger = useCallback(async (deviceId) => {
    if (!deviceId) {
      setChannels(DEFAULT_CHANNELS);
      return;
    }
    try {
      const res = await getDataloggerChannels(deviceId);
      if (Array.isArray(res?.channels) && res.channels.length > 0) {
        setChannels(
          res.channels.map(ch => ({
            channel: ch.channelCode,
            interfaceType: ch.instrumentId ? (ch.interfaceType || 'Vibrating wire') : '',
            instrumentId: ch.instrumentId || 'Unassigned',
          }))
        );
      } else {
        setChannels(DEFAULT_CHANNELS);
      }
    } catch {
      setChannels(DEFAULT_CHANNELS);
    }
  }, []);

  const refreshInstrumentation = useCallback(async () => {
    setLoading(true);
    try {
      const [devRes, instRes] = await Promise.all([
        getDevices().catch(() => ({ devices: [] })),
        getInstruments().catch(() => ({ instruments: [] })),
      ]);

      const devList = Array.isArray(devRes?.devices) ? devRes.devices : [];
      setDevices(devList);

      const instList = Array.isArray(instRes?.instruments) ? instRes.instruments : [];
      hydrateInstruments(instList);
      setSelectedInstrument(prev =>
        prev && instList.some(i => i.id === prev) ? prev : (instList[0]?.id || '')
      );

      const dataloggers = devList.filter(
        d => d.category === 'Datalogger' || String(d.deviceModel || '').startsWith('GNX-')
      );
      const defaultLogger = dataloggers[0]?.id || '';
      setSelectedDataloggerState(prev => {
        const next = prev && dataloggers.some(d => d.id === prev) ? prev : defaultLogger;
        if (next) loadChannelsForDatalogger(next);
        return next;
      });
    } finally {
      setLoading(false);
    }
  }, [hydrateInstruments, loadChannelsForDatalogger]);

  useEffect(() => {
    refreshInstrumentation();
  }, [refreshInstrumentation]);

  const setSelectedDatalogger = useCallback((deviceId) => {
    setSelectedDataloggerState(deviceId);
    loadChannelsForDatalogger(deviceId);
  }, [loadChannelsForDatalogger]);

  const dataloggers = devices.filter(
    d => d.category === 'Datalogger' || String(d.deviceModel || '').startsWith('GNX-')
  );
  const nonGatewayDevices = devices.filter(
    d => d.category !== 'Gateway' && !String(d.deviceModel || '').toLowerCase().includes('gateway')
  );
  const equipmentLocations = devices.map(d => ({
    id: d.id,
    category: d.category || 'Standalone device',
    deviceModel: d.deviceModel || 'InclinoX',
    latitude: d.latitude !== null && d.latitude !== undefined ? String(d.latitude) : '',
    longitude: d.longitude !== null && d.longitude !== undefined ? String(d.longitude) : '',
  }));

  const projectContext = selectedDatalogger
    ? `Datalogger: ${selectedDatalogger} · ${instruments.length} instrument(s)`
    : `${instruments.length} instrument(s) · ${devices.length} device(s)`;

  const registerInstrument = async (inst) => {
    const cleanId = String(inst.id || '').trim().toUpperCase();
    if (!cleanId) return { ok: false, error: 'Instrument ID is required' };
    if (instruments.some(i => i.id.toUpperCase() === cleanId)) {
      return { ok: false, error: `Instrument ${cleanId} already exists` };
    }
    const typeMeta = INSTRUMENT_TYPES.find(t => t.id === inst.type) || INSTRUMENT_TYPES[0];
    try {
      const res = await createInstrument({
        id: cleanId,
        instrumentType: inst.type || 'Piezometer',
        serialNumber: inst.serialNumber || '',
        manufacturer: inst.manufacturer || '',
        associatedDeviceId: inst.associatedDevice && inst.associatedDevice !== 'Not assigned' ? inst.associatedDevice : null,
        latitude: inst.latitude || null,
        longitude: inst.longitude || null,
        rawUnit: typeMeta.rawUnit,
        engineeringUnit: typeMeta.engUnit,
        thresholds: { warning: 10, critical: 20, unit: typeMeta.engUnit },
      });
      await refreshInstrumentation();
      const created = res?.instrument;
      return {
        ok: true,
        instrument: {
          id: created?.id || cleanId,
          type: created?.instrumentType || inst.type || 'Piezometer',
        },
      };
    } catch (err) {
      return { ok: false, error: err.message || 'Failed to register instrument' };
    }
  };

  const updateInstrumentThresholds = async (id, thresholds) => {
    const res = await apiUpdateThresholds(id, thresholds);
    setInstruments(prev => prev.map(i => (i.id === id ? { ...i, thresholds } : i)));
    return res;
  };

  const updateInstrumentById = async (id, data) => {
    const res = await apiUpdateInstrument(id, data);
    await refreshInstrumentation();
    return res;
  };

  const deleteInstrumentById = async (id) => {
    await apiDeleteInstrument(id);
    await refreshInstrumentation();
  };

  const assignChannelInstrument = (channelName, instrumentId) => {
    const cleanId = instrumentId || 'Unassigned';
    const instObj = instruments.find(i => i.id === cleanId);
    const instMeta = instObj ? INSTRUMENT_TYPES.find(t => t.id === instObj.type) : null;
    const defaultIface = instMeta?.compatibleInterfaces?.[0] || 'Vibrating wire';

    setChannels(prev =>
      prev.map(ch =>
        ch.channel === channelName
          ? {
              ...ch,
              instrumentId: cleanId,
              interfaceType: cleanId === 'Unassigned' ? '' : (ch.interfaceType || defaultIface),
            }
          : ch
      )
    );
  };

  const assignChannelInterface = (channelName, interfaceType) => {
    setChannels(prev =>
      prev.map(ch =>
        ch.channel === channelName ? { ...ch, interfaceType: interfaceType || '' } : ch
      )
    );
  };

  const saveChannelMappings = async () => {
    if (!selectedDatalogger) return { ok: false, error: 'Select a datalogger first.' };
    await updateDataloggerChannels(
      selectedDatalogger,
      channels.map(ch => ({
        channelCode: ch.channel,
        interfaceType: ch.instrumentId === 'Unassigned' ? null : (ch.interfaceType || 'Vibrating wire'),
        instrumentId: ch.instrumentId === 'Unassigned' ? null : ch.instrumentId,
      }))
    );
    await refreshInstrumentation();
    return { ok: true };
  };

  const updateCalibration = async (instrumentId, data) => {
    setCalibrations(prev => ({
      ...prev,
      [instrumentId]: { ...(prev[instrumentId] || {}), ...data },
    }));
    await updateInstrumentCalibration(instrumentId, data);
    await refreshInstrumentation();
  };

  const updateInstallation = async (instrumentId, data) => {
    setInstallations(prev => ({
      ...prev,
      [instrumentId]: { ...(prev[instrumentId] || {}), ...data },
    }));
    await updateInstrumentInstallation(instrumentId, data);
    await refreshInstrumentation();
  };

  const saveEquipmentLocation = async (equipmentId, latitude, longitude) => {
    await updateEquipmentLocation(equipmentId, latitude, longitude);
    await refreshInstrumentation();
  };

  const getChecklistForInstrument = (instrumentId) => {
    if (instrumentId && checklistsByInstrument[instrumentId]) {
      return checklistsByInstrument[instrumentId];
    }
    return DEFAULT_CHECKLIST;
  };

  const toggleCommissioningCheck = (instrumentId, itemId) => {
    setChecklistsByInstrument(prev => {
      const current = prev[instrumentId] || DEFAULT_CHECKLIST;
      return {
        ...prev,
        [instrumentId]: current.map(item =>
          item.id === itemId ? { ...item, confirmed: !item.confirmed } : item
        ),
      };
    });
  };

  const saveCommissioning = async (instrumentId) => {
    const checks = getChecklistForInstrument(instrumentId);
    const res = await saveInstrumentCommissioning(instrumentId, checks);
    await refreshInstrumentation();
    return res;
  };

  return (
    <InstrumentationContext.Provider
      value={{
        projectContext,
        loading,
        devices,
        dataloggers,
        nonGatewayDevices,
        instruments,
        selectedDatalogger,
        setSelectedDatalogger,
        selectedInstrument,
        setSelectedInstrument,
        channels,
        calibrations,
        installations,
        equipmentLocations,
        commissioningChecklist: getChecklistForInstrument(instruments[0]?.id),
        getChecklistForInstrument,
        refreshInstrumentation,
        registerInstrument,
        updateInstrumentById,
        updateInstrumentThresholds,
        deleteInstrumentById,
        assignChannelInstrument,
        assignChannelInterface,
        saveChannelMappings,
        updateCalibration,
        updateInstallation,
        saveEquipmentLocation,
        toggleCommissioningCheck,
        saveCommissioning,
      }}
    >
      {children}
    </InstrumentationContext.Provider>
  );
}

export function useInstrumentation() {
  const ctx = useContext(InstrumentationContext);
  if (!ctx) {
    throw new Error('useInstrumentation must be used within InstrumentationProvider');
  }
  return ctx;
}
