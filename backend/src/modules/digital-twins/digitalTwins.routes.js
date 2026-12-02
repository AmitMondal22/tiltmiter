import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DigitalTwin, Organization, Project, Site } from '../../models/index.js';
import { authenticate } from '../../middleware/authMiddleware.js';
import { tenantScopeGuard } from '../../middleware/tenantScopeMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const digitalTwinsDir = path.join(__dirname, '..', '..', '..', 'uploads', 'digital_twins');
const fallbackJsonPath = path.join(digitalTwinsDir, '_twins_fallback.json');
const MAX_GLB_BYTES = 100 * 1024 * 1024; // 100 MB

function toFiniteOrNull(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = typeof val === 'number' ? val : parseFloat(val);
  return Number.isFinite(n) ? Number(n.toFixed(4)) : null;
}

function normalizeDevicesJsonb(devices) {
  if (!Array.isArray(devices)) return [];
  const seen = new Set();
  const normalized = [];
  for (const item of devices) {
    if (!item) continue;
    const rawId = typeof item === 'string' ? item : (item.deviceId ?? item.id);
    if (!rawId) continue;
    const deviceId = String(rawId).trim();
    if (!deviceId || seen.has(deviceId)) continue;
    seen.add(deviceId);
    normalized.push({
      deviceId,
      name: (typeof item === 'object' && item.name ? String(item.name) : deviceId).trim(),
      siteId: typeof item === 'object' && item.siteId ? String(item.siteId) : null,
      meshName: typeof item === 'object' && item.meshName ? String(item.meshName) : null,
      x: typeof item === 'object' ? toFiniteOrNull(item.x) : null,
      y: typeof item === 'object' ? toFiniteOrNull(item.y) : null,
      z: typeof item === 'object' ? toFiniteOrNull(item.z) : null,
    });
  }
  return normalized;
}

function readFallbackTwins() {
  try {
    if (!fs.existsSync(fallbackJsonPath)) return [];
    const raw = fs.readFileSync(fallbackJsonPath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallbackTwins(list) {
  if (!fs.existsSync(digitalTwinsDir)) {
    fs.mkdirSync(digitalTwinsDir, { recursive: true });
  }
  fs.writeFileSync(fallbackJsonPath, JSON.stringify(list, null, 2));
}

function deleteOldGlbFile(oldGlbUrl) {
  if (!oldGlbUrl || typeof oldGlbUrl !== 'string') return;
  try {
    const normalized = oldGlbUrl.replace(/\\/g, '/');
    if (normalized.includes('/uploads/digital_twins/') || normalized.includes('uploads/digital_twins/')) {
      let fileName = normalized.split(/uploads\/digital_twins\//i).pop();
      if (fileName) {
        fileName = path.basename(fileName.split('?')[0].split('#')[0]);
        const filePath = path.join(digitalTwinsDir, fileName);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
    }
  } catch (err) {
    console.warn('[Delete Digital Twin GLB File]', err.message);
  }
}

function checkTenantWritePermission(req, reply, existingTwin = null) {
  const role = req.user?.role;
  if (role !== 'SUPER_ADMIN' && role !== 'ORG_ADMIN') {
    reply.status(403).send({
      statusCode: 403,
      error: 'Forbidden',
      message: 'Only Administrators can manage Digital Twins.',
    });
    return false;
  }
  if (existingTwin && role === 'ORG_ADMIN' && Number(existingTwin.organizationId) !== Number(req.user.organizationId)) {
    reply.status(403).send({
      statusCode: 403,
      error: 'Forbidden',
      message: 'Cannot modify Digital Twins belonging to other organizations.',
    });
    return false;
  }
  return true;
}

export async function digitalTwinsRoutes(fastify) {
  // Ensure PostgreSQL table exists cleanly without locking
  DigitalTwin.sync().catch(() => {});

  // Encapsulated binary GLB parser (avoids corrupting GLB binary bytes into UTF-8)
  fastify.addContentTypeParser('model/gltf-binary', { parseAs: 'buffer' }, (req, body, done) => {
    done(null, body);
  });

  // List all Digital Twins (scoped by organization for non-SUPER_ADMIN)
  fastify.get('/api/digital-twins', { preHandler: [authenticate(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const where = {};
      if (req.user.role !== 'SUPER_ADMIN') {
        if (req.user.organizationId) {
          where.organizationId = req.user.organizationId;
        } else {
          return reply.send({ statusCode: 200, digitalTwins: [] });
        }
      }

      const digitalTwins = await DigitalTwin.findAll({
        where,
        include: [Organization, Project, Site],
        order: [['createdAt', 'DESC']],
      });
      return reply.send({ statusCode: 200, digitalTwins: digitalTwins || [] });
    } catch {
      const all = readFallbackTwins();
      const filtered = req.user.role === 'SUPER_ADMIN'
        ? all
        : all.filter(t => Number(t.organizationId) === Number(req.user.organizationId));
      return reply.send({ statusCode: 200, digitalTwins: filtered });
    }
  });

  // Fetch single Digital Twin by ID
  fastify.get('/api/digital-twins/:id', { preHandler: [authenticate(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const twin = await DigitalTwin.findByPk(req.params.id, {
        include: [Organization, Project, Site],
      });
      if (!twin) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Digital Twin not found' });
      }
      if (req.user.role !== 'SUPER_ADMIN' && Number(twin.organizationId) !== Number(req.user.organizationId)) {
        return reply.status(403).send({ statusCode: 403, error: 'Forbidden', message: 'Access denied' });
      }
      return reply.send({ statusCode: 200, digitalTwin: twin });
    } catch {
      const twin = readFallbackTwins().find(t => String(t.id) === String(req.params.id));
      if (!twin) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Digital Twin not found' });
      return reply.send({ statusCode: 200, digitalTwin: twin });
    }
  });

  // Create Digital Twin record
  fastify.post('/api/digital-twins', { preHandler: [authenticate(fastify), tenantScopeGuard()] }, async (req, reply) => {
    if (!checkTenantWritePermission(req, reply)) return;

    const {
      name,
      organizationId,
      projectId,
      siteId,
      location,
      devices,
      description,
      status,
    } = req.body || {};

    const targetOrgId =
      req.user.role === 'ORG_ADMIN'
        ? req.user.organizationId
        : (organizationId ? Number(organizationId) : req.user.organizationId || null);

    const targetProjectId = projectId ? Number(projectId) : null;
    const targetSiteId = siteId ? String(siteId).trim() : null;

    let resolvedLocation = location ? String(location).trim() : '';
    let resolvedName = name ? String(name).trim() : '';

    if (targetSiteId && !resolvedLocation) {
      const site = await Site.findByPk(targetSiteId).catch(() => null);
      if (site) {
        resolvedLocation = site.location || site.address || site.name || targetSiteId;
        if (!resolvedName) resolvedName = `${site.name} Digital Twin`;
      }
    }
    if (!resolvedName) {
      resolvedName = `Digital Twin ${Date.now().toString().slice(-4)}`;
    }

    const recordData = {
      name: resolvedName,
      organizationId: targetOrgId,
      projectId: targetProjectId,
      siteId: targetSiteId,
      location: resolvedLocation || null,
      devices: normalizeDevicesJsonb(devices),
      description: description || '',
      status: status || 'ACTIVE',
    };

    try {
      const created = await DigitalTwin.create(recordData);
      const loaded = await DigitalTwin.findByPk(created.id, {
        include: [Organization, Project, Site],
      });
      return reply.status(201).send({ statusCode: 201, digitalTwin: loaded || created });
    } catch {
      const list = readFallbackTwins();
      const nextId = list.reduce((m, t) => Math.max(m, Number(t.id) || 0), 0) + 1;
      const fallbackRecord = {
        id: nextId,
        ...recordData,
        glbUrl: null,
        glbFileName: null,
        glbFileSize: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      writeFallbackTwins([fallbackRecord, ...list]);
      return reply.status(201).send({ statusCode: 201, digitalTwin: fallbackRecord });
    }
  });

  // Update Digital Twin metadata and/or mapped devices JSONB
  fastify.put('/api/digital-twins/:id', { preHandler: [authenticate(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const body = req.body || {};
    const buildUpdateData = (existing) => {
      const updateData = {};
      if (body.name !== undefined) updateData.name = String(body.name).trim() || existing.name;
      if (body.organizationId !== undefined && req.user.role === 'SUPER_ADMIN') {
        updateData.organizationId = body.organizationId ? Number(body.organizationId) : null;
      }
      if (body.projectId !== undefined) updateData.projectId = body.projectId ? Number(body.projectId) : null;
      if (body.siteId !== undefined) updateData.siteId = body.siteId ? String(body.siteId).trim() : null;
      if (body.location !== undefined) updateData.location = body.location ? String(body.location).trim() : null;
      if (body.description !== undefined) updateData.description = body.description;
      if (body.status !== undefined) updateData.status = body.status;
      if (body.devices !== undefined) updateData.devices = normalizeDevicesJsonb(body.devices);
      return updateData;
    };

    try {
      const twin = await DigitalTwin.findByPk(req.params.id);
      if (!twin) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Digital Twin not found' });
      }
      if (!checkTenantWritePermission(req, reply, twin)) return;

      await twin.update(buildUpdateData(twin));
      const loaded = await DigitalTwin.findByPk(twin.id, {
        include: [Organization, Project, Site],
      });
      return reply.send({ statusCode: 200, digitalTwin: loaded || twin });
    } catch {
      const list = readFallbackTwins();
      const idx = list.findIndex(t => String(t.id) === String(req.params.id));
      if (idx === -1) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Digital Twin not found' });
      if (!checkTenantWritePermission(req, reply, list[idx])) return;

      list[idx] = { ...list[idx], ...buildUpdateData(list[idx]), updatedAt: new Date().toISOString() };
      writeFallbackTwins(list);
      return reply.send({ statusCode: 200, digitalTwin: list[idx] });
    }
  });

  // Dedicated JSONB devices position update (used when pinning sensors on the 3D GLB mesh)
  fastify.patch('/api/digital-twins/:id/devices', { preHandler: [authenticate(fastify), tenantScopeGuard()] }, async (req, reply) => {
    const devices = normalizeDevicesJsonb(req.body?.devices);
    try {
      const twin = await DigitalTwin.findByPk(req.params.id);
      if (!twin) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Digital Twin not found' });
      }
      if (!checkTenantWritePermission(req, reply, twin)) return;

      await twin.update({ devices });
      const loaded = await DigitalTwin.findByPk(twin.id, {
        include: [Organization, Project, Site],
      });
      return reply.send({ statusCode: 200, digitalTwin: loaded || twin });
    } catch {
      const list = readFallbackTwins();
      const idx = list.findIndex(t => String(t.id) === String(req.params.id));
      if (idx === -1) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Digital Twin not found' });
      if (!checkTenantWritePermission(req, reply, list[idx])) return;

      list[idx] = { ...list[idx], devices, updatedAt: new Date().toISOString() };
      writeFallbackTwins(list);
      return reply.send({ statusCode: 200, digitalTwin: list[idx] });
    }
  });

  // Upload .glb file (stored on server under uploads/digital_twins, max 100 MB)
  fastify.post(
    '/api/digital-twins/:id/glb',
    {
      bodyLimit: MAX_GLB_BYTES + 1024 * 1024,
      preHandler: [authenticate(fastify), tenantScopeGuard()],
    },
    async (req, reply) => {
      const fileBuf = req.body;
      if (!Buffer.isBuffer(fileBuf) || fileBuf.length === 0) {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Bad Request',
          message: 'Empty GLB upload body. Send binary GLB with Content-Type: model/gltf-binary.',
        });
      }
      if (fileBuf.length > MAX_GLB_BYTES) {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Payload Too Large',
          message: 'GLB file size exceeds 100 MB limit.',
        });
      }

      const magic = fileBuf.subarray(0, 4).toString('ascii');
      if (magic !== 'glTF') {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Invalid File',
          message: 'Uploaded file is not a valid binary .glb (glTF 2.0) model.',
        });
      }

      const writeGlbForRecord = (twinId, existingGlbUrl) => {
        if (!fs.existsSync(digitalTwinsDir)) {
          fs.mkdirSync(digitalTwinsDir, { recursive: true });
        }
        const rawNameHeader = req.headers['x-file-name'];
        let originalName = 'model.glb';
        if (typeof rawNameHeader === 'string' && rawNameHeader.trim()) {
          try {
            originalName = path.basename(decodeURIComponent(rawNameHeader.trim()));
          } catch {
            originalName = path.basename(rawNameHeader.trim());
          }
        }
        if (!originalName.toLowerCase().endsWith('.glb')) {
          originalName = `${originalName}.glb`;
        }
        const safeBase = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storedFilename = `twin_${twinId}_${Date.now()}_${safeBase}`;
        const filePath = path.join(digitalTwinsDir, storedFilename);
        fs.writeFileSync(filePath, fileBuf);
        deleteOldGlbFile(existingGlbUrl);
        return {
          glbUrl: `/uploads/digital_twins/${storedFilename}`,
          glbFileName: originalName,
          glbFileSize: fileBuf.length,
        };
      };

      try {
        const twin = await DigitalTwin.findByPk(req.params.id);
        if (!twin) {
          return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Digital Twin not found' });
        }
        if (!checkTenantWritePermission(req, reply, twin)) return;

        const fileMeta = writeGlbForRecord(twin.id, twin.glbUrl);
        await twin.update(fileMeta);
        const loaded = await DigitalTwin.findByPk(twin.id, {
          include: [Organization, Project, Site],
        });
        return reply.send({ statusCode: 200, message: 'GLB file uploaded successfully', digitalTwin: loaded || twin });
      } catch {
        const list = readFallbackTwins();
        const idx = list.findIndex(t => String(t.id) === String(req.params.id));
        if (idx === -1) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Digital Twin not found' });
        if (!checkTenantWritePermission(req, reply, list[idx])) return;

        const fileMeta = writeGlbForRecord(list[idx].id, list[idx].glbUrl);
        list[idx] = { ...list[idx], ...fileMeta, updatedAt: new Date().toISOString() };
        writeFallbackTwins(list);
        return reply.send({ statusCode: 200, message: 'GLB file uploaded successfully', digitalTwin: list[idx] });
      }
    }
  );

  // Delete Digital Twin and stored GLB file
  fastify.delete('/api/digital-twins/:id', { preHandler: [authenticate(fastify), tenantScopeGuard()] }, async (req, reply) => {
    try {
      const twin = await DigitalTwin.findByPk(req.params.id);
      if (!twin) {
        return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Digital Twin not found' });
      }
      if (!checkTenantWritePermission(req, reply, twin)) return;

      deleteOldGlbFile(twin.glbUrl);
      await twin.destroy();
      return reply.send({ statusCode: 200, message: 'Digital Twin deleted successfully' });
    } catch {
      const list = readFallbackTwins();
      const idx = list.findIndex(t => String(t.id) === String(req.params.id));
      if (idx === -1) return reply.status(404).send({ statusCode: 404, error: 'Not Found', message: 'Digital Twin not found' });
      if (!checkTenantWritePermission(req, reply, list[idx])) return;

      deleteOldGlbFile(list[idx].glbUrl);
      list.splice(idx, 1);
      writeFallbackTwins(list);
      return reply.send({ statusCode: 200, message: 'Digital Twin deleted successfully' });
    }
  });
}
