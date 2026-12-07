import pkg from 'sequelize';
const { DataTypes } = pkg;
import { sequelize } from '../config/sequelize.js';

export const Device = sequelize.define('Device', {
  id: {
    type: DataTypes.STRING,
    primaryKey: true, // e.g. TM-001
  },
  organizationId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  projectId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  siteId: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  structureId: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  serialNumber: {
    type: DataTypes.STRING,
  },
  status: {
    type: DataTypes.STRING,
    defaultValue: 'ONLINE',
  },
  battery: {
    type: DataTypes.STRING,
    defaultValue: '100%',
  },
  signalStrength: {
    type: DataTypes.STRING,
    defaultValue: '-60 dBm',
  },
  temperature: {
    type: DataTypes.FLOAT,
    defaultValue: null,
  },
  xTilt: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0,
  },
  yTilt: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0,
  },
  zTilt: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0,
  },
  yaw: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0,
  },
  resultantTilt: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0,
  },
  xDisplacement: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0,
  },
  yDisplacement: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0,
  },
  totalDisplacement: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0,
  },
  lifecycleStatus: {
    type: DataTypes.STRING, // MANUFACTURED, REGISTERED, AVAILABLE, ASSIGNED, INSTALLED, ACTIVE, MAINTENANCE, RETIRED
    defaultValue: 'ACTIVE',
  },
  imei: {
    type: DataTypes.STRING,
  },
  simNumber: {
    type: DataTypes.STRING,
  },
  firmwareVersion: {
    type: DataTypes.STRING,
    defaultValue: 'v2.4.1',
  },
  hardwareVersion: {
    type: DataTypes.STRING,
    defaultValue: 'HW-v3.0',
  },
  category: {
    type: DataTypes.STRING, // Datalogger, Standalone device, Gateway
    defaultValue: 'Standalone device',
  },
  deviceModel: {
    type: DataTypes.STRING, // GNX-GEO1, GNX-GEO4, GNX-GEO8, GNX-GEO16, ARGOS, ARGOS Lite, InclinoX, Third-party gateway, Third-party device
    defaultValue: 'InclinoX',
  },
  communicationType: {
    type: DataTypes.STRING, // LoRaWAN, 4G / MQTT, 4G / HTTP, Ethernet, Wi-Fi, 4G/LTE, NB-IoT, RS485
    defaultValue: 'LoRaWAN',
  },
  networkIdentity: {
    type: DataTypes.STRING, // DevEUI / Unique network ID
    allowNull: true,
  },
  installationPoint: {
    type: DataTypes.STRING,
  },
  structureType: {
    type: DataTypes.STRING, // Retaining Wall, Bridge Pier, Tunnel, Dam, Building
  },
  floorPierTower: {
    type: DataTypes.STRING, // Pier-03, Floor-04, Span-A
  },
  elevation: {
    type: DataTypes.FLOAT,
    defaultValue: 18.6,
  },
  latitude: {
    type: DataTypes.FLOAT,
    allowNull: true,
    defaultValue: null,
  },
  longitude: {
    type: DataTypes.FLOAT,
    allowNull: true,
    defaultValue: null,
  },
  healthScore: {
    type: DataTypes.INTEGER,
    defaultValue: 95,
  },
  dataQualityScore: {
    type: DataTypes.FLOAT,
    defaultValue: 98.7,
  },
  baselineTilt: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0,
  },
  baselineRoll: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0,
  },
  baselinePitch: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0,
  },
  baselineVibration: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0,
  },
  lastSeen: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
  sleep_count: {
    type: DataTypes.INTEGER,
    defaultValue: 10, // Minutes
  },
  wake_count: {
    type: DataTypes.INTEGER,
    defaultValue: 30, // Seconds
  },
  calibrate: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  gaugeLength_mm: {
    type: DataTypes.FLOAT,
    defaultValue: 1000.0, // Vertical distance / rod length L in mm (default: 1000 mm)
  },
  refThetaX: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0, // Baseline reference angle for X in degrees
  },
  refThetaY: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0, // Baseline reference angle for Y in degrees
  },
  refThetaZ: {
    type: DataTypes.FLOAT,
    defaultValue: 0.0, // Baseline reference angle for Z in degrees
  },
  refTimestamp: {
    type: DataTypes.DATE,
    allowNull: true, // Timestamp when reference zero was saved
  },
  refOperator: {
    type: DataTypes.STRING,
    defaultValue: 'System', // Operator who commissioned / set reference
  },
  hasReferenceZero: {
    type: DataTypes.BOOLEAN,
    defaultValue: false, // True once reference zero has been set
  },
  schemaVersion: {
    type: DataTypes.INTEGER,
    defaultValue: 2,
  },
  motionClassification: {
    type: DataTypes.STRING,
    defaultValue: 'STABLE',
  },
  alarmActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  rockfallDeltaPeak: {
    type: DataTypes.FLOAT,
    defaultValue: null,
  },
  vibrationPeak: {
    type: DataTypes.FLOAT,
    defaultValue: null,
  },
  monitoringSettings: {
    type: DataTypes.JSONB,
    defaultValue: null,
  },
  imageUrl: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
}, {
  tableName: 'devices',
  timestamps: true,
  indexes: [
    { fields: ['organizationId'] },
    { fields: ['siteId'] },
    { fields: ['structureId'] },
    { fields: ['status'] },
  ],
});
