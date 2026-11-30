import pkg from 'sequelize';
const { DataTypes } = pkg;
import { sequelize } from '../config/sequelize.js';

export const CommissioningChecklist = sequelize.define('CommissioningChecklist', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  instrumentId: {
    type: DataTypes.STRING(64),
    allowNull: false,
  },
  checkKey: {
    type: DataTypes.STRING(64),
    allowNull: false, // connectivity | raw_reading | eng_reading | baseline | verified
  },
  label: {
    type: DataTypes.STRING(160),
    allowNull: false,
  },
  sampleResult: {
    type: DataTypes.STRING(255),
    allowNull: true,
  },
  confirmed: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
  confirmedBy: {
    type: DataTypes.STRING(120),
    allowNull: true,
  },
  confirmedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  tableName: 'commissioning_checklists',
  timestamps: true,
  indexes: [
    {
      unique: true,
      fields: ['instrumentId', 'checkKey'],
    },
  ],
});

