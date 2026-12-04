import { authenticate } from '../../middleware/authMiddleware.js';
import { tenantScopeGuard } from '../../middleware/tenantScopeMiddleware.js';
import { validate } from '../../middleware/validate.js';
import {
  createDigitalTwinSchema,
  updateDigitalTwinSchema,
  updateDigitalTwinDevicesSchema,
} from './digitalTwins.schema.js';
import {
  ensureDigitalTwinTable,
  MAX_GLB_BYTES,
} from './digitalTwins.service.js';
import {
  listDigitalTwinsHandler,
  getDigitalTwinHandler,
  createDigitalTwinHandler,
  updateDigitalTwinHandler,
  updateDigitalTwinDevicesHandler,
  uploadDigitalTwinGlbHandler,
  deleteDigitalTwinHandler,
} from './digitalTwins.controller.js';

export async function digitalTwinsRoutes(fastify) {
  // Ensure PostgreSQL digital_twins table (including user_id, created_at, updated_at, deleted_at) is synced
  await ensureDigitalTwinTable();

  // Encapsulated binary GLB parser (preserves raw glTF 2.0 binary bytes)
  fastify.addContentTypeParser('model/gltf-binary', { parseAs: 'buffer' }, (req, body, done) => {
    done(null, body);
  });

  fastify.get(
    '/api/digital-twins',
    { preHandler: [authenticate(fastify), tenantScopeGuard()] },
    listDigitalTwinsHandler
  );

  fastify.get(
    '/api/digital-twins/:id',
    { preHandler: [authenticate(fastify), tenantScopeGuard()] },
    getDigitalTwinHandler
  );

  fastify.post(
    '/api/digital-twins',
    { preHandler: [authenticate(fastify), tenantScopeGuard(), validate(createDigitalTwinSchema)] },
    createDigitalTwinHandler
  );

  fastify.put(
    '/api/digital-twins/:id',
    { preHandler: [authenticate(fastify), tenantScopeGuard(), validate(updateDigitalTwinSchema)] },
    updateDigitalTwinHandler
  );

  fastify.patch(
    '/api/digital-twins/:id/devices',
    { preHandler: [authenticate(fastify), tenantScopeGuard(), validate(updateDigitalTwinDevicesSchema)] },
    updateDigitalTwinDevicesHandler
  );

  fastify.post(
    '/api/digital-twins/:id/glb',
    {
      bodyLimit: MAX_GLB_BYTES + 1024 * 1024,
      preHandler: [authenticate(fastify), tenantScopeGuard()],
    },
    uploadDigitalTwinGlbHandler
  );

  fastify.delete(
    '/api/digital-twins/:id',
    { preHandler: [authenticate(fastify), tenantScopeGuard()] },
    deleteDigitalTwinHandler
  );
}
