import React, { useState, useEffect } from 'react';
import { useInstrumentation } from '../../context/InstrumentationContext';
import {
  InstrumentIcon,
  InstrumentationHeader,
  InstrumentationFooterNav,
} from '../../components/InstrumentationShared';
import MapPicker from '../../components/MapPicker';

function haversineMeters(lat1, lon1, lat2, lon2) {
  const [a1, o1, a2, o2] = [lat1, lon1, lat2, lon2].map(Number);
  if (![a1, o1, a2, o2].every(Number.isFinite)) return null;
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(a2 - a1);
  const dLon = toRad(o2 - o1);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a1)) * Math.cos(toRad(a2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s)));
}

export default function InstallationLocationPage() {
  const {
    projectContext,
    devices,
    dataloggers,
    instruments,
    installations,
    selectedInstrument: selectedId,
    setSelectedInstrument: setSelectedId,
    refreshInstrumentation,
    updateInstallation,
  } = useInstrumentation();

  useEffect(() => {
    refreshInstrumentation();
  }, [refreshInstrumentation]);

  const [form, setForm] = useState({
    siteZone: 'Section A',
    chainage: 'KM 12+450',
    depthM: '8.0',
    latitude: '27.0680',
    longitude: '88.2650',
    elevationM: '1740',
    installationDate: '2026-11-28',
  });

  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    const existing = installations[selectedId];
    if (existing) {
      setForm({
        siteZone: existing.siteZone || 'Section A',
        chainage: existing.chainage || 'KM 12+450',
        depthM: existing.depthM || '8.0',
        latitude: existing.latitude || '',
        longitude: existing.longitude || '',
        elevationM: existing.elevationM || '1740',
        installationDate: existing.installationDate || new Date().toISOString().slice(0, 10),
      });
    }
  }, [selectedId, installations]);

  const activeInst = instruments.find(i => i.id === selectedId) || instruments[0];
  const associatedLogger =
    (activeInst?.associatedDevice && activeInst.associatedDevice !== 'Unassigned'
      ? devices.find(d => d.id === activeInst.associatedDevice)
      : null) || null;
  const loggerMarkers = (associatedLogger ? [associatedLogger] : dataloggers).filter(
    d => d?.latitude != null && d?.longitude != null
  );
  const mapLat = form.latitude || associatedLogger?.latitude || 27.0680;
  const mapLng = form.longitude || associatedLogger?.longitude || 88.2650;
  const distanceM =
    associatedLogger?.latitude != null &&
    associatedLogger?.longitude != null &&
    form.latitude &&
    form.longitude
      ? haversineMeters(associatedLogger.latitude, associatedLogger.longitude, form.latitude, form.longitude)
      : null;

  const handleSavePreview = async () => {
    if (!selectedId) return;
    try {
      await updateInstallation(selectedId, form);
      setSavedMsg(`Installation record saved for ${selectedId}.`);
    } catch (err) {
      setSavedMsg(err.message || 'Error saving installation.');
    }
    setTimeout(() => setSavedMsg(''), 3000);
  };

  const cardCls = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4';
  const inputCls = 'w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500';

  return (
    <div className="max-w-7xl mx-auto space-y-4 font-sans">
      <InstrumentationHeader
        breadcrumb="Instrumentation / Installation & Location"
        title="Installation & Location"
        subtitle="Record the physical installation and georeferenced position."
        projectContext={projectContext}
      />

      {/* Card 1: Installation Record */}
      <div className={cardCls}>
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          INSTALLATION RECORD
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">Instrument</label>
            <select
              value={selectedId}
              onChange={e => setSelectedId(e.target.value)}
              className={inputCls}
            >
              {instruments.length === 0 ? (
                <option value="">No instruments registered</option>
              ) : (
                instruments.map(i => (
                  <option key={i.id} value={i.id}>{i.id}</option>
                ))
              )}
            </select>
            {activeInst && (
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 pt-0.5">
                <InstrumentIcon type={activeInst.type} size="sm" />
                <span>{activeInst.id}</span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">Site / zone</label>
            <input
              type="text"
              value={form.siteZone}
              onChange={e => setForm(p => ({ ...p, siteZone: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Chainage</label>
            <input
              type="text"
              value={form.chainage}
              onChange={e => setForm(p => ({ ...p, chainage: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Installation depth (m)</label>
            <input
              type="text"
              value={form.depthM}
              onChange={e => setForm(p => ({ ...p, depthM: e.target.value }))}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {/* Card 2: Geographical Position */}
      <div className={cardCls}>
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          GEOGRAPHICAL POSITION
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Latitude</label>
            <input
              type="text"
              value={form.latitude}
              onChange={e => setForm(p => ({ ...p, latitude: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Longitude</label>
            <input
              type="text"
              value={form.longitude}
              onChange={e => setForm(p => ({ ...p, longitude: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Elevation (m)</label>
            <input
              type="text"
              value={form.elevationM}
              onChange={e => setForm(p => ({ ...p, elevationM: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Installation date</label>
            <input
              type="date"
              value={form.installationDate}
              onChange={e => setForm(p => ({ ...p, installationDate: e.target.value }))}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {/* Card 3: Interactive Satellite Map Picker */}
      <div className={cardCls}>
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          LOCATION MAP PICKER
        </div>
        <MapPicker
          latitude={mapLat}
          longitude={mapLng}
          deployedDevices={loggerMarkers}
          selectedDeviceId={associatedLogger?.id || null}
          onChange={({ latitude, longitude }) =>
            setForm(p => ({
              ...p,
              latitude: String(latitude),
              longitude: String(longitude),
            }))
          }
          height="320px"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            Click or drag the target pin to set the instrument's coordinates. Datalogger pin(s) are fixed reference markers.
          </span>
          {associatedLogger && (
            <span className="font-mono text-slate-700 font-semibold">
              {associatedLogger.id}:{' '}
              {associatedLogger.latitude != null && associatedLogger.longitude != null
                ? `${Number(associatedLogger.latitude).toFixed(5)}, ${Number(associatedLogger.longitude).toFixed(5)}`
                : 'No GPS set'}
              {distanceM !== null ? ` · Distance: ${distanceM >= 1000 ? `${(distanceM / 1000).toFixed(2)} km` : `${distanceM} m`}` : ''}
            </span>
          )}
        </div>
      </div>

      <InstrumentationFooterNav
        prevPath="/instrumentation/calibration"
        nextPath="/instrumentation/commissioning"
        onSavePreview={handleSavePreview}
        savedMessage={savedMsg}
      />
    </div>
  );
}
