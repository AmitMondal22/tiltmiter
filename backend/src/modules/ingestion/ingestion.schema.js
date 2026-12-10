import Joi from 'joi';

export const telemetryIngestSchema = Joi.object({
  deviceId: Joi.string().optional().default('TM-001'),

  acceleration: Joi.object({
    ax: Joi.number().optional(),
    ay: Joi.number().optional(),
    az: Joi.number().optional(),
    accMag: Joi.number().optional(),
  }).optional(),

  gyroscope: Joi.object({
    gx: Joi.number().optional(),
    gy: Joi.number().optional(),
    gz: Joi.number().optional(),
    gyroMag: Joi.number().optional(),
  }).optional(),

  tilt: Joi.object({
    roll: Joi.number().optional(),
    pitch: Joi.number().optional(),
    yaw: Joi.number().optional().default(0.0),
    zTilt: Joi.number().optional().default(0.0),
    tilt: Joi.number().optional(),
    tiltStatus: Joi.string().optional().default('NORMAL'),
  }).optional(),
  yaw: Joi.number().optional().default(0.0),
  zTilt: Joi.number().optional().default(0.0),

  vibration: Joi.object({
    vibration: Joi.number().optional(),
    xVibrationRMS: Joi.number().optional(),
    yVibrationRMS: Joi.number().optional(),
    zVibrationRMS: Joi.number().optional(),
    vibrationRMS: Joi.number().optional(),
    vibrationPeak: Joi.number().optional(),
    vibrationStatus: Joi.string().optional().default('NORMAL'),
  }).optional(),

  displacement: Joi.object({
    xDisplacement_mm: Joi.number().optional(),
    yDisplacement_mm: Joi.number().optional(),
    zDisplacement_mm: Joi.number().optional(),
    totalDisplacement_mm: Joi.number().optional(),
  }).optional(),

  environment: Joi.object({
    temperature: Joi.number().optional(),
  }).optional(),

  calibration: Joi.object({
    calibrated: Joi.boolean().optional().default(true),
  }).optional(),

  sensors: Joi.array().items(Joi.object({
    instrumentId: Joi.string().optional(),
    sensorId: Joi.string().optional(),
    id: Joi.string().optional(),
    channelCode: Joi.string().optional(),
    channel: Joi.string().optional(),
    sensorType: Joi.string().optional(),
    instrumentType: Joi.string().optional(),
    interfaceType: Joi.string().optional(),
    rawValue: Joi.number().optional(),
    rawUnit: Joi.string().optional(),
    value: Joi.number().optional(),
    unit: Joi.string().optional(),
    temperature: Joi.number().optional(),
    status: Joi.string().optional(),
    alarmActive: Joi.boolean().optional(),
  }).unknown(true)).optional(),

  channels: Joi.alternatives().try(
    Joi.array().items(Joi.object().unknown(true)),
    Joi.object().unknown(true)
  ).optional(),

  timestamp: Joi.string().optional(),
}).unknown(true);
