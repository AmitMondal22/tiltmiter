import pkg from 'sequelize';
const { DataTypes } = pkg;
import { sequelize } from '../config/sequelize.js';

export const Instrument = sequelize.define('Instrument', {
  id: {
    type: DataTypes.STRING(64),
    primaryKey: true, // e.g. PZ-001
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
    type: DataTypes.STRING(64),
    allowNull: true,
  },
  instrumentType: {
    type: DataTypes.STRING(80),
    allowNull: false,
  },
  serialNumber: {
    type: DataTypes.STRING(120),
    allowNull: true,
  },
  manufacturer: {
    type: DataTypes.STRING(120),
    allowNull: true,
  },
  associatedDeviceId: {
    type: DataTypes.STRING(64),
    allowNull: true,
  },
  latitude: {
    type: DataTypes.DOUBLE,
    allowNull: true,
  },
  longitude: {
    type: DataTypes.DOUBLE,
    allowNull: true,
  },
  thresholds: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {},
  },
  status: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'REGISTERED', // REGISTERED | MAPPED | CALIBRATED | INSTALLED | COMMISSIONED
  },
  lastValue: {
    type: DataTypes.FLOAT,
    allowNull: true,
    defaultValue: null,
  },
  lastRawValue: {
    type: DataTypes.FLOAT,
    allowNull: true,
    defaultValue: null,
  },
  lastUnit: {
    type: DataTypes.STRING(32),
    allowNull: true,
    defaultValue: null,
  },
  lastRawUnit: {
    type: DataTypes.STRING(32),
    allowNull: true,
    defaultValue: null,
  },
  lastReadingAt: {
    type: DataTypes.DATE,
    allowNull: true,
    defaultValue: null,
  },
  alarmActive: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
  latestTelemetry: {
    type: DataTypes.JSONB,
    allowNull: true,
    defaultValue: null,
  },
}, {
  tableName: 'instruments',
  timestamps: true,
  indexes: [
    { fields: ['organizationId'] },
    { fields: ['siteId'] },
    { fields: ['associatedDeviceId'] },
  ],
});

