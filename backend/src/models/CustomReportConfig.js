import pkg from 'sequelize';
const { DataTypes } = pkg;
import { sequelize } from '../config/sequelize.js';

export const CustomReportConfig = sequelize.define('CustomReportConfig', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING(160),
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  organizationId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  projectId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  projectName: {
    type: DataTypes.STRING(160),
    allowNull: true,
  },
  siteId: {
    type: DataTypes.STRING(64),
    allowNull: true,
  },
  siteName: {
    type: DataTypes.STRING(160),
    allowNull: true,
  },
  structureId: {
    type: DataTypes.STRING(64),
    allowNull: true,
  },
  locationField: {
    type: DataTypes.STRING(255),
    allowNull: true,
  },
  deviceIds: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [], // Array of selected Device IDs
  },
  sensorIds: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [], // Array of selected Instrument / Sensor IDs
  },
  selectedColumns: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: ['xTilt', 'yTilt', 'resultantTilt', 'totalDisplacement', 'sensorValue', 'temperature', 'status'],
  },
  collectionTimes: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: ['09:00'], // Array of IST HH:mm daily collection slots
  },
  timezone: {
    type: DataTypes.STRING(64),
    allowNull: false,
    defaultValue: 'Asia/Kolkata',
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
  lastCollectedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  lastCollectedSlot: {
    type: DataTypes.STRING(32),
    allowNull: true, // e.g. '2026-12-11_09:00'
  },
  createdByUserId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
}, {
  tableName: 'custom_report_configs',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
});
