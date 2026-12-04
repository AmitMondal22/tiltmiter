import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Network, CheckCircle2, AlertTriangle, Loader2, RefreshCw, Cpu, Server, Radio, Mountain, Gauge, ArrowRight, Pencil, Search
} from 'lucide-react';
import { getDevices, getProjects, getSites, updateDevice } from '../api/apiClient';
import { getStoredCoordFormat, ddToDms, dmsToDd, formatLatLngPair } from '../utils/coordinateHelper';

function getDeviceIconMeta(category, deviceModel) {
  if (category === 'Gateway' || String(deviceModel || '').toLowerCase().includes('gateway')) {
    return { Icon: Radio, color: '#287a9e', bg: 'bg-sky-50', border: 'border-sky-200' };
  }
  if (category === 'Datalogger' || String(deviceModel || '').startsWith('GNX-')) {
    return { Icon: Server, color: '#526b70', bg: 'bg-slate-100', border: 'border-slate-200' };
  }
  if (String(deviceModel || '').toUpperCase().includes('ARGOS')) {
    return { Icon: Mountain, color: '#b95c29', bg: 'bg-orange-50', border: 'border-orange-200' };
  }
  if (String(deviceModel || '').toLowerCase() === 'inclinox') {
    return { Icon: Gauge, color: '#3567ba', bg: 'bg-blue-50', border: 'border-blue-200' };
  }
  return { Icon: Cpu, color: '#59717a', bg: 'bg-slate-50', border: 'border-slate-200' };
}

export default function DeviceAllocationPage() {
  const navigate = useNavigate();
  const formRef = useRef(null);
  const [devicesList, setDevicesList] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [sitesList, setSitesList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [tableSearch, setTableSearch] = useState('');
  const [entriesLimit, setEntriesLimit] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [destProjectId, setDestProjectId] = useState('');
  const [destSiteId, setDestSiteId] = useState('');
  const [destLatitude, setDestLatitude] = useState('');
  const [destLongitude, setDestLongitude] = useState('');
  const [coordInputType, setCoordInputType] = useState(() => getStoredCoordFormat());
  const [dmsLat, setDmsLat] = useState({ deg: '', min: '', sec: '', dir: 'N' });
  const [dmsLng, setDmsLng] = useState({ deg: '', min: '', sec: '', dir: 'E' });

  const loadData = async () => {
    setLoading(true);
    try {
      const [devRes, projRes, sitesRes] = await Promise.all([
        getDevices().catch(() => ({ devices: [] })),
        getProjects().catch(() => ({ projects: [] })),
        getSites().catch(() => ({ sites: [] })),
      ]);

      const devs = Array.isArray(devRes?.devices) ? devRes.devices : [];
      const projs = Array.isArray(projRes?.projects) ? projRes.projects : [];
      const sites = Array.isArray(sitesRes?.sites) ? sitesRes.sites : [];

      setDevicesList(devs);
      setProjectsList(projs);
      setSitesList(sites);

      if (devs.length > 0) {
        const preferred = devs.find(d => !d.siteId) || devs[0];
        setSelectedDeviceId(prev => (prev && devs.some(d => d.id === prev) ? prev : preferred.id));
        const activeDev = devs.find(d => d.id === selectedDeviceId) || preferred;
        const initProj = activeDev.projectId ? String(activeDev.projectId) : (projs[0]?.id ? String(projs[0].id) : '');
        setDestProjectId(prev => prev || initProj);
        setDestSiteId(activeDev.siteId ? String(activeDev.siteId) : '');
        const latVal = activeDev.latitude !== undefined && activeDev.latitude !== null ? String(activeDev.latitude) : '';
        const lngVal = activeDev.longitude !== undefined && activeDev.longitude !== null ? String(activeDev.longitude) : '';
        setDestLatitude(latVal);
        setDestLongitude(lngVal);
        setDmsLat(ddToDms(latVal, true));
        setDmsLng(ddToDms(lngVal, false));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDeviceChange = (devId, scrollToForm = false) => {
    setSelectedDeviceId(devId);
    const dev = devicesList.find(d => d.id === devId);
    if (dev) {
      const site = sitesList.find(s => String(s.id || s.siteId) === String(dev.siteId));
      const projId = dev.projectId || site?.projectId || projectsList[0]?.id || '';
      setDestProjectId(projId ? String(projId) : '');
      setDestSiteId(dev.siteId ? String(dev.siteId) : '');
      const latVal = dev.latitude !== undefined && dev.latitude !== null ? String(dev.latitude) : '';
      const lngVal = dev.longitude !== undefined && dev.longitude !== null ? String(dev.longitude) : '';
      setDestLatitude(latVal);
      setDestLongitude(lngVal);
      setDmsLat(ddToDms(latVal, true));
      setDmsLng(ddToDms(lngVal, false));
    }
    if (scrollToForm && formRef.current) {
      formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleProjectChange = (projId) => {
    setDestProjectId(projId);
    setDestSiteId('');
  };

  const filteredSites = destProjectId
    ? sitesList.filter(s => String(s.projectId) === String(destProjectId))
    : sitesList;

  const getSiteName = (siteId) => {
    if (!siteId) return 'Unallocated';
    const found = sitesList.find(s => String(s.id || s.siteId) === String(siteId));
    return found ? found.name : siteId;
  };

  const getProjectName = (dev) => {
    const site = sitesList.find(s => String(s.id || s.siteId) === String(dev.siteId));
    const pid = dev.projectId || site?.projectId;
    if (!pid) return 'Unassigned';
    const found = projectsList.find(p => String(p.id) === String(pid));
    return found ? found.name : `Project ${pid}`;
  };

  const handleSaveAllocation = async (e) => {
    e.preventDefault();
    if (!selectedDeviceId) {
      setMsg({ type: 'error', text: 'Select a device to allocate.' });
      return;
    }

    const hasLat = String(destLatitude).trim() !== '';
    const hasLng = String(destLongitude).trim() !== '';
    const parsedLat = hasLat ? parseFloat(destLatitude) : null;
    const parsedLng = hasLng ? parseFloat(destLongitude) : null;

    if ((hasLat && (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
        (hasLng && (isNaN(parsedLng) || parsedLng < -180 || parsedLng > 180))) {
      setMsg({ type: 'error', text: 'Enter valid WGS84 coordinates (Latitude -90..90, Longitude -180..180).' });
      return;
    }

    setSaving(true);
    try {
      const targetSite = sitesList.find(s => String(s.id || s.siteId) === String(destSiteId));
      const matchedProject = projectsList.find(p => String(p.id) === String(destProjectId || targetSite?.projectId || ''));

      const currentDev = devicesList.find(d => d.id === selectedDeviceId);
      const nextSiteId = destSiteId ? String(destSiteId).trim() : null;
      const siteChanged = String(currentDev?.siteId || '') !== String(nextSiteId || '');

      const payload = {
        siteId: nextSiteId,
        projectId: destSiteId
          ? (targetSite?.projectId ? Number(targetSite.projectId) : (destProjectId ? Number(destProjectId) : null))
          : (destProjectId ? Number(destProjectId) : null),
        ...(matchedProject?.organizationId ? { organizationId: Number(matchedProject.organizationId) } : {}),
        ...(siteChanged ? { structureId: null } : {}),
        latitude: parsedLat,
        longitude: parsedLng,
      };

      const res = await updateDevice(selectedDeviceId, payload);
      const updatedDev = res?.device || { ...devicesList.find(d => d.id === selectedDeviceId), ...payload };
      setDevicesList(prev => prev.map(d => (d.id === selectedDeviceId ? { ...d, ...updatedDev } : d)));
      setMsg({
        type: 'success',
        text: destSiteId
          ? `Device ${selectedDeviceId} allocated to ${getSiteName(destSiteId)}.`
          : `Device ${selectedDeviceId} returned to unallocated inventory.`,
      });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Failed to save device allocation.' });
    } finally {
      setSaving(false);
      setTimeout(() => setMsg({ type: '', text: '' }), 3500);
    }
  };

  const selectedDevice = devicesList.find(d => d.id === selectedDeviceId) || null;
  const inputCls = 'w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500';

  return (
    <div className="space-y-4 font-sans text-slate-900">
      {msg.text && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-2 text-xs font-bold shadow-xs ${
            msg.type === 'error'
              ? 'bg-red-50 border-red-300 text-red-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          {msg.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Network className="w-5 h-5 text-blue-600" />
            <span>Device Allocation</span>
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Allocate registered devices to a project site or transfer them without changing Device ID.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Card 1: Allocate / Transfer Device */}
      <form ref={formRef} onSubmit={handleSaveAllocation} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs">
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          Allocate / Transfer Device
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-slate-700 font-semibold">Device</label>
            <select
              value={selectedDeviceId}
              onChange={e => handleDeviceChange(e.target.value)}
              disabled={devicesList.length === 0}
              className={inputCls}
            >
              {devicesList.length === 0 ? (
                <option value="">No registered devices</option>
              ) : (
                devicesList.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.id} · {d.deviceModel || 'InclinoX'} ({getSiteName(d.siteId)})
                  </option>
                ))
              )}
            </select>
            {selectedDevice && (() => {
              const { Icon, color, bg, border } = getDeviceIconMeta(selectedDevice.category, selectedDevice.deviceModel);
              return (
                <div className="inline-flex items-center gap-2 pt-1">
                  <span className={`w-6 h-6 rounded-md ${bg} border ${border} inline-flex items-center justify-center`}>
                    <Icon className="w-3.5 h-3.5" style={{ color }} />
                  </span>
                  <span className="font-semibold text-slate-800">{selectedDevice.id}</span>
                  <span className="text-[11px] text-slate-400">
                    ({selectedDevice.category || 'Standalone device'})
                  </span>
                </div>
              );
            })()}
          </div>

          <div className="space-y-1.5">
            <label className="block text-slate-700 font-semibold">Destination project</label>
            <select
              value={destProjectId}
              onChange={e => handleProjectChange(e.target.value)}
              className={inputCls}
            >
              <option value="">-- All / Unassigned Project --</option>
              {projectsList.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label className="block text-slate-700 font-semibold">Destination site</label>
            <select
              value={destSiteId}
              onChange={e => setDestSiteId(e.target.value)}
              className={inputCls}
            >
              <option value="">Unallocated inventory</option>
              {filteredSites.map(s => (
                <option key={s.id || s.siteId} value={s.id || s.siteId}>
                  {s.name} ({s.id || s.siteId})
                </option>
              ))}
            </select>
          </div>

          {/* Geographic Coordinates (DD / DMS) */}
          <div className="md:col-span-2 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-800 font-bold text-xs">Geographic Coordinates (Optional)</span>
              <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5 text-[11px] font-bold shadow-2xs">
                <button
                  type="button"
                  onClick={() => setCoordInputType('DD')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    coordInputType === 'DD'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Decimal Degrees (DD)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDmsLat(ddToDms(destLatitude, true));
                    setDmsLng(ddToDms(destLongitude, false));
                    setCoordInputType('DMS');
                  }}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    coordInputType === 'DMS'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Degrees, Minutes, Seconds (DMS)
                </button>
              </div>
            </div>

            {coordInputType === 'DD' ? (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Latitude (DD)</label>
                    <input
                      type="number"
                      step="any"
                      value={destLatitude}
                      onChange={e => {
                        const val = e.target.value;
                        setDestLatitude(val);
                        setDmsLat(ddToDms(val, true));
                      }}
                      placeholder="e.g. 26.7271"
                      className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white font-mono text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Longitude (DD)</label>
                    <input
                      type="number"
                      step="any"
                      value={destLongitude}
                      onChange={e => {
                        const val = e.target.value;
                        setDestLongitude(val);
                        setDmsLng(ddToDms(val, false));
                      }}
                      placeholder="e.g. 88.4315"
                      className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white font-mono text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
                {(destLatitude !== '' || destLongitude !== '') && (
                  <div className="text-[11px] font-mono text-slate-600 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/80">
                    <span className="font-sans font-semibold text-slate-500 mr-1.5">DMS Preview:</span>
                    {formatLatLngPair(destLatitude, destLongitude, 'DMS')}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Latitude (DMS)</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="90"
                        value={dmsLat.deg}
                        onChange={e => {
                          const next = { ...dmsLat, deg: e.target.value };
                          setDmsLat(next);
                          setDestLatitude(String(dmsToDd(next) ?? ''));
                        }}
                        placeholder="Deg °"
                        className="px-2 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="59"
                        value={dmsLat.min}
                        onChange={e => {
                          const next = { ...dmsLat, min: e.target.value };
                          setDmsLat(next);
                          setDestLatitude(String(dmsToDd(next) ?? ''));
                        }}
                        placeholder="Min '"
                        className="px-2 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <input
                        type="number"
                        step="any"
                        min="0"
                        max="59.999"
                        value={dmsLat.sec}
                        onChange={e => {
                          const next = { ...dmsLat, sec: e.target.value };
                          setDmsLat(next);
                          setDestLatitude(String(dmsToDd(next) ?? ''));
                        }}
                        placeholder='Sec "'
                        className="px-2 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <select
                        value={dmsLat.dir}
                        onChange={e => {
                          const next = { ...dmsLat, dir: e.target.value };
                          setDmsLat(next);
                          setDestLatitude(String(dmsToDd(next) ?? ''));
                        }}
                        className="px-2 py-2 rounded-xl border border-slate-200 bg-white font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="N">N</option>
                        <option value="S">S</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Longitude (DMS)</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="180"
                        value={dmsLng.deg}
                        onChange={e => {
                          const next = { ...dmsLng, deg: e.target.value };
                          setDmsLng(next);
                          setDestLongitude(String(dmsToDd(next) ?? ''));
                        }}
                        placeholder="Deg °"
                        className="px-2 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="59"
                        value={dmsLng.min}
                        onChange={e => {
                          const next = { ...dmsLng, min: e.target.value };
                          setDmsLng(next);
                          setDestLongitude(String(dmsToDd(next) ?? ''));
                        }}
                        placeholder="Min '"
                        className="px-2 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <input
                        type="number"
                        step="any"
                        min="0"
                        max="59.999"
                        value={dmsLng.sec}
                        onChange={e => {
                          const next = { ...dmsLng, sec: e.target.value };
                          setDmsLng(next);
                          setDestLongitude(String(dmsToDd(next) ?? ''));
                        }}
                        placeholder='Sec "'
                        className="px-2 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <select
                        value={dmsLng.dir}
                        onChange={e => {
                          const next = { ...dmsLng, dir: e.target.value };
                          setDmsLng(next);
                          setDestLongitude(String(dmsToDd(next) ?? ''));
                        }}
                        className="px-2 py-2 rounded-xl border border-slate-200 bg-white font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="E">E</option>
                        <option value="W">W</option>
                      </select>
                    </div>
                  </div>
                </div>
                {(destLatitude !== '' || destLongitude !== '') && (
                  <div className="text-[11px] font-mono text-blue-700 bg-blue-50/70 px-2.5 py-1.5 rounded-lg border border-blue-200/80">
                    <span className="font-sans font-semibold text-blue-800 mr-1.5">Converted DD (Stored):</span>
                    {formatLatLngPair(destLatitude, destLongitude, 'DD', 6)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-[11px] text-slate-500">
            One current site per device. Device ID remains unchanged on transfer.
          </p>
          <button
            type="submit"
            disabled={saving || !selectedDeviceId}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save allocation</span>
          </button>
        </div>
      </form>

      {/* Card 2: Device Allocation Register */}
      {(() => {
        const q = tableSearch.trim().toLowerCase();
        const filteredDevices = devicesList.filter(d => {
          if (!q) return true;
          return (
            String(d.id || '').toLowerCase().includes(q) ||
            String(d.deviceModel || '').toLowerCase().includes(q) ||
            String(getProjectName(d)).toLowerCase().includes(q) ||
            String(getSiteName(d.siteId)).toLowerCase().includes(q)
          );
        });

        const totalEntries = filteredDevices.length;
        const totalPages = Math.max(1, Math.ceil(totalEntries / entriesLimit));
        const safePage = Math.min(currentPage, totalPages);
        const startIdx = (safePage - 1) * entriesLimit;
        const paginatedDevices = filteredDevices.slice(startIdx, startIdx + entriesLimit);

        return (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                Device Allocation Register ({totalEntries})
              </div>
              <button
                type="button"
                onClick={() => navigate('/devices/configuration')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <span>Configure devices</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Table Controls: Page Limit & Search */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-slate-600">
                <span>Show</span>
                <select
                  value={entriesLimit}
                  onChange={e => {
                    setEntriesLimit(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  {[10, 25, 50, 100].map(n => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
                <span>entries</span>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={e => {
                    setTableSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search device, model, project, site..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3">Device</th>
                    <th className="py-2.5 px-3">Model</th>
                    <th className="py-2.5 px-3">Project</th>
                    <th className="py-2.5 px-3">Site</th>
                    <th className="py-2.5 px-3">Coordinates</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedDevices.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        {devicesList.length === 0 ? 'No devices registered yet.' : 'No matching devices found.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedDevices.map(d => {
                      const { Icon, color, bg, border } = getDeviceIconMeta(d.category, d.deviceModel);
                      return (
                        <tr
                          key={d.id}
                          onClick={() => handleDeviceChange(d.id, true)}
                          className={`hover:bg-blue-50/40 transition-colors cursor-pointer ${
                            selectedDeviceId === d.id ? 'bg-blue-50/50' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3 font-semibold text-slate-800">
                            <div className="inline-flex items-center gap-2">
                              <span className={`w-6 h-6 rounded-md ${bg} border ${border} inline-flex items-center justify-center`}>
                                <Icon className="w-3.5 h-3.5" style={{ color }} />
                              </span>
                              <span>{d.id}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {d.deviceModel || 'InclinoX'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {getProjectName(d)}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              d.siteId
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}>
                              {getSiteName(d.siteId)}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 text-[11px]">
                            {d.latitude != null && d.longitude != null
                              ? formatLatLngPair(d.latitude, d.longitude, getStoredCoordFormat(), 5)
                              : <span className="font-sans text-slate-400">Not set</span>}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                handleDeviceChange(d.id, true);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 font-semibold text-[11px] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {totalEntries > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-600">
                <div>
                  Showing <span className="font-semibold text-slate-900">{startIdx + 1}</span> to{' '}
                  <span className="font-semibold text-slate-900">{Math.min(startIdx + entriesLimit, totalEntries)}</span> of{' '}
                  <span className="font-semibold text-slate-900">{totalEntries}</span> entries
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-semibold cursor-pointer transition-colors"
                  >
                    Prev
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter(p => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                    .reduce((acc, p, idx, arr) => {
                      if (idx > 0 && p - arr[idx - 1] > 1) acc.push('...');
                      acc.push(p);
                      return acc;
                    }, [])
                    .map((item, idx) =>
                      item === '...' ? (
                        <span key={`ellipsis-${idx}`} className="px-1.5 text-slate-400">...</span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setCurrentPage(item)}
                          className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                            safePage === item
                              ? 'bg-blue-600 text-white shadow-2xs'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {item}
                        </button>
                      )
                    )}
                  <button
                    type="button"
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-semibold cursor-pointer transition-colors"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}

