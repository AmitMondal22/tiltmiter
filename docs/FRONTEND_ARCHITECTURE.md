# Frontend Architecture & Real-Time UI Guide

**Application:** Tiltmeter 360 (`frontend`)  
**Runtime Stack:** React `^19.2.8` · Vite `^8.2.0` (`@rolldown/plugin-babel` + `babel-plugin-react-compiler`) · React Router `^7.18.2` · Tailwind CSS `^4.3.3` · Three.js `^0.185.1` · Recharts `^3.10.1` · Leaflet `^1.9.4` · MapLibre GL `^6.16.0` · jsPDF `^4.2.1` + `jspdf-autotable ^5.0.9` · Lucide React `^1.32.0`

---

## 1. High-Level Frontend Architecture

The frontend is a code-split React 19 Single-Page Application (SPA) served by Vite, communicating with the Fastify backend over REST (`apiClient.js`) and live WebSockets (`telemetryManager.js`). Route-level lazy loading (`React.lazy` + `Suspense`) isolates heavy Three.js GLB viewers, Leaflet/MapLibre GIS maps, Recharts time-series canvases, and jsPDF exporters into dedicated chunks.

```mermaid
flowchart TB
    Entry["main.jsx -> App.jsx<br/>AuthProvider + InstrumentationProvider + Router"]
    Layout["MainLayout<br/>Sidebar + Theme Scope (Dark / Light) + Routes"]
    API["apiClient.js<br/>REST Client + JWT Refresh + Asset URL Helper"]
    WS["telemetryManager.js<br/>Singleton WebSocket Subscriber + 25s Heartbeat"]
    Parser["telemetryHelper.js<br/>parseTelemetry() Schema v2 + Tilt Math"]

    subgraph FeaturePages["Lazy-Loaded Feature Modules"]
        Dash["DashboardPage (GIS Map + InSAR + Telemetry Drawer)"]
        Twin["DigitalTwinViewerPage (Three.js GLB + 3D Sensors & LEDs)"]
        Inst["Instrumentation Pages (5-Stage Workflow)"]
        Trends["TrendsPage & DeviceDetailPage (Recharts Time-Series)"]
        Reports["ReportsPage + CustomReportsList / Builder / Viewer"]
        Ops["AlarmsPage, TicketsPage, Projects, Sites, Structures, Users"]
    end

    Entry --> Layout
    Layout --> Dash & Twin & Inst & Trends & Reports & Ops
    Dash & Twin & Inst & Trends & Reports & Ops --> API
    Dash & Twin & Trends --> WS
    WS --> Parser
```

---

## 2. Frontend Directory Structure

```text
frontend/src/
├── App.jsx                            # Auth gating, theme manager, lazy routes & MainLayout shell
├── index.css                          # Tailwind v4 setup + global light/dark (.app-theme-scope) styles
├── api/
│   └── apiClient.js                   # Centralized fetch wrapper, JWT auth, WS URL resolver, domain APIs
├── context/
│   ├── AuthContext.jsx                # JWT session, user profile, org logo cache, login/logout
│   └── InstrumentationContext.jsx     # 30 instrument types, channels, calibration, install, commissioning
├── services/
│   └── telemetryManager.js            # Auto-connect/disconnect WebSocket client & per-device dispatch
├── utils/
│   ├── telemetryHelper.js             # Schema v2 extraction, D = L*tan(Δθ), formatting helpers
│   ├── twinSensorHelper.js            # Merges Device nodes + Instrument sensors (sensors[]) for 3D UI
│   ├── twin3dModels.js                # Procedural Three.js tiltmeter/sensor meshes, LED blink profiles
│   ├── customReportColumns.js         # Shared dynamic column metadata for custom reports & exports
│   ├── reportPdfExporter.js           # Client-side jsPDF report generators (Telemetry, Tickets, Custom)
│   ├── device2dIcons.js               # 2D SVG/canvas markers for devices on GIS/UI views
│   ├── kmlParser.js / insarParser.js / coordinateHelper.js / dateHelper.js / siteHelper.js
├── components/
│   ├── Sidebar.jsx                    # Collapsible nav with Project & Site, Devices, Instrumentation & Reports
│   ├── DigitalTwinGlbViewer.jsx       # Interactive Three.js GLB terrain viewer (Orbit / FPS / TPS)
│   ├── DigitalTwinSensorPopup.jsx     # Compact sensor card & sparkline popup inside 3D Twin
│   ├── LocationMapView.jsx / AssetsMapView.jsx / MapSidebar.jsx / MapPicker.jsx / DeviceLocationPickerModal.jsx
│   ├── TiltmeterChartsRow.jsx / UnifiedTelemetryChart.jsx / TiltDirectionCompass.jsx / TiltPositionVisualizer.jsx
│   ├── MergedSensorDataDrawer.jsx / AlarmSummaryWidget.jsx / SensorHealthWidget.jsx / RecentEventsWidget.jsx
│   └── InstrumentationShared.jsx / PageHeader.jsx / FooterBar.jsx / SkeletonLoader.jsx / LoginModal.jsx
└── pages/
    ├── DashboardPage.jsx
    ├── DigitalTwinPage.jsx / DigitalTwinFormPage.jsx / DigitalTwinViewerPage.jsx
    ├── DevicesPage.jsx / DeviceAllocationPage.jsx / DeviceConfigurationPage.jsx / DeviceDetailPage.jsx
    ├── TrendsPage.jsx / ReportsPage.jsx / CustomReportsListPage.jsx / CustomReportBuilderPage.jsx / CustomReportViewerPage.jsx
    ├── AlarmsPage.jsx / TicketsPage.jsx / OrganizationsPage.jsx / ProjectsPage.jsx / SitesPage.jsx / SiteDetailPage.jsx
    ├── StructuresPage.jsx / StructureDetailPage.jsx / UsersPage.jsx / KmlMappingPage.jsx / SettingsPage.jsx / LoginPage.jsx
    └── instrumentation/               # InstrumentRegistration, ChannelMapping, CalibrationUnits, InstallationLocation, TestingCommissioning
```

---

## 3. State Management, Routing & Theme Architecture

### Global Context Providers (`frontend/src/App.jsx`)
1. **`AuthProvider` (`context/AuthContext.jsx`)**:
   - Persists JWT (`tiltmeter_jwt_token`), refresh token (`tiltmeter_refresh_token`), user object (`tiltmeter_user`), and organization branding (`tiltmeter_org_logo`, `tiltmeter_org_name`) in `localStorage`.
   - Validates session on startup via `getUserProfile()` and falls back cleanly on expired tokens.
2. **`InstrumentationProvider` (`context/InstrumentationContext.jsx`)**:
   - Houses the 30-sensor `INSTRUMENT_TYPES` catalog (`Piezometer`, `Tiltmeter`, `Crackmeter`, `Load cell`, `In-place inclinometer`, `Rockfall sensor`, etc.), compatible interfaces (`Vibrating wire`, `Wheatstone bridge`, `RS485 / Modbus`, `4-20 mA`, etc.), default engineering units, and state for channels, calibrations, installations, and commissioning checklists.
3. **`MainLayout` & Global Theme (`App.jsx` + `index.css`)**:
   - Manages light/dark mode (`inclinox_theme` in `localStorage`) via `.app-theme-scope.dark` on the root shell and dark palette rules (`bg-[#0b0c0e]`, `dark:bg-zinc-900`, `dark:border-zinc-800`).
   - Renders `Sidebar.jsx` with collapsible dropdown groups: **Project & Site**, **Devices**, **Instrumentation**, and **Reports** (`Telemetry & Tickets`, `Custom Report Tables`, `Create Custom Report`).

### Complete Client Route Map (`App.jsx`)
| Route(s) | Page Component | Responsibility |
| --- | --- | --- |
| `/`, `/dashboard` | `DashboardPage` | Site GIS map, device markers, InSAR overlays, live telemetry drawer |
| `/digital-twin`, `/digital-twin/new`, `/digital-twin/:id/edit`, `/digital-twin/:id` | `DigitalTwinPage`, `DigitalTwinFormPage`, `DigitalTwinViewerPage` | 3D `.glb` digital twin library, pin placement, live sensor telemetry |
| `/devices`, `/devices/registration`, `/devices/allocation`, `/devices/configuration`, `/devices/:deviceId` | `DevicesPage`, `DeviceAllocationPage`, `DeviceConfigurationPage`, `DeviceDetailPage` | Hardware fleet management, settings sync, detailed charts |
| `/instrumentation/registration`, `channel-mapping`, `calibration`, `installation`, `commissioning` | `pages/instrumentation/*` | 5-step geotechnical sensor setup & 8-channel datalogger mapping |
| `/trends`, `/history` | `TrendsPage` | Historical telemetry charting & CSV export (`1h`, `6h`, `24h`, `7d`, custom) |
| `/reports` | `ReportsPage` | Standard Telemetry Reports & Incident/Tickets Reports (CSV + PDF) |
| `/reports/custom`, `/reports/custom/new`, `/reports/custom/:id/edit`, `/reports/custom/:id` | `CustomReportsListPage`, `CustomReportBuilderPage`, `CustomReportViewerPage` | Dynamic custom scheduled report tables directory, builder & viewer |
| `/organizations`, `/projects`, `/sites`, `/sites/:siteId`, `/structures`, `/structures/:structureId`, `/users`, `/alarms`, `/tickets`, `/kml-mapping`, `/settings`, `/login` | Feature Pages | Multi-tenant hierarchy, alerts, tickets, KML GIS mapping & auth |

---

## 4. Real-Time Data Flow: From Device Packet to UI Components

```mermaid
sequenceDiagram
    participant API as apiClient.js
    participant TM as telemetryManager.js
    participant Helper as telemetryHelper.js / twinSensorHelper.js
    participant UI as Dashboard / 3D Twin / Charts

    UI->>API: Initial hydrate: getDevices(), getInstruments(), getTelemetryHistory()
    API-->>UI: Device records + Instrument latestTelemetry + Historical series
    UI->>TM: telemetryService.subscribe(callback, deviceId)
    TM->>TM: Auto-connect WS (/api/ws/telemetry/:deviceId) when subscribers >= 1
    Note over TM: Sends SUBSCRIBE_DEVICE + REQUEST_LATEST + 25s PING heartbeat
    TM-->>UI: On TELEMETRY_UPDATE -> parseTelemetry(data) -> callback(parsed)
    UI->>Helper: Merge device telemetry + nested rawPayload.sensors[]
    Helper-->>UI: Update 2D markers, 3D hardware LEDs, sensor popups & live charts
    Note over UI,TM: Last subscriber unmounts -> telemetryService.disconnect()
```

### Key Frontend Data Components
1. **API Layer (`frontend/src/api/apiClient.js`)**:
   - Derives `API_BASE_URL` (supporting `VITE_API_BASE_URL` or local port `5001/api`) and `getWsUrl()` (`ws://` / `wss://` or `VITE_WS_URL`).
   - Attaches Bearer JWT headers, deduplicates concurrent token refreshes via `refreshSubscribers`, and normalizes `/uploads/*` paths with `formatAssetUrl()`.
2. **Lifecycle-Managed WebSocket Singleton (`frontend/src/services/telemetryManager.js`)**:
   - Connects lazily on the 1st active subscriber, routes incoming `TELEMETRY_UPDATE` frames only to matching `deviceId` listeners, runs exponential-backoff reconnection (up to `8000ms`), and automatically closes the socket when all subscribing pages unmount.
3. **Multi-Sensor Merging & 3D Twin Pipeline (`twinSensorHelper.js` + `DigitalTwinGlbViewer.jsx` + `DigitalTwinSensorPopup.jsx` + `twin3dModels.js`)**:
   - Combines `Device` nodes with registered `Instrument` sensors (`sensors[]` inside `rawPayload` for `INST-CRACK-01`, `INST02`, `PZ-001`) so clicking a datalogger expands its connected sensors, toggles connection lines, updates transparent-enclosure hardware LED blink states (`getDeviceDataLedProfile()`), and displays compact telemetry popups with 24h charts.
4. **GIS Map & InSAR Analytics (`LocationMapView.jsx`, `MapSidebar.jsx`, `insarParser.js`)**:
   - Combines Leaflet and MapLibre GL views with interactive vector arrows, uploaded KML boundary layers (`kmlParser.js`), and InSAR surface displacement/velocity heat-point analysis.
5. **Reporting & PDF Generation (`ReportsPage.jsx`, `CustomReportsListPage.jsx`, `CustomReportBuilderPage.jsx`, `CustomReportViewerPage.jsx`, `reportPdfExporter.js`)**:
   - Renders configurable tables (`customReportColumns.js`) and builds landscape A4 PDFs directly in the browser via `jsPDF` + `jspdf-autotable` alongside UTF-8 BOM CSV downloads.

---

## 5. Planned Frontend Support for High-Frequency Time-Series Queries

As the backend moves from unpartitioned rows to **TimescaleDB hypertables + `sensor_telemetry_readings` + continuous aggregates**, the frontend data layer will align with three targeted upgrades:

1. **Direct Per-Sensor History Fetching (`apiClient.js`, `DigitalTwinSensorPopup.jsx`, `TrendsPage.jsx`)**:
   - Switch sensor popups and instrument trend views from filtering `device` telemetry (`rawPayload.sensors`) to calling a dedicated lightweight `GET /api/instruments/:instrumentId/telemetry` endpoint backed by the `sensor_telemetry_readings` hypertable.
2. **Bucket-Aware Chart Resolution (`TrendsPage.jsx`, `DeviceDetailPage.jsx`, `TiltmeterChartsRow.jsx`)**:
   - Pass explicit resolution hints (e.g., `bucket=auto` or viewport width in pixels) for `24h`, `7d`, `30d`, and `90d` queries so the backend serves TimescaleDB continuous aggregate buckets (`1m` / `15m` / `1h` / `1d`) instead of truncating at `limit: 2000`.
   - Render `min` / `avg` / `max` band series cleanly in Recharts for multi-week windows without browser DOM/canvas lag.
3. **Selective Column Payloads & Cursor Pagination (`ReportsPage.jsx`, `CustomReportViewerPage.jsx`)**:
   - Request only the columns active in `paramCategory` or `selectedColumns` (`fields=...`) rather than full `rawPayload` JSONB objects, and preserve fast React rendering via paginated table slices + asynchronous CSV/PDF export fetches.
