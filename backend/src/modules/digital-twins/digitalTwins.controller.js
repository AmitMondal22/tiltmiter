import {
  listDigitalTwins,
  getDigitalTwinById,
  createDigitalTwinRecord,
  updateDigitalTwinRecord,
  updateDigitalTwinDevicesRecord,
  uploadDigitalTwinGlbFile,
  deleteDigitalTwinRecord,
} from './digitalTwins.service.js';

function handleError(reply, err) {
  const status = err?.statusCode || 500;
  return reply.status(status).send({
    statusCode: status,
    error: err?.error || 'Internal Server Error',
    message: err?.message || 'An unexpected error occurred',
  });
}

export async function listDigitalTwinsHandler(req, reply) {
  try {
    const digitalTwins = await listDigitalTwins(req.user);
    return reply.send({ statusCode: 200, digitalTwins });
  } catch (err) {
    return handleError(reply, err);
  }
}

export async function getDigitalTwinHandler(req, reply) {
  try {
    const digitalTwin = await getDigitalTwinById(req.params.id, req.user);
    return reply.send({ statusCode: 200, digitalTwin });
  } catch (err) {
    return handleError(reply, err);
  }
}

export async function createDigitalTwinHandler(req, reply) {
  try {
    const digitalTwin = await createDigitalTwinRecord(req.body, req.user);
    return reply.status(201).send({ statusCode: 201, digitalTwin });
  } catch (err) {
    return handleError(reply, err);
  }
}

export async function updateDigitalTwinHandler(req, reply) {
  try {
    const digitalTwin = await updateDigitalTwinRecord(req.params.id, req.body, req.user);
    return reply.send({ statusCode: 200, digitalTwin });
  } catch (err) {
    return handleError(reply, err);
  }
}

export async function updateDigitalTwinDevicesHandler(req, reply) {
  try {
    const digitalTwin = await updateDigitalTwinDevicesRecord(req.params.id, req.body?.devices, req.user);
    return reply.send({ statusCode: 200, digitalTwin });
  } catch (err) {
    return handleError(reply, err);
  }
}

export async function uploadDigitalTwinGlbHandler(req, reply) {
  try {
    const digitalTwin = await uploadDigitalTwinGlbFile(
      req.params.id,
      req.body,
      req.headers['x-file-name'],
      req.user
    );
    return reply.send({ statusCode: 200, message: 'GLB file uploaded successfully', digitalTwin });
  } catch (err) {
    return handleError(reply, err);
  }
}

export async function deleteDigitalTwinHandler(req, reply) {
  try {
    await deleteDigitalTwinRecord(req.params.id, req.user);
    return reply.send({ statusCode: 200, message: 'Digital Twin deleted successfully' });
  } catch (err) {
    return handleError(reply, err);
  }
}
