import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { sequelize } from '../config/sequelize.js';
import {
  Partner,
  Plan,
  Subscription,
  Organization,
  Project,
  Site,
  Structure,
  Device,
  User,
  TelemetryRecord,
  Alarm,
  Event,
  AlertRule,
  NotificationGroup,
  Incident,
  MaintenanceRecord,
  DigitalTwin,
  Instrument,
  DataloggerChannel,
  InstrumentCalibration,
  InstrumentInstallation,
  CommissioningChecklist,
  CustomReportConfig,
  CustomReportEntry,
} from '../models/index.js';

// All 24 PostgreSQL tables managed by the platform
export const EXPECTED_TABLES = [
  Partner.getTableName(),
  Plan.getTableName(),
  Subscription.getTableName(),
  Organization.getTableName(),
  Project.getTableName(),
  Site.getTableName(),
  Structure.getTableName(),
  Device.getTableName(),
  User.getTableName(),
  TelemetryRecord.getTableName(),
  Alarm.getTableName(),
  Event.getTableName(),
  AlertRule.getTableName(),
  NotificationGroup.getTableName(),
  Incident.getTableName(),
  MaintenanceRecord.getTableName(),
  DigitalTwin.getTableName(),
  Instrument.getTableName(),
  DataloggerChannel.getTableName(),
  InstrumentCalibration.getTableName(),
  InstrumentInstallation.getTableName(),
  CommissioningChecklist.getTableName(),
  CustomReportConfig.getTableName(),
  CustomReportEntry.getTableName(),
];

export async function seedDatabase() {
  console.log(`🔄 Checking database initial state across ${EXPECTED_TABLES.length} tables...`);

  try {
    // Ensure all 22 Sequelize models exist as PostgreSQL tables
    await sequelize.sync();

    // Column & index safety migrations (idempotent across all 22 tables)
    const addColumnQueries = [
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS "partnerId" INTEGER;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS "organizationId" INTEGER;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS "projectId" INTEGER;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS "siteId" VARCHAR(255);',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS "scopeType" VARCHAR(255) DEFAULT \'ALL\';',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS "allowedSiteIds" JSON DEFAULT \'[]\';',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS "allowedDeviceIds" JSON DEFAULT \'[]\';',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS "fullName" VARCHAR(255);',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS "status" VARCHAR(255) DEFAULT \'ACTIVE\';',

      'ALTER TABLE organizations ADD COLUMN IF NOT EXISTS "logoUrl" TEXT;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "sleep_count" INTEGER DEFAULT 10;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "wake_count" INTEGER DEFAULT 30;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "calibrate" BOOLEAN DEFAULT false;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "gaugeLength_mm" FLOAT DEFAULT 1000.0;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "refThetaX" FLOAT DEFAULT 0.0;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "refThetaY" FLOAT DEFAULT 0.0;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "refThetaZ" FLOAT DEFAULT 0.0;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "refTimestamp" TIMESTAMP WITH TIME ZONE;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "refOperator" VARCHAR(255) DEFAULT \'System\';',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "hasReferenceZero" BOOLEAN DEFAULT false;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "zTilt" FLOAT DEFAULT 0.0;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "yaw" FLOAT DEFAULT 0.0;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "zTilt" FLOAT DEFAULT 0.0;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "yaw" FLOAT DEFAULT 0.0;',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "projectId" VARCHAR(255);',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "projectName" VARCHAR(255);',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "siteId" VARCHAR(255);',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "siteName" VARCHAR(255);',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "assetId" VARCHAR(255);',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "assetName" VARCHAR(255);',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "deviceIds" JSON DEFAULT \'[]\';',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "emails" JSON DEFAULT \'[]\';',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "parameter" VARCHAR(255) DEFAULT \'tilt\';',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "condition" VARCHAR(255) DEFAULT \'GREATER_THAN\';',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "operator" VARCHAR(255) DEFAULT \'>\';',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "thresholdValue" FLOAT DEFAULT 2.0;',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "critical_threshold" FLOAT DEFAULT 2.0;',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "warning_threshold" FLOAT DEFAULT 1.0;',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "info_threshold" FLOAT DEFAULT 0.5;',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "severity" VARCHAR(255) DEFAULT \'CRITICAL\';',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "message" TEXT;',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "enabled" BOOLEAN DEFAULT true;',
      'ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS "organizationId" INTEGER;',

      // Schema v2 columns for telemetry_records
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "rawPayload" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "acceleration" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "gyroscope" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "vibration" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "zDisplacement" FLOAT DEFAULT 0.0;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "totalDisplacement" FLOAT DEFAULT 0.0;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "resultantTilt" FLOAT DEFAULT 0.0;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "schemaVersion" INTEGER DEFAULT 2;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "sampleUptimeMs" BIGINT;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "batteryVoltage" FLOAT;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "csq" INTEGER;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "rockfallDeltaPeak" FLOAT;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "touchVibrationPeak" FLOAT;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "vibrationRMS" FLOAT;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "motionClassification" VARCHAR(255);',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "alarmActive" BOOLEAN DEFAULT false;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "eventPending" BOOLEAN DEFAULT false;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "accelerationCurrent" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "accelerationReference" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "accelerationDelta" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "tilt" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "angleReference" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "angleCurrent" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "angleDelta" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "displacement" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "environment" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "power" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "network" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "calibration" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "rockfallAlarm" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "motionEvent" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "monitoringSettings" JSONB;',
      'ALTER TABLE telemetry_records ADD COLUMN IF NOT EXISTS "units" JSONB;',

      // Schema v2 columns for devices
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "zDisplacement" FLOAT DEFAULT 0.0;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "totalDisplacement" FLOAT DEFAULT 0.0;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "resultantTilt" FLOAT DEFAULT 0.0;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "schemaVersion" INTEGER DEFAULT 2;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "motionClassification" VARCHAR(255) DEFAULT \'STABLE\';',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "alarmActive" BOOLEAN DEFAULT false;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "rockfallDeltaPeak" FLOAT;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "vibrationPeak" FLOAT;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "monitoringSettings" JSONB;',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "category" VARCHAR(255) DEFAULT \'Standalone device\';',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "deviceModel" VARCHAR(255) DEFAULT \'InclinoX\';',
      'ALTER TABLE devices ADD COLUMN IF NOT EXISTS "networkIdentity" VARCHAR(255);',

      // Polygon boundary columns for structures
      'ALTER TABLE structures ADD COLUMN IF NOT EXISTS "polygon" JSONB DEFAULT \'[]\'::jsonb;',
      'ALTER TABLE structures ADD COLUMN IF NOT EXISTS "polygonColor" VARCHAR(32) DEFAULT \'#7c3aed\';',

      // Multi-sensor live telemetry columns for instruments
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "lastValue" FLOAT;',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "lastRawValue" FLOAT;',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "lastUnit" VARCHAR(32);',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "lastRawUnit" VARCHAR(32);',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "lastReadingAt" TIMESTAMP WITH TIME ZONE;',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "alarmActive" BOOLEAN DEFAULT false;',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "latestTelemetry" JSONB;',

      // Digital Twins table (digital_twins)
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "user_id" INTEGER;',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "organizationId" INTEGER;',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "projectId" INTEGER;',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "siteId" VARCHAR(255);',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "location" VARCHAR(255);',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "glbUrl" TEXT;',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "glbFileName" VARCHAR(255);',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "glbFileSize" INTEGER;',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "devices" JSONB NOT NULL DEFAULT \'[]\'::jsonb;',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "description" TEXT;',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "status" VARCHAR(255) DEFAULT \'ACTIVE\';',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW();',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW();',
      'ALTER TABLE digital_twins ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMPTZ;',

      // Instrumentation Module tables (instruments, datalogger_channels, instrument_calibrations, instrument_installations, commissioning_checklists)
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "organizationId" INTEGER;',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "projectId" INTEGER;',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "siteId" VARCHAR(64);',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "instrumentType" VARCHAR(80) NOT NULL DEFAULT \'Piezometer\';',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "serialNumber" VARCHAR(120);',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "manufacturer" VARCHAR(120);',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "associatedDeviceId" VARCHAR(64);',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION;',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION;',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "thresholds" JSONB NOT NULL DEFAULT \'{}\'::jsonb;',
      'ALTER TABLE instruments ADD COLUMN IF NOT EXISTS "status" VARCHAR(32) NOT NULL DEFAULT \'REGISTERED\';',
      'CREATE INDEX IF NOT EXISTS instruments_organization_id ON instruments ("organizationId");',
      'CREATE INDEX IF NOT EXISTS instruments_site_id ON instruments ("siteId");',
      'CREATE INDEX IF NOT EXISTS instruments_associated_device_id ON instruments ("associatedDeviceId");',

      'ALTER TABLE datalogger_channels ADD COLUMN IF NOT EXISTS "dataloggerDeviceId" VARCHAR(64) NOT NULL DEFAULT \'\';',
      'ALTER TABLE datalogger_channels ADD COLUMN IF NOT EXISTS "channelCode" VARCHAR(32) NOT NULL DEFAULT \'\';',
      'ALTER TABLE datalogger_channels ADD COLUMN IF NOT EXISTS "interfaceType" VARCHAR(64) DEFAULT NULL;',
      'ALTER TABLE datalogger_channels ALTER COLUMN "interfaceType" DROP NOT NULL;',
      'ALTER TABLE datalogger_channels ADD COLUMN IF NOT EXISTS "instrumentId" VARCHAR(64);',
      'CREATE UNIQUE INDEX IF NOT EXISTS datalogger_channels_datalogger_device_id_channel_code ON datalogger_channels ("dataloggerDeviceId", "channelCode");',

      'ALTER TABLE instrument_calibrations ADD COLUMN IF NOT EXISTS "instrumentId" VARCHAR(64);',
      'ALTER TABLE instrument_calibrations ADD COLUMN IF NOT EXISTS "rawUnit" VARCHAR(32) NOT NULL DEFAULT \'Hz\';',
      'ALTER TABLE instrument_calibrations ADD COLUMN IF NOT EXISTS "engineeringUnit" VARCHAR(32) NOT NULL DEFAULT \'kPa\';',
      'ALTER TABLE instrument_calibrations ADD COLUMN IF NOT EXISTS "method" VARCHAR(64) NOT NULL DEFAULT \'Manufacturer formula\';',
      'ALTER TABLE instrument_calibrations ADD COLUMN IF NOT EXISTS "zeroReading" VARCHAR(64) NOT NULL DEFAULT \'0.0\';',
      'ALTER TABLE instrument_calibrations ADD COLUMN IF NOT EXISTS "coefficients" TEXT DEFAULT \'\';',
      'ALTER TABLE instrument_calibrations ADD COLUMN IF NOT EXISTS "tempCorrection" VARCHAR(64) NOT NULL DEFAULT \'Disabled\';',
      'ALTER TABLE instrument_calibrations ADD COLUMN IF NOT EXISTS "calibrationDate" VARCHAR(32);',
      'ALTER TABLE instrument_calibrations ADD COLUMN IF NOT EXISTS "calibratedBy" VARCHAR(120);',

      'ALTER TABLE instrument_installations ADD COLUMN IF NOT EXISTS "instrumentId" VARCHAR(64);',
      'ALTER TABLE instrument_installations ADD COLUMN IF NOT EXISTS "siteZone" VARCHAR(120);',
      'ALTER TABLE instrument_installations ADD COLUMN IF NOT EXISTS "chainage" VARCHAR(64);',
      'ALTER TABLE instrument_installations ADD COLUMN IF NOT EXISTS "depthM" VARCHAR(32);',
      'ALTER TABLE instrument_installations ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION;',
      'ALTER TABLE instrument_installations ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION;',
      'ALTER TABLE instrument_installations ADD COLUMN IF NOT EXISTS "elevationM" VARCHAR(32);',
      'ALTER TABLE instrument_installations ADD COLUMN IF NOT EXISTS "installationDate" VARCHAR(32);',
      'ALTER TABLE instrument_installations ADD COLUMN IF NOT EXISTS "photoUrls" JSONB NOT NULL DEFAULT \'[]\'::jsonb;',

      'ALTER TABLE commissioning_checklists ADD COLUMN IF NOT EXISTS "instrumentId" VARCHAR(64);',
      'ALTER TABLE commissioning_checklists ADD COLUMN IF NOT EXISTS "checkKey" VARCHAR(64) NOT NULL DEFAULT \'\';',
      'ALTER TABLE commissioning_checklists ADD COLUMN IF NOT EXISTS "label" VARCHAR(160) NOT NULL DEFAULT \'\';',
      'ALTER TABLE commissioning_checklists ADD COLUMN IF NOT EXISTS "sampleResult" VARCHAR(255);',
      'ALTER TABLE commissioning_checklists ADD COLUMN IF NOT EXISTS "confirmed" BOOLEAN NOT NULL DEFAULT false;',
      'ALTER TABLE commissioning_checklists ADD COLUMN IF NOT EXISTS "confirmedBy" VARCHAR(120);',
      'ALTER TABLE commissioning_checklists ADD COLUMN IF NOT EXISTS "confirmedAt" TIMESTAMPTZ;',
      'CREATE UNIQUE INDEX IF NOT EXISTS commissioning_checklists_instrument_id_check_key ON commissioning_checklists ("instrumentId", "checkKey");',
    ];

    for (const q of addColumnQueries) {
      try {
        await sequelize.query(q);
      } catch (migErr) {
        // Ignored if column already exists
      }
    }

    // Clean up any legacy emails from database
    try {
      await sequelize.query(`UPDATE users SET email = 'superadmin@techavo.in' WHERE email = 'superadmin@tiltmeter.io';`);
    } catch (_) { }

    // Ensure root Super Administrator exists only if no users are registered
    const userCount = await User.count();
    if (userCount === 0) {
      const salt = await bcrypt.genSalt(10);
      const superadminHash = await bcrypt.hash('superadmin123', salt);

      await User.create({
        username: 'superadmin',
        passwordHash: superadminHash,
        email: 'superadmin@techavo.in',
        role: 'SUPER_ADMIN',
        fullName: 'Super Administrator',
        scopeType: 'ALL',
        status: 'ACTIVE',
      });
      console.log('🔑 Created initial Super Administrator account: superadmin / superadmin123');
    }

    const [tableRows] = await sequelize.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = current_schema() ORDER BY tablename;`
    );
    const presentTables = new Set((tableRows || []).map((r) => r.tablename));
    const missingTables = EXPECTED_TABLES.filter((t) => !presentTables.has(t));

    if (missingTables.length > 0) {
      console.warn(`⚠️ Missing PostgreSQL tables (${missingTables.length}): ${missingTables.join(', ')}`);
    } else {
      console.log(`✅ All ${EXPECTED_TABLES.length} PostgreSQL tables verified cleanly without dummy seed/simulator data.`);
    }
  } catch (err) {
    console.error('❌ Error during schema initialization:', err.message);
  }
}

// Allow running directly via `npm run seed`
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await sequelize.authenticate();
    await seedDatabase();
  } catch (err) {
    console.error('❌ Failed to run seed script:', err.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close().catch(() => { });
  }
}
