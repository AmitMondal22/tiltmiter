import pkg from 'sequelize';
const { DataTypes } = pkg;
import { sequelize } from '../config/sequelize.js';

export const InstrumentInstallation = sequelize.define('InstrumentInstallation', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  instrumentId: {
    type: DataTypes.STRING(64),
    allowNull: false,
    unique: true,
  },
  siteZone: {
    type: DataTypes.STRING(120),
    allowNull: true,
  },
  chainage: {
    type: DataTypes.STRING(64),
    allowNull: true,
  },
  depthM: {
    type: DataTypes.STRING(32),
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
  elevationM: {
    type: DataTypes.STRING(32),
    allowNull: true,
  },
  installationDate: {
    type: DataTypes.STRING(32),
    allowNull: true,
  },
  photoUrls: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
  },
}, {
  tableName: 'instrument_installations',
  timestamps: true,
});

