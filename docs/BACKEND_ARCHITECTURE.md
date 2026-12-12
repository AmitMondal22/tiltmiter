# Backend Architecture & Time-Series Evolution Guide

**Service:** Tiltmeter 360 (`tiltmeter-backend`)  
**Runtime Stack:** Node.js (ESM) · Fastify `^4.26.2` · PostgreSQL (`pg ^8.11.3`) · Sequelize `^6.37.1` · `@fastify/websocket ^10.0.1` · `@fastify/jwt ^8.0.1` · Joi `^17.12.2` · Nodemailer `^10.2.1`

---

## 1. High-Level System Architecture

The backend (`backend/src/server.js`) supports **single-process Standalone mode** and **Node.js Cluster mode** (Primary process + up to 4 Worker processes capped by OS CPU cores or `WORKERS_COUNT`).

```mermaid
flowchart TB
    Hardware["Field Datalogger / Tiltmeter<br/>(schemaVersion 2 JSON + sensors[])"]
    Primary["Cluster Primary Process<br/>server.js"]
    Workers["Fastify Worker Pool (1..4 Workers)<br/>REST APIs + WebSocket Endpoints"]
    ThreadPool["worker_threads Pool<br/>threadPool.js -> mathWorker.js"]
    MemCache["In-Process Fast Caches<br/>inMemoryTelemetryStore (500/dev)<br/>devicesResponseCache (3s TTL)"]
    Sim["Watchdog Simulator (Primary Only)<br/>telemetrySimulatorService.js"]
    Sched["Custom Report Scheduler (Primary Only)<br/>customReportSchedulerService.js"]
    PG[("PostgreSQL (24 Tables)<br/>Config + Telemetry + Reports")]
    Mail["SMTP Alert Mailer<br/>emailService.js"]

    Hardware -->|"HTTP POST /api/telemetry/ingest"| Workers
    Workers -->|"Validates & Saves"| MemCache
    Workers -->|"Sequelize ORM / SQL"| PG
    Workers -->|"IPC Broadcast (TELEMETRY / ALARM)"| Primary
    Primary -->|"Sync IPC to Sibling Workers"| Workers
    Workers -->|"Heavy Displacement Math"| ThreadPool
    Sim -->|"16-min Silence Repeat"| Workers
    Sched -->|"30s IST Tick -> Snapshots"| PG
    Workers -->|"CRITICAL / Breached Rules"| Mail
```

### Key Process Responsibilities
- **Cluster Primary (`backend/src/server.js`)**:
  - Verifies PostgreSQL connectivity (`testDbConnection()`, `initSequelize()`) and runs idempotent table/column sync (`seedDatabase()`).
  - Spawns Fastify workers and auto-respawns any worker that exits unexpectedly.
  - Acts as the **Cluster IPC hub** forwarding `CLUSTER_BROADCAST_TELEMETRY` and `CLUSTER_BROADCAST_ALARM` across all sibling workers.
  - Hosts **singleton background jobs** (`startTelemetrySimulator()` and `startCustomReportScheduler()`) so multiple workers never duplicate watchdogs or scheduled report rows.
- **Fastify Worker Processes (`server.js`)**:
  - Registers content parsers (`application/json`, `text/plain`, `text/json`, `application/octet-stream`, 15 MB body limit), `@fastify/cors`, `@fastify/static` (`/uploads/`), `@fastify/jwt`, `@fastify/websocket`, and all 18 domain route modules.
  - Exposes `GET /health` with cluster worker ID, PID, active thread count, and hardware core count.
- **Dedicated Digital Twin Server (`backend/src/digitalTwinServer.js`)**:
  - Lightweight standalone service (`npm run dev:twin` / `npm run start:twin`) syncing `digital_twins` and serving `digitalTwinsRoutes` + static GLB uploads.
- **CPU Worker Thread Pool (`backend/src/services/threadPool.js` + `mathWorker.js`)**:
  - Offloads heavy displacement trigonometry (`COMPUTE_DISPLACEMENT`) to OS `worker_threads` (falling back synchronously if threads are unavailable).

---

## 2. Backend Module & Directory Map

```text
backend/src/
├── server.js                          # Cluster master/worker entry, middleware, Fastify registration
├── digitalTwinServer.js               # Standalone partial server for Digital Twin CRUD & GLB assets
├── config/
│   ├── db.js                          # testDbConnection() health check via Sequelize
│   └── sequelize.js                   # PostgreSQL connection pool (max 10, 15s statement timeout)
├── db/
│   └── seed.js                        # 24 EXPECTED_TABLES + idempotent schema migrations & seed users
├── middleware/
│   ├── authMiddleware.js              # authenticate(), authenticateOptional(), authorize()
│   ├── tenantScopeMiddleware.js       # tenantScopeGuard() -> org / project / allowedSiteIds isolation
│   └── validate.js                    # Request payload validation helpers
├── models/                            # 24 Sequelize models + associations in models/index.js
├── modules/
│   ├── ingestion/                     # High-throughput device packet ingestion + response settings
│   ├── telemetry/                     # Historical & latest device time-series query APIs
│   ├── devices/                       # Device CRUD, calibration zeroing, 3s response cache + DISTINCT ON
│   ├── instrumentation/               # Instruments, 8-ch datalogger mapping, calibration, commissioning
│   ├── digital-twins/                 # 3D GLB twin registry & device/sensor coordinate persistence
│   ├── reports/                       # Standard analytics/ticket reports + dynamic customReports CRUD
│   ├── alarms/ & incidents/           # Alert rules, alarms, field maintenance tickets
│   ├── organizations/ projects/ sites/ structures/ users/ subscriptions/ notifications/ auth/ maintenance/
├── services/
│   ├── telemetryStore.js              # DB persistence + multi-sensor routing + 500-pt ring buffer
│   ├── customReportSchedulerService.js# 30s IST daily collector into custom_report_entries
│   ├── telemetrySimulatorService.js   # 16-minute silence watchdog repeating last known sample
│   ├── alertEngineService.js          # Rule + tilt engine evaluation & incident auto-creation
│   ├── tiltAlertEngine.js             # Adaptive tilt history & rate-of-change spike detection
│   ├── healthScoreService.js          # Device/site stability health computation
│   ├── emailService.js                # Nodemailer SMTP dispatch
│   ├── incidentService.js             # Auto-alert ticket creation & auto-resolution
│   └── threadPool.js & mathWorker.js  # OS worker threads for math offload
└── websocket/
    └── websocket.service.js           # Live WebSocket server + cluster IPC fan-out + 25s heartbeat
```

---

## 3. PostgreSQL Data Model (Current 24 Tables)

All models are registered in `backend/src/models/index.js` and listed in `EXPECTED_TABLES` in `backend/src/db/seed.js`:

| Domain | Tables | Purpose |
| --- | --- | --- |
| **Multi-Tenancy & Auth** | `partners`, `plans`, `subscriptions`, `organizations`, `users` | Partner/Org hierarchy, billing plans, role/scope permissions |
| **Geotechnical Assets** | `projects`, `sites`, `structures` | Project -> Site -> Structure spatial hierarchy |
| **Hardware & Sensors** | `devices`, `instruments`, `datalogger_channels`, `instrument_calibrations`, `instrument_installations`, `commissioning_checklists` | Tiltmeters/dataloggers, connected sensors (`INST-CRACK-01`, `PZ-001`, etc.), 8-channel mapping, calibration & commissioning |
| **Telemetry & 3D Twin** | `telemetry_records`, `digital_twins` | Time-series device telemetry + JSONB raw payloads; GLB models & 3D pinned positions |
| **Safety & Operations** | `alert_rules`, `notification_groups`, `alarms`, `events`, `incidents`, `maintenance_records` | Threshold rules, active alarms, tickets & maintenance logs |
| **Custom Scheduled Reports** | `custom_report_configs`, `custom_report_entries` | User-defined scheduled tables & captured daily IST snapshot rows |

### Current `telemetry_records` Table (`backend/src/models/TelemetryRecord.js`)
- **Primary Key:** `id` (`BIGINT` auto-increment)
- **Indexes:**
  - `UNIQUE (deviceId, timestamp)` (prevents duplicate packet timestamps per device)
  - `(timestamp)`
  - `(deviceId)`
- **Flat Scalar Columns:** `deviceId`, `schemaVersion` (default `2`), `sampleUptimeMs`, `timestamp`, `xTilt`, `yTilt`, `zTilt`, `yaw`, `resultantTilt`, `xDisplacement`, `yDisplacement`, `zDisplacement`, `totalDisplacement`, `temperature`, `batteryVoltage`, `csq`, `rockfallDeltaPeak`, `touchVibrationPeak`, `vibrationRMS`, `motionClassification`, `alarmActive`, `eventPending`.
- **JSONB Columns:** `acceleration`, `accelerationCurrent`, `accelerationReference`, `accelerationDelta`, `gyroscope`, `tilt`, `angleReference`, `angleCurrent`, `angleDelta`, `vibration`, `displacement`, `environment`, `power`, `network`, `calibration`, `rockfallAlarm`, `motionEvent`, `monitoringSettings`, `units`, and complete unaltered `rawPayload`.

---

## 4. Schema v2 Multi-Sensor Packet Ingestion Flow (Current Behavior)

Every incoming packet (like your `schemaVersion: 2` multi-sensor payload for `ABCDEF0004` with `INST-CRACK-01`, `INST02`, and `PZ-001`) follows this exact pipeline:

```mermaid
sequenceDiagram
    participant Dev as Device ABCDEF0004
    participant API as ingestion.controller.js
    participant Store as telemetryStore.js
    participant PG as PostgreSQL
    participant WS as websocket.service.js

    Dev->>API: POST /api/telemetry/ingest (JSON Schema v2 + sensors[])
    API->>API: Unwrap payload & resolve deviceId
    API->>Store: processAndSaveTelemetry() -> saveTelemetryPoint()
    Store->>PG: 1. Upsert Device row (latest xTilt, yTilt, temp, bat, csq)
    Store->>PG: 2. Insert/Upsert TelemetryRecord (scalars + rawPayload JSONB)
    loop For each item in rawPayload.sensors[]
        Store->>PG: 3. Resolve Instrument (or DataloggerChannel) & UPDATE latest snapshot
    end
    Store->>Store: Push to inMemoryTelemetryStore (500-item ring buffer)
    Store->>API: Invalidate 3s /api/devices cache
    API->>WS: broadcastTelemetry(telemetryData) -> Cluster IPC -> Browser WS
    API-->>Dev: 200 OK { settings: { sleep_count, wake_count, calibrate, thresholds } }
```

### Detailed Mapping of Your `schemaVersion: 2` Packet Today
1. **Top-Level Device Metrics** -> Stored in both **`devices`** (latest state) and **`telemetry_records`** (historical row + full `rawPayload`):
   - `deviceId: "ABCDEF0004"`, `schemaVersion: 2`, `sampleUptimeMs: 1245000`, `timestamp: "2026-12-09T10:50:00.000Z"`
   - `tilt.{roll, pitch, yaw, tilt, tiltStatus}` -> `xTilt`, `yTilt`, `zTilt`/`yaw`, `resultantTilt`, `status`
   - `displacement.{xDisplacement_mm, yDisplacement_mm, zDisplacement_mm, totalDisplacement_mm}` -> `xDisplacement`, `yDisplacement`, `zDisplacement`, `totalDisplacement`
   - `environment.temperature` -> `temperature` (`24.5`)
   - `power.batteryVoltage` -> `batteryVoltage` (`12.62`) / `battery` (`"12.62 V"`)
   - `network.csq` -> `csq` (`24`) / `signalStrength` (`"24 CSQ"`)
   - `alarmActive`, `motionClassification` (`"STABLE"`)
2. **Nested `sensors[]` Array (`INST-CRACK-01`, `INST02`, `PZ-001`)**:
   - `extractNestedSensorPackets(cleanRawPayload)` extracts every entry in `sensors[]`, `sensorPackets[]`, or `channels`.
   - Matches each sensor by `instrumentId` (fallback: `DataloggerChannel` lookup on `(dataloggerDeviceId, channelCode)`).
   - Updates the **`instruments`** row with **only the latest reading**: `lastValue`, `lastRawValue`, `lastUnit`, `lastRawUnit`, `lastReadingAt`, `alarmActive`, and `latestTelemetry` (`JSONB`).
   - Full raw array remains embedded inside `telemetry_records.rawPayload->'sensors'`.

---

## 5. Planned Time-Series Database Architecture (High-Speed Storage & Retrieval)

### Why Upgrade the Current Storage Path?
Right now, three bottlenecks emerge as device count and packet frequency scale:
1. **No Dedicated Sensor Time-Series Table**: `sensors[]` (`INST-CRACK-01`, `INST02`, `PZ-001`) only overwrite `instruments.latestTelemetry` and stay trapped inside `telemetry_records.rawPayload` JSONB. Graphing 30 days of `PZ-001` pressure requires reading large JSONB blobs across thousands of device packets.
2. **Unpartitioned Heap Table (`telemetry_records`)**: Over months of telemetry, a single PostgreSQL heap table grows large, B-tree indexes bloat, and queries have to be capped (`limit: 2000` in `telemetry.routes.js` and `reports.routes.js`).
3. **Case-Insensitive `OR` Lookups & Heavy Select Projections**: Queries using `[Op.or]: [{ deviceId }, { deviceId: upper }, { deviceId: lower }]` or `LOWER("deviceId")` and selecting full `rawPayload` JSONB blobs bypass optimal narrow index scans.
4. **Synchronous Per-Sensor Loops at Ingest**: Updating `Instrument` rows one-by-one inside a `for` loop executes `N` extra round-trips on every incoming HTTP packet.

---

### Target Architecture: PostgreSQL + TimescaleDB (Recommended)

Because the platform already runs on **PostgreSQL + `pg` + Sequelize**, **TimescaleDB** runs directly inside PostgreSQL with zero external database engines to maintain. Relational tables (`organizations`, `projects`, `sites`, `devices`, `instruments`, `custom_report_configs`, `users`, `incidents`) stay standard PostgreSQL tables, while telemetry tables become **TimescaleDB Hypertables**.

```mermaid
flowchart LR
    Ingest["Fastify Ingest Endpoint"] -->|"1. Normalize & Validate"| Parser["Packet Normalizer"]
    Parser -->|"2. Batch SQL Insert"| DevHT[("Hypertable: telemetry_records<br/>Chunked by 7-day timestamp")]
    Parser -->|"3. Unnest / Bulk Insert sensors[]"| SenHT[("Hypertable: sensor_telemetry_readings<br/>(instrumentId, timestamp DESC)")]
    Parser -->|"4. Async Latest-State Sync"| HotTables["devices + instruments + Redis/Memory"]
    DevHT -->|"Background Refresh"| CAGGs[("Continuous Aggregates<br/>1m / 15m / 1h / 1d Rollups")]
    SenHT -->|"Background Refresh"| CAGGs
    UI["REST APIs / Charts / Custom Reports"] -->|"Range <= 24h (Raw)"| SenHT
    UI -->|"Range > 24h (Bucketed)"| CAGGs
```

#### A. Convert `telemetry_records` to a TimescaleDB Hypertable
- Partition automatically by `timestamp` (`chunk_time_interval => INTERVAL '7 days'`).
- Canonicalize `deviceId` (store trimmed uppercase consistently, or create a functional index on `(LOWER("deviceId"), "timestamp" DESC)`).
- Composite primary key: `("deviceId", "timestamp", "id")` (required by TimescaleDB partitioning on the time column).
- Enable native columnar compression after 7 days (`timescaledb.compress_segmentby = '"deviceId"'`, `compress_orderby = '"timestamp" DESC'`), typically reducing JSONB + float storage by **85–95%**.

#### B. Add Normalized `sensor_telemetry_readings` Hypertable (For `sensors[]`)
Extract every object inside `sensors[]` into its own narrow, strongly typed time-series table instead of burying it inside `rawPayload` JSONB:

| Column | Type | Purpose |
| --- | --- | --- |
| `timestamp` | `TIMESTAMPTZ NOT NULL` | Hypertable partition key (inherits packet `timestamp`) |
| `instrumentId` | `VARCHAR(64) NOT NULL` | e.g., `INST-CRACK-01`, `INST02`, `PZ-001` |
| `deviceId` | `VARCHAR(64) NOT NULL` | Parent datalogger (`ABCDEF0004`) |
| `channelCode` | `VARCHAR(16)` | `CH 1`, `CH 2`, `CH 3` |
| `sensorType` | `VARCHAR(64)` | `Crackmeter`, `Load cell`, `Piezometer` |
| `interfaceType` | `VARCHAR(64)` | `Vibrating wire`, `Wheatstone bridge` |
| `rawValue` | `DOUBLE PRECISION` | e.g., `2450.5`, `1.842`, `2180.4` |
| `rawUnit` | `VARCHAR(16)` | `Hz`, `mV/V` |
| `value` | `DOUBLE PRECISION` | Engineering reading (`1.24`, `14.85`, `48.2`) |
| `unit` | `VARCHAR(16)` | `mm`, `kN`, `kPa` |
| `temperature` | `DOUBLE PRECISION` | Per-sensor temp (`24.5`, `24.6`, `23.9`) |
| `status` | `VARCHAR(24)` | `NORMAL`, `WARNING`, `ALARM` |
| `alarmActive` | `BOOLEAN DEFAULT FALSE` | Sensor alarm flag |

- **Primary / Deduplication Constraint:** `PRIMARY KEY ("instrumentId", "timestamp")` with `ON CONFLICT ("instrumentId", "timestamp") DO UPDATE`.
- **Secondary Index:** `("deviceId", "timestamp" DESC)` for fast datalogger + multi-sensor drilldowns.
- **Single-Query Batch Ingestion:** Replace the sequential `for (const sPacket of nestedSensors)` DB loop with a single bulk `INSERT ... ON CONFLICT DO UPDATE` statement + one batched `UPDATE instruments` CTE, reducing 10+ queries per packet down to **2 fast queries**.

#### C. Continuous Aggregates for Instant Multi-Week / Multi-Month Queries
Create TimescaleDB Continuous Aggregates so 7-day, 30-day, and 90-day analytics never scan millions of raw rows:
- **`telemetry_15m_agg`** / **`telemetry_1h_agg`**: `time_bucket('1 hour', timestamp)`, `MAX(resultantTilt)`, `MAX(totalDisplacement)`, `MAX(touchVibrationPeak)`, `AVG(temperature)`, `LAST(motionClassification, timestamp)`, `COUNT(*)`.
- **`sensor_readings_1h_agg`**: `time_bucket('1 hour', timestamp)`, `MIN(value)`, `MAX(value)`, `AVG(value)`, `LAST(value, timestamp)` grouped by `instrumentId`.
- **Smart Query Routing in `/api/telemetry` & `/api/reports`**:
  - Window `<= 24 hours`: query raw hypertable (`telemetry_records` / `sensor_telemetry_readings`).
  - Window `> 24 hours` or chart downsampling: query `*_15m_agg` / `*_1h_agg` using `time_bucket` (`SELECT ... WHERE ...`, returning <= 1,500 chart points without needing arbitrary `limit: 2000` truncation).
  - Never fetch `rawPayload` JSONB in summary/chart/report queries unless `includeRaw=true` is explicitly requested.

#### D. Ingestion Fast-Path & Cache Scalability (Multi-Worker Ready)
- Right now `inMemoryTelemetryStore` (`telemetryStore.js`) and `devicesResponseCache` (`devices.routes.js`) live inside each worker's local V8 heap; in cluster mode, worker #2's cache invalidation does not clear worker #1's `devicesResponseCache`.
- **Planned Improvement**: Back live latest-state lookups (`GET /api/devices`, WebSocket `sendInitialData`, and `customReportSchedulerService`) with either PostgreSQL `UNLOGGED` latest-state cache / Redis PubSub + Hash cache so every cluster worker reads consistent sub-millisecond state and WebSockets scale cleanly across multiple containers/hosts.

---

### 5.1 Step-by-Step TimescaleDB Implementation Guide (For Beginners)

> **What is TimescaleDB?**  
> TimescaleDB is **not** a separate database you have to learn from scratch — it is an **extension inside your existing PostgreSQL database**. You still use the exact same `pg` driver, `Sequelize`, pgAdmin 4, port `5432`, and SQL queries. Behind the scenes, TimescaleDB automatically splits large tables by timestamp into fast small **chunks** (hypertables), compresses old data by ~90%, and maintains pre-computed hourly rollups.

#### Step 1: Enable TimescaleDB in PostgreSQL

Choose **whichever** database setup you are running:

- **Option A — Using `docker-compose.yml` (Easiest):**
  In `docker-compose.yml`, swap line 4 (`postgres:16-alpine`) for the official TimescaleDB PG16 image:
  ```yaml
  postgres:
    image: timescale/timescaledb:latest-pg16
    container_name: tiltmeter_postgres
  ```
  Then recreate only the container (existing `pgdata` volume stays intact):
  ```powershell
  docker compose up -d postgres
  ```

- **Option B — Using Local Windows PostgreSQL (pgAdmin 4):**
  1. Download and extract the TimescaleDB Windows `.zip` matching your PostgreSQL major version (e.g., PostgreSQL 16 or 17) from Timescale's official releases and run `setup.exe`.
  2. Open `C:\Program Files\PostgreSQL\<version>\data\postgresql.conf` and add/update:
     ```ini
     shared_preload_libraries = 'timescaledb'
     ```
  3. Restart the **postgresql-x64-\<version\>** service in Windows `services.msc`.

- **Activate the Extension in `tiltmeter_db`:**
  Run this SQL once in **pgAdmin 4 Query Tool** (connected to `tiltmeter_db`):
  ```sql
  CREATE EXTENSION IF NOT EXISTS timescaledb;
  SELECT extname, extversion FROM pg_extension WHERE extname = 'timescaledb';
  ```

---

#### Step 2: Convert `telemetry_records` into a Hypertable

TimescaleDB requires any unique/primary key on a hypertable to **include the time column (`timestamp`)**. Run this one-time migration SQL in pgAdmin 4 (back up your DB first with `pg_dump`):

```sql
-- 1. Include "timestamp" in the primary key (required by TimescaleDB)
ALTER TABLE telemetry_records DROP CONSTRAINT telemetry_records_pkey;
ALTER TABLE telemetry_records ADD PRIMARY KEY ("id", "timestamp");

-- 2. Keep duplicate protection on (deviceId, timestamp)
-- (Your Sequelize model already creates UNIQUE("deviceId", "timestamp"))

-- 3. Convert existing table + rows into a 7-day chunked hypertable
SELECT create_hypertable(
  'telemetry_records',
  by_range('timestamp', INTERVAL '7 days'),
  migrate_data => true,
  if_not_exists => true
);

-- 4. Add functional index for fast case-insensitive device lookups
CREATE INDEX IF NOT EXISTS idx_telemetry_lower_device_ts
  ON telemetry_records (LOWER("deviceId"), "timestamp" DESC);

-- 5. Enable columnar compression for chunks older than 7 days
ALTER TABLE telemetry_records SET (
  timescaledb.compress,
  timescaledb.compress_segmentby = '"deviceId"',
  timescaledb.compress_orderby = '"timestamp" DESC'
);
SELECT add_compression_policy('telemetry_records', INTERVAL '7 days', if_not_exists => true);
```

---

#### Step 3: Create Normalized `sensor_telemetry_readings` Hypertable (For `sensors[]`)

So sensors like `INST-CRACK-01`, `INST02`, and `PZ-001` have their own fast historical time-series table instead of scanning `rawPayload` JSONB:

```sql
CREATE TABLE IF NOT EXISTS sensor_telemetry_readings (
  "timestamp"     TIMESTAMPTZ NOT NULL,
  "instrumentId"  VARCHAR(64) NOT NULL,
  "deviceId"      VARCHAR(64) NOT NULL,
  "channelCode"   VARCHAR(16),
  "sensorType"    VARCHAR(64),
  "interfaceType" VARCHAR(64),
  "rawValue"      DOUBLE PRECISION,
  "rawUnit"       VARCHAR(16),
  "value"         DOUBLE PRECISION,
  "unit"          VARCHAR(16),
  "temperature"   DOUBLE PRECISION,
  "status"        VARCHAR(24) DEFAULT 'NORMAL',
  "alarmActive"   BOOLEAN DEFAULT FALSE,
  PRIMARY KEY ("instrumentId", "timestamp")
);

SELECT create_hypertable(
  'sensor_telemetry_readings',
  by_range('timestamp', INTERVAL '7 days'),
  if_not_exists => true
);

CREATE INDEX IF NOT EXISTS idx_sensor_readings_device_ts
  ON sensor_telemetry_readings ("deviceId", "timestamp" DESC);

ALTER TABLE sensor_telemetry_readings SET (
  timescaledb.compress,
  timescaledb.compress_segmentby = '"instrumentId"',
  timescaledb.compress_orderby = '"timestamp" DESC'
);
SELECT add_compression_policy('sensor_telemetry_readings', INTERVAL '7 days', if_not_exists => true);
```

---

#### Step 4: Batch-Insert `sensors[]` in `telemetryStore.js` (1 Fast Query)

Inside `backend/src/services/telemetryStore.js`, right after saving `TelemetryRecord`, insert all `sensors[]` items from the packet in **one single SQL statement** using `sequelize.query`:

```js
// Inside saveTelemetryPoint() after TelemetryRecord.create(...)
if (nestedSensors.length > 0 && sequelize.getDialect() === 'postgres') {
  const rows = nestedSensors
    .map((s) => ({
      timestamp: safeTimestamp,
      instrumentId: String(s.instrumentId || s.sensorId || s.id || '').trim().toUpperCase(),
      deviceId,
      channelCode: s.channelCode || s.channel || null,
      sensorType: s.sensorType || s.instrumentType || null,
      interfaceType: s.interfaceType || null,
      rawValue: parseNum(s.rawValue ?? s.raw),
      rawUnit: s.rawUnit || null,
      value: parseNum(s.value ?? s.reading),
      unit: s.unit || s.engineeringUnit || null,
      temperature: parseNum(s.temperature) ?? tempVal,
      status: s.status || 'NORMAL',
      alarmActive: Boolean(s.alarmActive ?? (s.status === 'ALARM' || s.status === 'CRITICAL')),
    }))
    .filter((r) => r.instrumentId);

  if (rows.length > 0) {
    const placeholders = rows
      .map((_, i) => `(:ts${i}, :inst${i}, :dev${i}, :ch${i}, :type${i}, :iface${i}, :raw${i}, :rawu${i}, :val${i}, :u${i}, :temp${i}, :st${i}, :alm${i})`)
      .join(', ');
    const replacements = {};
    rows.forEach((r, i) => {
      replacements[`ts${i}`] = r.timestamp;
      replacements[`inst${i}`] = r.instrumentId;
      replacements[`dev${i}`] = r.deviceId;
      replacements[`ch${i}`] = r.channelCode;
      replacements[`type${i}`] = r.sensorType;
      replacements[`iface${i}`] = r.interfaceType;
      replacements[`raw${i}`] = r.rawValue;
      replacements[`rawu${i}`] = r.rawUnit;
      replacements[`val${i}`] = r.value;
      replacements[`u${i}`] = r.unit;
      replacements[`temp${i}`] = r.temperature;
      replacements[`st${i}`] = r.status;
      replacements[`alm${i}`] = r.alarmActive;
    });

    await sequelize.query(`
      INSERT INTO sensor_telemetry_readings (
        "timestamp", "instrumentId", "deviceId", "channelCode", "sensorType",
        "interfaceType", "rawValue", "rawUnit", "value", "unit", "temperature", "status", "alarmActive"
      )
      VALUES ${placeholders}
      ON CONFLICT ("instrumentId", "timestamp") DO UPDATE SET
        "rawValue" = EXCLUDED."rawValue",
        "value" = EXCLUDED."value",
        "temperature" = EXCLUDED."temperature",
        "status" = EXCLUDED."status",
        "alarmActive" = EXCLUDED."alarmActive";
    `, { replacements });
  }
}
```

---

#### Step 5: Create Pre-Aggregated Hourly Rollups (`Continuous Aggregates`)

Run this SQL once so 7-day / 30-day / 90-day charts & analytics query tiny hourly summary buckets instead of scanning millions of raw samples:

```sql
-- Device hourly rollup view
CREATE MATERIALIZED VIEW IF NOT EXISTS telemetry_1h_agg
WITH (timescaledb.continuous) AS
SELECT
  time_bucket('1 hour', "timestamp") AS bucket,
  "deviceId",
  AVG("xTilt")              AS avg_x_tilt,
  AVG("yTilt")              AS avg_y_tilt,
  MAX("resultantTilt")      AS max_resultant_tilt,
  MAX("totalDisplacement")  AS max_total_disp,
  MAX("touchVibrationPeak") AS max_vib_peak,
  AVG("temperature")        AS avg_temp,
  COUNT(*)                  AS sample_count
FROM telemetry_records
GROUP BY bucket, "deviceId"
WITH NO DATA;

SELECT add_continuous_aggregate_policy('telemetry_1h_agg',
  start_offset => INTERVAL '7 days',
  end_offset   => INTERVAL '5 minutes',
  schedule_interval => INTERVAL '15 minutes',
  if_not_exists => true
);

-- Connected sensor hourly rollup view
CREATE MATERIALIZED VIEW IF NOT EXISTS sensor_readings_1h_agg
WITH (timescaledb.continuous) AS
SELECT
  time_bucket('1 hour', "timestamp") AS bucket,
  "instrumentId",
  "deviceId",
  MIN("value")                AS min_value,
  AVG("value")                AS avg_value,
  MAX("value")                AS max_value,
  LAST("value", "timestamp")  AS last_value,
  AVG("temperature")          AS avg_temp,
  COUNT(*)                    AS sample_count
FROM sensor_telemetry_readings
GROUP BY bucket, "instrumentId", "deviceId"
WITH NO DATA;

SELECT add_continuous_aggregate_policy('sensor_readings_1h_agg',
  start_offset => INTERVAL '7 days',
  end_offset   => INTERVAL '5 minutes',
  schedule_interval => INTERVAL '15 minutes',
  if_not_exists => true
);
```

Then in your Express/Fastify query route (`telemetry.routes.js` or a new `GET /api/instruments/:id/telemetry`):
- For **<= 24 hours**: `SELECT * FROM sensor_telemetry_readings WHERE "instrumentId" = :id AND "timestamp" >= NOW() - INTERVAL '24 hours' ORDER BY "timestamp" ASC;`
- For **7d / 30d / 90d**: `SELECT bucket AS "timestamp", min_value, avg_value, max_value, last_value FROM sensor_readings_1h_agg WHERE "instrumentId" = :id AND bucket >= :fromDate ORDER BY bucket ASC;`

---

#### Step 6: Verify Chunks, Compression & Query Speed

Run these anytime in pgAdmin 4 to inspect TimescaleDB internals:

```sql
-- See automatically created weekly chunks
SELECT hypertable_name, chunk_name, range_start, range_end, is_compressed
FROM timescaledb_information.chunks
ORDER BY range_start DESC;

-- Verify chunk pruning & millisecond latency on a device query
EXPLAIN ANALYZE
SELECT "timestamp", "xTilt", "yTilt", "resultantTilt", "temperature"
FROM telemetry_records
WHERE LOWER("deviceId") = 'abcdef0004'
  AND "timestamp" >= NOW() - INTERVAL '24 hours'
ORDER BY "timestamp" DESC;
```

**Windows Quick Note:** If you implement this cleanly step by step, **do not alter `telemetry_records` primary key in production until after testing on a staging backup** — `sequelize.sync()` will continue working normally once the hypertable exists (avoid `sequelize.sync({ alter: true })` or `{ force: true }` on hypertables).

---

## 6. REST & WebSocket Endpoint Summary

| Group | Base Routes | Handler File |
| --- | --- | --- |
| **Telemetry Ingestion** | `POST /:deviceId`, `POST /api/telemetry/ingest/:deviceId`, `POST /api/telemetry/ingest`, `POST /api/ingest` | `modules/ingestion/ingestion.routes.js` |
| **Time-Series Queries** | `GET /api/telemetry/:deviceId`, `GET /api/telemetry/:deviceId/latest` | `modules/telemetry/telemetry.routes.js` |
| **Live Stream (WS)** | `GET /api/ws/telemetry`, `GET /api/ws/telemetry/:deviceId` (plus `/ws/*` aliases) | `websocket/websocket.service.js` |
| **Devices & Sensors** | `/api/devices/*`, `/api/instruments/*`, `/api/dataloggers/*` | `modules/devices/devices.routes.js`, `modules/instrumentation/instrumentation.routes.js` |
| **Reports & Schedules** | `GET /api/reports/analytics`, `GET /api/reports/tickets`, `/api/custom-reports/*` | `modules/reports/reports.routes.js`, `modules/reports/customReports.routes.js` |
| **3D Digital Twin** | `/api/digital-twins/*`, `/uploads/digital_twins/*` | `modules/digital-twins/digitalTwins.routes.js` |
| **Alerts & Operations** | `/api/alarms/*`, `/api/incidents/*`, `/api/maintenance/*`, `/api/notifications/*` | `modules/alarms/`, `modules/incidents/`, etc. |


////////////////////////////////////////////////////////













# Complete Backend API Reference (Request / Response JSON & PostgreSQL Tables)

Every registered Fastify endpoint grouped by its route file, showing concrete **Request**, **Response**, and **PostgreSQL Table(s)** touched for each scenario.

---

## File: `backend/src/modules/ingestion/ingestion.routes.js` (+ `ingestion.controller.js`, `ingestion.schema.js`, `ingestion.service.js`)

### `POST /:deviceId` | `POST /api/telemetry/ingest/:deviceId` | `POST /api/telemetry/ingest` | `POST /api/ingest`
- **PostgreSQL Tables Stored/Updated:**
  1. `devices` (`findOrCreate` + `UPDATE` latest tilt, displacement, temp, battery, csq, `status`, `lastSeen`; `latitude`/`longitude` immutable)
  2. `telemetry_records` (`INSERT` or `UPDATE` on unique `(deviceId, timestamp)` with scalar fields + JSONB groups + complete `rawPayload`)
  3. `datalogger_channels` (`SELECT` fallback when nested sensor specifies `channelCode` without `instrumentId`)
  4. `instruments` (`UPDATE` `lastValue`, `lastRawValue`, `lastUnit`, `lastRawUnit`, `lastReadingAt`, `alarmActive`, `latestTelemetry` for each item in `sensors[]`)
  5. *(Optional when `AUTO_ALERTS_ENABLED=true`)* `alarms` / `incidents`
- **Side Effects:** Appends to `inMemoryTelemetryStore` (max 500/device), invalidates 3s `/api/devices` cache, broadcasts `TELEMETRY_UPDATE` over WebSocket + Cluster IPC.

**Request:**
```json
{
  "deviceId": "ABCDEF0004",
  "schemaVersion": 2,
  "timestamp": "2026-12-09T10:50:00.000Z",
  "sampleUptimeMs": 1245000,
  "tilt": { "roll": 0.005, "pitch": -0.002, "yaw": 0.0, "tilt": 0.005, "tiltStatus": "NORMAL" },
  "displacement": { "xDisplacement_mm": 0.05, "yDisplacement_mm": -0.02, "zDisplacement_mm": 0.0, "totalDisplacement_mm": 0.054 },
  "environment": { "temperature": 24.5 },
  "power": { "batteryVoltage": 12.62 },
  "network": { "csq": 24 },
  "alarmActive": false,
  "motionClassification": "STABLE",
  "sensors": [
    {
      "instrumentId": "INST-CRACK-01",
      "channelCode": "CH 1",
      "sensorType": "Crackmeter",
      "interfaceType": "Vibrating wire",
      "rawValue": 2450.5,
      "rawUnit": "Hz",
      "value": 1.24,
      "unit": "mm",
      "temperature": 24.5,
      "status": "NORMAL",
      "alarmActive": false
    }
  ]
}
```

**Response (`200 OK`):**
```json
{
  "success": true,
  "device_id": "ABCDEF0004",
  "settings": {
    "sleep_count": 15,
    "wake_count": 30,
    "calibrate": false,
    "debug": true,
    "thresholds": {
      "rockfall_on": 12.0,
      "rockfall_off": 3.0,
      "landslide_on": 15.0,
      "landslide_off": 5.0,
      "landslide_seconds": 5,
      "human_touch_on": 5.0,
      "human_touch_off": 1.5,
      "air_wind_on": 0.8,
      "air_wind_off": 0.25,
      "air_wind_seconds": 12,
      "normal_seconds": 10
    }
  }
}
```

---

## File: `backend/src/modules/telemetry/telemetry.routes.js`

### 1. `GET /api/telemetry/:deviceId`
- **PostgreSQL Tables Read:** `devices` (`hasReferenceZero`, `calibrate`, `refThetaX/Y/Z`, `gaugeLength_mm`), `telemetry_records` (`ORDER BY timestamp DESC LIMIT 2000`, reversed chronologically)

**Request:**
- Path param: `deviceId` (e.g. `ABCDEF0004`)
- Query params: `?range=24h` (`1h` | `6h` | `12h` | `24h`/`1d` | `7d`/`1w` | `30d`/`1m` | `all` | `custom`) or `?fromDate=2026-12-01&toDate=2026-12-10`

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "deviceId": "ABCDEF0004",
  "source": "PostgreSQL DB",
  "totalPoints": 1,
  "history": [
    {
      "time": "04:20:00 pm",
      "timestamp": "2026-12-09T10:50:00.000Z",
      "deviceId": "ABCDEF0004",
      "xTilt": 0.005,
      "yTilt": -0.002,
      "zTilt": 0.0,
      "resultantTilt": 0.005,
      "xDisp": 0.05,
      "yDisp": -0.02,
      "zDisp": 0.0,
      "totalDisp": 0.054,
      "batteryVoltage": 12.62,
      "csq": 24,
      "motionClassification": "STABLE",
      "alarmActive": false,
      "rawPayload": {}
    }
  ],
  "latest": {
    "timestamp": "2026-12-09T10:50:00.000Z",
    "deviceId": "ABCDEF0004",
    "xTilt": 0.005,
    "yTilt": -0.002,
    "resultantTilt": 0.005
  }
}
```

### 2. `GET /api/telemetry/:deviceId/latest`
- **PostgreSQL Tables Read:** `devices`, `telemetry_records` (`ORDER BY timestamp DESC LIMIT 1`)

**Request:** Path param `deviceId` (`GET /api/telemetry/ABCDEF0004/latest`)

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "deviceId": "ABCDEF0004",
  "latest": {
    "timestamp": "2026-12-09T10:50:00.000Z",
    "time": "04:20:00 pm",
    "deviceId": "ABCDEF0004",
    "presentX": 0.005,
    "presentY": -0.002,
    "presentZ": 0.0,
    "roll": 0.005,
    "pitch": -0.002,
    "yaw": 0.0,
    "resultantTilt": 0.005,
    "xDisp": 0.05,
    "yDisp": -0.02,
    "zDisp": 0.0,
    "totalDisp": 0.054,
    "temperature": 24.5,
    "rawPayload": {}
  }
}
```

---

## File: `backend/src/modules/auth/auth.routes.js` (+ `auth.controller.js`, `auth.schema.js`)

### 1. `POST /api/auth/login`
- **PostgreSQL Tables:** `users` (+ joined `organizations`, `projects`, `sites`) -> `SELECT`

**Request:**
```json
{
  "username": "operator",
  "password": "password123"
}
```

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "message": "Login successful",
  "token": "<jwt_7d>",
  "accessToken": "<jwt_7d>",
  "refreshToken": "<jwt_30d>",
  "user": {
    "id": 1,
    "username": "operator",
    "role": "SUPER_ADMIN",
    "fullName": "Operator",
    "organizationId": null
  }
}
```

### 2. `POST /api/auth/register`
- **PostgreSQL Tables:** `users` -> `INSERT`

**Request:**
```json
{
  "username": "engineer1",
  "email": "engineer1@example.com",
  "password": "password123",
  "fullName": "Site Engineer",
  "role": "SITE_USER"
}
```

**Response (`201 Created`):**
```json
{
  "statusCode": 201,
  "message": "User registered successfully",
  "token": "<jwt_7d>",
  "accessToken": "<jwt_7d>",
  "refreshToken": "<jwt_30d>",
  "user": {
    "id": 2,
    "username": "engineer1",
    "email": "engineer1@example.com",
    "role": "SITE_USER"
  }
}
```

### 3. `POST /api/auth/refresh`
- **PostgreSQL Tables:** `users` -> `SELECT`

**Request:**
```json
{
  "refreshToken": "<jwt_30d>"
}
```

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "message": "Token refreshed successfully",
  "token": "<new_jwt_15m>",
  "accessToken": "<new_jwt_15m>",
  "refreshToken": "<new_refresh_7d>",
  "user": { "id": 1, "username": "operator", "role": "SUPER_ADMIN" }
}
```

### 4. `GET /api/auth/profile`
- **PostgreSQL Tables:** `users` -> `SELECT`

**Request:** Header `Authorization: Bearer <accessToken>`

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "user": { "id": 1, "username": "operator", "role": "SUPER_ADMIN", "organizationId": null }
}
```

---

## File: `backend/src/modules/users/users.routes.js`

### 1. `GET /api/users`
- **PostgreSQL Tables Read:** `users` (excludes `passwordHash`), `organizations`, `projects`, `sites`

**Request:** Header `Authorization: Bearer <accessToken>`

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "users": [
    {
      "id": 2,
      "username": "engineer1",
      "email": "engineer1@example.com",
      "fullName": "Site Engineer",
      "role": "SITE_USER",
      "status": "ACTIVE",
      "Organization": {},
      "Project": {},
      "Site": {}
    }
  ]
}
```

### 2. `POST /api/users`
- **PostgreSQL Tables:** `users` -> `SELECT` (duplicate check) + `INSERT`

**Request:**
```json
{
  "username": "site_tech",
  "email": "tech@example.com",
  "password": "password123",
  "fullName": "Field Technician",
  "role": "SITE_USER",
  "organizationId": 1001,
  "projectId": 1001,
  "siteId": "1001",
  "scopeType": "ALL",
  "allowedSiteIds": []
}
```

**Response (`201 Created`):**
```json
{
  "statusCode": 201,
  "user": {
    "id": 3,
    "username": "site_tech",
    "fullName": "Field Technician",
    "role": "SITE_USER",
    "status": "ACTIVE"
  }
}
```

### 3. `PUT /api/users/:id`
- **PostgreSQL Tables:** `users` -> `UPDATE`

**Request (Param `id`):**
```json
{
  "fullName": "Senior Technician",
  "role": "SITE_ADMIN",
  "status": "ACTIVE",
  "scopeType": "SELECTED_SITES",
  "allowedSiteIds": ["1001"]
}
```

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "message": "User updated successfully",
  "user": { "id": 3, "fullName": "Senior Technician", "role": "SITE_ADMIN" }
}
```

### 4. `DELETE /api/users/:id`
- **PostgreSQL Tables:** `users` -> `DELETE` *(blocks self-delete & `SUPER_ADMIN`)*

**Request:** Param `id` (`DELETE /api/users/3`)

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "message": "User deleted successfully"
}
```

---

## File: `backend/src/modules/organizations/organizations.routes.js`

### 1. `GET /api/organizations`
- **PostgreSQL Tables Read:** `organizations`, `projects`, `sites`

**Request:** Header `Authorization: Bearer <accessToken>`

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "organizations": [
    { "id": 1001, "code": "1001", "name": "GeoTech Corp", "logoUrl": "/uploads/logos/org_1001.png", "Projects": [] }
  ]
}
```

### 2. `GET /api/organizations/logo` & `GET /api/public/tenant-logo`
- **PostgreSQL Tables Read:** `organizations`

**Request:** Header `Authorization` (for `/api/organizations/logo`) or Query `?orgId=1001&code=1001` (public `/api/public/tenant-logo`)

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "logoUrl": "/uploads/logos/org_1001.png",
  "name": "GeoTech Corp",
  "code": "1001"
}
```

### 3. `POST /api/organizations`
- **PostgreSQL Tables:** `organizations` -> `INSERT` (auto numeric ID `1001+`) + saves base64 logo to `uploads/logos/`

**Request:**
```json
{
  "name": "GeoTech Corp",
  "description": "Dam Safety Monitoring",
  "partnerId": null,
  "address": "New Delhi",
  "contactEmail": "contact@geotech.com",
  "logoUrl": "data:image/png;base64,iVBORw0KGgo...",
  "status": "ACTIVE"
}
```

**Response (`201 Created`):**
```json
{
  "statusCode": 201,
  "organization": {
    "id": 1001,
    "code": "1001",
    "name": "GeoTech Corp",
    "logoUrl": "/uploads/logos/org_new_1796990000.png",
    "status": "ACTIVE"
  }
}
```

### 4. `POST /api/organizations/:id/logo` & `DELETE /api/organizations/:id/logo`
- **PostgreSQL Tables:** `organizations` -> `UPDATE logoUrl` + writes/deletes file under `uploads/logos/`

**Request (`POST`):**
```json
{
  "logoUrl": "data:image/png;base64,iVBORw0KGgo..."
}
```

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "message": "Organization logo saved permanently.",
  "logoUrl": "/uploads/logos/org_1001_1796990000.png",
  "organization": { "id": 1001, "name": "GeoTech Corp" }
}
```

### 5. `PUT /api/organizations/:id` & `DELETE /api/organizations/:id`
- **PostgreSQL Tables:** `organizations` (`UPDATE`/`DELETE`); on `DELETE` sets `organizationId = null` on `projects`, `sites`, and `users` + removes logo from disk

**Request (`PUT`):** `{ "name": "GeoTech Infra Ltd", "address": "Mumbai", "contactEmail": "ops@geotech.com" }`  
**Response (`200 OK`):** `{ "statusCode": 200, "message": "Organization updated successfully", "organization": { ... } }`

---

## File: `backend/src/modules/projects/projects.routes.js`

### 1. `GET /api/projects`
- **PostgreSQL Tables Read:** `projects`, `organizations`, `sites`, `structures`, `devices`

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "projects": [
    { "id": 1001, "code": "1001", "name": "Tehri Hydro Dam", "organizationId": 1001, "Organization": {}, "Sites": [] }
  ]
}
```

### 2. `POST /api/projects` & `PUT /api/projects/:id` & `DELETE /api/projects/:id`
- **PostgreSQL Tables:** `projects` (`INSERT` numeric ID `1001+` / `UPDATE` / `DELETE`), detaches `projectId = null` in `sites`, `structures`, `devices` on delete + saves/removes image under `uploads/project_image/`

**Request (`POST /api/projects`):**
```json
{
  "name": "Tehri Hydro Dam",
  "organizationId": 1001,
  "location": "Tehri, Uttarakhand",
  "description": "Dam wall and slope stability monitoring",
  "budget": "50L",
  "status": "ACTIVE",
  "imageUrl": "data:image/jpeg;base64,/9j/4AAQ..."
}
```

**Response (`201 Created`):**
```json
{
  "statusCode": 201,
  "project": {
    "id": 1001,
    "code": "1001",
    "name": "Tehri Hydro Dam",
    "organizationId": 1001,
    "imageUrl": "/uploads/project_image/project_1001_1796990000.jpg"
  }
}
```

---

## File: `backend/src/modules/sites/sites.routes.js`

### 1. `GET /api/sites`
- **PostgreSQL Tables Read:** `sites`, `projects`, `organizations`, `devices`, `structures`

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "sites": [ { "id": "1001", "siteId": "1001", "name": "Tehri Slope Site", "projectId": 1001, "latitude": 30.3775, "longitude": 78.4805 } ],
  "structures": [ ... ]
}
```

### 2. `POST /api/sites` & `PUT /api/sites/:id` & `DELETE /api/sites/:id`
- **PostgreSQL Tables:** `sites` (`INSERT` `'1001'+` / `UPDATE` / `DELETE`), clears `siteId = null` on `devices` & `structures` on delete

**Request (`POST /api/sites`):**
```json
{
  "name": "Tehri Slope Site",
  "projectId": 1001,
  "organizationId": 1001,
  "address": "Dam Right Abutment",
  "location": "30.38 N, 78.48 E",
  "latitude": 30.3775,
  "longitude": 78.4805,
  "elevation": 830.0
}
```

**Response (`201 Created`):**
```json
{
  "statusCode": 201,
  "site": { "id": "1001", "siteId": "1001", "name": "Tehri Slope Site", "projectId": 1001, "status": "ACTIVE" }
}
```

---

## File: `backend/src/modules/structures/structures.routes.js`

### 1. `GET /api/structures` & `GET /api/structures/:id`
- **PostgreSQL Tables Read:** `structures`, `sites`, `projects`, `organizations`, `devices`

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "structures": [
    { "id": "1001", "code": "1001", "name": "Spillway Wall Block A", "type": "Concrete Dam", "polygon": [], "Devices": [] }
  ]
}
```

### 2. `POST /api/structures` & `PUT /api/structures/:id` & `PUT /api/structures/:id/polygon` & `DELETE /api/structures/:id`
- **PostgreSQL Tables:** `sites`, `projects` (`SELECT`), `structures` (`INSERT` / `UPDATE` / `DELETE`); clears `structureId = null` on `devices` when deleted

**Request (`POST /api/structures`):**
```json
{
  "siteId": "1001",
  "projectId": 1001,
  "name": "Spillway Wall Block A",
  "type": "Concrete Dam",
  "heightElevation": 42.5,
  "latitude": 30.3776,
  "longitude": 78.4810,
  "polygon": [
    { "lat": 30.3770, "lng": 78.4800 },
    { "lat": 30.3780, "lng": 78.4810 }
  ],
  "polygonColor": "#7c3aed"
}
```

**Response (`201 Created`):**
```json
{
  "statusCode": 201,
  "structure": { "id": "1001", "code": "1001", "name": "Spillway Wall Block A", "status": "ACTIVE" }
}
```

### 3. `PUT /api/structures/:id/devices/:deviceId/location` & `PUT /api/structures/:id/devices/locations`
- **PostgreSQL Tables:** `structures` (`SELECT`), `devices` (`UPDATE latitude, longitude, structureId, siteId`) + invalidates `/api/devices` cache

**Request (`PUT /api/structures/1001/devices/locations`):**
```json
{
  "updates": [
    { "deviceId": "ABCDEF0004", "latitude": 30.3778, "longitude": 78.4812 }
  ]
}
```

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "message": "Updated locations for 1 device(s).",
  "devices": [ { "id": "ABCDEF0004", "latitude": 30.3778, "longitude": 78.4812 } ]
}
```

---

## File: `backend/src/modules/devices/devices.routes.js`

### 1. `GET /api/devices` & `GET /api/devices/:id`
- **PostgreSQL Tables Read:** `devices`, `sites`, `projects`, `organizations`, `structures`, enriched with `inMemoryTelemetryStore` or `DISTINCT ON (LOWER("deviceId"))` from `telemetry_records` *(cached 3s in RAM per tenant)*

**Response (`GET /api/devices` `200 OK`):**
```json
{
  "statusCode": 200,
  "devices": [
    {
      "id": "ABCDEF0004",
      "name": "Joint & Crack Meters",
      "siteId": "1001",
      "xTilt": 0.005,
      "yTilt": -0.002,
      "resultantTilt": 0.005,
      "totalDisplacement": 0.054,
      "temperature": 24.5,
      "status": "NORMAL",
      "rawPayload": {}
    }
  ],
  "statusSummary": { "online": 1, "offline": 0, "alarm": 0, "total": 1 }
}
```

### 2. `POST /api/devices` & `PUT /api/devices/:id`
- **PostgreSQL Tables:** `organizations`, `projects`, `sites`, `structures` (`SELECT`), `devices` (`INSERT` / `UPDATE`) + disk `uploads/device_image/` + invalidates 3s cache

**Request (`POST /api/devices`):**
```json
{
  "id": "ABCDEF0004",
  "name": "Joint & Crack Meters",
  "siteId": "1001",
  "projectId": 1001,
  "organizationId": 1001,
  "deviceModel": "InclinoX",
  "category": "Datalogger",
  "protocol": "LoRaWAN",
  "sleep_count": 15,
  "wake_count": 30,
  "calibrate": false,
  "latitude": 30.3775,
  "longitude": 78.4805
}
```

**Response (`201 Created`):**
```json
{
  "statusCode": 201,
  "message": "Device registered successfully",
  "device": { "id": "ABCDEF0004", "name": "Joint & Crack Meters", "sleep_count": 15, "status": "ONLINE" }
}
```

### 3. `POST /api/devices/:id/image` & `DELETE /api/devices/:id/image`
- **PostgreSQL Tables:** `devices` (`UPDATE imageUrl`) + writes/deletes `uploads/device_image/`

**Request (`POST`):** `{ "imageUrl": "data:image/png;base64,..." }`  
**Response (`200 OK`):** `{ "statusCode": 200, "message": "Device image saved successfully.", "imageUrl": "/uploads/device_image/device_ABCDEF0004_....png", "device": {} }`

### 4. `POST /api/devices/:id/set-reference` & `POST /api/devices/:id/reset-reference`
- **PostgreSQL Tables:** `devices` (`UPDATE refThetaX/Y/Z, gaugeLength_mm, refTimestamp, refOperator, hasReferenceZero, calibrate`)

**Request (`POST /api/devices/ABCDEF0004/set-reference`):**
```json
{
  "refThetaX": 0.005,
  "refThetaY": -0.002,
  "refThetaZ": 0.0,
  "gaugeLength_mm": 1000.0
}
```

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "message": "ClinoX zero reference saved successfully",
  "device": {},
  "reference": { "refThetaX": 0.005, "refThetaY": -0.002, "refThetaZ": 0.0, "gaugeLength_mm": 1000 }
}
```

### 5. `POST /api/devices/:id/zero-readings` & `POST /api/devices/bulk/zero-readings`
- **PostgreSQL Tables:** `devices` (`UPDATE` zeroed tilt/disp + ref), `telemetry_records` (`UPDATE` tilt & disp = `0.0` preserving `timestamp`) + broadcasts `TELEMETRY_UPDATE`

**Request (`POST /api/devices/ABCDEF0004/zero-readings`):** `{ "scope": "all", "setReference": true }`

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "message": "All 12 data point(s) for device ABCDEF0004 updated to 0.000 without changing date/time.",
  "deviceId": "ABCDEF0004",
  "scope": "all",
  "recordsUpdatedCount": 12
}
```

### 6. `DELETE /api/devices/:id`
- **PostgreSQL Tables Deleted:** `telemetry_records`, `alarms`, `incidents`, `maintenance_records`, `events`, and `devices` + clears cache & disk image

**Response (`200 OK`):** `{ "statusCode": 200, "message": "Device ABCDEF0004 deleted successfully.", "deviceId": "ABCDEF0004" }`

---

## File: `backend/src/modules/instrumentation/instrumentation.routes.js`

### 1. `GET /api/instruments` & `POST /api/instruments` & `PUT /api/instruments/:id` & `PUT /api/instruments/:id/thresholds` & `DELETE /api/instruments/:id`
- **PostgreSQL Tables:** `instruments`, `instrument_calibrations`, `instrument_installations`, `commissioning_checklists`, `datalogger_channels`

**Request (`POST /api/instruments`):**
```json
{
  "id": "INST-CRACK-01",
  "instrumentType": "Crackmeter",
  "serialNumber": "CRK-8821",
  "manufacturer": "Encardio-rite",
  "associatedDeviceId": "ABCDEF0004",
  "siteId": "1001",
  "projectId": 1001,
  "rawUnit": "Hz",
  "engineeringUnit": "mm",
  "thresholds": { "warning": 2.0, "critical": 5.0, "unit": "mm" }
}
```

**Response (`201 Created`):**
```json
{
  "statusCode": 201,
  "message": "Instrument registered successfully.",
  "instrument": {
    "id": "INST-CRACK-01",
    "instrumentType": "Crackmeter",
    "status": "REGISTERED",
    "calibration": {},
    "installation": {},
    "commissioningChecks": []
  }
}
```

### 2. `GET /api/dataloggers/:deviceId/channels` & `PUT /api/dataloggers/:deviceId/channels`
- **PostgreSQL Tables:** `datalogger_channels` (`SELECT` / auto-seeds `CH 1`..`CH 8` / `UPDATE`), `instruments` (`UPDATE associatedDeviceId`, transitions `'REGISTERED'` <-> `'MAPPED'`)

**Request (`PUT /api/dataloggers/ABCDEF0004/channels`):**
```json
{
  "channels": [
    { "channelCode": "CH 1", "instrumentId": "INST-CRACK-01", "interfaceType": "Vibrating wire" },
    { "channelCode": "CH 2", "instrumentId": "INST02", "interfaceType": "Wheatstone bridge" },
    { "channelCode": "CH 3", "instrumentId": "PZ-001", "interfaceType": "Vibrating wire" }
  ]
}
```

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "message": "Channel mappings saved.",
  "channels": [ { "channelCode": "CH 1", "interfaceType": "Vibrating wire", "instrumentId": "INST-CRACK-01" } ]
}
```

### 3. `PUT /api/instruments/:id/calibration` & `PUT /api/instruments/:id/installation` & `PUT /api/equipment/:deviceId/location` & `GET /api/instruments/:id/commissioning` & `POST /api/instruments/:id/commissioning`
- **PostgreSQL Tables:** `instrument_calibrations`, `instrument_installations`, `commissioning_checklists`, `instruments` (updates status `CALIBRATED` -> `INSTALLED` -> `COMMISSIONED`), `devices` (`latitude`, `longitude`)

**Request (`PUT /api/instruments/INST-CRACK-01/calibration`):**
```json
{
  "rawUnit": "Hz",
  "engineeringUnit": "mm",
  "method": "Polynomial",
  "zeroReading": "2450.0",
  "coefficients": "a=0.0012",
  "tempCorrection": "Enabled",
  "calibrationDate": "2026-12-11"
}
```

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "message": "Calibration saved for INST-CRACK-01.",
  "calibration": { "instrumentId": "INST-CRACK-01", "rawUnit": "Hz", "engineeringUnit": "mm" }
}
```

**Request (`POST /api/instruments/INST-CRACK-01/commissioning`):**
```json
{
  "checks": [
    { "checkKey": "connectivity", "confirmed": true },
    { "checkKey": "raw_reading", "confirmed": true }
  ]
}
```

**Response (`200 OK`):** `{ "statusCode": 200, "message": "Commissioning checklist saved for INST-CRACK-01.", "status": "COMMISSIONED", "checklist": [...] }`

---

## File: `backend/src/modules/digital-twins/digitalTwins.routes.js` (+ `digitalTwins.controller.js`, `digitalTwins.schema.js`)

### 1. `GET /api/digital-twins` & `GET /api/digital-twins/:id` & `POST /api/digital-twins` & `PUT /api/digital-twins/:id` & `PATCH /api/digital-twins/:id/devices` & `POST /api/digital-twins/:id/glb` & `DELETE /api/digital-twins/:id`
- **PostgreSQL Table:** `digital_twins` (`SELECT` / `INSERT` / `UPDATE` / `DELETE`) + saves `.glb` binary files under `uploads/digital_twins/`

**Request (`POST /api/digital-twins`):**
```json
{
  "name": "Tehri Dam 3D Model",
  "organizationId": 1001,
  "projectId": 1001,
  "siteId": "1001",
  "location": "Tehri Valley",
  "devices": [
    { "deviceId": "ABCDEF0004", "name": "Joint & Crack Meters", "meshName": "Dam_Wall", "x": 12.4, "y": 5.2, "z": -8.1, "scale": 0.04 }
  ],
  "status": "ACTIVE"
}
```

**Response (`201 Created`):**
```json
{
  "statusCode": 201,
  "digitalTwin": { "id": 1, "name": "Tehri Dam 3D Model", "modelUrl": null, "devices": [ ... ], "status": "ACTIVE" }
}
```

**Request (`PATCH /api/digital-twins/1/devices`):**
```json
{
  "devices": [
    { "deviceId": "ABCDEF0004", "meshName": "Dam_Wall", "x": 12.4, "y": 5.2, "z": -8.1, "scale": 0.04 }
  ]
}
```

**Request (`POST /api/digital-twins/1/glb`):** Raw `model/gltf-binary` Buffer with header `x-file-name: dam.glb`  
**Response (`200 OK`):** `{ "statusCode": 200, "message": "GLB file uploaded successfully", "digitalTwin": { "modelUrl": "/uploads/digital_twins/...", "modelFileName": "dam.glb" } }`

---

## File: `backend/src/modules/alarms/alarms.routes.js`

### 1. Alert Rules CRUD & Trigger (`GET /api/alert-rules` | `POST /api/alert-rules` | `PUT /api/alert-rules/:id` | `DELETE /api/alert-rules/:id` | `POST /api/alert-rules/:id/trigger`)
- **PostgreSQL Tables:** `alert_rules` (`SELECT`/`INSERT`/`UPDATE`/`DELETE`), plus on `:id/trigger`: `alarms` (`INSERT`), `incidents` (on `CRITICAL`), `notification_groups`

**Request (`POST /api/alert-rules`):**
```json
{
  "ruleName": "Spillway Tilt Limit",
  "projectId": "1001",
  "siteId": "1001",
  "deviceIds": ["ABCDEF0004"],
  "emails": ["ops@example.com"],
  "parameter": "tilt",
  "operator": ">",
  "criticalThreshold": 2.0,
  "warningThreshold": 1.0,
  "infoThreshold": 0.5,
  "severity": "CRITICAL",
  "enabled": true
}
```

**Response:**
```json
{
  "statusCode": 201,
  "success": true,
  "message": "Alert rule \"Spillway Tilt Limit\" created successfully.",
  "rule": { "id": 1, "ruleName": "Spillway Tilt Limit", "criticalThreshold": 2.0 }
}
```

### 2. Hierarchy & Alarms Feed (`GET /api/alert-rules/hierarchy` | `GET /api/alarms` | `GET /api/alarms/devices` | `POST /api/alarms/generate` | `DELETE /api/alarms/clear`)
- **PostgreSQL Tables:** `projects`, `sites`, `structures`, `devices`, `alarms`, `incidents`, `notification_groups`

**Request (`POST /api/alarms/generate`):**
```json
{
  "deviceIds": ["ABCDEF0004"],
  "parameter": "tilt",
  "severity": "CRITICAL",
  "tiltValue": 2.45,
  "customMessage": "Manual tilt threshold check",
  "recipients": ["ops@example.com"]
}
```

**Response (`GET /api/alarms` `200 OK`):**
```json
{
  "statusCode": 200,
  "summary": { "critical": 1, "major": 0, "minor": 0, "warnings": 0, "total": 1 },
  "alarms": [
    { "id": "ALM-123456-789", "deviceId": "ABCDEF0004", "parameter": "tilt", "severity": "CRITICAL", "status": "ACTIVE" }
  ]
}
```

---

## File: `backend/src/modules/incidents/incidents.routes.js`

*(Every `/api/incidents*` path is mirrored identically as `/api/tickets*`.)*
- **PostgreSQL Table:** `incidents` (`SELECT`/`INSERT`/`UPDATE`/`DELETE`) + writes base64 proof photos to `uploads/tickets/`

### 1. List Tickets (`GET /api/tickets` | `GET /api/incidents`) & Stats (`GET /api/tickets/stats`) & Single (`GET /api/tickets/:id`)
**Request:** Query `?status=OPEN&severity=HIGH&siteId=1001&deviceId=ABCDEF0004&search=crack`  
**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "total": 1,
  "incidents": [ { "id": 1, "incidentCode": "TKT-M123456-789", "title": "Inspect crackmeter", "status": "OPEN", "severity": "HIGH" } ],
  "tickets": [ { "id": 1, "incidentCode": "TKT-M123456-789", "title": "Inspect crackmeter", "status": "OPEN", "severity": "HIGH" } ]
}
```

### 2. Create Ticket (`POST /api/tickets` | `POST /api/incidents`)
**Request:**
```json
{
  "title": "Inspect crackmeter housing",
  "category": "MANUAL",
  "severity": "HIGH",
  "siteId": "1001",
  "structureId": "1001",
  "deviceId": "ABCDEF0004",
  "assignedUserId": 3,
  "assignedUserName": "Field Technician",
  "remarks": "Check cable gland moisture"
}
```
**Response (`201 Created`):**
```json
{
  "statusCode": 201,
  "message": "Ticket created successfully",
  "ticket": { "incidentCode": "TKT-M123456-789", "status": "IN_PROGRESS", "severity": "HIGH" }
}
```

### 3. Assign / Resolve / Close / Reopen / Comment / Patch / Delete
- **`POST /api/tickets/:id/assign`**
  - Request: `{ "assignedUserId": 3, "assignedUserName": "Field Tech", "assignedUserEmail": "tech@example.com", "note": "Urgent check" }`
  - Response (`200 OK`): `{ "statusCode": 200, "message": "Ticket assigned successfully", "ticket": {} }`
- **`POST /api/tickets/:id/resolve`**
  - Request: `{ "siteRemarks": "Cleaned & re-sealed", "correctiveAction": "Gland replaced", "rootCause": "Moisture ingress", "images": ["data:image/png;base64,..."] }`
  - Response (`200 OK`): `{ "statusCode": 200, "message": "Ticket resolution submitted successfully. Awaiting Admin verification.", "ticket": { "status": "RESOLVED" } }`
- **`POST /api/tickets/:id/close`**
  - Request: `{ "adminRemarks": "Verified photo proof" }`
  - Response (`200 OK`): `{ "statusCode": 200, "message": "Ticket approved and closed successfully.", "ticket": { "status": "CLOSED" } }`
- **`POST /api/tickets/:id/reopen`**
  - Request: `{ "adminRemarks": "Need close-up photo" }`
  - Response (`200 OK`): `{ "statusCode": 200, "message": "Ticket re-opened for field technician re-work.", "ticket": { "status": "REOPENED" } }`
- **`POST /api/tickets/:id/comment`**
  - Request: `{ "text": "Dispatching team tomorrow", "images": [] }`
  - Response (`200 OK`): `{ "statusCode": 200, "message": "Comment added successfully", "ticket": {} }`
- **`PATCH /api/incidents/:id`** -> updates `status`, `assignedUser*`, `rootCause`, `correctiveAction`, `notes`
- **`DELETE /api/tickets/:id`** / **`DELETE /api/tickets/clear-all`** -> deletes single row or purges all rows from `incidents`

---

## File: `backend/src/modules/reports/reports.routes.js`

### 1. `GET /api/reports/analytics`
- **PostgreSQL Tables Read:** `devices`, `sites`, `projects`, `telemetry_records` (`ORDER BY timestamp ASC LIMIT 2000`)

**Request:** Query `?deviceId=ABCDEF0004&siteId=1001&fromDate=2026-12-01&toDate=2026-12-10`

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "filters": { "siteId": "1001", "deviceId": "ABCDEF0004", "fromDate": "2026-12-01", "toDate": "2026-12-10" },
  "summary": {
    "totalDataPoints": 54,
    "averageResultantTilt": 0.005,
    "maxResultantTilt": 0.012,
    "maxTotalDisplacement_mm": 0.054,
    "maxVibrationPeak_g": 0.02,
    "averageTemperature_C": 24.5
  },
  "timeSeriesData": [
    { "timestamp": "2026-12-09T10:50:00.000Z", "deviceId": "ABCDEF0004", "xTilt": 0.005, "yTilt": -0.002, "temperature": 24.5 }
  ]
}
```

### 2. `GET /api/reports/tickets`
- **PostgreSQL Table Read:** `incidents`

**Request:** Query `?siteId=1001&status=RESOLVED&fromDate=2026-12-01&toDate=2026-12-10`

**Response (`200 OK`):**
```json
{
  "statusCode": 200,
  "filters": { "siteId": "1001", "status": "RESOLVED" },
  "summary": {
    "totalTickets": 4,
    "criticalCount": 1,
    "openCount": 0,
    "inProgressCount": 0,
    "resolvedCount": 4,
    "closedCount": 0,
    "totalResolutionPhotos": 6
  },
  "tickets": [ { "incidentCode": "TKT-M123456-789", "status": "RESOLVED" } ]
}
```

---

## File: `backend/src/modules/reports/customReports.routes.js` (+ `customReportSchedulerService.js`)

### 1. `GET /api/custom-reports` & `GET /api/custom-reports/:id`
- **PostgreSQL Tables Read:** `custom_report_configs`, `custom_report_entries` (`COUNT(*)`)

**Response (`GET /api/custom-reports` `200 OK`):**
```json
{
  "reports": [
    {
      "id": 1,
      "name": "Tehri Spillway Morning Log",
      "projectId": 1001,
      "siteId": "1001",
      "locationField": "Ch 122+730 Right Abutment",
      "collectionTimes": ["09:00", "18:00"],
      "selectedColumns": ["xTilt", "yTilt", "resultantTilt", "sensorValue", "temperature", "status"],
      "isActive": true,
      "rowCount": 12
    }
  ]
}
```

### 2. `POST /api/custom-reports` & `PUT/PATCH /api/custom-reports/:id` & `DELETE /api/custom-reports/:id`
- **PostgreSQL Tables:** `projects`, `sites` (`SELECT`), `custom_report_configs` (`INSERT` / `UPDATE` / `DELETE`), and `custom_report_entries` (`bulkCreate` if `captureInitialSnapshot: true`; cascades on `DELETE`)

**Request (`POST /api/custom-reports`):**
```json
{
  "name": "Tehri Spillway Morning Log",
  "description": "Daily 09:00 and 18:00 IST readings",
  "projectId": 1001,
  "siteId": "1001",
  "locationField": "Ch 122+730 Right Abutment",
  "deviceIds": ["ABCDEF0004"],
  "sensorIds": ["INST-CRACK-01", "PZ-001"],
  "selectedColumns": ["xTilt", "yTilt", "resultantTilt", "sensorValue", "temperature", "status"],
  "collectionTimes": ["09:00", "18:00"],
  "isActive": true,
  "captureInitialSnapshot": true
}
```

**Response (`201 Created`):**
```json
{
  "report": { "id": 1, "name": "Tehri Spillway Morning Log", "rowCount": 3 },
  "initialInserted": 3
}
```

### 3. `GET /api/custom-reports/:id/rows` & `POST /api/custom-reports/:id/collect`
- **PostgreSQL Tables:** `custom_report_configs`, `custom_report_entries` (`SELECT` paginated / `bulkCreate`), `devices`, `instruments`, `telemetry_records`

**Request (`GET /api/custom-reports/1/rows`):** Query `?fromDate=2026-12-01&toDate=2026-12-11&deviceId=ABCDEF0004&sensorId=INST-CRACK-01&page=1&limit=50&all=false`

**Response (`GET /api/custom-reports/1/rows` `200 OK`):**
```json
{
  "report": { "id": 1, "name": "Tehri Spillway Morning Log", "selectedColumns": ["xTilt", "yTilt", "sensorValue", "status"] },
  "rows": [
    {
      "id": "104",
      "configId": 1,
      "collectedAt": "2026-12-11T03:30:00.000Z",
      "slotKey": "2026-12-11_09:00",
      "source": "SCHEDULED",
      "deviceId": "ABCDEF0004",
      "deviceName": "Joint & Crack Meters",
      "sensorId": "INST-CRACK-01",
      "sensorType": "Crackmeter",
      "status": "NORMAL",
      "readings": { "xTilt": 0.005, "yTilt": -0.002, "sensorValue": 1.24, "sensorUnit": "mm", "temperature": 24.5 }
    }
  ],
  "total": 1,
  "page": 1,
  "totalPages": 1
}
```

**Response (`POST /api/custom-reports/1/collect` `200 OK`):**
```json
{
  "success": true,
  "insertedCount": 3,
  "rowCount": 4,
  "report": { "id": 1, "name": "Tehri Spillway Morning Log", "rowCount": 4 }
}
```

---

## File: `backend/src/modules/notifications/notifications.routes.js`

- **PostgreSQL Table:** `notification_groups` (`SELECT` / `UPDATE recipients, enabled` for `'Emergency Geotechnical Alerts'`)

- **`GET /api/notifications/config`**
  - **Response (`200 OK`):**
  ```json
  {
    "statusCode": 200,
    "smtp": { "host": "smtp.gmail.com", "port": 587, "secure": false, "user": "alerts@...", "from": "alerts@...", "configured": true },
    "autoSendEmail": true,
    "recipients": ["ops@example.com"],
    "primaryGroup": {}
  }
  ```
- **`POST /api/notifications/config`**
  - **Request:** `{ "autoSendEmail": true, "recipients": ["ops@example.com"] }`
  - **Response (`200 OK`):** `{ "statusCode": 200, "success": true, "message": "Notification configuration updated successfully", "autoSendEmail": true, "recipients": ["ops@example.com"] }`
- **`POST /api/notifications/recipients`** -> Request: `{ "email": "new@example.com" }` | Response: `{ "statusCode": 200, "success": true, "recipients": [...] }`
- **`DELETE /api/notifications/recipients/:email`** -> Param `email` | Response: `{ "statusCode": 200, "success": true, "recipients": [...] }`
- **`POST /api/notifications/test-email`** -> Request: `{ "email": "ops@example.com" }` | Response: `{ "statusCode": 200, "success": true, "message": "...", "details": {} }`
- **`GET /api/notifications/verify-smtp`** -> Response: `{ "statusCode": 200, "verification": {} }`

---

## File: `backend/src/modules/maintenance/maintenance.routes.js`

- **PostgreSQL Tables:** `maintenance_records` (`SELECT LIMIT 100` / `INSERT`), `devices` (`UPDATE lifecycleStatus/status/healthScore` on `CALIBRATION`, or `battery` on `BATTERY_REPLACEMENT`)

**Request (`POST /api/maintenance`):**
```json
{
  "deviceId": "ABCDEF0004",
  "type": "CALIBRATION",
  "technicianName": "Ravi",
  "notes": "Quarterly inclinometer zero verification",
  "nextDueDate": "2027-06-01",
  "certificateUrl": ""
}
```
**Response (`201 Created`):**
```json
{
  "statusCode": 201,
  "message": "Maintenance log created",
  "record": { "id": 1, "deviceId": "ABCDEF0004", "type": "CALIBRATION", "technicianName": "Ravi" }
}
```

---

## File: `backend/src/modules/subscriptions/subscriptions.routes.js`

- **PostgreSQL Tables Read:** `plans`, `subscriptions`, `organizations`
- **`GET /api/subscriptions/plans`** -> `{ "statusCode": 200, "plans": [ { "id": 1, "name": "Enterprise", "priceMonthly": 499 } ] }`
- **`GET /api/subscriptions/current`** -> `{ "statusCode": 200, "subscription": { "organizationId": 1001, "Plan": {}, "Organization": {} } }`
- **`GET /api/subscriptions`** *(requires `SUPER_ADMIN`)* -> `{ "statusCode": 200, "subscriptions": [...] }`

---

## File: `backend/src/server.js` & `backend/src/websocket/websocket.service.js`

### 1. `GET /health` & `GET /uploads/*`
**Response (`GET /health` `200 OK`):**
```json
{
  "status": "OK",
  "service": "Tiltmeter 360 Multi-Threaded API Server",
  "mode": "multi-thread-cluster",
  "workerId": 1,
  "pid": 14384,
  "activeThreads": 4,
  "hardwareCores": 8,
  "timestamp": "2026-12-12T07:00:00.000Z"
}
```

### 2. WebSocket Live Stream (`WS /api/ws/telemetry` | `WS /api/ws/telemetry/:deviceId` | `/ws/*`)
- **PostgreSQL Table Read:** `telemetry_records` (`SELECT` latest point on initial socket open, `SUBSCRIBE`, or `REQUEST_LATEST`)

**Client -> Server Frame:**
```json
{ "type": "SUBSCRIBE_DEVICE", "deviceId": "ABCDEF0004" }
```

**Server -> Client Frame (`TELEMETRY_UPDATE` / `ALARM_TRIGGERED`):**
```json
{
  "type": "TELEMETRY_UPDATE",
  "timestamp": "2026-12-09T10:50:00.000Z",
  "data": {
    "deviceId": "ABCDEF0004",
    "xTilt": 0.005,
    "yTilt": -0.002,
    "resultantTilt": 0.005,
    "rawPayload": {}
  }
}
```
