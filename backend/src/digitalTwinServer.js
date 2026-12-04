import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyJwt from '@fastify/jwt';
import fastifyStatic from '@fastify/static';
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { sequelize } from './config/sequelize.js';
import { DigitalTwin } from './models/DigitalTwin.js';
import { digitalTwinsRoutes } from './modules/digital-twins/digitalTwins.routes.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(__dirname, '..', 'uploads');
const digitalTwinsDir = path.join(uploadsDir, 'digital_twins');

if (!fs.existsSync(digitalTwinsDir)) {
  fs.mkdirSync(digitalTwinsDir, { recursive: true });
}

const PORT = parseInt(process.env.PORT || '5001', 10);
const HOST = process.env.HOST || '0.0.0.0';

async function startDigitalTwinServer() {
  let dbConnected = false;
  try {
    await sequelize.authenticate();
    await DigitalTwin.sync({ alter: true });
    dbConnected = true;
    console.log('✅ PostgreSQL connected & digital_twins table synced (ready for pgAdmin 4).');
  } catch (err) {
    console.warn('⚠️ PostgreSQL connection failed (fallback JSON store active):', err.message);
  }

  const fastify = Fastify({
    logger: true,
    bodyLimit: 15 * 1024 * 1024,
  });

  fastify.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    if (!body || typeof body !== 'string' || body.trim() === '') {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(body));
    } catch (err) {
      err.statusCode = 400;
      done(err, undefined);
    }
  });

  await fastify.register(cors, {
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'X-File-Name'],
  });

  await fastify.register(fastifyStatic, {
    root: uploadsDir,
    prefix: '/uploads/',
    decorateReply: false,
    setHeaders: (res) => {
      const setHdr = res.setHeader ? res.setHeader.bind(res) : () => {};
      setHdr('Access-Control-Allow-Origin', '*');
      setHdr('Cross-Origin-Resource-Policy', 'cross-origin');
      setHdr('Cache-Control', 'no-cache, public, max-age=0');
    },
  });

  await fastify.register(fastifyJwt, {
    secret: process.env.JWT_SECRET || 'super_secret_jwt_key_tiltmeter_360_prod_2026',
  });

  await fastify.register(digitalTwinsRoutes);

  fastify.get('/health', async () => ({
    status: 'OK',
    service: 'Digital Twin Partial API Server',
    databaseConnected: dbConnected,
    table: 'digital_twins',
  }));

  await fastify.listen({ port: PORT, host: HOST });
  console.log(`🧊 Digital Twin Partial Backend listening at http://${HOST}:${PORT}`);
}

startDigitalTwinServer().catch((err) => {
  console.error('❌ Failed to start Digital Twin Partial Backend:', err);
  process.exit(1);
});
