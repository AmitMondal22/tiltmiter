import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DigitalTwin, Organization, Project, Site } from '../../models/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const digitalTwinsDir = path.join(__dirname, '..', '..', '..', 'uploads', 'digital_twins');
const fallbackJsonPath = path.join(digitalTwinsDir, '_twins_fallback.json');
export const MAX_GLB_BYTES = 100 * 1024 * 1024; // 100 MB

export class HttpError extends Error {
  constructor(statusCode, error, message) {
    super(message);
    this.statusCode = statusCode;
    this.error = error;
  }
}

export async function ensureDigitalTwinTable() {
  try {
    await DigitalTwin.sync({ alter: true });
    return true;
  } catch (err) {
    console.warn('[DigitalTwin Table Sync Notice]', err.message);
    return false;
  }
}

function toFiniteOrNull(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = typeof val === 'number' ? val : parseFloat(val);
  return Number.isFinite(n) ? Number(n.toFixed(4)) : null;
}

function toScaleOrDefault(val) {
  if (val === null || val === undefined || val === '') return 1;
  const n = typeof val === 'number' ? val : parseFloat(val);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Number(Math.min(4, Math.max(0.25, n)).toFixed(2));
}

export function normalizeDevicesJsonb(devices) {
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
      scale: typeof item === 'object' ? toScaleOrDefault(item.scale) : 1,
    });
  }
  return normalized;
}

function readFallbackTwins() {
  try {
    if (!fs.existsSync(fallbackJsonPath)) return [];
    const raw = fs.readFileSync(fallbackJsonPath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(t => !t.deleted_at) : [];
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

export function assertTenantWritePermission(user, existingTwin = null) {
  const role = user?.role;
  if (role !== 'SUPER_ADMIN' && role !== 'ORG_ADMIN') {
    throw new HttpError(403, 'Forbidden', 'Only Administrators can manage Digital Twins.');
  }
  if (existingTwin && role === 'ORG_ADMIN' && Number(existingTwin.organizationId) !== Number(user.organizationId)) {
    throw new HttpError(403, 'Forbidden', 'Cannot modify Digital Twins belonging to other organizations.');
  }
}

const OPTIONAL_INCLUDES = [
  { model: Organization, required: false },
  { model: Project, required: false },
  { model: Site, required: false },
];

async function findAllWithOptionalIncludes(where) {
  try {
    return await DigitalTwin.findAll({
      where,
      include: OPTIONAL_INCLUDES,
      order: [['created_at', 'DESC']],
    });
  } catch {
    // Works seamlessly in partial local DB mode where only digital_twins exists
    return await DigitalTwin.findAll({
      where,
      order: [['created_at', 'DESC']],
    });
  }
}

async function findByPkWithOptionalIncludes(id) {
  try {
    return await DigitalTwin.findByPk(id, { include: OPTIONAL_INCLUDES });
  } catch {
    return await DigitalTwin.findByPk(id);
  }
}

export async function listDigitalTwins(user) {
  const where = {};
  if (user?.role !== 'SUPER_ADMIN') {
    if (user?.organizationId) {
      where.organizationId = user.organizationId;
    } else {
      return [];
    }
  }

  try {
    const rows = await findAllWithOptionalIncludes(where);
    return rows || [];
  } catch {
    const all = readFallbackTwins();
    return user?.role === 'SUPER_ADMIN'
      ? all
      : all.filter(t => Number(t.organizationId) === Number(user?.organizationId));
  }
}

export async function getDigitalTwinById(id, user) {
  let twin;
  let dbWorked = false;
  try {
    twin = await findByPkWithOptionalIncludes(id);
    dbWorked = true;
  } catch {
    twin = readFallbackTwins().find(t => String(t.id) === String(id));
  }

  if (!twin) {
    throw new HttpError(404, 'Not Found', 'Digital Twin not found');
  }
  if (user?.role !== 'SUPER_ADMIN' && Number(twin.organizationId) !== Number(user?.organizationId)) {
    throw new HttpError(403, 'Forbidden', 'Access denied');
  }
  return dbWorked ? twin : twin;
}

export async function createDigitalTwinRecord(body, user) {
  assertTenantWritePermission(user);

  const {
    name,
    organizationId,
    projectId,
    siteId,
    location,
    devices,
    description,
    status,
  } = body || {};

  const targetOrgId =
    user?.role === 'ORG_ADMIN'
      ? user.organizationId
      : (organizationId ? Number(organizationId) : user?.organizationId || null);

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
    user_id: user?.id ? Number(user.id) : null,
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
    const loaded = await findByPkWithOptionalIncludes(created.id).catch(() => null);
    return loaded || created;
  } catch (dbErr) {
    console.warn('[DigitalTwin DB Create Fallback]', dbErr.message);
    const list = readFallbackTwins();
    const nextId = list.reduce((m, t) => Math.max(m, Number(t.id) || 0), 0) + 1;
    const nowIso = new Date().toISOString();
    const fallbackRecord = {
      id: nextId,
      ...recordData,
      glbUrl: null,
      glbFileName: null,
      glbFileSize: null,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    };
    writeFallbackTwins([fallbackRecord, ...list]);
    return fallbackRecord;
  }
}

function buildUpdateData(body, existing, user) {
  const updateData = {};
  if (body.name !== undefined) updateData.name = String(body.name || '').trim() || existing.name;
  if (body.organizationId !== undefined && user?.role === 'SUPER_ADMIN') {
    updateData.organizationId = body.organizationId ? Number(body.organizationId) : null;
  }
  if (body.projectId !== undefined) updateData.projectId = body.projectId ? Number(body.projectId) : null;
  if (body.siteId !== undefined) updateData.siteId = body.siteId ? String(body.siteId).trim() : null;
  if (body.location !== undefined) updateData.location = body.location ? String(body.location).trim() : null;
  if (body.description !== undefined) updateData.description = body.description;
  if (body.status !== undefined) updateData.status = body.status;
  if (body.devices !== undefined) updateData.devices = normalizeDevicesJsonb(body.devices);
  return updateData;
}

export async function updateDigitalTwinRecord(id, body, user) {
  let twin;
  let useDb = false;
  try {
    twin = await DigitalTwin.findByPk(id);
    useDb = true;
  } catch {
    useDb = false;
  }

  if (useDb) {
    if (!twin) throw new HttpError(404, 'Not Found', 'Digital Twin not found');
    assertTenantWritePermission(user, twin);
    await twin.update(buildUpdateData(body || {}, twin, user));
    const loaded = await findByPkWithOptionalIncludes(twin.id).catch(() => null);
    return loaded || twin;
  }

  const list = readFallbackTwins();
  const idx = list.findIndex(t => String(t.id) === String(id));
  if (idx === -1) throw new HttpError(404, 'Not Found', 'Digital Twin not found');
  assertTenantWritePermission(user, list[idx]);

  list[idx] = {
    ...list[idx],
    ...buildUpdateData(body || {}, list[idx], user),
    updated_at: new Date().toISOString(),
  };
  writeFallbackTwins(list);
  return list[idx];
}

export async function updateDigitalTwinDevicesRecord(id, rawDevices, user) {
  const devices = normalizeDevicesJsonb(rawDevices);
  let twin;
  let useDb = false;
  try {
    twin = await DigitalTwin.findByPk(id);
    useDb = true;
  } catch {
    useDb = false;
  }

  if (useDb) {
    if (!twin) throw new HttpError(404, 'Not Found', 'Digital Twin not found');
    assertTenantWritePermission(user, twin);
    await twin.update({ devices });
    const loaded = await findByPkWithOptionalIncludes(twin.id).catch(() => null);
    return loaded || twin;
  }

  const list = readFallbackTwins();
  const idx = list.findIndex(t => String(t.id) === String(id));
  if (idx === -1) throw new HttpError(404, 'Not Found', 'Digital Twin not found');
  assertTenantWritePermission(user, list[idx]);

  list[idx] = { ...list[idx], devices, updated_at: new Date().toISOString() };
  writeFallbackTwins(list);
  return list[idx];
}

function writeGlbForRecord(twinId, existingGlbUrl, fileBuf, rawNameHeader) {
  if (!fs.existsSync(digitalTwinsDir)) {
    fs.mkdirSync(digitalTwinsDir, { recursive: true });
  }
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
}

export async function uploadDigitalTwinGlbFile(id, fileBuf, rawNameHeader, user) {
  if (!Buffer.isBuffer(fileBuf) || fileBuf.length === 0) {
    throw new HttpError(400, 'Bad Request', 'Empty GLB upload body. Send binary GLB with Content-Type: model/gltf-binary.');
  }
  if (fileBuf.length > MAX_GLB_BYTES) {
    throw new HttpError(400, 'Payload Too Large', 'GLB file size exceeds 100 MB limit.');
  }
  const magic = fileBuf.subarray(0, 4).toString('ascii');
  if (magic !== 'glTF') {
    throw new HttpError(400, 'Invalid File', 'Uploaded file is not a valid binary .glb (glTF 2.0) model.');
  }

  let twin;
  let useDb = false;
  try {
    twin = await DigitalTwin.findByPk(id);
    useDb = true;
  } catch {
    useDb = false;
  }

  if (useDb) {
    if (!twin) throw new HttpError(404, 'Not Found', 'Digital Twin not found');
    assertTenantWritePermission(user, twin);
    const fileMeta = writeGlbForRecord(twin.id, twin.glbUrl, fileBuf, rawNameHeader);
    await twin.update(fileMeta);
    const loaded = await findByPkWithOptionalIncludes(twin.id).catch(() => null);
    return loaded || twin;
  }

  const list = readFallbackTwins();
  const idx = list.findIndex(t => String(t.id) === String(id));
  if (idx === -1) throw new HttpError(404, 'Not Found', 'Digital Twin not found');
  assertTenantWritePermission(user, list[idx]);

  const fileMeta = writeGlbForRecord(list[idx].id, list[idx].glbUrl, fileBuf, rawNameHeader);
  list[idx] = { ...list[idx], ...fileMeta, updated_at: new Date().toISOString() };
  writeFallbackTwins(list);
  return list[idx];
}

export async function deleteDigitalTwinRecord(id, user) {
  let twin;
  let useDb = false;
  try {
    twin = await DigitalTwin.findByPk(id);
    useDb = true;
  } catch {
    useDb = false;
  }

  if (useDb) {
    if (!twin) throw new HttpError(404, 'Not Found', 'Digital Twin not found');
    assertTenantWritePermission(user, twin);
    deleteOldGlbFile(twin.glbUrl);
    await twin.destroy(); // Sets deleted_at via Sequelize paranoid mode
    return;
  }

  const list = readFallbackTwins();
  const idx = list.findIndex(t => String(t.id) === String(id));
  if (idx === -1) throw new HttpError(404, 'Not Found', 'Digital Twin not found');
  assertTenantWritePermission(user, list[idx]);

  deleteOldGlbFile(list[idx].glbUrl);
  list[idx] = { ...list[idx], deleted_at: new Date().toISOString() };
  writeFallbackTwins(list);
}
