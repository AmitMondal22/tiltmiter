import pkg from 'sequelize';
const { DataTypes } = pkg;
import { sequelize } from '../config/sequelize.js';

export const DigitalTwin = sequelize.define('DigitalTwin', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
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
  location: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  glbUrl: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  glbFileName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  glbFileSize: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  devices: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [], // Array of { deviceId, name, siteId, meshName, x, y, z }
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  status: {
    type: DataTypes.STRING,
    defaultValue: 'ACTIVE',
  },
}, {
  tableName: 'digital_twins',
  timestamps: true,
  paranoid: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  deletedAt: 'deleted_at',
});
