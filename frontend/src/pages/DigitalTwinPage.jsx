import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box, Plus, Eye, Edit, Trash2, X, Upload, CheckCircle2, AlertTriangle,
  Building2, FolderTree, MapPin, Cpu, FileBox, Search
} from 'lucide-react';
import {
  getDigitalTwins, createDigitalTwin, updateDigitalTwin,
  uploadDigitalTwinGlb, deleteDigitalTwin,
  getOrganizations, getProjects, getSites, getDevices
} from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import DigitalTwinGlbViewer from '../components/DigitalTwinGlbViewer';

const MAX_GLB_BYTES = 100 * 1024 * 1024; // 100 MB

function formatBytes(bytes) {
  if (!bytes || !Number.isFinite(Number(bytes))) return '--';
  const n = Number(bytes);
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

export default function DigitalTwinPage() {
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const isOrgAdmin = currentUser?.role === 'ORG_ADMIN';
  const canManage = isSuperAdmin || isOrgAdmin || !currentUser?.role;

  const [twins, setTwins] = useState([]);
  const [orgsList, setOrgsList] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [sitesList, setSitesList] = useState([]);
  const [devicesList, setDevicesList] = useState([]);

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingTwin, setViewingTwin] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTwin, setEditingTwin] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const fileInputRef = useRef(null);
  const [glbFile, setGlbFile] = useState(null);
  const [showAllOrgDevices, setShowAllOrgDevices] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    organizationId: '',
    projectId: '',
    siteId: '',
    location: '',
    description: '',
    selectedDevices: [], // Array of normalized device objects { deviceId, name, siteId, meshName, x, y, z }
  });

  const flashMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: '', text: '' }), 4500);
  };

  useEffect(() => {
    let mounted = true;
    Promise.all([
      getDigitalTwins().catch(() => ({ digitalTwins: [] })),
      getOrganizations().catch(() => ({ organizations: [] })),
      getProjects().catch(() => ({ projects: [] })),
      getSites().catch(() => ({ sites: [] })),
      getDevices().catch(() => ({ devices: [] })),
    ])
      .then(([twinsRes, orgsRes, projRes, sitesRes, devRes]) => {
        if (!mounted) return;
        setTwins(Array.isArray(twinsRes?.digitalTwins) ? twinsRes.digitalTwins : []);
        setOrgsList(Array.isArray(orgsRes?.organizations) ? orgsRes.organizations : []);
        setProjectsList(Array.isArray(projRes?.projects) ? projRes.projects : []);
        setSitesList(Array.isArray(sitesRes?.sites) ? sitesRes.sites : []);
        setDevicesList(Array.isArray(devRes?.devices) ? devRes.devices : []);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, []);

  // Cascading Filter 1: Projects filtered by chosen Organization
  const filteredProjects = useMemo(() => {
    if (!formData.organizationId) return projectsList;
    return projectsList.filter(p => String(p.organizationId) === String(formData.organizationId));
  }, [projectsList, formData.organizationId]);

  // Cascading Filter 2: Project Sites filtered strictly by chosen Project (and Organization)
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

  // Devices matching selected Site / Project / Org for attachment in JSONB
  const availableDevicesForForm = useMemo(() => {
    return devicesList.filter(d => {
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
  }, [devicesList, sitesList, formData.siteId, formData.projectId, formData.organizationId, showAllOrgDevices]);

  const handleOpenAdd = () => {
    const defaultOrgId = isOrgAdmin
      ? String(currentUser?.organizationId || orgsList[0]?.id || '')
      : String(orgsList[0]?.id || '');

    const matchingProjects = defaultOrgId
      ? projectsList.filter(p => String(p.organizationId) === defaultOrgId)
      : projectsList;
    const defaultProjectId = matchingProjects[0]?.id ? String(matchingProjects[0].id) : '';

    const matchingSites = defaultProjectId
      ? sitesList.filter(s => String(s.projectId) === defaultProjectId)
      : [];
    const firstSite = matchingSites[0] || null;

    setEditingTwin(null);
    setGlbFile(null);
    setShowAllOrgDevices(false);
    setFormData({
      name: '',
      organizationId: defaultOrgId,
      projectId: defaultProjectId,
      siteId: firstSite ? String(firstSite.id) : '',
      location: firstSite ? (firstSite.location || firstSite.address || firstSite.name || '') : '',
      description: '',
      selectedDevices: [],
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (twin) => {
    setEditingTwin(twin);
    setGlbFile(null);
    setShowAllOrgDevices(false);
    setFormData({
      name: twin.name || '',
      organizationId: twin.organizationId ? String(twin.organizationId) : '',
      projectId: twin.projectId ? String(twin.projectId) : '',
      siteId: twin.siteId ? String(twin.siteId) : '',
      location: twin.location || twin.Site?.location || twin.Site?.name || '',
      description: twin.description || '',
      selectedDevices: Array.isArray(twin.devices) ? twin.devices : [],
    });
    setModalOpen(true);
  };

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
          },
        ],
      };
    });
  };

  const handleGlbFilePick = (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.glb')) {
      flashMsg('error', 'Please select a valid .glb 3D model file.');
      return;
    }
    if (file.size > MAX_GLB_BYTES) {
      flashMsg('error', 'GLB file exceeds maximum size of 100 MB.');
      return;
    }
    setGlbFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.organizationId) {
      flashMsg('error', 'Please select an Organization.');
      return;
    }
    if (!formData.projectId) {
      flashMsg('error', 'Please select a Project.');
      return;
    }
    if (!formData.siteId) {
      flashMsg('error', 'Please select a Project Site / Location.');
      return;
    }
    if (!editingTwin && !glbFile) {
      flashMsg('error', 'Please upload a .glb 3D model file.');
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
      if (editingTwin) {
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

      if (savedTwin) {
        setTwins(prev => {
          const without = prev.filter(t => t.id !== savedTwin.id);
          return [savedTwin, ...without];
        });
      }
      setModalOpen(false);
      flashMsg('success', editingTwin ? 'Digital Twin updated successfully.' : 'Digital Twin created and GLB saved to server.');
    } catch (err) {
      flashMsg('error', err?.message || 'Failed to save Digital Twin.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (twin) => {
    if (!window.confirm(`Delete Digital Twin "${twin.name}" and its stored GLB file?`)) return;
    try {
      await deleteDigitalTwin(twin.id);
      setTwins(prev => prev.filter(t => t.id !== twin.id));
      flashMsg('success', `Deleted Digital Twin "${twin.name}".`);
    } catch (err) {
      flashMsg('error', err?.message || 'Failed to delete Digital Twin.');
    }
  };

  const filteredTwins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return twins;
    return twins.filter(t =>
      [
        t.name,
        t.location,
        t.glbFileName,
        t.Organization?.name,
        t.Project?.name,
        t.Site?.name,
      ]
        .filter(Boolean)
        .some(v => String(v).toLowerCase().includes(q))
    );
  }, [twins, searchQuery]);

  // If 3D GLB Viewer is open, render full viewer workspace
  if (viewingTwin) {
    return (
      <DigitalTwinGlbViewer
        key={`${viewingTwin.id}:${viewingTwin.glbUrl || ''}`}
        twin={viewingTwin}
        allDevices={devicesList}
        canEdit={canManage}
        onBack={() => setViewingTwin(null)}
        onTwinUpdated={(updated) => {
          setViewingTwin(updated);
          setTwins(prev => prev.map(t => (t.id === updated.id ? updated : t)));
        }}
      />
    );
  }

  return (
    <div className="space-y-4 font-sans text-slate-800">
      {/* Page Header + Top-Right Add Digital Twin Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-600 flex items-center justify-center shrink-0">
            <Box className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
              Digital Twin
            </h1>
            <p className="text-xs text-slate-500">
              Manage 3D GLB structural models mapped to Organizations, Projects, Project Sites &amp; JSONB Devices
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative hidden sm:block">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search digital twins..."
              className="h-9 pl-8 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 w-52"
            />
          </div>

          {canManage && (
            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Digital Twin
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {msg.text && (
        <div
          className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold shadow-xs ${
            msg.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {msg.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Digital Twins List Table */}
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Digital Twin / GLB File</th>
                <th className="py-3 px-4">Organization</th>
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-4">Project Site / Location</th>
                <th className="py-3 px-4">Devices (JSONB)</th>
                <th className="py-3 px-4">Model Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Loading Digital Twins...
                  </td>
                </tr>
              ) : filteredTwins.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      <FileBox className="w-8 h-8 text-slate-300" />
                      <div className="text-sm font-bold text-slate-600">No Digital Twins Found</div>
                      <p className="text-xs max-w-sm">
                        Click &ldquo;Add Digital Twin&rdquo; at the top right to upload a 3D `.glb` file and attach devices.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredTwins.map(twin => {
                  const orgName =
                    twin.Organization?.name ||
                    orgsList.find(o => Number(o.id) === Number(twin.organizationId))?.name ||
                    `Org #${twin.organizationId || '-'}`;
                  const projName =
                    twin.Project?.name ||
                    projectsList.find(p => Number(p.id) === Number(twin.projectId))?.name ||
                    `Project #${twin.projectId || '-'}`;
                  const siteObj = twin.Site || sitesList.find(s => String(s.id) === String(twin.siteId));
                  const siteLabel = siteObj?.name || twin.siteId || '--';
                  const mapped = Array.isArray(twin.devices) ? twin.devices : [];
                  const pinnedCount = mapped.filter(d => d.x !== null && d.y !== null && d.z !== null).length;

                  return (
                    <tr key={twin.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{twin.name}</div>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {twin.glbFileName || (twin.glbUrl ? 'model.glb' : 'No GLB file')}
                          {twin.glbFileSize ? ` • ${formatBytes(twin.glbFileSize)}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">{orgName}</td>
                      <td className="py-3 px-4 text-slate-700 font-medium">{projName}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{siteLabel}</div>
                        {twin.location && twin.location !== siteLabel && (
                          <div className="text-[11px] text-slate-500">{twin.location}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-bold text-[10px]">
                            {mapped.length} Device{mapped.length === 1 ? '' : 's'}
                          </span>
                          {mapped.length > 0 && (
                            <span className="text-[10px] text-slate-500">
                              ({pinnedCount} pinned)
                            </span>
                          )}
                        </div>
                        {mapped.length > 0 && (
                          <div className="text-[10px] font-mono text-slate-500 truncate max-w-[200px] mt-0.5">
                            {mapped.slice(0, 3).map(d => d.deviceId).join(', ')}
                            {mapped.length > 3 ? ` +${mapped.length - 3}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {twin.glbUrl ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px]">
                            GLB Ready
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 font-bold text-[10px]">
                            No GLB
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingTwin(twin)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] cursor-pointer transition-colors"
                            title="Open 3D GLB Structure & Devices"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View GLB
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(twin)}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                                title="Edit Digital Twin"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(twin)}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 text-red-600 cursor-pointer"
                                title="Delete Digital Twin"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Digital Twin Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4">
          <div className="w-full max-w-2xl max-h-[90vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/80 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <Box className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {editingTwin ? `Edit Digital Twin: ${editingTwin.name}` : 'Add Digital Twin'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Link Organization, Project, Site Location, 3D GLB file &amp; JSONB Devices
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
                {/* Digital Twin Name */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Digital Twin Name
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Dam Embankment 3D Twin (auto-filled from site if blank)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                {/* Cascading 3 Dropdowns: Organization -> Project -> Project Site */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      Organization *
                    </label>
                    <select
                      required
                      disabled={isOrgAdmin}
                      value={formData.organizationId}
                      onChange={e => handleOrgChange(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100"
                    >
                      <option value="">-- Select Organization --</option>
                      {orgsList.map(o => (
                        <option key={o.id} value={o.id}>{o.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 flex items-center gap-1">
                      <FolderTree className="w-3.5 h-3.5 text-slate-400" />
                      Project *
                    </label>
                    <select
                      required
                      value={formData.projectId}
                      onChange={e => handleProjectChange(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="">-- Select Project ({filteredProjects.length}) --</option>
                      {filteredProjects.map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      Project Site *
                    </label>
                    <select
                      required
                      value={formData.siteId}
                      onChange={e => handleSiteChange(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="">-- Select Site ({filteredSites.length}) --</option>
                      {filteredSites.map(s => (
                        <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Location label stored in PostgreSQL */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Location Label (stored in PostgreSQL table)
                  </label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={e => setFormData(prev => ({ ...prev, location: e.target.value }))}
                    placeholder="Auto-filled from selected Project Site or enter custom location"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                {/* .GLB File Upload (stored on server) */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    3D Model File (.glb) {editingTwin ? '(optional to replace existing)' : '*'} &bull; Max 100 MB
                  </label>
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleGlbFilePick(e.dataTransfer.files?.[0]);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-4 text-center cursor-pointer bg-slate-50/70 hover:bg-blue-50/40 transition-colors"
                  >
                    <Upload className="w-5 h-5 text-blue-600 mx-auto mb-1" />
                    {glbFile ? (
                      <div>
                        <div className="font-bold text-slate-900">{glbFile.name}</div>
                        <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                          Ready to upload &bull; {formatBytes(glbFile.size)}
                        </div>
                      </div>
                    ) : editingTwin?.glbUrl ? (
                      <div>
                        <div className="font-semibold text-slate-800">
                          Current GLB: {editingTwin.glbFileName || 'model.glb'} ({formatBytes(editingTwin.glbFileSize)})
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Drop a new .glb file here or click to replace
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="font-semibold text-slate-700">Drop .glb file here or click to browse</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">Binary glTF 2.0 (.glb) up to 100 MB</div>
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
                </div>

                {/* Devices Checklist (stored in PostgreSQL JSONB) */}
                <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/60 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-slate-800">
                      <Cpu className="w-4 h-4 text-blue-600" />
                      <span>Devices to Display in GLB (JSONB)</span>
                      <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px]">
                        {formData.selectedDevices.length} selected
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <label className="inline-flex items-center gap-1 text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showAllOrgDevices}
                          onChange={e => setShowAllOrgDevices(e.target.checked)}
                          className="accent-blue-600"
                        />
                        All project devices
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
                              };
                            });
                            setFormData(prev => ({ ...prev, selectedDevices: next }));
                          }}
                          className="text-blue-600 hover:underline font-semibold cursor-pointer"
                        >
                          Select All
                        </button>
                      )}
                      {formData.selectedDevices.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, selectedDevices: [] }))}
                          className="text-slate-500 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {availableDevicesForForm.length === 0 ? (
                    <p className="text-[11px] text-slate-400 py-2">
                      No devices found for the selected site/project. You can also pin/add devices later inside the 3D GLB viewer.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                      {availableDevicesForForm.map(dev => {
                        const checked = isDeviceChecked(dev.id);
                        return (
                          <label
                            key={dev.id}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer transition-colors ${
                              checked
                                ? 'bg-blue-50 border-blue-300 text-blue-900 font-semibold'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleDeviceSelection(dev)}
                              className="accent-blue-600"
                            />
                            <span className="truncate flex-1">{dev.name || dev.id}</span>
                            <span className="font-mono text-[10px] text-slate-400">{dev.id}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Description (Optional)</label>
                  <textarea
                    rows={2}
                    value={formData.description}
                    onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Notes about this 3D structural twin..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs shadow-xs cursor-pointer"
                >
                  {submitting
                    ? (glbFile ? 'Uploading GLB & Saving...' : 'Saving...')
                    : (editingTwin ? 'Update Digital Twin' : 'Create Digital Twin')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
