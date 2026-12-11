export const CUSTOM_REPORT_COLUMNS = [
  {
    key: 'xTilt',
    label: 'X Tilt (°)',
    shortLabel: 'X Tilt',
    group: 'Tilt & Inclination',
    format: (row) => {
      const v = row?.readings?.xTilt;
      return v !== null && v !== undefined ? `${Number(v) >= 0 ? '+' : ''}${Number(v).toFixed(2)}°` : '--';
    },
  },
  {
    key: 'yTilt',
    label: 'Y Tilt (°)',
    shortLabel: 'Y Tilt',
    group: 'Tilt & Inclination',
    format: (row) => {
      const v = row?.readings?.yTilt;
      return v !== null && v !== undefined ? `${Number(v) >= 0 ? '+' : ''}${Number(v).toFixed(2)}°` : '--';
    },
  },
  {
    key: 'zTilt',
    label: 'Z Tilt (°)',
    shortLabel: 'Z Tilt',
    group: 'Tilt & Inclination',
    format: (row) => {
      const v = row?.readings?.zTilt;
      return v !== null && v !== undefined ? `${Number(v) >= 0 ? '+' : ''}${Number(v).toFixed(2)}°` : '--';
    },
  },
  {
    key: 'resultantTilt',
    label: 'Resultant Tilt (°)',
    shortLabel: 'Resultant',
    group: 'Tilt & Inclination',
    format: (row) => {
      const v = row?.readings?.resultantTilt;
      return v !== null && v !== undefined ? `${Number(v).toFixed(2)}°` : '--';
    },
  },
  {
    key: 'xDisplacement',
    label: 'X Disp (mm)',
    shortLabel: 'X Disp',
    group: 'Displacement',
    format: (row) => {
      const v = row?.readings?.xDisplacement;
      return v !== null && v !== undefined ? `${Number(v).toFixed(2)} mm` : '--';
    },
  },
  {
    key: 'yDisplacement',
    label: 'Y Disp (mm)',
    shortLabel: 'Y Disp',
    group: 'Displacement',
    format: (row) => {
      const v = row?.readings?.yDisplacement;
      return v !== null && v !== undefined ? `${Number(v).toFixed(2)} mm` : '--';
    },
  },
  {
    key: 'totalDisplacement',
    label: 'Total Disp (mm)',
    shortLabel: 'Total Disp',
    group: 'Displacement',
    format: (row) => {
      const v = row?.readings?.totalDisplacement;
      return v !== null && v !== undefined ? `${Number(v).toFixed(2)} mm` : '--';
    },
  },
  {
    key: 'sensorValue',
    label: 'Sensor Value',
    shortLabel: 'Sensor Val',
    group: 'Sensor Readings',
    format: (row) => {
      const v = row?.readings?.sensorValue;
      const u = row?.readings?.sensorUnit || '';
      return v !== null && v !== undefined ? `${Number(v).toFixed(2)}${u ? ` ${u}` : ''}` : '--';
    },
  },
  {
    key: 'rawValue',
    label: 'Raw Value',
    shortLabel: 'Raw Val',
    group: 'Sensor Readings',
    format: (row) => {
      const v = row?.readings?.rawValue;
      const u = row?.readings?.rawUnit || '';
      return v !== null && v !== undefined ? `${Number(v).toFixed(2)}${u ? ` ${u}` : ''}` : '--';
    },
  },
  {
    key: 'vibrationRMS',
    label: 'Vib RMS (g)',
    shortLabel: 'Vib RMS',
    group: 'Vibration & Motion',
    format: (row) => {
      const v = row?.readings?.vibrationRMS;
      return v !== null && v !== undefined ? Number(v).toFixed(3) : '--';
    },
  },
  {
    key: 'vibrationPeak',
    label: 'Vib Peak (g)',
    shortLabel: 'Vib Peak',
    group: 'Vibration & Motion',
    format: (row) => {
      const v = row?.readings?.vibrationPeak;
      return v !== null && v !== undefined ? Number(v).toFixed(3) : '--';
    },
  },
  {
    key: 'motionClassification',
    label: 'Motion State',
    shortLabel: 'Motion',
    group: 'Vibration & Motion',
    format: (row) => row?.readings?.motionClassification || 'STABLE',
  },
  {
    key: 'temperature',
    label: 'Temp (°C)',
    shortLabel: 'Temp',
    group: 'Environment & Health',
    format: (row) => {
      const v = row?.readings?.temperature;
      return v !== null && v !== undefined ? `${Number(v).toFixed(1)} °C` : '--';
    },
  },
  {
    key: 'batteryVoltage',
    label: 'Battery (V)',
    shortLabel: 'Battery',
    group: 'Environment & Health',
    format: (row) => {
      const v = row?.readings?.batteryVoltage;
      return v !== null && v !== undefined ? `${Number(v).toFixed(2)} V` : '--';
    },
  },
  {
    key: 'csq',
    label: 'Signal (CSQ)',
    shortLabel: 'CSQ',
    group: 'Environment & Health',
    format: (row) => {
      const v = row?.readings?.csq;
      return v !== null && v !== undefined ? String(v) : '--';
    },
  },
  {
    key: 'status',
    label: 'Status',
    shortLabel: 'Status',
    group: 'Environment & Health',
    format: (row) => row?.status || 'NORMAL',
  },
];

export const DEFAULT_CUSTOM_REPORT_COLUMNS = [
  'xTilt',
  'yTilt',
  'resultantTilt',
  'totalDisplacement',
  'sensorValue',
  'temperature',
  'status',
];

export function resolveSelectedColumnDefs(selectedKeys = []) {
  const map = new Map(CUSTOM_REPORT_COLUMNS.map((c) => [c.key, c]));
  const valid = (Array.isArray(selectedKeys) ? selectedKeys : [])
    .map((k) => map.get(k))
    .filter(Boolean);
  return valid.length > 0 ? valid : CUSTOM_REPORT_COLUMNS.filter((c) => DEFAULT_CUSTOM_REPORT_COLUMNS.includes(c.key));
}
