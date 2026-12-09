import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Box, Check, CheckCircle2, FileBox, RefreshCw, Search, Upload, AlertTriangle, X
} from 'lucide-react';
import {
  createDigitalTwin,
  getDevices,
  getDigitalTwin,
  getInstruments,
  getOrganizations,
  getProjects,
  getSites,
  updateDigitalTwin,
  uploadDigitalTwinGlb,
} from '../api/apiClient';
import { mergeDevicesAndInstruments } from '../utils/twinSensorHelper';
import { useAuth } from '../context/AuthContext';

const MAX_GLB_BYTES = 100 * 1024 * 1024; // 100 MB

function formatBytes(bytes) {
  if (!bytes || !Number.isFinite(Number(bytes))) return '--';
  const n = Number(bytes);
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

export default function DigitalTwinFormPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: routeTwinId } = useParams();
  const isEditMode = Boolean(routeTwinId);

  const { user: currentUser } = useAuth();
  const isOrgAdmin = currentUser?.role === 'ORG_ADMIN';

  const [orgsList, setOrgsList] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [sitesList, setSitesList] = useState([]);
  const [devicesList, setDevicesList] = useState([]);
  const [editingTwin, setEditingTwin] = useState(() => location.state?.twin || null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef(null);
  const [glbFile, setGlbFile] = useState(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showAllOrgDevices, setShowAllOrgDevices] = useState(false);
  const [sensorSearch, setSensorSearch] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    organizationId: '',
    projectId: '',
    siteId: '',
    location: '',
    description: '',
    selectedDevices: [],
  });

  useEffect(() => {
    let mounted = true;
    const initialTwin = location.state?.twin || null;

    Promise.all([
      getOrganizations().catch(() => ({ organizations: [] })),
      getProjects().catch(() => ({ projects: [] })),
      getSites().catch(() => ({ sites: [] })),
      getDevices().catch(() => ({ devices: [] })),
      getInstruments().catch(() => ({ instruments: [] })),
      isEditMode && !initialTwin
        ? getDigitalTwin(routeTwinId).catch(() => ({ digitalTwin: null }))
        : Promise.resolve({ digitalTwin: initialTwin }),
    ])
      .then(([orgsRes, projRes, sitesRes, devRes, instRes, twinRes]) => {
        if (!mounted) return;
        const orgs = Array.isArray(orgsRes?.organizations) ? orgsRes.organizations : [];
        const projs = Array.isArray(projRes?.projects) ? projRes.projects : [];
        const sites = Array.isArray(sitesRes?.sites) ? sitesRes.sites : [];
        const devs = Array.isArray(devRes?.devices) ? devRes.devices : [];
        const insts = Array.isArray(instRes?.instruments) ? instRes.instruments : [];
        const loadedTwin = twinRes?.digitalTwin || null;

        setOrgsList(orgs);
        setProjectsList(projs);
        setSitesList(sites);
        setDevicesList(mergeDevicesAndInstruments(devs, insts));

        if (isEditMode && loadedTwin) {
          setEditingTwin(loadedTwin);
          setFormData({
            name: loadedTwin.name || '',
            organizationId: loadedTwin.organizationId ? String(loadedTwin.organizationId) : '',
            projectId: loadedTwin.projectId ? String(loadedTwin.projectId) : '',
            siteId: loadedTwin.siteId ? String(loadedTwin.siteId) : '',
            location: loadedTwin.location || loadedTwin.Site?.location || loadedTwin.Site?.name || '',
            description: loadedTwin.description || '',
            selectedDevices: Array.isArray(loadedTwin.devices) ? loadedTwin.devices : [],
          });
        } else if (isEditMode && !loadedTwin) {
          setErrorMsg('Digital Twin record could not be loaded.');
        } else {
          // Pick an organization that has projects if available, otherwise first org
          const preferredOrg = isOrgAdmin
            ? orgs.find(o => String(o.id) === String(currentUser?.organizationId)) || orgs[0]
            : orgs.find(o => projs.some(p => String(p.organizationId) === String(o.id))) || orgs[0];
          const defaultOrgId = preferredOrg?.id ? String(preferredOrg.id) : '';
          const matchingProjects = defaultOrgId
            ? projs.filter(p => String(p.organizationId) === defaultOrgId)
            : projs;
          const defaultProjectId = matchingProjects[0]?.id ? String(matchingProjects[0].id) : '';
          const matchingSites = defaultProjectId
            ? sites.filter(s => String(s.projectId) === defaultProjectId)
            : [];
          const firstSite = matchingSites[0] || null;

          setFormData({
            name: '',
            organizationId: defaultOrgId,
            projectId: defaultProjectId,
            siteId: firstSite ? String(firstSite.id) : '',
            location: firstSite ? (firstSite.location || firstSite.address || firstSite.name || '') : '',
            description: '',
            selectedDevices: [],
          });
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [routeTwinId, isEditMode, isOrgAdmin, currentUser?.organizationId, location.state?.twin]);

  const filteredProjects = useMemo(() => {
    if (!formData.organizationId) return projectsList;
    return projectsList.filter(p => String(p.organizationId) === String(formData.organizationId));
  }, [projectsList, formData.organizationId]);

  const filteredSites = useMemo(() => {
    return sitesList.filter(s => {
      if (formData.projectId) {
        return String(s.projectId) === String(formData.projectId);
      }
      if (formData.organizationId) {
        if (String(s.organizationId) === String(formData.organizationId)) return true;
        const proj = projectsList.find(p => String(p.id) === String(s.projectId));
        return proj ? String(proj.organizationId) === String(formData.organizationId) : false;
      }
      return true;
    });
  }, [sitesList, projectsList, formData.projectId, formData.organizationId]);

  const availableDevicesForForm = useMemo(() => {
    const scoped = devicesList.filter(d => {
      if (!showAllOrgDevices && formData.siteId) {
        return String(d.siteId) === String(formData.siteId);
      }
      if (formData.projectId) {
        if (String(d.projectId) === String(formData.projectId)) return true;
        const devSite = sitesList.find(s => String(s.id) === String(d.siteId));
        return devSite ? String(devSite.projectId) === String(formData.projectId) : false;
      }
      if (formData.organizationId) {
        return String(d.organizationId) === String(formData.organizationId);
      }
      return true;
    });

    const q = sensorSearch.trim().toLowerCase();
    if (!q) return scoped;
    return scoped.filter(d =>
      [d.name, d.id, d.type].filter(Boolean).some(v => String(v).toLowerCase().includes(q))
    );
  }, [devicesList, sitesList, formData.siteId, formData.projectId, formData.organizationId, showAllOrgDevices, sensorSearch]);

  const handleOrgChange = (orgId) => {
    const matchingProjects = orgId
      ? projectsList.filter(p => String(p.organizationId) === String(orgId))
      : projectsList;
    const firstProj = matchingProjects[0] || null;
    const matchingSites = firstProj
      ? sitesList.filter(s => String(s.projectId) === String(firstProj.id))
      : [];
    const firstSite = matchingSites[0] || null;

    setFormData(prev => ({
      ...prev,
      organizationId: orgId,
      projectId: firstProj ? String(firstProj.id) : '',
      siteId: firstSite ? String(firstSite.id) : '',
      location: firstSite ? (firstSite.location || firstSite.address || firstSite.name || '') : '',
    }));
  };

  const handleProjectChange = (projectId) => {
    const matchingSites = projectId
      ? sitesList.filter(s => String(s.projectId) === String(projectId))
      : [];
    const firstSite = matchingSites[0] || null;

    setFormData(prev => ({
      ...prev,
      projectId,
      siteId: firstSite ? String(firstSite.id) : '',
      location: firstSite ? (firstSite.location || firstSite.address || firstSite.name || '') : '',
    }));
  };

  const handleSiteChange = (siteId) => {
    const site = sitesList.find(s => String(s.id) === String(siteId));
    setFormData(prev => ({
      ...prev,
      siteId,
      location: site ? (site.location || site.address || site.name || '') : prev.location,
    }));
  };

  const isDeviceChecked = (deviceId) =>
    formData.selectedDevices.some(d => String(d.deviceId) === String(deviceId));

  const toggleDeviceSelection = (dev) => {
    const id = String(dev.id);
    setFormData(prev => {
      const exists = prev.selectedDevices.some(d => String(d.deviceId) === id);
      if (exists) {
        return {
          ...prev,
          selectedDevices: prev.selectedDevices.filter(d => String(d.deviceId) !== id),
        };
      }
      return {
        ...prev,
        selectedDevices: [
          ...prev.selectedDevices,
          {
            deviceId: id,
            name: dev.name || id,
            siteId: dev.siteId ? String(dev.siteId) : null,
            meshName: null,
            x: null,
            y: null,
            z: null,
            scale: 1,
          },
        ],
      };
    });
  };

  const handleGlbFilePick = (file) => {
    if (!file) return;
    setErrorMsg('');
    if (!file.name.toLowerCase().endsWith('.glb')) {
      setErrorMsg('Please select a valid binary .glb 3D model file.');
      return;
    }
    if (file.size > MAX_GLB_BYTES) {
      setErrorMsg('GLB file exceeds the maximum limit of 100 MB.');
      return;
    }
    setGlbFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!formData.organizationId) {
      setErrorMsg('Please select an Organization.');
      return;
    }
    if (!formData.projectId) {
      setErrorMsg('Please select a Project.');
      return;
    }
    if (!formData.siteId) {
      setErrorMsg('Please select a Project Site.');
      return;
    }
    if (!isEditMode && !glbFile) {
      setErrorMsg('Please upload a .glb 3D model file.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim() || undefined,
        organizationId: Number(formData.organizationId),
        projectId: Number(formData.projectId),
        siteId: formData.siteId,
        location: formData.location.trim(),
        description: formData.description.trim(),
        devices: formData.selectedDevices,
      };

      let savedTwin;
      if (isEditMode && editingTwin?.id) {
        const res = await updateDigitalTwin(editingTwin.id, payload);
        savedTwin = res?.digitalTwin;
      } else {
        const res = await createDigitalTwin(payload);
        savedTwin = res?.digitalTwin;
      }

      if (savedTwin?.id && glbFile) {
        const uploadRes = await uploadDigitalTwinGlb(savedTwin.id, glbFile);
        savedTwin = uploadRes?.digitalTwin || savedTwin;
      }

      navigate('/digital-twin', {
        replace: true,
        state: {
          flash: {
            type: 'success',
            text: isEditMode
              ? `Digital Twin "${savedTwin?.name || formData.name || 'Record'}" updated.`
              : `Digital Twin "${savedTwin?.name || formData.name || 'Record'}" created.`,
          },
        },
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to save Digital Twin.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full h-10 px-3.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-white text-[13px] font-normal text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-colors';

  const selectClass =
    'w-full h-10 px-3.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-white text-[13px] font-medium text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 disabled:bg-slate-50 disabled:text-slate-500 cursor-pointer transition-colors';

  return (
    <div className="twin-modern-ui w-full max-w-[1780px] mx-auto space-y-6 pb-8">
      {/* Full-Width Page Header */}
      <div className="bg-white border border-slate-200 rounded-xl px-6 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/digital-twin')}
            className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50/60 hover:border-blue-200 text-slate-800 text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 shadow-2xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <div className="h-6 w-px bg-slate-200 hidden sm:block" />
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
            <Box className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-slate-900 tracking-tight truncate">
              {isEditMode ? `Edit ${editingTwin?.name || 'Digital Twin'}` : 'New Digital Twin'}
            </h1>
            <p className="text-[12.5px] text-slate-600 mt-0.5 truncate">
              Set the site assignment, upload your 3D GLB mesh, and choose sensors to map.
            </p>
          </div>
        </div>
      </div>

      {/* Validation / API Error Banner */}
      {errorMsg && (
        <div className="px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-red-800 text-[13px] font-medium flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="p-1 rounded hover:bg-red-100 text-red-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-[13px] text-slate-600 shadow-sm">
          Loading site configuration…
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left 7 Columns: General Info + Sensors */}
          <div className="xl:col-span-7 space-y-6">
            {/* Card 1: General Info & Site Hierarchy */}
            <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-white via-white to-sky-50/40">
              <h2 className="text-[14.5px] font-semibold text-slate-900">General &amp; Site Assignment</h2>
              <p className="text-[12.5px] text-slate-600 mt-0.5">
                Link this 3D twin to an organization, project, and physical site.
              </p>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12.5px] font-semibold text-slate-800 mb-1.5">
                    Twin Name
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Slope Monitor 122+730"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-semibold text-slate-800 mb-1.5">
                    Location / Chainage
                  </label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={e => setFormData(prev => ({ ...prev, location: e.target.value }))}
                    placeholder="Auto-filled from selected site"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[12.5px] font-semibold text-slate-800 mb-1.5">
                    Organization <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    disabled={isOrgAdmin}
                    value={formData.organizationId}
                    onChange={e => handleOrgChange(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">Select organization</option>
                    {orgsList.map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12.5px] font-semibold text-slate-800 mb-1.5">
                    Project <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={formData.projectId}
                    onChange={e => handleProjectChange(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">Select project</option>
                    {filteredProjects.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12.5px] font-semibold text-slate-800 mb-1.5">
                    Project Site <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={formData.siteId}
                    onChange={e => handleSiteChange(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">Select site</option>
                    {filteredSites.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[12.5px] font-semibold text-slate-800 mb-1.5">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Optional structural notes or monitoring context…"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-colors"
                />
              </div>
            </div>
          </section>

          {/* Card 2: Assigned Sensors */}
          <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-white via-white to-sky-50/40 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h2 className="text-[14.5px] font-semibold text-slate-900">Sensors</h2>
                <span className="font-mono text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md px-2.5 py-0.5">
                  {formData.selectedDevices.length} selected
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[12px]">
                <label className="inline-flex items-center gap-1.5 text-slate-700 font-medium cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showAllOrgDevices}
                    onChange={e => setShowAllOrgDevices(e.target.checked)}
                    className="accent-blue-500 rounded"
                  />
                  Include project sensors
                </label>
                {availableDevicesForForm.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const existingById = Object.fromEntries(
                        formData.selectedDevices.map(d => [String(d.deviceId), d])
                      );
                      const next = availableDevicesForForm.map(d => {
                        const id = String(d.id);
                        return existingById[id] || {
                          deviceId: id,
                          name: d.name || id,
                          siteId: d.siteId ? String(d.siteId) : null,
                          meshName: null,
                          x: null,
                          y: null,
                          z: null,
                          scale: 1,
                        };
                      });
                      setFormData(prev => ({ ...prev, selectedDevices: next }));
                    }}
                    className="font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    Select all
                  </button>
                )}
                {formData.selectedDevices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, selectedDevices: [] }))}
                    className="font-medium text-slate-600 hover:text-slate-800 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={sensorSearch}
                  onChange={e => setSensorSearch(e.target.value)}
                  placeholder="Search sensors by name or device ID…"
                  className="w-full h-9.5 pl-9 pr-3 rounded-lg border border-slate-200 hover:border-slate-300 bg-white text-[12.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-colors"
                />
              </div>

              {availableDevicesForForm.length === 0 ? (
                <div className="py-8 px-4 text-center text-[12.5px] text-slate-600 bg-sky-50/30 border border-dashed border-sky-200 rounded-lg">
                  No sensors found for this site. You can also assign and position sensors later inside the 3D viewer.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-0.5">
                  {availableDevicesForForm.map(dev => {
                    const checked = isDeviceChecked(dev.id);
                    return (
                      <button
                        key={dev.id}
                        type="button"
                        onClick={() => toggleDeviceSelection(dev)}
                        className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          checked
                            ? 'bg-blue-50 border-blue-400 text-slate-900 shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-800 hover:border-blue-300 hover:bg-sky-50/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[12.5px] font-semibold text-slate-900 truncate">
                              {dev.name || dev.id}
                            </span>
                            {dev.isInstrument && (
                              <span className="text-[9.5px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                                {dev.type || 'Sensor'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            {dev.id}
                            {dev.associatedDeviceId ? ` · via ${dev.associatedDeviceId}` : ''}
                          </div>
                        </div>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                            checked
                              ? 'bg-blue-500 border-blue-500 text-white'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
          </div>

          {/* Right 5 Columns: 3D GLB Upload + Submit */}
          <div className="xl:col-span-5 space-y-6">
            {/* Card 3: 3D Model (.glb) */}
            <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-white via-white to-sky-50/40 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14.5px] font-semibold text-slate-900">
                      3D Model File {!isEditMode && <span className="text-red-500">*</span>}
                    </h2>
                    {(glbFile || editingTwin?.glbUrl) && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 h-6.5 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 text-[11px] font-semibold cursor-pointer transition-colors shadow-2xs"
                        title="Choose a replacement .glb 3D model file"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Replace</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[12.5px] text-slate-600 mt-0.5">
                    Binary glTF 2.0 (<span className="font-mono">.glb</span>) up to 100 MB
                    {isEditMode ? ' — upload only if replacing the existing file.' : '.'}
                  </p>
                </div>
                {(glbFile || editingTwin?.glbUrl) && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {glbFile ? 'Selected' : 'On server'}
                  </span>
                )}
              </div>

              <div className="p-6 space-y-4">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(false);
                    handleGlbFilePick(e.dataTransfer.files?.[0]);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl px-6 py-11 text-center cursor-pointer transition-colors ${
                    isDraggingFile
                      ? 'border-blue-500 bg-blue-50/80'
                      : glbFile
                      ? 'border-emerald-400 bg-emerald-50/35'
                      : 'border-sky-300 bg-sky-50/35 hover:border-blue-500 hover:bg-blue-50/55'
                  }`}
                >
                  {glbFile ? (
                    <div className="flex flex-col items-center justify-center gap-2.5">
                      <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0 shadow-2xs">
                        <FileBox className="w-5 h-5" />
                      </div>
                      <div className="text-center min-w-0">
                        <div className="text-[13.5px] font-semibold text-slate-900 break-all">{glbFile.name}</div>
                        <div className="text-[12px] font-mono text-slate-600 mt-0.5">
                          {formatBytes(glbFile.size)} &bull; Click or drop to replace
                        </div>
                      </div>
                    </div>
                  ) : editingTwin?.glbUrl ? (
                    <div className="flex flex-col items-center justify-center gap-2.5">
                      <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs">
                        <FileBox className="w-5 h-5" />
                      </div>
                      <div className="text-center min-w-0">
                        <div className="text-[13.5px] font-semibold text-slate-900 break-all">
                          {editingTwin.glbFileName || 'model.glb'}
                        </div>
                        <div className="text-[12px] font-mono text-slate-600 mt-0.5">
                          {formatBytes(editingTwin.glbFileSize)} &bull; Drop a new .glb or click to replace
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="w-11 h-11 rounded-xl bg-white border border-blue-200 shadow-xs flex items-center justify-center mx-auto text-blue-600">
                        <Upload className="w-5 h-5" />
                      </div>
                      <div className="text-[13.5px] font-semibold text-slate-900">
                        Drop your <span className="font-mono text-blue-600">.glb</span> file here, or{' '}
                        <span className="text-blue-600 underline underline-offset-2">browse</span>
                      </div>
                      <div className="text-[12px] text-slate-600">
                        Supports terrain and structural 3D models up to 100 MB
                      </div>
                    </div>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".glb,model/gltf-binary"
                    className="hidden"
                    onChange={e => {
                      handleGlbFilePick(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>

                {glbFile && (
                  <button
                    type="button"
                    onClick={() => setGlbFile(null)}
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-medium text-slate-700 cursor-pointer transition-colors"
                  >
                    Clear selected file
                  </button>
                )}

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate('/digital-twin')}
                    className="h-10 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[13px] font-medium cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 h-10 px-5 rounded-lg bg-blue-500 hover:bg-blue-600 disabled:opacity-50 text-white text-[13px] font-semibold shadow-sm shadow-blue-500/25 cursor-pointer transition-colors"
                  >
                    {submitting
                      ? (glbFile ? 'Uploading & Saving…' : 'Saving…')
                      : (isEditMode ? 'Save Changes' : 'Create Digital Twin')}
                  </button>
                </div>
              </div>
            </section>
          </div>
        </form>
      )}
    </div>
  );
}
