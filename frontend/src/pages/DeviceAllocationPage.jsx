import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Network, CheckCircle2, AlertTriangle, Loader2, RefreshCw, Cpu, Server, Radio, Mountain, Gauge, ArrowRight
} from 'lucide-react';
import { getDevices, getProjects, getSites, updateDevice } from '../api/apiClient';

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
  const [devicesList, setDevicesList] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [sitesList, setSitesList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [destProjectId, setDestProjectId] = useState('');
  const [destSiteId, setDestSiteId] = useState('');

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
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDeviceChange = (devId) => {
    setSelectedDeviceId(devId);
    const dev = devicesList.find(d => d.id === devId);
    if (dev) {
      const site = sitesList.find(s => String(s.id || s.siteId) === String(dev.siteId));
      const projId = dev.projectId || site?.projectId || projectsList[0]?.id || '';
      setDestProjectId(projId ? String(projId) : '');
      setDestSiteId(dev.siteId ? String(dev.siteId) : '');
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

    setSaving(true);
    try {
      const targetSite = sitesList.find(s => String(s.id || s.siteId) === String(destSiteId));
      const matchedProject = projectsList.find(p => String(p.id) === String(destProjectId || targetSite?.projectId || ''));

      const payload = {
        siteId: destSiteId ? String(destSiteId).trim() : null,
        projectId: destSiteId
          ? (targetSite?.projectId ? Number(targetSite.projectId) : (destProjectId ? Number(destProjectId) : null))
          : (destProjectId ? Number(destProjectId) : null),
        ...(matchedProject?.organizationId ? { organizationId: Number(matchedProject.organizationId) } : {}),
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
      <form onSubmit={handleSaveAllocation} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs">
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
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
            Device Allocation Register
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

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3">Device</th>
                <th className="py-2.5 px-3">Model</th>
                <th className="py-2.5 px-3">Project</th>
                <th className="py-2.5 px-3">Site</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {devicesList.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    No devices registered yet.
                  </td>
                </tr>
              ) : (
                devicesList.map(d => {
                  const { Icon, color, bg, border } = getDeviceIconMeta(d.category, d.deviceModel);
                  return (
                    <tr
                      key={d.id}
                      onClick={() => handleDeviceChange(d.id)}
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
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

