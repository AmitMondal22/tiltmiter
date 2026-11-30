import React, { createContext, useContext, useState, useEffect } from 'react';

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

const STORAGE_KEY = 'inclinox_instrumentation_v1';

const DEFAULT_STATE = {
  projectContext: 'Highway Slope Monitoring / Section A',
  instruments: [
    {
      id: 'PZ-001',
      type: 'Piezometer',
      serialNumber: 'SN-PZ-2026-001',
      manufacturer: 'Geokon',
      associatedDevice: 'GNX-001',
      latitude: '27.0680',
      longitude: '88.2650',
      thresholds: { warning: 45, critical: 75, unit: 'kPa' },
    },
    {
      id: 'TL-002',
      type: 'Tiltmeter',
      serialNumber: 'SN-TL-2026-002',
      manufacturer: 'IoTBlitz',
      associatedDevice: 'TL-002',
      latitude: '27.0695',
      longitude: '88.2672',
      thresholds: { warning: 2.5, critical: 5.0, unit: '°' },
    },
    {
      id: 'ARG-003',
      type: 'Rockfall sensor',
      serialNumber: 'SN-ARG-2026-003',
      manufacturer: 'IoTBlitz',
      associatedDevice: 'ARG-003',
      latitude: '27.0672',
      longitude: '88.2688',
      thresholds: { warning: 6.0, critical: 12.0, unit: 'g' },
    },
    {
      id: 'CM-001',
      type: 'Crackmeter',
      serialNumber: 'SN-CM-2026-001',
      manufacturer: 'Sisgeo',
      associatedDevice: 'GNX-001',
      latitude: '27.0684',
      longitude: '88.2660',
      thresholds: { warning: 5.0, critical: 12.0, unit: 'mm' },
    },
    {
      id: 'RAIN-001',
      type: 'Rain gauge',
      serialNumber: 'SN-RN-2026-001',
      manufacturer: 'Davis',
      associatedDevice: 'Unassigned',
      latitude: '',
      longitude: '',
      thresholds: { warning: 25, critical: 50, unit: 'mm/hr' },
    },
  ],
  selectedDatalogger: 'GNX-001',
  channels: [
    { channel: 'CH 1', interfaceType: 'Vibrating wire', instrumentId: 'PZ-001' },
    { channel: 'CH 2', interfaceType: 'Vibrating wire', instrumentId: 'CM-001' },
    { channel: 'CH 3', interfaceType: 'Vibrating wire', instrumentId: 'Unassigned' },
    { channel: 'CH 4', interfaceType: 'Vibrating wire', instrumentId: 'Unassigned' },
    { channel: 'CH 5', interfaceType: 'Vibrating wire', instrumentId: 'Unassigned' },
    { channel: 'CH 6', interfaceType: 'Vibrating wire', instrumentId: 'Unassigned' },
    { channel: 'CH 7', interfaceType: 'Vibrating wire', instrumentId: 'Unassigned' },
    { channel: 'CH 8', interfaceType: 'Vibrating wire', instrumentId: 'Unassigned' },
  ],
  calibrations: {
    'PZ-001': {
      rawUnit: 'Hz',
      engineeringUnit: 'kPa',
      method: 'Manufacturer formula',
      zeroReading: '2450.0',
      coefficients: '',
      tempCorrection: 'Disabled',
      calibrationDate: '2026-11-28',
    },
  },
  installations: {
    'PZ-001': {
      siteZone: 'Section A',
      chainage: 'KM 12+450',
      depthM: '8.0',
      latitude: '27.0680',
      longitude: '88.2650',
      elevationM: '1740',
      installationDate: '2026-11-28',
    },
  },
  equipmentLocations: [
    { id: 'GNX-001', category: 'Datalogger', latitude: '27.068', longitude: '88.265' },
    { id: 'TL-002', category: 'Standalone device', latitude: '', longitude: '' },
    { id: 'GW-001', category: 'Gateway', latitude: '27.069', longitude: '88.271' },
  ],
  commissioningChecklist: [
    { id: 'connectivity', test: 'Network connectivity', sampleResult: 'Last packet received', confirmed: false },
    { id: 'raw_reading', test: 'Sensor raw reading', sampleResult: '2450 Hz', confirmed: false },
    { id: 'eng_reading', test: 'Engineering reading', sampleResult: '47.6 kPa', confirmed: false },
    { id: 'baseline', test: 'Baseline record', sampleResult: 'Pending engineer review', confirmed: false },
    { id: 'verified', test: 'Installation verified', sampleResult: 'Location and photos', confirmed: false },
  ],
};

const InstrumentationContext = createContext(null);

export function InstrumentationProvider({ children }) {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_STATE, ...JSON.parse(saved) };
      }
    } catch (_) {}
    return DEFAULT_STATE;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }, [state]);

  const registerInstrument = (inst) => {
    const cleanId = String(inst.id || '').trim().toUpperCase();
    if (!cleanId) return { ok: false, error: 'Instrument ID is required' };
    if (state.instruments.some(i => i.id.toUpperCase() === cleanId)) {
      return { ok: false, error: `Instrument ${cleanId} already exists` };
    }
    const typeMeta = INSTRUMENT_TYPES.find(t => t.id === inst.type) || INSTRUMENT_TYPES[0];
    const newInst = {
      id: cleanId,
      type: inst.type || 'Piezometer',
      serialNumber: inst.serialNumber || '',
      manufacturer: inst.manufacturer || '',
      associatedDevice: inst.associatedDevice || 'Unassigned',
      latitude: inst.latitude || '',
      longitude: inst.longitude || '',
      thresholds: { warning: 10, critical: 20, unit: typeMeta.engUnit },
    };

    setState(prev => ({
      ...prev,
      instruments: [newInst, ...prev.instruments],
      calibrations: {
        ...prev.calibrations,
        [cleanId]: {
          rawUnit: typeMeta.rawUnit,
          engineeringUnit: typeMeta.engUnit,
          method: 'Manufacturer formula',
          zeroReading: '0.0',
          coefficients: '',
          tempCorrection: 'Disabled',
          calibrationDate: new Date().toISOString().slice(0, 10),
        },
      },
      installations: {
        ...prev.installations,
        [cleanId]: {
          siteZone: 'Section A',
          chainage: 'KM 12+500',
          depthM: '5.0',
          latitude: inst.latitude || '27.0680',
          longitude: inst.longitude || '88.2650',
          elevationM: '1740',
          installationDate: new Date().toISOString().slice(0, 10),
        },
      },
    }));
    return { ok: true, instrument: newInst };
  };

  const updateInstrumentThresholds = (id, thresholds) => {
    setState(prev => ({
      ...prev,
      instruments: prev.instruments.map(i => (i.id === id ? { ...i, thresholds } : i)),
    }));
  };

  const assignChannelInstrument = (channelName, instrumentId) => {
    setState(prev => ({
      ...prev,
      channels: prev.channels.map(ch =>
        ch.channel === channelName ? { ...ch, instrumentId: instrumentId || 'Unassigned' } : ch
      ),
    }));
  };

  const updateCalibration = (instrumentId, data) => {
    setState(prev => ({
      ...prev,
      calibrations: {
        ...prev.calibrations,
        [instrumentId]: { ...(prev.calibrations[instrumentId] || {}), ...data },
      },
    }));
  };

  const updateInstallation = (instrumentId, data) => {
    setState(prev => ({
      ...prev,
      installations: {
        ...prev.installations,
        [instrumentId]: { ...(prev.installations[instrumentId] || {}), ...data },
      },
      instruments: prev.instruments.map(i =>
        i.id === instrumentId
          ? {
              ...i,
              latitude: data.latitude ?? i.latitude,
              longitude: data.longitude ?? i.longitude,
            }
          : i
      ),
    }));
  };

  const saveEquipmentLocation = (equipmentId, latitude, longitude) => {
    setState(prev => ({
      ...prev,
      equipmentLocations: prev.equipmentLocations.map(eq =>
        eq.id === equipmentId ? { ...eq, latitude, longitude } : eq
      ),
    }));
  };

  const toggleCommissioningCheck = (itemId) => {
    setState(prev => ({
      ...prev,
      commissioningChecklist: prev.commissioningChecklist.map(item =>
        item.id === itemId ? { ...item, confirmed: !item.confirmed } : item
      ),
    }));
  };

  return (
    <InstrumentationContext.Provider
      value={{
        ...state,
        registerInstrument,
        updateInstrumentThresholds,
        assignChannelInstrument,
        updateCalibration,
        updateInstallation,
        saveEquipmentLocation,
        toggleCommissioningCheck,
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
