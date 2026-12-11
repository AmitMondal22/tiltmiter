import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Clock,
  Columns,
  Cpu,
  Database,
  Gauge,
  MapPin,
  Plus,
  Save,
  Search,
  X,
} from 'lucide-react';
import {
  createCustomReport,
  getCustomReport,
  getDevices,
  getInstruments,
  getProjects,
  getSites,
  getStructures,
  updateCustomReport,
} from '../api/apiClient';
import {
  CUSTOM_REPORT_COLUMNS,
  DEFAULT_CUSTOM_REPORT_COLUMNS,
  resolveSelectedColumnDefs,
} from '../utils/customReportColumns';

export default function CustomReportBuilderPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [projects, setProjects] = useState([]);
  const [sites, setSites] = useState([]);
  const [structures, setStructures] = useState([]);
  const [devices, setDevices] = useState([]);
  const [instruments, setInstruments] = useState([]);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [siteId, setSiteId] = useState('');
  const [structureId, setStructureId] = useState('');
  const [locationField, setLocationField] = useState('');
  const [selectedDeviceIds, setSelectedDeviceIds] = useState([]);
  const [selectedSensorIds, setSelectedSensorIds] = useState([]);
  const [selectedColumns, setSelectedColumns] = useState(DEFAULT_CUSTOM_REPORT_COLUMNS);
  const [collectionTimes, setCollectionTimes] = useState(['09:00']);
  const [timeInput, setTimeInput] = useState('18:00');
  const [isActive, setIsActive] = useState(true);
  const [captureInitialSnapshot, setCaptureInitialSnapshot] = useState(true);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deviceSearch, setDeviceSearch] = useState('');
  const [sensorSearch, setSensorSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      setLoading(true);
      try {
        const [pRes, sRes, stRes, dRes, iRes] = await Promise.all([
          getProjects().catch(() => ({})),
          getSites().catch(() => ({})),
          getStructures().catch(() => ({})),
          getDevices().catch(() => ({})),
          getInstruments().catch(() => ({})),
        ]);
        if (cancelled) return;

        setProjects(Array.isArray(pRes?.projects) ? pRes.projects : []);
        setSites(Array.isArray(sRes?.sites) ? sRes.sites : []);
        setStructures(Array.isArray(stRes?.structures) ? stRes.structures : Array.isArray(stRes) ? stRes : []);
        setDevices(Array.isArray(dRes?.devices) ? dRes.devices : []);
        setInstruments(Array.isArray(iRes?.instruments) ? iRes.instruments : Array.isArray(iRes) ? iRes : []);

        if (isEdit) {
          const cfgRes = await getCustomReport(id);
          const cfg = cfgRes?.report;
          if (cfg && !cancelled) {
            setName(cfg.name || '');
            setDescription(cfg.description || '');
            setProjectId(cfg.projectId ? String(cfg.projectId) : '');
            setSiteId(cfg.siteId ? String(cfg.siteId) : '');
            setStructureId(cfg.structureId ? String(cfg.structureId) : '');
            setLocationField(cfg.locationField || '');
            setSelectedDeviceIds(Array.isArray(cfg.deviceIds) ? cfg.deviceIds.map(String) : []);
            setSelectedSensorIds(Array.isArray(cfg.sensorIds) ? cfg.sensorIds.map(String) : []);
            setSelectedColumns(
              Array.isArray(cfg.selectedColumns) && cfg.selectedColumns.length > 0
                ? cfg.selectedColumns
                : DEFAULT_CUSTOM_REPORT_COLUMNS
            );
            setCollectionTimes(
              Array.isArray(cfg.collectionTimes) && cfg.collectionTimes.length > 0
                ? cfg.collectionTimes
                : ['09:00']
            );
            setIsActive(cfg.isActive !== false);
          }
        }
      } catch (err) {
        if (!cancelled) setError(err?.message || 'Failed to load configuration metadata.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [id, isEdit]);

  const filteredSites = useMemo(() => {
    if (!projectId) return sites;
    return sites.filter((s) => String(s.projectId) === String(projectId));
  }, [sites, projectId]);

  const filteredStructures = useMemo(() => {
    return structures.filter((st) => {
      if (siteId && String(st.siteId) !== String(siteId)) return false;
      if (projectId && st.projectId && String(st.projectId) !== String(projectId)) return false;
      return true;
    });
  }, [structures, siteId, projectId]);

  const siteProjectMap = useMemo(() => {
    const map = new Map();
    sites.forEach((s) => map.set(String(s.id ?? s.siteId), s));
    return map;
  }, [sites]);

  const filteredDevices = useMemo(() => {
    return devices.filter((d) => {
      const dSite = siteProjectMap.get(String(d.siteId));
      const dProjId = d.projectId ?? dSite?.projectId;
      if (projectId && String(dProjId) !== String(projectId)) return false;
      if (siteId && String(d.siteId) !== String(siteId)) return false;
      return true;
    });
  }, [devices, projectId, siteId, siteProjectMap]);

  const filteredSensors = useMemo(() => {
    const allowedDevIds = new Set(filteredDevices.map((d) => String(d.id)));
    return instruments.filter((inst) => {
      if (selectedDeviceIds.length > 0) {
        return selectedDeviceIds.includes(String(inst.associatedDeviceId));
      }
      if (siteId && inst.siteId && String(inst.siteId) !== String(siteId)) return false;
      if (projectId && inst.projectId && String(inst.projectId) !== String(projectId)) return false;
      if (inst.associatedDeviceId && allowedDevIds.size > 0) {
        return allowedDevIds.has(String(inst.associatedDeviceId));
      }
      return true;
    });
  }, [instruments, selectedDeviceIds, filteredDevices, siteId, projectId]);

  const handleProjectChange = (nextProjectId) => {
    setProjectId(nextProjectId);
    setSiteId('');
    setStructureId('');
    setSelectedDeviceIds([]);
    setSelectedSensorIds([]);
  };

  const handleSiteChange = (nextSiteId) => {
    setSiteId(nextSiteId);
    setStructureId('');
    setSelectedDeviceIds([]);
    setSelectedSensorIds([]);
    const found = sites.find((s) => String(s.id ?? s.siteId) === String(nextSiteId));
    if (found) {
      setLocationField(found.location || found.address || found.name || '');
    }
  };

  const handleStructureChange = (nextStructureId) => {
    setStructureId(nextStructureId);
    const st = structures.find((s) => String(s.id) === String(nextStructureId));
    if (st?.name) {
      setLocationField(st.location ? `${st.name} (${st.location})` : st.name);
    }
  };

  const toggleSelection = (list, setter, value) => {
    const strVal = String(value);
    setter(list.includes(strVal) ? list.filter((x) => x !== strVal) : [...list, strVal]);
  };

  const handleAddTime = () => {
    const clean = String(timeInput || '').trim();
    if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(clean)) return;
    if (!collectionTimes.includes(clean)) {
      setCollectionTimes((prev) => [...prev, clean].sort());
    }
  };

  const handleRemoveTime = (t) => {
    if (collectionTimes.length <= 1) return;
    setCollectionTimes((prev) => prev.filter((x) => x !== t));
  };

  const columnGroups = useMemo(() => {
    const groups = new Map();
    CUSTOM_REPORT_COLUMNS.forEach((col) => {
      if (!groups.has(col.group)) groups.set(col.group, []);
      groups.get(col.group).push(col);
    });
    return Array.from(groups.entries());
  }, []);

  const previewColumns = useMemo(
    () => resolveSelectedColumnDefs(selectedColumns),
    [selectedColumns]
  );

  const visibleDevices = useMemo(() => {
    const q = deviceSearch.trim().toLowerCase();
    if (!q) return filteredDevices;
    return filteredDevices.filter((d) =>
      [d.name, d.id, d.deviceModel].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))
    );
  }, [filteredDevices, deviceSearch]);

  const visibleSensors = useMemo(() => {
    const q = sensorSearch.trim().toLowerCase();
    if (!q) return filteredSensors;
    return filteredSensors.filter((s) =>
      [s.id, s.instrumentType, s.associatedDeviceId]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [filteredSensors, sensorSearch]);

  const handleAddQuickTime = (presetTime) => {
    if (!collectionTimes.includes(presetTime)) {
      setCollectionTimes((prev) => [...prev, presetTime].sort());
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Please enter a name for the custom report table.');
      return;
    }
    if (collectionTimes.length === 0) {
      setError('Add at least one daily IST collection time.');
      return;
    }
    if (selectedColumns.length === 0) {
      setError('Select at least one telemetry/sensor column.');
      return;
    }

    setSaving(true);
    try {
      const projObj = projects.find((p) => String(p.id) === String(projectId));
      const siteObj = sites.find((s) => String(s.id ?? s.siteId) === String(siteId));

      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        projectId: projectId ? Number(projectId) : null,
        projectName: projObj?.name || null,
        siteId: siteId || null,
        siteName: siteObj?.name || null,
        structureId: structureId || null,
        locationField: locationField.trim() || null,
        deviceIds: selectedDeviceIds,
        sensorIds: selectedSensorIds,
        selectedColumns,
        collectionTimes,
        isActive,
        ...(isEdit ? {} : { captureInitialSnapshot }),
      };

      if (isEdit) {
        await updateCustomReport(id, payload);
        navigate(`/reports/custom/${id}`);
      } else {
        const res = await createCustomReport(payload);
        const createdId = res?.report?.id;
        navigate(createdId ? `/reports/custom/${createdId}` : '/reports/custom');
      }
    } catch (err) {
      setError(err?.message || 'Failed to save custom report configuration.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-xs font-semibold text-slate-500">
        Loading custom report builder...
      </div>
    );
  }

  return (
    <div className="space-y-5 font-sans text-slate-800 max-w-[1300px] w-full mx-auto pb-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/reports/custom')}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer transition-colors"
            title="Back to Custom Reports"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-lg font-bold text-slate-950 tracking-tight">
              {isEdit ? 'Edit Custom Report' : 'Create Custom Report'}
            </h2>
            <p className="text-xs text-slate-500">
              Pick when data should be collected, which site/devices to include, and which columns to show.
            </p>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-[11px] font-semibold text-slate-500 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200/80">
          <span>{selectedDeviceIds.length || 'All'} Devices</span>
          <span>·</span>
          <span>{selectedSensorIds.length || 'All'} Sensors</span>
          <span>·</span>
          <span>{selectedColumns.length} Columns</span>
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Step 1: Report Name & Daily Schedule */}
        <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <span className="w-6 h-6 rounded-full bg-blue-800 !text-white text-[11px] font-bold flex items-center justify-center shrink-0">
              1
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-950">Report Name &amp; Daily Schedule</h3>
              <p className="text-[11px] text-slate-500">Give this report a clear name and set the daily IST time(s) for automatic capture.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Report Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Morning Spillway Tilt & Piezometer Log"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-semibold focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short note about what this report tracks"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-blue-700"
                />
              </div>

              <div className="pt-1 space-y-2">
                <label className="flex items-center gap-2.5 cursor-pointer font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 accent-blue-800 rounded"
                  />
                  <span>Run automatically every day at selected times</span>
                </label>
                {!isEdit && (
                  <label className="flex items-center gap-2.5 cursor-pointer font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={captureInitialSnapshot}
                      onChange={(e) => setCaptureInitialSnapshot(e.target.checked)}
                      className="w-4 h-4 accent-blue-800 rounded"
                    />
                    <span>Also capture an initial reading right after saving</span>
                  </label>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-3">
              <label className="block font-bold text-slate-800 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-800" />
                <span>Daily Collection Time(s) in IST *</span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="time"
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-700"
                />
                <button
                  type="button"
                  onClick={handleAddTime}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-800 hover:bg-blue-900 !text-white font-bold shadow-2xs cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 !text-white" />
                  <span className="!text-white">Add Time</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                <span className="text-slate-500 font-medium mr-1">Quick add:</span>
                {['08:00', '12:00', '18:00', '21:00'].map((preset) => {
                  const alreadyAdded = collectionTimes.includes(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => handleAddQuickTime(preset)}
                      className={`px-2 py-0.5 rounded-lg font-mono font-semibold border transition-colors ${
                        alreadyAdded
                          ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-default'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-blue-700 hover:text-blue-800 cursor-pointer'
                      }`}
                    >
                      + {preset}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 flex-wrap pt-1">
                {collectionTimes.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50/80 border border-blue-200 text-blue-800 font-mono font-bold text-[11px]"
                  >
                    <span>{t} IST</span>
                    {collectionTimes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveTime(t)}
                        className="text-blue-700 hover:text-rose-600 cursor-pointer"
                        title="Remove time"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Step 2: Location, Devices & Sensors */}
        <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <span className="w-6 h-6 rounded-full bg-blue-800 !text-white text-[11px] font-bold flex items-center justify-center shrink-0">
              2
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-950">Location, Devices &amp; Sensors</h3>
              <p className="text-[11px] text-slate-500">Filter by project and site, then check the devices and sensors to monitor.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Project</label>
              <select
                value={projectId}
                onChange={(e) => handleProjectChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900 focus:outline-none focus:border-blue-700"
              >
                <option value="">All Projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Site</label>
              <select
                value={siteId}
                onChange={(e) => handleSiteChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900 focus:outline-none focus:border-blue-700"
              >
                <option value="">All Sites ({filteredSites.length})</option>
                {filteredSites.map((s) => (
                  <option key={s.id ?? s.siteId} value={s.id ?? s.siteId}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Structure (Optional)</label>
              <select
                value={structureId}
                onChange={(e) => handleStructureChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900 focus:outline-none focus:border-blue-700"
              >
                <option value="">Any Structure</option>
                {filteredStructures.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-blue-800" />
                <span>Location Label</span>
              </label>
              <input
                type="text"
                value={locationField}
                onChange={(e) => setLocationField(e.target.value)}
                placeholder="e.g. Ch 122+730 Right Abutment"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
            {/* Devices Picker */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <Cpu className="w-4 h-4 text-blue-800" />
                  <span>Devices ({selectedDeviceIds.length} selected)</span>
                </div>
                <div className="flex items-center gap-2.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setSelectedDeviceIds(filteredDevices.map((d) => String(d.id)))}
                    className="text-blue-800 hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDeviceIds([])}
                    className="text-slate-500 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={deviceSearch}
                  onChange={(e) => setDeviceSearch(e.target.value)}
                  placeholder="Filter devices..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-700"
                />
              </div>

              <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                {visibleDevices.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No devices match the current filter.
                  </div>
                ) : (
                  visibleDevices.map((d) => {
                    const devId = String(d.id);
                    const checked = selectedDeviceIds.includes(devId);
                    return (
                      <label
                        key={devId}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-blue-50/70 border-blue-300 text-slate-950'
                            : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelection(selectedDeviceIds, setSelectedDeviceIds, devId)}
                            className="w-4 h-4 accent-blue-800 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold truncate">{d.name || devId}</div>
                            <div className="text-[10.5px] font-mono text-slate-500 truncate">{devId}</div>
                          </div>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 shrink-0">
                          {d.deviceModel || 'Device'}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
              <p className="text-[10.5px] text-slate-400">
                Leave unchecked to automatically include all devices in the chosen site.
              </p>
            </div>

            {/* Connected Sensors Picker */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <Gauge className="w-4 h-4 text-blue-800" />
                  <span>Connected Sensors ({selectedSensorIds.length} selected)</span>
                </div>
                <div className="flex items-center gap-2.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setSelectedSensorIds(filteredSensors.map((s) => String(s.id)))}
                    className="text-blue-800 hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSensorIds([])}
                    className="text-slate-500 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={sensorSearch}
                  onChange={(e) => setSensorSearch(e.target.value)}
                  placeholder="Filter sensors..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-700"
                />
              </div>

              <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                {visibleSensors.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No sensors match the current filter.
                  </div>
                ) : (
                  visibleSensors.map((inst) => {
                    const sId = String(inst.id);
                    const checked = selectedSensorIds.includes(sId);
                    return (
                      <label
                        key={sId}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-blue-50/70 border-blue-300 text-slate-950'
                            : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelection(selectedSensorIds, setSelectedSensorIds, sId)}
                            className="w-4 h-4 accent-blue-800 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold truncate">{sId}</div>
                            <div className="text-[10.5px] text-slate-500 truncate">
                              {inst.instrumentType || 'Sensor'}
                              {inst.associatedDeviceId ? ` · ${inst.associatedDeviceId}` : ''}
                            </div>
                          </div>
                        </div>
                        {inst.lastUnit && (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 shrink-0">
                            {inst.lastUnit}
                          </span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>
              <p className="text-[10.5px] text-slate-400">
                Shows sensors belonging to the selected devices above.
              </p>
            </div>
          </div>
        </div>

        {/* Step 3: Columns & Live Table Preview */}
        <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-blue-800 !text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                3
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-950 flex items-center gap-1.5">
                  <Columns className="w-4 h-4 text-blue-800" />
                  <span>Select Table Columns ({selectedColumns.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500">Click chips to add or remove columns in your custom report.</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setSelectedColumns(CUSTOM_REPORT_COLUMNS.map((c) => c.key))}
                className="text-blue-800 hover:underline cursor-pointer"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => setSelectedColumns(DEFAULT_CUSTOM_REPORT_COLUMNS)}
                className="text-slate-600 hover:underline cursor-pointer"
              >
                Reset Defaults
              </button>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            {columnGroups.map(([groupName, cols]) => (
              <div key={groupName} className="flex flex-col sm:flex-row sm:items-center gap-2 py-1.5 border-b border-slate-100/80 last:border-0">
                <div className="w-40 shrink-0 text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                  {groupName}
                </div>
                <div className="flex flex-wrap gap-1.5 flex-1">
                  {cols.map((col) => {
                    const active = selectedColumns.includes(col.key);
                    return (
                      <button
                        key={col.key}
                        type="button"
                        onClick={() => toggleSelection(selectedColumns, setSelectedColumns, col.key)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11.5px] font-semibold transition-all cursor-pointer ${
                          active
                            ? 'bg-blue-800 border-blue-800 hover:bg-blue-900 !text-white shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50/40'
                        }`}
                      >
                        {active && <Check className="w-3 h-3 !text-white shrink-0" />}
                        <span className={active ? '!text-white' : ''}>{col.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Live Table Preview */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-blue-800" />
                <span>Live Table Preview</span>
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                {previewColumns.length + 4} columns total
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold">
                    <th className="py-2.5 px-3 text-left whitespace-nowrap text-slate-700">Collected At (IST)</th>
                    <th className="py-2.5 px-3 text-left whitespace-nowrap text-slate-700">Source</th>
                    <th className="py-2.5 px-3 text-left whitespace-nowrap text-slate-700">Device</th>
                    <th className="py-2.5 px-3 text-left whitespace-nowrap text-slate-700">Sensor</th>
                    {previewColumns.map((c) => (
                      <th key={c.key} className="py-2.5 px-3 text-left whitespace-nowrap text-slate-700">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-slate-50/60 text-slate-400 font-mono text-[10.5px]">
                    <td className="py-2 px-3 whitespace-nowrap font-sans">Sample (Today, 09:00 IST)</td>
                    <td className="py-2 px-3 whitespace-nowrap">SCHEDULED</td>
                    <td className="py-2 px-3 whitespace-nowrap">DEV-01</td>
                    <td className="py-2 px-3 whitespace-nowrap">INST-01</td>
                    {previewColumns.map((c) => (
                      <td key={c.key} className="py-2 px-3 whitespace-nowrap">
                        --
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-xs text-slate-500 font-medium">
            Schedule: <span className="font-mono font-bold text-slate-800">{collectionTimes.join(', ')} IST</span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/reports/custom')}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-900 disabled:opacity-60 !text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
            >
              <Save className="w-4 h-4 !text-white" />
              <span className="!text-white">
                {saving ? 'Saving Report...' : isEdit ? 'Update Report' : 'Save & Create Report'}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
