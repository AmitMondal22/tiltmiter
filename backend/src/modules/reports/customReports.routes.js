import pkg from 'sequelize';
const { Op, fn, col } = pkg;
import {
  CustomReportConfig,
  CustomReportEntry,
  Project,
  Site,
} from '../../models/index.js';
import { authenticate, authorize } from '../../middleware/authMiddleware.js';
import { tenantScopeGuard } from '../../middleware/tenantScopeMiddleware.js';
import {
  collectCustomReportSnapshot,
  ensureCustomReportTables,
} from '../../services/customReportSchedulerService.js';

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function sanitizeTimeList(times) {
  const list = Array.isArray(times) ? times : [];
  const valid = list
    .map((t) => String(t ?? '').trim())
    .filter((t) => HHMM_REGEX.test(t));
  return [...new Set(valid)];
}

function sanitizeStringList(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map((v) => String(v ?? '').trim()).filter(Boolean))];
}

function buildTenantWhere(req, extra = {}) {
  const filter = req.tenantFilter || {};
  const where = { ...extra };
  if (filter.organizationId) where.organizationId = filter.organizationId;
  if (filter.projectId) where.projectId = filter.projectId;
  if (filter.siteId) {
    where.siteId = Array.isArray(filter.siteId)
      ? { [Op.in]: filter.siteId }
      : filter.siteId;
  }
  return where;
}

export async function customReportsRoutes(fastify) {
  await ensureCustomReportTables();

  const authGuards = [authenticate(fastify), tenantScopeGuard()];
  const editGuards = [
    authenticate(fastify),
    authorize(['SUPER_ADMIN', 'ORG_ADMIN', 'PROJECT_ADMIN', 'PROJECT_MANAGER', 'SITE_ADMIN']),
    tenantScopeGuard(),
  ];

  // 1. List all configured custom report tables with snapshot row counts
  fastify.get('/api/custom-reports', { preHandler: authGuards }, async (req, reply) => {
    try {
      const configs = await CustomReportConfig.findAll({
        where: buildTenantWhere(req),
        order: [['created_at', 'DESC']],
      });

      const configIds = configs.map((c) => c.id);
      const countMap = new Map();
      if (configIds.length > 0) {
        const counts = await CustomReportEntry.findAll({
          where: { configId: { [Op.in]: configIds } },
          attributes: ['configId', [fn('COUNT', col('id')), 'rowCount']],
          group: ['configId'],
          raw: true,
        });
        counts.forEach((row) => {
          countMap.set(Number(row.configId), Number(row.rowCount) || 0);
        });
      }

      const reports = configs.map((c) => ({
        ...c.toJSON(),
        rowCount: countMap.get(Number(c.id)) || 0,
      }));

      return { reports };
    } catch (err) {
      return reply.status(500).send({ error: err.message || 'Failed to fetch custom reports' });
    }
  });

  // 2. Get a single custom report configuration
  fastify.get('/api/custom-reports/:id', { preHandler: authGuards }, async (req, reply) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.status(400).send({ error: 'Invalid custom report id' });
      }
      const config = await CustomReportConfig.findOne({
        where: buildTenantWhere(req, { id }),
      });
      if (!config) {
        return reply.status(404).send({ error: 'Custom report not found' });
      }
      const rowCount = await CustomReportEntry.count({ where: { configId: config.id } });
      return { report: { ...config.toJSON(), rowCount } };
    } catch (err) {
      return reply.status(500).send({ error: err.message || 'Failed to load custom report' });
    }
  });

  // 3. Create a new dynamic custom report configuration (and optional initial snapshot)
  fastify.post('/api/custom-reports', { preHandler: editGuards }, async (req, reply) => {
    try {
      const body = req.body || {};
      const name = String(body.name || '').trim();
      if (!name) {
        return reply.status(400).send({ error: 'Report table name is required' });
      }

      const collectionTimes = sanitizeTimeList(body.collectionTimes);
      if (collectionTimes.length === 0) {
        return reply.status(400).send({ error: 'At least one valid daily collection time (HH:MM) is required' });
      }

      const deviceIds = sanitizeStringList(body.deviceIds);
      const sensorIds = sanitizeStringList(body.sensorIds);
      const selectedColumns = sanitizeStringList(body.selectedColumns);
      if (selectedColumns.length === 0) {
        return reply.status(400).send({ error: 'Select at least one data column for the report table' });
      }

      const projectId =
        body.projectId !== undefined && body.projectId !== null && body.projectId !== ''
          ? Number(body.projectId)
          : (req.user?.projectId ?? null);
      const siteId =
        body.siteId !== undefined && body.siteId !== null && body.siteId !== '' && body.siteId !== 'ALL'
          ? String(body.siteId)
          : null;

      const projectObj = projectId ? await Project.findByPk(projectId).catch(() => null) : null;
      const siteObj = siteId ? await Site.findByPk(siteId).catch(() => null) : null;

      const config = await CustomReportConfig.create({
        name,
        description: body.description ? String(body.description).trim() : null,
        organizationId: req.user?.organizationId ?? projectObj?.organizationId ?? siteObj?.organizationId ?? null,
        projectId,
        projectName: body.projectName || projectObj?.name || null,
        siteId,
        siteName: body.siteName || siteObj?.name || null,
        structureId: body.structureId ? String(body.structureId) : null,
        locationField: body.locationField
          ? String(body.locationField).trim()
          : (siteObj?.location || siteObj?.address || siteObj?.name || null),
        deviceIds,
        sensorIds,
        selectedColumns,
        collectionTimes,
        timezone: body.timezone || 'Asia/Kolkata',
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
        createdByUserId: req.user?.id ?? null,
      });

      let initialInserted = 0;
      if (body.captureInitialSnapshot) {
        const snap = await collectCustomReportSnapshot(config, {
          source: 'MANUAL',
          nowDate: new Date(),
        });
        initialInserted = snap.insertedCount || 0;
      }

      return reply.status(201).send({
        report: { ...config.toJSON(), rowCount: initialInserted },
        initialInserted,
      });
    } catch (err) {
      return reply.status(500).send({ error: err.message || 'Failed to create custom report' });
    }
  });

  // 4. Update or toggle a custom report configuration
  const updateHandler = async (req, reply) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.status(400).send({ error: 'Invalid custom report id' });
      }
      const config = await CustomReportConfig.findOne({
        where: buildTenantWhere(req, { id }),
      });
      if (!config) {
        return reply.status(404).send({ error: 'Custom report not found' });
      }

      const body = req.body || {};
      const patch = {};
      if (body.name !== undefined) {
        const trimmed = String(body.name || '').trim();
        if (!trimmed) return reply.status(400).send({ error: 'Report table name cannot be empty' });
        patch.name = trimmed;
      }
      if (body.description !== undefined) patch.description = body.description ? String(body.description).trim() : null;
      if (body.projectId !== undefined) {
        patch.projectId = body.projectId !== null && body.projectId !== '' ? Number(body.projectId) : null;
        const proj = patch.projectId ? await Project.findByPk(patch.projectId).catch(() => null) : null;
        patch.projectName = body.projectName || proj?.name || null;
      }
      if (body.siteId !== undefined) {
        patch.siteId = body.siteId && body.siteId !== 'ALL' ? String(body.siteId) : null;
        const site = patch.siteId ? await Site.findByPk(patch.siteId).catch(() => null) : null;
        patch.siteName = body.siteName || site?.name || null;
      }
      if (body.structureId !== undefined) patch.structureId = body.structureId ? String(body.structureId) : null;
      if (body.locationField !== undefined) patch.locationField = body.locationField ? String(body.locationField).trim() : null;
      if (body.deviceIds !== undefined) patch.deviceIds = sanitizeStringList(body.deviceIds);
      if (body.sensorIds !== undefined) patch.sensorIds = sanitizeStringList(body.sensorIds);
      if (body.selectedColumns !== undefined) {
        const cols = sanitizeStringList(body.selectedColumns);
        if (cols.length === 0) return reply.status(400).send({ error: 'At least one column is required' });
        patch.selectedColumns = cols;
      }
      if (body.collectionTimes !== undefined) {
        const times = sanitizeTimeList(body.collectionTimes);
        if (times.length === 0) return reply.status(400).send({ error: 'At least one valid collection time (HH:MM) is required' });
        patch.collectionTimes = times;
      }
      if (body.isActive !== undefined) patch.isActive = Boolean(body.isActive);

      await config.update(patch);
      const rowCount = await CustomReportEntry.count({ where: { configId: config.id } });
      return { report: { ...config.toJSON(), rowCount } };
    } catch (err) {
      return reply.status(500).send({ error: err.message || 'Failed to update custom report' });
    }
  };

  fastify.put('/api/custom-reports/:id', { preHandler: editGuards }, updateHandler);
  fastify.patch('/api/custom-reports/:id', { preHandler: editGuards }, updateHandler);

  // 5. Delete custom report config + cascaded snapshot entries
  fastify.delete('/api/custom-reports/:id', { preHandler: editGuards }, async (req, reply) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.status(400).send({ error: 'Invalid custom report id' });
      }
      const config = await CustomReportConfig.findOne({
        where: buildTenantWhere(req, { id }),
      });
      if (!config) {
        return reply.status(404).send({ error: 'Custom report not found' });
      }
      await CustomReportEntry.destroy({ where: { configId: config.id } });
      await config.destroy();
      return { success: true, id };
    } catch (err) {
      return reply.status(500).send({ error: err.message || 'Failed to delete custom report' });
    }
  });

  // 6. Query collected snapshot rows for a specific custom report table
  fastify.get('/api/custom-reports/:id/rows', { preHandler: authGuards }, async (req, reply) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.status(400).send({ error: 'Invalid custom report id' });
      }
      const config = await CustomReportConfig.findOne({
        where: buildTenantWhere(req, { id }),
      });
      if (!config) {
        return reply.status(404).send({ error: 'Custom report not found' });
      }

      const { fromDate, toDate, deviceId, sensorId, page = '1', limit = '50', all = 'false' } = req.query || {};
      const where = { configId: config.id };

      if (fromDate || toDate) {
        where.collectedAt = {};
        if (fromDate) {
          const start = String(fromDate).length === 10
            ? new Date(`${fromDate}T00:00:00+05:30`)
            : new Date(fromDate);
          if (!Number.isNaN(start.getTime())) where.collectedAt[Op.gte] = start;
        }
        if (toDate) {
          const stop = String(toDate).length === 10
            ? new Date(`${toDate}T23:59:59.999+05:30`)
            : new Date(toDate);
          if (!Number.isNaN(stop.getTime())) where.collectedAt[Op.lte] = stop;
        }
      }

      if (deviceId && deviceId !== 'ALL') where.deviceId = String(deviceId);
      if (sensorId && sensorId !== 'ALL') where.sensorId = String(sensorId);

      const exportAll = String(all) === 'true';
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = exportAll ? 5000 : Math.min(500, Math.max(1, parseInt(limit, 10) || 50));
      const offset = exportAll ? 0 : (pageNum - 1) * limitNum;

      const { count, rows } = await CustomReportEntry.findAndCountAll({
        where,
        order: [['collectedAt', 'DESC'], ['id', 'DESC']],
        limit: limitNum,
        offset,
      });

      return {
        report: config.toJSON(),
        rows,
        total: count,
        page: pageNum,
        totalPages: exportAll ? 1 : Math.max(1, Math.ceil(count / limitNum)),
      };
    } catch (err) {
      return reply.status(500).send({ error: err.message || 'Failed to fetch custom report rows' });
    }
  });

  // 7. Manually trigger a snapshot collection immediately into PostgreSQL
  fastify.post('/api/custom-reports/:id/collect', { preHandler: editGuards }, async (req, reply) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.status(400).send({ error: 'Invalid custom report id' });
      }
      const config = await CustomReportConfig.findOne({
        where: buildTenantWhere(req, { id }),
      });
      if (!config) {
        return reply.status(404).send({ error: 'Custom report not found' });
      }

      const result = await collectCustomReportSnapshot(config, {
        source: 'MANUAL',
        nowDate: new Date(),
      });
      const rowCount = await CustomReportEntry.count({ where: { configId: config.id } });

      return {
        success: true,
        insertedCount: result.insertedCount,
        rowCount,
        report: { ...config.toJSON(), rowCount },
      };
    } catch (err) {
      return reply.status(500).send({ error: err.message || 'Failed to capture report snapshot' });
    }
  });
}
