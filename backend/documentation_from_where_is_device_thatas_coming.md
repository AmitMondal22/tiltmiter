and in which which apis and in which which tables  the   datas are been inserted 

Here is the exact mapping of which API endpoint writes into which PostgreSQL table(s) across devices, live packets, sensors/instruments, channels, and 3D digital twins:

1. Live Telemetry Packet Ingestion (POST from Hardware / Datalogger)

File: ingestion.routes.js → telemetryStore.js

API Endpoint	PostgreSQL Table(s) Written	Action & Data Saved
POST /:deviceId
POST /api/telemetry/ingest/:deviceId
POST /api/telemetry/ingest
POST /api/ingest	1. devices (auto-insert / update)	Ensures the device exists via Device.findOrCreate, then updates latest live state: xTilt, yTilt, zTilt, yaw, resultantTilt, xDisplacement, yDisplacement, totalDisplacement, temperature, battery, signalStrength, status, lastSeen, schemaVersion, motionClassification, alarmActive, rockfallDeltaPeak, vibrationPeak, monitoringSettings. (Never overwrites latitude/longitude.)
(same 4 endpoints)	2. telemetry_records (insert / upsert)	Inserts a full time-series row (TelemetryRecord.create, or updates on (deviceId, timestamp) conflict): all extracted numeric columns + JSONB groups (acceleration, accelerationCurrent, accelerationReference, accelerationDelta, gyroscope, tilt, angleReference, angleCurrent, angleDelta, vibration, displacement, environment, power, network, calibration, rockfallAlarm, motionEvent, monitoringSettings, units) + full unaltered rawPayload.

(Note: when AUTO_ALERTS_ENABLED=true, evaluateTelemetryAlerts also evaluates alert rules; additionally telemetrySimulatorService.js calls processAndSaveTelemetry every 16 minutes of device silence, inserting into telemetry_records and updating devices.)

2. Device Registration & Configuration APIs

File: devices.routes.js

API Endpoint	PostgreSQL Table(s) Written	Action & Data Saved
POST /api/devices	devices	Inserts a new device/datalogger (id, name, siteId, structureId, projectId, organizationId, serialNumber, status, battery, signalStrength, lifecycleStatus, imei, simNumber, structureType, floorPierTower, installationPoint, elevation, latitude, longitude, baselineTilt, baselineRoll, baselinePitch, sleep_count, wake_count, calibrate, category, deviceModel, communicationType, networkIdentity, monitoringSettings, imageUrl).
PUT /api/devices/:id	devices	Updates device metadata, site/project allocation, network settings, or monitoringSettings.
PUT /api/equipment/:deviceId/location	devices	Updates latitude and longitude (instrumentation.routes.js).
3. Sensor / Instrument & Channel Mapping APIs

File: instrumentation.routes.js

API Endpoint	PostgreSQL Table(s) Written	Action & Data Saved
POST /api/instruments	1. instruments (insert)
2. instrument_calibrations (insert)
3. instrument_installations (insert)
4. commissioning_checklists (insert)	Creates the master sensor record (id, organizationId, projectId, siteId, instrumentType, serialNumber, manufacturer, associatedDeviceId, latitude, longitude, thresholds, status: 'REGISTERED') plus default calibration, installation, and checklist rows.
PUT /api/instruments/:id	1. instruments (update)
2. datalogger_channels (update)	Updates instrumentType, serialNumber, manufacturer, associatedDeviceId. Clears old channel links in datalogger_channels if the parent datalogger changed.
PUT /api/instruments/:id/thresholds	instruments	Updates JSONB thresholds (warning, critical, unit).
GET /api/dataloggers/:deviceId/channels	datalogger_channels	Auto-inserts default CH 1..CH 8 rows for dataloggerDeviceId if none exist yet.
PUT /api/dataloggers/:deviceId/channels	1. datalogger_channels (insert/update)
2. instruments (update)	Maps each channelCode (CH 1..CH 8) to instrumentId & interfaceType, and syncs Instrument.associatedDeviceId + Instrument.status (MAPPED / REGISTERED).
PUT /api/instruments/:id/calibration	1. instrument_calibrations (upsert)
2. instruments (update status)	Saves rawUnit, engineeringUnit, method, zeroReading, coefficients, tempCorrection, calibrationDate, calibratedBy; advances status to CALIBRATED.
PUT /api/instruments/:id/installation	1. instrument_installations (upsert)
2. instruments (update lat/lng/status)	Saves siteZone, chainage, depthM, latitude, longitude, elevationM, installationDate, photoUrls; advances status to INSTALLED.
POST /api/instruments/:id/commissioning	1. commissioning_checklists (update)
2. instruments (update status)	Confirms checklist items (confirmed, confirmedBy, confirmedAt); marks instrument COMMISSIONED once all checks pass.
DELETE /api/instruments/:id	1. datalogger_channels (clear)
2. instruments (delete)	Unlinks instrument from datalogger_channels and deletes the instruments row.
4. Digital Twin & 3D Sensor Placement APIs

File: digitalTwins.routes.js

API Endpoint	PostgreSQL Table Written	Action & Data Saved
POST /api/digital-twins
PUT /api/digital-twins/:id	digital_twins	Creates or updates the Digital Twin metadata, site assignment, .glb file reference, and assigned sensor list.
PATCH /api/digital-twins/:id/devices	digital_twins	Saves placed 3D coordinates (x, y, z, scale, deviceId, isInstrument, etc.) for both devices (ABCDEF0004) and child sensors (INST02, INST-CRACK-01) inside the twin's JSONB devices mapping.