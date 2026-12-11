import pkg from 'sequelize';
const { DataTypes } = pkg;
import { sequelize } from '../config/sequelize.js';

export const CustomReportEntry = sequelize.define('CustomReportEntry', {
  id: {
    type: DataTypes.BIGINT,
    autoIncrement: true,
    primaryKey: true,
  },
  configId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  collectedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
  slotKey: {
    type: DataTypes.STRING(32),
    allowNull: true, // e.g. '2026-12-11_09:00' or 'manual_<ts>'
  },
  source: {
    type: DataTypes.STRING(24),
    allowNull: false,
    defaultValue: 'SCHEDULED', // 'SCHEDULED' | 'MANUAL'
  },
  projectId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  siteId: {
    type: DataTypes.STRING(64),
    allowNull: true,
  },
  locationField: {
    type: DataTypes.STRING(255),
    allowNull: true,
  },
  deviceId: {
    type: DataTypes.STRING(64),
    allowNull: true,
  },
  deviceName: {
    type: DataTypes.STRING(160),
    allowNull: true,
  },
  sensorId: {
    type: DataTypes.STRING(64),
    allowNull: true,
  },
  sensorType: {
    type: DataTypes.STRING(80),
    allowNull: true,
  },
  status: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'NORMAL',
  },
  readings: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}, // Dynamic snapshot payload matching selectedColumns
  },
}, {
  tableName: 'custom_report_entries',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false,
  indexes: [
    { fields: ['configId', 'collectedAt'] },
    { fields: ['configId', 'slotKey'] },
  ],
});
