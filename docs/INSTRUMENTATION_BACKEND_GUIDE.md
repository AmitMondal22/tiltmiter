# Instrumentation Module — Backend Implementation Guide

> **Scope:** Reference blueprint for implementing the PostgreSQL + Fastify backend behind the **Instrumentation** workflow (`Instrument Registration`, `Channel Mapping`, `Calibration & Units`, `Installation & Location`, `Testing & Commissioning`). Currently the frontend runs with browser-persisted preview state (`InstrumentationContext.jsx`).

---

## 1. Architecture Overview

The Instrumentation workflow decouples **physical geotechnical instruments** (`PZ-001`, `CM-001`, `TL-002`, `ARG-003`) from **hardware telemetry devices / dataloggers** (`GNX-001`, `GW-001`, standalone nodes).

```
Physical Instrument (instruments)
  ├── 1:1 -> Datalogger Channel (datalogger_channels)  [optional, for multi-channel loggers]
  ├── 1:1 -> Calibration Profile (instrument_calibrations)
  ├── 1:1 -> Installation & Geo Record (instrument_installations)
  └── 1:N -> Commissioning Checklist (commissioning_checklists)
```

---

## 2. PostgreSQL Schema & Migration (`002_instrumentation_module.sql`)

```sql
-- 1. Physical Instruments Registry
CREATE TABLE IF NOT EXISTS instruments (
  id VARCHAR(64) PRIMARY KEY,                    -- e.g. 'PZ-001'
  "organizationId" INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
  "projectId" INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  "siteId" VARCHAR(64) REFERENCES sites(id) ON DELETE SET NULL,
  "instrumentType" VARCHAR(80) NOT NULL,         -- e.g. 'Piezometer', 'Tiltmeter', 'Crackmeter'
  "serialNumber" VARCHAR(120) NULL,
  manufacturer VARCHAR(120) NULL,
  "associatedDeviceId" VARCHAR(64) REFERENCES devices(id) ON DELETE SET NULL,
  latitude DOUBLE PRECISION NULL,
  longitude DOUBLE PRECISION NULL,
  thresholds JSONB NOT NULL DEFAULT '{}'::jsonb, -- { warning, critical, unit }
  status VARCHAR(32) NOT NULL DEFAULT 'REGISTERED', -- REGISTERED | MAPPED | CALIBRATED | INSTALLED | COMMISSIONED
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_instruments_site ON instruments ("siteId");
CREATE INDEX IF NOT EXISTS idx_instruments_device ON instruments ("associatedDeviceId");

-- 2. Datalogger Channel Mapping
CREATE TABLE IF NOT EXISTS datalogger_channels (
  id SERIAL PRIMARY KEY,
  "dataloggerDeviceId" VARCHAR(64) NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  "channelCode" VARCHAR(32) NOT NULL,            -- e.g. 'CH 1' .. 'CH 8'
  "interfaceType" VARCHAR(64) NOT NULL,          -- e.g. 'Vibrating wire', '4-20 mA', 'RS485 / Modbus'
  "instrumentId" VARCHAR(64) NULL REFERENCES instruments(id) ON DELETE SET NULL,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("dataloggerDeviceId", "channelCode")
);

-- 3. Calibration & Engineering Unit Conversion Profiles
CREATE TABLE IF NOT EXISTS instrument_calibrations (
  id SERIAL PRIMARY KEY,
  "instrumentId" VARCHAR(64) NOT NULL UNIQUE REFERENCES instruments(id) ON DELETE CASCADE,
  "rawUnit" VARCHAR(32) NOT NULL DEFAULT 'Hz',
  "engineeringUnit" VARCHAR(32) NOT NULL DEFAULT 'kPa',
  method VARCHAR(64) NOT NULL DEFAULT 'Manufacturer formula',
  "zeroReading" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  coefficients JSONB NOT NULL DEFAULT '{}'::jsonb, -- { a, b, c, gaugeFactor, thermalCoeff }
  "tempCorrection" VARCHAR(64) NOT NULL DEFAULT 'Disabled',
  "calibrationDate" DATE NOT NULL DEFAULT CURRENT_DATE,
  "calibratedBy" VARCHAR(120) NULL,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Installation & Georeferenced Position
CREATE TABLE IF NOT EXISTS instrument_installations (
  id SERIAL PRIMARY KEY,
  "instrumentId" VARCHAR(64) NOT NULL UNIQUE REFERENCES instruments(id) ON DELETE CASCADE,
  "siteZone" VARCHAR(120) NULL,                  -- e.g. 'Section A'
  chainage VARCHAR(64) NULL,                     -- e.g. 'KM 12+450'
  "depthM" DOUBLE PRECISION NULL,
  latitude DOUBLE PRECISION NULL,
  longitude DOUBLE PRECISION NULL,
  "elevationM" DOUBLE PRECISION NULL,
  "installationDate" DATE NULL,
  "photoUrls" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Testing & Commissioning Verification Checklist
CREATE TABLE IF NOT EXISTS commissioning_checklists (
  id SERIAL PRIMARY KEY,
  "instrumentId" VARCHAR(64) NOT NULL REFERENCES instruments(id) ON DELETE CASCADE,
  "checkKey" VARCHAR(64) NOT NULL,               -- connectivity | raw_reading | eng_reading | baseline | verified
  label VARCHAR(160) NOT NULL,
  "sampleResult" VARCHAR(255) NULL,
  confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  "confirmedBy" VARCHAR(120) NULL,
  "confirmedAt" TIMESTAMPTZ NULL,
  UNIQUE ("instrumentId", "checkKey")
);
```

---

## 3. Fastify REST Endpoints (`backend/src/modules/instrumentation/instrumentation.routes.js`)

| Method | Endpoint | Purpose | Roles |
|---|---|---|---|
| `GET` | `/api/instruments` | List all instruments for tenant/site with calibration & installation metadata | All authenticated |
| `POST` | `/api/instruments` | Register a new physical instrument (`Instrument Registration`) | `OPERATOR`, `ADMIN`, `SUPER_ADMIN` |
| `PUT` | `/api/instruments/:id/thresholds` | Save warning/critical thresholds for an instrument | `OPERATOR`, `ADMIN`, `SUPER_ADMIN` |
| `GET` | `/api/dataloggers/:deviceId/channels` | List channels (`CH 1`..`CH N`) and compatible instruments | All authenticated |
| `PUT` | `/api/dataloggers/:deviceId/channels` | Bulk-assign compatible instruments to datalogger channels | `OPERATOR`, `ADMIN`, `SUPER_ADMIN` |
| `PUT` | `/api/instruments/:id/calibration` | Save raw/engineering units, method, zero reading, thermal correction | `OPERATOR`, `ADMIN`, `SUPER_ADMIN` |
| `PUT` | `/api/instruments/:id/installation` | Save zone, chainage, depth, coordinates, elevation | `OPERATOR`, `ADMIN`, `SUPER_ADMIN` |
| `PUT` | `/api/equipment/:deviceId/location` | Record/update coordinates for dataloggers, standalone devices, gateways | `OPERATOR`, `ADMIN`, `SUPER_ADMIN` |
| `GET` | `/api/instruments/:id/commissioning` | Fetch latest live packet connectivity + checklist state | All authenticated |
| `POST` | `/api/instruments/:id/commissioning` | Submit confirmed checks and promote instrument status to `COMMISSIONED` | `OPERATOR`, `ADMIN`, `SUPER_ADMIN` |

---

## 4. Joi Validation Schemas

```js
import Joi from 'joi';

export const createInstrumentSchema = Joi.object({
  id: Joi.string().trim().min(2).max(64).required(),
  instrumentType: Joi.string().trim().max(80).required(),
  serialNumber: Joi.string().trim().max(120).allow('', null),
  manufacturer: Joi.string().trim().max(120).allow('', null),
  associatedDeviceId: Joi.string().trim().max(64).allow('', null),
  siteId: Joi.string().trim().max(64).allow('', null),
  latitude: Joi.number().min(-90).max(90).allow(null),
  longitude: Joi.number().min(-180).max(180).allow(null),
});

export const channelMappingSchema = Joi.object({
  channels: Joi.array().items(
    Joi.object({
      channelCode: Joi.string().required(),
      instrumentId: Joi.string().allow(null, ''),
    })
  ).min(1).required(),
});

export const calibrationSchema = Joi.object({
  rawUnit: Joi.string().max(32).required(),
  engineeringUnit: Joi.string().max(32).required(),
  method: Joi.string().valid(
    'Manufacturer formula',
    'Linear scale + offset',
    'Polynomial (2nd order)',
    'Tare / Reference zero'
  ).required(),
  zeroReading: Joi.number().required(),
  coefficients: Joi.object().default({}),
  tempCorrection: Joi.string().valid('Disabled', 'Linear thermal drift', 'Polynomial thermal compensation').default('Disabled'),
  calibrationDate: Joi.date().iso().required(),
});
```

---

## 5. Engineering Conversion Pipeline (Ingestion Integration)

In `backend/src/modules/ingestion/ingestion.service.js`, when a datalogger packet arrives with channel readings (e.g. `{ deviceId: 'GNX-001', channels: { 'CH 1': { raw: 2450, temp: 18.4 } } }`):

1. Look up `datalogger_channels` joined with `instruments` and `instrument_calibrations`.
2. Compute engineering value based on `calibration.method`:
   - **Vibrating wire (`Manufacturer formula`)**:
     $$P = G \cdot (f_0^2 - f^2) \cdot 10^{-3} + K_T \cdot (T - T_0)$$
   - **Linear scale + offset**:
     $$V_{eng} = a \cdot (V_{raw} - V_0) + b$$
   - **Polynomial (2nd order)**:
     $$V_{eng} = a \cdot \Delta^2 + b \cdot \Delta + c, \quad \Delta = V_{raw} - V_0$$
3. Evaluate `instrument.thresholds` (`warning`, `critical`) via `alertEngineService` and broadcast via `websocket.service.js`.

---

## 6. Channel Compatibility Matrix

In production, `/api/dataloggers/:deviceId/channels` should filter selectable instruments by interface compatibility:
- **Vibrating wire**: `Piezometer`, `Crackmeter`, `Load cell`, `Extensometer`, `Settlement sensor`, `Strain gauge`, `Earth pressure cell`, `Joint meter`
- **RS485 / Modbus**: `Tiltmeter`, `In-place inclinometer`, `Water level sensor`, `Anemometer`, `Automatic weather station`, `Solar power unit`
- **4-20 mA**: `Piezometer`, `Water level sensor`, `Seepage / V-notch meter`
- **Pulse counter**: `Rain gauge`, `Anemometer`

---

## 7. Commissioning Promotion Rules

An instrument cannot transition to `status = 'COMMISSIONED'` until:
1. All 5 checklist items (`connectivity`, `raw_reading`, `eng_reading`, `baseline`, `verified`) are `confirmed = true`.
2. At least one telemetry packet has been ingested within the last 24 hours.
3. Both `instrument_calibrations` and `instrument_installations` rows exist for that `instrumentId`.
