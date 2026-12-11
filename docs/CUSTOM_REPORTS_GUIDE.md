# Custom Scheduled Reports — Architecture, PostgreSQL Schema, APIs & Frontend Data Flow

This document explains how **Custom Scheduled Reports** work end-to-end across PostgreSQL, the Fastify backend cluster, the daily IST snapshot scheduler, and the separate frontend report pages.

---

## 1. Architecture Overview (Option A — Config Registry + Snapshot Entries)

Instead of running runtime `CREATE TABLE` DDL per report, the platform manages all dynamically configured report tables cleanly using two indexed PostgreSQL tables synced by Sequelize:

1. **`custom_report_configs`** ([CustomReportConfig.js](../backend/src/models/CustomReportConfig.js))
   Stores each user-defined report configuration:
   - Scope metadata: `organizationId`, `projectId`, `projectName`, `siteId`, `siteName`, `structureId`, `locationField`
   - Target hardware: `deviceIds` (`JSONB` array), `sensorIds` (`JSONB` array)
   - Dynamic columns: `selectedColumns` (`JSONB` array of column keys, e.g. `["xTilt", "yTilt", "resultantTilt", "totalDisplacement", "sensorValue", "temperature", "status"]`)
   - Schedule: `collectionTimes` (`JSONB` array of IST `HH:mm` daily slots, e.g. `["09:00", "18:00"]`), `timezone` (`"Asia/Kolkata"`), `isActive`, `lastCollectedAt`, `lastCollectedSlot`

2. **`custom_report_entries`** ([CustomReportEntry.js](../backend/src/models/CustomReportEntry.js))
   Stores every scheduled or manually triggered point-in-time snapshot row:
   - Foreign key link: `configId` → `custom_report_configs.id` (`ON DELETE CASCADE`)
   - Timing & origin: `collectedAt`, `slotKey` (e.g. `"2026-12-11_09:00"`), `source` (`"SCHEDULED"` | `"MANUAL"`)
   - Target identification: `projectId`, `siteId`, `locationField`, `deviceId`, `deviceName`, `sensorId`, `sensorType`, `status`
   - Captured telemetry payload: `readings` (`JSONB`) holding all extracted device & sensor parameters (`xTilt`, `yTilt`, `zTilt`, `resultantTilt`, `xDisplacement`, `yDisplacement`, `totalDisplacement`, `sensorValue`, `sensorUnit`, `rawValue`, `rawUnit`, `channelCode`, `vibrationRMS`, `vibrationPeak`, `temperature`, `batteryVoltage`, `csq`, `motionClassification`, `packetTimestamp`)

Associations are registered in [models/index.js](../backend/src/models/index.js), and both tables are registered in `EXPECTED_TABLES` inside [seed.js](../backend/src/db/seed.js) and synced safely via `ensureCustomReportTables()` on startup.

---

## 2. Cluster-Safe Daily IST Collection Scheduler

File: [customReportSchedulerService.js](../backend/src/services/customReportSchedulerService.js)

In [server.js](../backend/src/server.js), the backend runs either as a **Cluster Primary + N Worker Processes** or a **Standalone single process**.
To prevent duplicate snapshot rows when multiple Fastify worker processes are active, `startCustomReportScheduler()` is started **only inside the Primary process (or Standalone mode)** alongside `startTelemetrySimulator()`, and cleanly stopped via `stopCustomReportScheduler()` on `SIGINT`/`SIGTERM`.

### How Snapshot Collection Works Every 30 Seconds
1. `runSchedulerTick()` computes the current IST date (`YYYY-MM-DD`) and time (`HH:mm`) in `Asia/Kolkata`, producing `slotKey = "<YYYY-MM-DD>_<HH:mm>"`.
2. Queries all `CustomReportConfig` rows where `isActive = true`.
3. Matches configs whose `collectionTimes` array includes the current `HH:mm`.
4. Checks idempotency guards (`cfg.lastCollectedSlot === slotKey` and `CustomReportEntry.findOne({ where: { configId: cfg.id, slotKey } })`) so a tick or server restart within the same minute never inserts duplicates.
5. Calls `collectCustomReportSnapshot(cfg, { slotKey, source: 'SCHEDULED' })`:
   - Resolves `Instrument` records for `sensorIds` and `Device` records for `deviceIds` + parent devices.
   - Falls back to all site/project devices if neither `deviceIds` nor `sensorIds` was narrowed.
   - Looks up the latest telemetry record from `inMemoryTelemetryStore` and `TelemetryRecord` (`ORDER BY timestamp DESC`), including nested multi-sensor array entries in `rawPayload.sensors`.
   - Bulk-inserts one `CustomReportEntry` row per selected device and per selected sensor into `custom_report_entries`, and updates `lastCollectedAt` and `lastCollectedSlot` on `custom_report_configs`.

---

## 3. Backend REST API Reference

Route module: [customReports.routes.js](../backend/src/modules/reports/customReports.routes.js)
Registered in [server.js](../backend/src/server.js). All routes enforce JWT `authenticate` and `tenantScopeGuard()` (`organizationId`, `projectId`, `siteId` isolation). Write/collect endpoints also require `authorize(['SUPER_ADMIN', 'ORG_ADMIN', 'PROJECT_ADMIN', 'PROJECT_MANAGER', 'SITE_ADMIN'])`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/custom-reports` | List all configured custom report tables scoped to the caller, including aggregated `rowCount`. |
| `GET` | `/api/custom-reports/:id` | Fetch a single custom report configuration and its `rowCount`. |
| `POST` | `/api/custom-reports` | Create a new custom report config. Set `"captureInitialSnapshot": true` to immediately capture the first snapshot on save. |
| `PUT` / `PATCH` | `/api/custom-reports/:id` | Update table metadata, devices, sensors, columns, daily `collectionTimes`, or toggle `isActive`. |
| `DELETE` | `/api/custom-reports/:id` | Delete a custom report config and all its `custom_report_entries` rows. |
| `GET` | `/api/custom-reports/:id/rows` | Query collected snapshot rows with optional `fromDate`, `toDate`, `deviceId`, `sensorId`, `page`, `limit`, or `all=true`. |
| `POST` | `/api/custom-reports/:id/collect` | Trigger an immediate `MANUAL` snapshot collection into PostgreSQL. |

### Example `POST /api/custom-reports` Request Body
```json
{
  "name": "Tehri Spillway Morning Log",
  "description": "Daily 09:00 and 18:00 IST readings for spillway tiltmeter and piezometers",
  "projectId": 1,
  "siteId": "TEHRI-SITE-01",
  "structureId": "STR-01",
  "locationField": "Ch 122+730 Right Abutment",
  "deviceIds": ["ABCDEF0004"],
  "sensorIds": ["INST02", "INST-CRACK-01"],
  "selectedColumns": [
    "xTilt",
    "yTilt",
    "resultantTilt",
    "totalDisplacement",
    "sensorValue",
    "temperature",
    "status"
  ],
  "collectionTimes": ["09:00", "18:00"],
  "isActive": true,
  "captureInitialSnapshot": true
}
```

### Example `GET /api/custom-reports/:id/rows` Response
```json
{
  "report": {
    "id": 1,
    "name": "Tehri Spillway Morning Log",
    "selectedColumns": ["xTilt", "yTilt", "resultantTilt", "sensorValue", "status"],
    "collectionTimes": ["09:00", "18:00"]
  },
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
      "readings": {
        "xTilt": 0.005,
        "yTilt": -0.002,
        "resultantTilt": 0.005,
        "sensorValue": 1.24,
        "sensorUnit": "mm",
        "temperature": 24.5
      }
    }
  ],
  "total": 1,
  "page": 1,
  "totalPages": 1
}
```

---

## 4. Frontend Multi-Page Structure & Data Flow

All custom report workflows are split into **separate lazy-loaded pages** registered in [App.jsx](../frontend/src/App.jsx) and exposed directly inside the expandable **Reports** section in [Sidebar.jsx](../frontend/src/components/Sidebar.jsx):

1. **Telemetry & Tickets** (`/reports`)
2. **Custom Report Tables** (`/reports/custom`)
3. **Create Custom Report** (`/reports/custom/new`)

The existing [ReportsPage.jsx](../frontend/src/pages/ReportsPage.jsx) (`/reports`) also retains a **Custom Reports** navigation button in its header switcher:

| Route | Component | Purpose |
| --- | --- | --- |
| `/reports` | [ReportsPage.jsx](../frontend/src/pages/ReportsPage.jsx) | Existing Telemetry Report & Tickets Report page + **Custom Reports** switcher link. |
| `/reports/custom` | [CustomReportsListPage.jsx](../frontend/src/pages/CustomReportsListPage.jsx) | Directory of all configured custom report tables, row counts, schedule status toggle, **View Data**, **Run Snapshot**, **Export PDF**, **Edit**, **Delete**. |
| `/reports/custom/new` | [CustomReportBuilderPage.jsx](../frontend/src/pages/CustomReportBuilderPage.jsx) | Dynamic builder: `Project -> Site -> Structure/Location Field`, multi-select `Devices` & `Sensors`, daily IST time slots, dynamic column checkboxes & live table header preview. |
| `/reports/custom/:id/edit` | [CustomReportBuilderPage.jsx](../frontend/src/pages/CustomReportBuilderPage.jsx) | Re-uses the builder page prefilled from `GET /api/custom-reports/:id` to update an existing report config. |
| `/reports/custom/:id` | [CustomReportViewerPage.jsx](../frontend/src/pages/CustomReportViewerPage.jsx) | Dynamic table viewer rendering `report.selectedColumns`, date/device/sensor filters, pagination, **Collect Now**, **Export CSV**, and **Export PDF** (`exportCustomReportPDF`). |

### Frontend End-to-End Data Flow
```text
[ReportsPage (/reports)]
   └── Click "Custom Reports" ──▶ [CustomReportsListPage (/reports/custom)]
                                     │
         GET /api/custom-reports ◀───┼───▶ Displays saved report tables + row counts
                                     │
   ├── Click "+ Create Custom Report" ──▶ [CustomReportBuilderPage (/reports/custom/new)]
   │      ├── Loads Projects, Sites, Structures, Devices & Instruments via apiClient
   │      ├── Filters Sites by Project; Devices by Project/Site; Sensors by Devices/Site
   │      └── Submit ──▶ POST /api/custom-reports ──▶ Redirects to /reports/custom/:id
   │
   └── Click "View Data" ──▶ [CustomReportViewerPage (/reports/custom/:id)]
          ├── GET /api/custom-reports/:id/rows (paginated & filtered)
          ├── Maps dynamic columns via customReportColumns.js
          ├── "Collect Now" ──▶ POST /api/custom-reports/:id/collect
          ├── "Export CSV"  ──▶ Fetches all=true rows and downloads UTF-8 BOM CSV
          └── "Export PDF"  ──▶ Fetches all=true rows ──▶ exportCustomReportPDF (jsPDF)
```

### Shared Frontend Utilities
- [apiClient.js](../frontend/src/api/apiClient.js): `getCustomReports`, `getCustomReport`, `createCustomReport`, `updateCustomReport`, `deleteCustomReport`, `getCustomReportRows`, `collectCustomReportSnapshot`
- [customReportColumns.js](../frontend/src/utils/customReportColumns.js): Centralized column metadata, group categorization, and cell formatters shared across Builder preview, Table Viewer, CSV export, and PDF export
- [reportPdfExporter.js](../frontend/src/utils/reportPdfExporter.js): `exportCustomReportPDF` renders landscape A4 PDFs with clean white metadata header cards, blue table column headers (`rgb(37, 99, 235)`), and multi-page footers via `jspdf` + `jspdf-autotable`
