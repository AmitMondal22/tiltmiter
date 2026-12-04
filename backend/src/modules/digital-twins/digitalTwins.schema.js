import Joi from 'joi';

const deviceItemSchema = Joi.alternatives().try(
  Joi.string(),
  Joi.object({
    deviceId: Joi.alternatives().try(Joi.string(), Joi.number()).optional(),
    id: Joi.alternatives().try(Joi.string(), Joi.number()).optional(),
    name: Joi.string().allow('', null).optional(),
    siteId: Joi.alternatives().try(Joi.string(), Joi.number()).allow('', null).optional(),
    meshName: Joi.string().allow('', null).optional(),
    x: Joi.number().allow(null).optional(),
    y: Joi.number().allow(null).optional(),
    z: Joi.number().allow(null).optional(),
    scale: Joi.number().min(0.25).max(4).allow(null).optional(),
  }).unknown(true)
);

export const createDigitalTwinSchema = Joi.object({
  name: Joi.string().trim().allow('', null).optional(),
  organizationId: Joi.alternatives().try(Joi.number(), Joi.string()).allow('', null).optional(),
  projectId: Joi.alternatives().try(Joi.number(), Joi.string()).allow('', null).optional(),
  siteId: Joi.alternatives().try(Joi.string(), Joi.number()).allow('', null).optional(),
  location: Joi.string().allow('', null).optional(),
  devices: Joi.array().items(deviceItemSchema).default([]),
  description: Joi.string().allow('', null).optional(),
  status: Joi.string().trim().default('ACTIVE'),
});

export const updateDigitalTwinSchema = Joi.object({
  name: Joi.string().trim().allow('', null).optional(),
  organizationId: Joi.alternatives().try(Joi.number(), Joi.string()).allow('', null).optional(),
  projectId: Joi.alternatives().try(Joi.number(), Joi.string()).allow('', null).optional(),
  siteId: Joi.alternatives().try(Joi.string(), Joi.number()).allow('', null).optional(),
  location: Joi.string().allow('', null).optional(),
  devices: Joi.array().items(deviceItemSchema).optional(),
  description: Joi.string().allow('', null).optional(),
  status: Joi.string().trim().optional(),
});

export const updateDigitalTwinDevicesSchema = Joi.object({
  devices: Joi.array().items(deviceItemSchema).required(),
});
