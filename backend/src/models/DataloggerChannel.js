import pkg from 'sequelize';
const { DataTypes } = pkg;
import { sequelize } from '../config/sequelize.js';

export const DataloggerChannel = sequelize.define('DataloggerChannel', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  dataloggerDeviceId: {
    type: DataTypes.STRING(64),
    allowNull: false,
  },
  channelCode: {
    type: DataTypes.STRING(32),
    allowNull: false, // e.g. 'CH 1' .. 'CH 8'
  },
  interfaceType: {
    type: DataTypes.STRING(64),
    allowNull: false,
    defaultValue: 'Vibrating wire',
  },
  instrumentId: {
    type: DataTypes.STRING(64),
    allowNull: true,
  },
}, {
  tableName: 'datalogger_channels',
  timestamps: true,
  indexes: [
    {
      unique: true,
      fields: ['dataloggerDeviceId', 'channelCode'],
    },
  ],
});

