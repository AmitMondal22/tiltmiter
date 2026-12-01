import React, { useState, useEffect } from 'react';
import { useInstrumentation } from '../../context/InstrumentationContext';
import {
  InstrumentIcon,
  InstrumentationHeader,
  InstrumentationFooterNav,
} from '../../components/InstrumentationShared';

export default function InstallationLocationPage() {
  const {
    projectContext,
    instruments,
    installations,
    equipmentLocations,
    refreshInstrumentation,
    updateInstallation,
    saveEquipmentLocation,
  } = useInstrumentation();

  useEffect(() => {
    refreshInstrumentation();
  }, [refreshInstrumentation]);

  const [selectedId, setSelectedId] = useState(instruments[0]?.id || '');
  const [form, setForm] = useState({
    siteZone: 'Section A',
    chainage: 'KM 12+450',
    depthM: '8.0',
    latitude: '27.0680',
    longitude: '88.2650',
    elevationM: '1740',
    installationDate: '2026-11-28',
  });

  const [equipForm, setEquipForm] = useState({
    id: equipmentLocations[0]?.id || '',
    latitude: '',
    longitude: '',
  });
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (instruments.length > 0 && (!selectedId || !instruments.some(i => i.id === selectedId))) {
      setSelectedId(instruments[0].id);
    }
  }, [instruments, selectedId]);

  useEffect(() => {
    if (equipmentLocations.length > 0 && (!equipForm.id || !equipmentLocations.some(e => e.id === equipForm.id))) {
      setEquipForm(p => ({ ...p, id: equipmentLocations[0].id }));
    }
  }, [equipmentLocations, equipForm.id]);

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

  const handleSaveEquipment = async (e) => {
    e.preventDefault();
    if (!equipForm.id || !equipForm.latitude || !equipForm.longitude) return;
    try {
      await saveEquipmentLocation(equipForm.id, equipForm.latitude, equipForm.longitude);
      setSavedMsg(`Saved coordinates for ${equipForm.id}.`);
      setEquipForm(p => ({ ...p, latitude: '', longitude: '' }));
    } catch (err) {
      setSavedMsg(err.message || 'Error saving equipment coordinates.');
    }
    setTimeout(() => setSavedMsg(''), 3000);
  };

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
    <div className="max-w-7xl mx-auto space-y-5 font-sans">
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

      {/* Card 3: Site Preview */}
      <div className={cardCls}>
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          SITE PREVIEW
        </div>
        <div className="rounded-xl border border-slate-200 overflow-hidden bg-[#c5d4be] relative">
          <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-md bg-white/95 border border-slate-200 text-[10px] font-bold tracking-wide text-slate-700 shadow-2xs">
            ILLUSTRATIVE SITE
          </div>
          <svg viewBox="0 0 900 320" className="w-full h-[260px] sm:h-[310px] block">
            {/* Topographic contour bands */}
            <path d="M0,45 Q240,10 470,55 T900,35" fill="none" stroke="#9fb298" strokeWidth="1.5" />
            <path d="M0,90 Q240,50 480,100 T900,80" fill="none" stroke="#9fb298" strokeWidth="1.5" />
            <path d="M0,140 Q260,95 490,145 T900,125" fill="none" stroke="#9fb298" strokeWidth="1.5" />
            <path d="M0,195 Q270,150 510,195 T900,175" fill="none" stroke="#9fb298" strokeWidth="1.5" />
            <path d="M0,255 Q270,210 530,255 T900,235" fill="none" stroke="#9fb298" strokeWidth="1.5" />

            {/* Project Boundary */}
            <polygon
              points="155,95 570,55 750,185 435,280 185,190"
              fill="#65a30d"
              fillOpacity="0.10"
              stroke="#14532d"
              strokeWidth="2.2"
              strokeDasharray="6 6"
            />

            {/* Highway / Alignment */}
            <path d="M0,245 Q175,180 350,235 T680,220 T900,155" fill="none" stroke="#ffffff" strokeWidth="14" />
            <path d="M0,245 Q175,180 350,235 T680,220 T900,155" fill="none" stroke="#94a3b8" strokeWidth="6" strokeDasharray="10 8" />

            {/* North arrow */}
            <g transform="translate(845, 34)">
              <text x="0" y="-6" textAnchor="middle" fontSize="13" fontWeight="700" fill="#1e293b">N</text>
              <polygon points="0,2 -9,26 0,20 9,26" fill="#0f3d2e" />
            </g>

            {/* Sample & Live Markers */}
            <g transform="translate(260, 175)">
              <circle r="11" fill="#0f5132" stroke="#ffffff" strokeWidth="2.5" />
              <text x="16" y="4" fontSize="12" fontWeight="700" fill="#0f172a">PZ-001</text>
            </g>
            <g transform="translate(415, 118)">
              <circle r="11" fill="#d97706" stroke="#ffffff" strokeWidth="2.5" />
              <text x="16" y="4" fontSize="12" fontWeight="700" fill="#0f172a">TL-002</text>
            </g>
            <g transform="translate(570, 200)">
              <circle r="11" fill="#dc2626" stroke="#ffffff" strokeWidth="2.5" />
              <text x="16" y="4" fontSize="12" fontWeight="700" fill="#0f172a">ARG-003</text>
            </g>
            <g transform="translate(725, 112)">
              <circle r="11" fill="#2563eb" stroke="#ffffff" strokeWidth="2.5" />
              <text x="16" y="4" fontSize="12" fontWeight="700" fill="#0f172a">GW-001</text>
            </g>
          </svg>
        </div>
        <p className="text-[11px] text-slate-400">
          Schematic map preview; coordinates above are sample values.
        </p>
      </div>

      {/* Card 4: Record Equipment Position */}
      <form onSubmit={handleSaveEquipment} className={cardCls}>
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          RECORD EQUIPMENT POSITION
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Device *</label>
            <select
              value={equipForm.id}
              onChange={e => setEquipForm(p => ({ ...p, id: e.target.value }))}
              className={inputCls}
            >
              {equipmentLocations.map(eq => (
                <option key={eq.id} value={eq.id}>
                  {eq.id} · {eq.category}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Latitude *</label>
            <input
              type="text"
              required
              placeholder="e.g. 27.0685"
              value={equipForm.latitude}
              onChange={e => setEquipForm(p => ({ ...p, latitude: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Longitude *</label>
            <input
              type="text"
              required
              placeholder="e.g. 88.2660"
              value={equipForm.longitude}
              onChange={e => setEquipForm(p => ({ ...p, longitude: e.target.value }))}
              className={inputCls}
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
          >
            Save equipment location
          </button>
        </div>
      </form>

      {/* Card 5: Equipment Locations Table */}
      <div className={cardCls}>
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          EQUIPMENT LOCATIONS
        </div>
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3">DEVICE</th>
                <th className="py-2.5 px-3">CATEGORY</th>
                <th className="py-2.5 px-3">COORDINATES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {equipmentLocations.map(eq => (
                <tr key={eq.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-semibold text-slate-800">
                    <div className="flex items-center gap-2">
                      <InstrumentIcon type={eq.category === 'Standalone device' ? 'Tiltmeter' : 'device'} size="sm" />
                      <span>{eq.id}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{eq.category}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-600">
                    {eq.latitude && eq.longitude ? `${eq.latitude}, ${eq.longitude}` : 'Not recorded'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
