import pkg from 'sequelize';
const { DataTypes } = pkg;
import { sequelize } from '../config/sequelize.js';

export const InstrumentCalibration = sequelize.define('InstrumentCalibration', {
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
  rawUnit: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'Hz',
  },
  engineeringUnit: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'kPa',
  },
  method: {
    type: DataTypes.STRING(64),
    allowNull: false,
    defaultValue: 'Manufacturer formula',
  },
  zeroReading: {
    type: DataTypes.STRING(64),
    allowNull: false,
    defaultValue: '0.0',
  },
  coefficients: {
    type: DataTypes.TEXT,
    allowNull: true,
    defaultValue: '',
  },
  tempCorrection: {
    type: DataTypes.STRING(64),
    allowNull: false,
    defaultValue: 'Disabled',
  },
  calibrationDate: {
    type: DataTypes.STRING(32),
    allowNull: true,
  },
  calibratedBy: {
    type: DataTypes.STRING(120),
    allowNull: true,
  },
}, {
  tableName: 'instrument_calibrations',
  timestamps: true,
});

