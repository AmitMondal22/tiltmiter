import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Edit, Trash2, Sliders, CheckCircle2, ChevronRight, ChevronDown, X, AlertTriangle, Loader2, Camera, Upload, Cpu,
  Eye, Wifi, Battery, RefreshCw, TrendingUp, Search, ArrowUpDown, Server, Radio, Mountain, Gauge
} from 'lucide-react';
import { getDevices, getSites, getStructures, getOrganizations, getProjects, createDevice, updateDevice, deleteDevice, configureDeviceTelemetry, formatAssetUrl } from '../api/apiClient';
import { formatBatteryPercentage, formatCSQPercentage } from '../utils/telemetryHelper';
import { formatFullDateTime } from '../utils/dateHelper';
import { ddToDms, dmsToDd, formatLatLngPair, getStoredCoordFormat, setStoredCoordFormat } from '../utils/coordinateHelper';

const DEVICE_CATEGORIES = ['Datalogger', 'Standalone device', 'Gateway'];
const DEVICE_MODELS = [
  'GNX-GEO1', 'GNX-GEO4', 'GNX-GEO8', 'GNX-GEO16',
  'ARGOS', 'ARGOS Lite', 'InclinoX',
  'Third-party gateway', 'Third-party device'
];
const DEVICE_PROTOCOLS = ['LoRaWAN', '4G / MQTT', '4G / HTTP', 'Ethernet', 'Wi-Fi', '4G/LTE', 'NB-IoT', 'RS485'];
const PAYLOAD_DECODERS = ['GNX GEO8 v1', 'Custom decoder'];
const NETWORK_REGIONS = ['IN865', 'EU868', 'US915'];
const ACTIVATION_MODES = ['OTAA', 'ABP'];
const POWER_SOURCES = ['Solar + battery', 'Battery', 'External DC'];
const CHANNEL_PROFILES = ['8 × VW inputs', 'Model-defined'];

function getDeviceIconMeta(category, deviceModel) {
  if (category === 'Gateway' || String(deviceModel || '').toLowerCase().includes('gateway')) {
    return { Icon: Radio, color: '#287a9e', bg: 'bg-sky-50', border: 'border-sky-200', label: 'Gateway' };
  }
  if (category === 'Datalogger' || String(deviceModel || '').startsWith('GNX-')) {
    return { Icon: Server, color: '#526b70', bg: 'bg-slate-100', border: 'border-slate-200', label: 'Datalogger' };
  }
  if (String(deviceModel || '').toUpperCase().includes('ARGOS')) {
    return { Icon: Mountain, color: '#b95c29', bg: 'bg-orange-50', border: 'border-orange-200', label: category || 'Standalone device' };
  }
  if (String(deviceModel || '').toLowerCase() === 'inclinox') {
    return { Icon: Gauge, color: '#3567ba', bg: 'bg-blue-50', border: 'border-blue-200', label: category || 'Standalone device' };
  }
  return { Icon: Cpu, color: '#59717a', bg: 'bg-slate-50', border: 'border-slate-200', label: category || 'Standalone device' };
}

export default function DevicesPage() {
  const navigate = useNavigate();
  const cardCls = 'rounded-2xl border border-slate-200 bg-white p-5 text-black shadow-xs';

  const [devicesList, setDevicesList] = useState([]);
  const [sitesList, setSitesList] = useState([]);
  const [structuresList, setStructuresList] = useState([]);
  const [orgsList, setOrgsList] = useState([]);
  const [projectsList, setProjectsList] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState(null);
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [coordViewFormat, setCoordViewFormat] = useState(getStoredCoordFormat);
  const [tableSearch, setTableSearch] = useState('');
  const [entriesLimit, setEntriesLimit] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState({ key: 'id', dir: 'asc' });
  const [coordInputType, setCoordInputType] = useState(() => getStoredCoordFormat());
  const [dmsLat, setDmsLat] = useState({ deg: '', min: '', sec: '', dir: 'N' });
  const [dmsLng, setDmsLng] = useState({ deg: '', min: '', sec: '', dir: 'E' });

  const [showOptionalFields, setShowOptionalFields] = useState(false);
  const [quickReg, setQuickReg] = useState({
    id: '',
    serialNumber: '',
    category: 'Datalogger',
    deviceModel: 'GNX-GEO8',
    protocol: 'LoRaWAN',
    networkIdentity: '',
  });
  const [quickSaving, setQuickSaving] = useState(false);

  const [formData, setFormData] = useState({
    id: '',
    name: '',
    serialNumber: '',
    category: 'Datalogger',
    deviceModel: 'GNX-GEO8',
    protocol: 'LoRaWAN',
    networkIdentity: '',
    sensorType: 'Inclinometer',
    organizationId: '',
    projectId: '',
    siteId: '',
    structureId: '',
    latitude: '',
    longitude: '',
    macAddress: '',
    status: 'ONLINE',
    gaugeLength_mm: 1000,
    sleep_count: 15,
    wake_count: 30,
    calibrate: false,
    imageUrl: '',
  });

  const [configForm, setConfigForm] = useState({
    sleep_count: '',
    wake_count: '',
    calibrate: false,
    status: 'ONLINE',
    imageUrl: '',
    samplingIntervalSeconds: 300,
    transmissionIntervalSeconds: 900,
    payloadDecoder: 'GNX GEO8 v1',
    networkRegion: 'IN865',
    activationMode: 'OTAA',
    powerSource: 'Solar + battery',
    channelProfile: '8 × VW inputs',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [devRes, sitesRes, structRes, orgsRes, projRes] = await Promise.all([
        getDevices().catch(() => ({ devices: [] })),
        getSites().catch(() => ({ sites: [] })),
        getStructures().catch(() => ({ structures: [] })),
        getOrganizations().catch(() => ({ organizations: [] })),
        getProjects().catch(() => ({ projects: [] })),
      ]);

      if (devRes?.devices) setDevicesList(devRes.devices);
      if (sitesRes?.sites) setSitesList(sitesRes.sites);
      if (structRes?.structures) setStructuresList(structRes.structures);
      if (orgsRes?.organizations) setOrgsList(orgsRes.organizations);
      if (projRes?.projects) setProjectsList(projRes.projects);
    } catch (e) {
      setDevicesList([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenAdd = () => {
    setEditingDevice(null);
    setShowOptionalFields(false);
    setFormData({
      id: '',
      name: '',
      serialNumber: '',
      category: 'Datalogger',
      deviceModel: 'GNX-GEO8',
      protocol: 'LoRaWAN',
      networkIdentity: '',
      sensorType: 'Inclinometer',
      organizationId: '',
      projectId: '',
      siteId: '',
      structureId: '',
      latitude: '',
      longitude: '',
      macAddress: '',
      status: 'ONLINE',
      gaugeLength_mm: 1000,
      sleep_count: 15,
      wake_count: 30,
      calibrate: false,
      imageUrl: '',
    });
    setCoordInputType(coordViewFormat);
    setDmsLat({ deg: '', min: '', sec: '', dir: 'N' });
    setDmsLng({ deg: '', min: '', sec: '', dir: 'E' });
    setModalOpen(true);
  };

  const handleOpenEdit = (dev, e) => {
    e?.stopPropagation();
    setEditingDevice(dev);
    setShowOptionalFields(true);

    // 1. Resolve parent structure & site
    const devSiteId = dev.siteId || '';
    const parentStruct = dev.structureId 
      ? structuresList.find(st => String(st.id) === String(dev.structureId) || String(st.structureId || '') === String(dev.structureId))
      : null;

    const effectiveSiteId = devSiteId || parentStruct?.siteId || '';
    const parentSite = effectiveSiteId 
      ? sitesList.find(s => String(s.id) === String(effectiveSiteId) || String(s.siteId || '') === String(effectiveSiteId))
      : null;

    // 2. Resolve organization from dev, site, project, or structure
    const parentProject = parentSite?.projectId 
      ? projectsList.find(p => String(p.id) === String(parentSite.projectId))
      : null;

    let orgId = dev.organizationId ? String(dev.organizationId) : '';
    if (!orgId && parentSite?.organizationId) {
      orgId = String(parentSite.organizationId);
    }
    if (!orgId && parentProject?.organizationId) {
      orgId = String(parentProject.organizationId);
    }
    if (!orgId && parentStruct?.organizationId) {
      orgId = String(parentStruct.organizationId);
    }
    if (!orgId && orgsList.length === 1) {
      orgId = String(orgsList[0].id);
    }

    setFormData({
      id: dev.id,
      name: dev.name,
      serialNumber: dev.serialNumber || '',
      category: dev.category || 'Standalone device',
      deviceModel: dev.deviceModel || 'InclinoX',
      protocol: dev.communicationType || 'LoRaWAN',
      networkIdentity: dev.networkIdentity || '',
      sensorType: dev.sensorType || 'Inclinometer',
      organizationId: orgId,
      projectId: dev.projectId ? String(dev.projectId) : (parentProject?.id ? String(parentProject.id) : ''),
      siteId: effectiveSiteId,
      structureId: dev.structureId || '',
      latitude: dev.latitude !== undefined && dev.latitude !== null ? dev.latitude : '',
      longitude: dev.longitude !== undefined && dev.longitude !== null ? dev.longitude : '',
      macAddress: dev.macAddress || '',
      status: dev.status || 'ONLINE',
      gaugeLength_mm: dev.gaugeLength_mm !== undefined && dev.gaugeLength_mm !== null ? dev.gaugeLength_mm : 1000,
      sleep_count: dev.sleep_count !== undefined && dev.sleep_count !== null ? dev.sleep_count : 15,
      wake_count: dev.wake_count !== undefined && dev.wake_count !== null ? dev.wake_count : 30,
      calibrate: Boolean(dev.calibrate),
      imageUrl: dev.imageUrl || '',
    });
    setCoordInputType(coordViewFormat);
    setDmsLat(ddToDms(dev.latitude, true));
    setDmsLng(ddToDms(dev.longitude, false));
    setModalOpen(true);
  };

  // Filtered projects: if organization selected, filter by org; otherwise show all projects
  const filteredProjects = formData.organizationId
    ? projectsList.filter(p => String(p.organizationId) === String(formData.organizationId))
    : projectsList;

  // Filtered sites: if organization or project selected, filter accordingly; otherwise show all sites
  const filteredSites = sitesList.filter(s => {
    if (formData.projectId && String(s.projectId) !== String(formData.projectId)) return false;
    if (formData.organizationId) {
      if (s.organizationId && String(s.organizationId) === String(formData.organizationId)) return true;
      if (s.projectId) {
        const prj = projectsList.find(p => String(p.id) === String(s.projectId));
        if (prj && String(prj.organizationId) === String(formData.organizationId)) return true;
      }
      return false;
    }
    return true;
  });

  // Filtered structures: if site selected, filter by site; otherwise show all structures
  const filteredStructures = formData.siteId
    ? structuresList.filter(st => {
        const targetSite = String(formData.siteId).trim().toLowerCase();
        if (st.siteId && String(st.siteId).trim().toLowerCase() === targetSite) return true;
        if (st.site && (
          String(st.site.id || '').trim().toLowerCase() === targetSite ||
          String(st.site.siteId || '').trim().toLowerCase() === targetSite
        )) return true;
        return false;
      })
    : structuresList;

  const handleImageFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (!file.type.startsWith('image/')) {
      setMsg({ type: 'error', text: 'Please select a valid image file (PNG, JPG, WebP).' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMsg({ type: 'error', text: 'Image file size must be less than 5 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setFormData(prev => ({ ...prev, imageUrl: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleConfigImageFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (!file.type.startsWith('image/')) {
      setMsg({ type: 'error', text: 'Please select a valid image file (PNG, JPG, WebP).' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMsg({ type: 'error', text: 'Image file size must be less than 5 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setConfigForm(prev => ({ ...prev, imageUrl: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleOpenConfig = (dev, e) => {
    e?.stopPropagation();
    setSelectedDevice(dev);
    const ms = dev.monitoringSettings || {};
    setConfigForm({
      sleep_count: dev.sleep_count !== undefined ? dev.sleep_count : '',
      wake_count: dev.wake_count !== undefined ? dev.wake_count : '',
      calibrate: Boolean(dev.calibrate ?? dev.hasReferenceZero),
      status: dev.status || 'ONLINE',
      imageUrl: dev.imageUrl || '',
      samplingIntervalSeconds: ms.samplingIntervalSeconds ?? 300,
      transmissionIntervalSeconds: ms.transmissionIntervalSeconds ?? 900,
      payloadDecoder: ms.payloadDecoder || 'GNX GEO8 v1',
      networkRegion: ms.networkRegion || 'IN865',
      activationMode: ms.activationMode || 'OTAA',
      powerSource: ms.powerSource || 'Solar + battery',
      channelProfile: ms.channelProfile || '8 × VW inputs',
    });
    setConfigModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const trimmedId = String(formData.id || '').trim();
    const trimmedSerial = String(formData.serialNumber || '').trim();
    if (!trimmedId || !trimmedSerial) {
      setMsg({ type: 'error', text: 'Device name / ID and Serial number are required.' });
      return;
    }

    const sleepVal = formData.sleep_count !== undefined && formData.sleep_count !== '' && Number(formData.sleep_count) >= 15
      ? Number(formData.sleep_count)
      : (editingDevice?.sleep_count || 15);
    const wakeVal = formData.wake_count !== undefined && formData.wake_count !== '' && Number(formData.wake_count) > 0
      ? Number(formData.wake_count)
      : (editingDevice?.wake_count || 30);
    const gaugeVal = parseFloat(formData.gaugeLength_mm) || 1000;

    const payload = {
      ...formData,
      id: trimmedId,
      name: String(formData.name || '').trim() || trimmedId,
      serialNumber: trimmedSerial,
      category: formData.category || 'Standalone device',
      deviceModel: formData.deviceModel || 'InclinoX',
      protocol: formData.protocol || 'LoRaWAN',
      communicationType: formData.protocol || 'LoRaWAN',
      networkIdentity: String(formData.networkIdentity || '').trim() || null,
      sleep_count: sleepVal,
      wake_count: wakeVal,
      gaugeLength_mm: gaugeVal,
      status: formData.status || 'ONLINE',
      organizationId: formData.organizationId && String(formData.organizationId).trim() !== '' ? Number(formData.organizationId) : null,
      projectId: formData.projectId && String(formData.projectId).trim() !== '' ? Number(formData.projectId) : null,
      structureId: formData.structureId && String(formData.structureId).trim() !== '' ? String(formData.structureId).trim() : null,
      siteId: formData.siteId && String(formData.siteId).trim() !== '' ? String(formData.siteId).trim() : null,
      latitude: formData.latitude !== '' && formData.latitude !== null && formData.latitude !== undefined && !isNaN(parseFloat(formData.latitude)) ? parseFloat(formData.latitude) : null,
      longitude: formData.longitude !== '' && formData.longitude !== null && formData.longitude !== undefined && !isNaN(parseFloat(formData.longitude)) ? parseFloat(formData.longitude) : null,
      imageUrl: formData.imageUrl !== undefined && formData.imageUrl !== '' ? formData.imageUrl : null,
    };
    try {
      if (editingDevice) {
        const res = await updateDevice(editingDevice.id, payload);
        const updatedDev = res?.device || { ...editingDevice, ...payload };
        setDevicesList(prev => prev.map(d => d.id === editingDevice.id ? { ...d, ...updatedDev } : d));
        setMsg({ type: 'success', text: `Device ${editingDevice.id} updated successfully.` });
      } else {
        const res = await createDevice(payload);
        const newDev = res?.device || { ...payload, battery: '100%', signal: '14' };
        setDevicesList(prev => [...prev, newDev]);
        setMsg({ type: 'success', text: `Device ${payload.id} created successfully.` });
      }
      setModalOpen(false);
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error saving device' });
    } finally {
      setTimeout(() => setMsg({ type: '', text: '' }), 3500);
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    const sleepVal = Number(configForm.sleep_count);
    const wakeVal = Number(configForm.wake_count);
    if (!sleepVal || sleepVal < 15) {
      setMsg({ type: 'error', text: 'Sleep count must be at least 15 minutes (15M minimum).' });
      return;
    }
    const payload = {
      sleep_count: sleepVal,
      wake_count: wakeVal > 0 ? wakeVal : 30,
      calibrate: Boolean(configForm.calibrate),
      status: configForm.status || 'ONLINE',
      imageUrl: configForm.imageUrl !== undefined && configForm.imageUrl !== '' ? configForm.imageUrl : null,
      monitoringSettings: {
        samplingIntervalSeconds: Number(configForm.samplingIntervalSeconds) || 300,
        transmissionIntervalSeconds: Number(configForm.transmissionIntervalSeconds) || 900,
        payloadDecoder: configForm.payloadDecoder || 'GNX GEO8 v1',
        networkRegion: configForm.networkRegion || 'IN865',
        activationMode: configForm.activationMode || 'OTAA',
        powerSource: configForm.powerSource || 'Solar + battery',
        channelProfile: configForm.channelProfile || '8 × VW inputs',
      },
    };
    try {
      const res = await configureDeviceTelemetry(selectedDevice.id, payload);
      const updatedDev = res?.device || { ...selectedDevice, ...payload };
      setDevicesList(prev => prev.map(d => d.id === selectedDevice.id ? { ...d, ...updatedDev, calibrate: payload.calibrate, hasReferenceZero: payload.calibrate } : d));
      setMsg({ type: 'success', text: `Configuration deployed to ${selectedDevice.id}. Calibrate: ${payload.calibrate ? 'ENABLED' : 'DISABLED'}.` });
      setConfigModalOpen(false);
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error configuring device' });
    } finally {
      setTimeout(() => setMsg({ type: '', text: '' }), 3500);
    }
  };

  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (id, e) => {
    e?.stopPropagation();
    if (!window.confirm(`Are you sure you want to permanently delete device node "${id}" and all its telemetry records?`)) {
      return;
    }
    setDeletingId(id);
    try {
      const res = await deleteDevice(id);
      setDevicesList(prev => prev.filter(d => String(d.id).toLowerCase() !== String(id).toLowerCase()));
      setMsg({ type: 'success', text: res?.message || `Device ${id} deleted successfully.` });
    } catch (err) {
      console.error('Delete device error:', err);
      setMsg({ type: 'error', text: err.message || `Failed to delete device ${id}.` });
    } finally {
      setDeletingId(null);
      setTimeout(() => setMsg({ type: '', text: '' }), 4000);
    }
  };


  const handleQuickRegister = async (e) => {
    e.preventDefault();
    const trimmedId = String(quickReg.id || '').trim();
    const trimmedSerial = String(quickReg.serialNumber || '').trim();
    if (!trimmedId || !trimmedSerial) {
      setMsg({ type: 'error', text: 'Device name / ID and Serial number are required.' });
      return;
    }
    setQuickSaving(true);
    try {
      const payload = {
        id: trimmedId,
        name: trimmedId,
        serialNumber: trimmedSerial,
        category: quickReg.category || 'Datalogger',
        deviceModel: quickReg.deviceModel || 'GNX-GEO8',
        protocol: quickReg.protocol || 'LoRaWAN',
        communicationType: quickReg.protocol || 'LoRaWAN',
        networkIdentity: String(quickReg.networkIdentity || '').trim() || null,
        sleep_count: 15,
        wake_count: 30,
        status: 'ONLINE',
      };
      const res = await createDevice(payload);
      const newDev = res?.device || payload;
      setDevicesList(prev => [...prev, newDev]);
      setQuickReg({
        id: '',
        serialNumber: '',
        category: 'Datalogger',
        deviceModel: 'GNX-GEO8',
        protocol: 'LoRaWAN',
        networkIdentity: '',
      });
      setMsg({ type: 'success', text: `Device ${trimmedId} registered in inventory.` });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error registering device' });
    } finally {
      setQuickSaving(false);
      setTimeout(() => setMsg({ type: '', text: '' }), 3500);
    }
  };

  return (
    <div className="space-y-4 font-sans text-black">
      {/* Toast */}
      {msg.text && (
        <div className={`p-3.5 rounded-xl border flex items-center gap-2 text-xs font-bold shadow-sm animate-fadeIn ${
          msg.type === 'error' ? 'bg-red-50 border-red-300 text-red-950' : 'bg-emerald-50 border-emerald-300 text-emerald-950'
        }`}>
          {msg.type === 'error' ? <AlertTriangle className="w-4 h-4 text-red-700" /> : <CheckCircle2 className="w-4 h-4 text-emerald-700" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Top Header Row */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Sensor Devices
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            {devicesList.length} registered inclinometer hardware nodes (Click any node to open live dashboard)
          </p>
        </div>

        {/* Action Buttons & Coordinate Format View Switcher */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-100 border border-slate-200 rounded-xl p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                setCoordViewFormat('DD');
                setStoredCoordFormat('DD');
              }}
              className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                coordViewFormat === 'DD' ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Display Coordinates in Decimal Degrees (DD)"
            >
              DD
            </button>
            <button
              type="button"
              onClick={() => {
                setCoordViewFormat('DMS');
                setStoredCoordFormat('DMS');
              }}
              className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                coordViewFormat === 'DMS' ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Display Coordinates in Degrees, Minutes, Seconds (DMS)"
            >
              DMS
            </button>
          </div>

          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Device</span>
          </button>
        </div>
      </div>

      {/* Inline Device Registration Card (Matches NexaSense Device Registration) */}
      <form onSubmit={handleQuickRegister} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs">
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          Register a Device in Inventory
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Device name / ID *</label>
            <input
              type="text"
              required
              value={quickReg.id}
              onChange={e => setQuickReg({ ...quickReg, id: e.target.value })}
              placeholder="e.g. GNX-001"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Serial number *</label>
            <input
              type="text"
              required
              value={quickReg.serialNumber}
              onChange={e => setQuickReg({ ...quickReg, serialNumber: e.target.value })}
              placeholder="e.g. GNX260001"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Category</label>
            <select
              value={quickReg.category}
              onChange={e => setQuickReg({ ...quickReg, category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {DEVICE_CATEGORIES.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            {(() => {
              const { Icon, color, bg, border } = getDeviceIconMeta(quickReg.category, quickReg.deviceModel);
              return (
                <div className="mt-2 inline-flex items-center gap-2">
                  <span className={`w-7 h-7 rounded-lg ${bg} border ${border} inline-flex items-center justify-center`}>
                    <Icon className="w-4 h-4" style={{ color }} />
                  </span>
                  <span className="font-semibold text-slate-800">{quickReg.category}</span>
                </div>
              );
            })()}
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Device model</label>
            <select
              value={quickReg.deviceModel}
              onChange={e => setQuickReg({ ...quickReg, deviceModel: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {DEVICE_MODELS.map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Protocol</label>
            <select
              value={quickReg.protocol}
              onChange={e => setQuickReg({ ...quickReg, protocol: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {DEVICE_PROTOCOLS.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Network identity / DevEUI</label>
            <input
              type="text"
              value={quickReg.networkIdentity}
              onChange={e => setQuickReg({ ...quickReg, networkIdentity: e.target.value })}
              placeholder="e.g. 0018B20000000001"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => navigate('/devices/allocation')}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
          >
            Allocate devices →
          </button>
          <button
            type="submit"
            disabled={quickSaving}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {quickSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Register device</span>
          </button>
        </div>
      </form>

      {/* Devices Table (Summary Card) */}
      {(() => {
        const handleSort = (key) => {
          setSortConfig((prev) =>
            prev.key === key
              ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
              : { key, dir: 'asc' }
          );
        };

        const q = tableSearch.trim().toLowerCase();
        const filteredDevices = devicesList.filter((dev) => {
          if (!q) return true;
          return (
            String(dev.id || '').toLowerCase().includes(q) ||
            String(dev.name || '').toLowerCase().includes(q) ||
            String(dev.serialNumber || '').toLowerCase().includes(q) ||
            String(dev.category || '').toLowerCase().includes(q) ||
            String(dev.deviceModel || '').toLowerCase().includes(q) ||
            String(dev.communicationType || '').toLowerCase().includes(q) ||
            String(dev.networkIdentity || '').toLowerCase().includes(q) ||
            String(dev.sensorType || '').toLowerCase().includes(q)
          );
        });

        const sortedDevices = [...filteredDevices].sort((a, b) => {
          const dir = sortConfig.dir === 'asc' ? 1 : -1;
          const key = sortConfig.key;
          if (key === 'sleep_count') {
            return ((Number(a.sleep_count) || 0) - (Number(b.sleep_count) || 0)) * dir;
          }
          if (key === 'lastSeen') {
            const ta = new Date(a.lastSeen || a.updatedAt || 0).getTime() || 0;
            const tb = new Date(b.lastSeen || b.updatedAt || 0).getTime() || 0;
            return (ta - tb) * dir;
          }
          const va = String(a[key] || '').toLowerCase();
          const vb = String(b[key] || '').toLowerCase();
          return va.localeCompare(vb) * dir;
        });

        const totalEntries = sortedDevices.length;
        const totalPages = Math.max(1, Math.ceil(totalEntries / entriesLimit));
        const safePage = Math.min(currentPage, totalPages);
        const startIdx = (safePage - 1) * entriesLimit;
        const visibleDevices = sortedDevices.slice(startIdx, startIdx + entriesLimit);

        return (
          <div className="rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-xs overflow-hidden">
            {/* Top Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
              <h2 className="text-[15px] font-bold text-[#155b94] tracking-tight">Summary</h2>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <span>Show</span>
                  <select
                    value={entriesLimit}
                    onChange={(e) => {
                      setEntriesLimit(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#155b94] cursor-pointer"
                  >
                    {[10, 25, 50, 100].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                  <span>Entries</span>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => {
                      setTableSearch(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search"
                    className="rounded-full border border-slate-300 bg-white pl-8 pr-3 py-1 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#155b94] w-44 sm:w-52"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => navigate('/map')}
                    title="View Devices on Map"
                    className="w-7 h-7 rounded-full bg-[#155b94] hover:bg-[#0e4470] text-white flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={loadData}
                    title="Refresh Device List"
                    className="w-7 h-7 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTableSearch('')}
                    title="Clear Search"
                    className="w-7 h-7 rounded-full bg-slate-600 hover:bg-slate-700 text-white flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-center text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-white text-[#155b94] font-semibold text-[12px]">
                    <th
                      onClick={() => handleSort('status')}
                      className="py-3.5 px-4 cursor-pointer select-none hover:bg-slate-50/70 transition-colors"
                    >
                      <span className="inline-flex items-center justify-center gap-1">
                        Status
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </span>
                    </th>
                    <th
                      onClick={() => handleSort('id')}
                      className="py-3.5 px-4 cursor-pointer select-none hover:bg-slate-50/70 transition-colors"
                    >
                      <span className="inline-flex items-center justify-center gap-1">
                        Node ID
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </span>
                    </th>
                    <th
                      onClick={() => handleSort('name')}
                      className="py-3.5 px-4 cursor-pointer select-none hover:bg-slate-50/70 transition-colors"
                    >
                      <span className="inline-flex items-center justify-center gap-1">
                        Node Name
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </span>
                    </th>
                    <th
                      onClick={() => handleSort('sensorType')}
                      className="py-3.5 px-4 cursor-pointer select-none hover:bg-slate-50/70 transition-colors"
                    >
                      <span className="inline-flex items-center justify-center gap-1">
                        Node Type
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </span>
                    </th>
                    <th
                      onClick={() => handleSort('sleep_count')}
                      className="py-3.5 px-4 cursor-pointer select-none hover:bg-slate-50/70 transition-colors"
                    >
                      <span className="inline-flex items-center justify-center gap-1">
                        Sampling Rate(mins)
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </span>
                    </th>
                    <th
                      onClick={() => handleSort('lastSeen')}
                      className="py-3.5 px-4 cursor-pointer select-none hover:bg-slate-50/70 transition-colors"
                    >
                      <span className="inline-flex items-center justify-center gap-1">
                        Last Updated
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </span>
                    </th>
                    <th className="py-3.5 px-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && devicesList.length === 0 ? (
                    Array.from({ length: 6 }).map((_, idx) => (
                      <tr key={`skel-${idx}`}>
                        <td colSpan={7} className="py-3 px-4">
                          <div className="h-8 rounded-lg bg-slate-100 animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : visibleDevices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400 text-xs">
                        {devicesList.length === 0
                          ? 'No devices registered yet. Click "+ Add Device" to add an inclinometer sensor node.'
                          : 'No matching devices found.'}
                      </td>
                    </tr>
                  ) : (
                    visibleDevices.map((dev) => {
                      const isOnline = String(dev.status || 'ONLINE').toUpperCase() !== 'OFFLINE';
                      const sigStr = formatCSQPercentage(dev.signal ?? dev.signalStrength);
                      const sigNum = parseFloat(sigStr);
                      const isSignalGood = isNaN(sigNum) ? true : sigNum >= 40;
                      const batStr = formatBatteryPercentage(dev.battery ?? dev.batteryVoltage);
                      const batNum = parseFloat(batStr);
                      const isBatGood = isNaN(batNum) ? true : batNum >= 30;
                      const updatedTs = dev.lastSeen || dev.updatedAt;

                      return (
                        <tr
                          key={dev.id}
                          onClick={() => navigate(`/devices/${dev.id}`)}
                          className="hover:bg-blue-50/40 transition-colors cursor-pointer"
                        >
                          {/* Status: 3 solid circular icons */}
                          <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center justify-center gap-2">
                              <span
                                title={isOnline ? 'Node Healthy (Online)' : 'Node Offline'}
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-white shadow-2xs ${
                                  isOnline ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </span>
                              <span
                                title={`Signal: ${sigStr}`}
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-white shadow-2xs ${
                                  isSignalGood ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                              >
                                <Wifi className="w-3.5 h-3.5" />
                              </span>
                              <span
                                title={`Battery: ${batStr}`}
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-white shadow-2xs ${
                                  isBatGood ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                              >
                                <Battery className="w-3.5 h-3.5" />
                              </span>
                            </div>
                          </td>

                          {/* Node ID */}
                          <td className="py-3 px-4 text-slate-700 font-medium">
                            {dev.id}
                          </td>

                          {/* Node Name */}
                          <td className="py-3 px-4 text-slate-700 font-medium">
                            {dev.name || dev.id}
                          </td>

                          {/* Node Type */}
                          <td className="py-3 px-4 text-slate-600">
                            {(() => {
                              const { Icon, color, bg, border } = getDeviceIconMeta(dev.category, dev.deviceModel);
                              return (
                                <div className="inline-flex items-center gap-2">
                                  <span className={`w-6 h-6 rounded-md ${bg} border ${border} inline-flex items-center justify-center shrink-0`}>
                                    <Icon className="w-3.5 h-3.5" style={{ color }} />
                                  </span>
                                  <div className="text-left leading-tight">
                                    <div className="font-semibold text-slate-800">{dev.deviceModel || dev.sensorType || 'InclinoX'}</div>
                                    <div className="text-[10px] text-slate-400">
                                      {dev.category || 'Standalone device'}{dev.communicationType ? ` · ${dev.communicationType}` : ''}
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}
                          </td>

                          {/* Sampling Rate(mins) */}
                          <td className="py-3 px-4 text-slate-700" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center justify-center gap-2">
                              <span>{dev.sleep_count ?? 60}</span>
                              <button
                                type="button"
                                onClick={(e) => handleOpenConfig(dev, e)}
                                title="Configure Sampling & Calibration"
                                className="w-5 h-5 rounded-full bg-[#155b94] hover:bg-[#0e4470] text-white inline-flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                              >
                                <Edit className="w-3 h-3" />
                              </button>
                            </div>
                          </td>

                          {/* Last Updated */}
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                            {updatedTs ? formatFullDateTime(updatedTs) : '--'}
                          </td>

                          {/* Actions: 4 solid color circular icon buttons */}
                          <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => navigate(`/devices/${dev.id}`)}
                                title="View Device Details"
                                className="w-7 h-7 rounded-full bg-[#155b94] hover:bg-[#0e4470] text-white flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleOpenEdit(dev, e)}
                                title="Edit Device Node"
                                className="w-7 h-7 rounded-full bg-sky-600 hover:bg-sky-700 text-white flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDelete(dev.id, e)}
                                disabled={deletingId === dev.id}
                                title="Delete Device Node"
                                className="w-7 h-7 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
                              >
                                {deletingId === dev.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate('/trends')}
                                title="View Sensor Trends"
                                className="w-7 h-7 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                              >
                                <TrendingUp className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-600">
              <div>
                Showing <span className="font-semibold text-slate-800">{totalEntries === 0 ? 0 : startIdx + 1}</span> to{' '}
                <span className="font-semibold text-slate-800">{Math.min(startIdx + entriesLimit, totalEntries)}</span> of{' '}
                <span className="font-semibold text-slate-800">{totalEntries}</span> entries
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-semibold cursor-pointer transition-colors"
                >
                  Previous
                </button>

                {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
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
                        key={`page-${item}`}
                        type="button"
                        onClick={() => setCurrentPage(item)}
                        className={`min-w-[28px] h-7 px-2 rounded-lg font-bold transition-colors cursor-pointer ${
                          safePage === item
                            ? 'bg-[#155b94] text-white shadow-2xs'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {item}
                      </button>
                    )
                  )}

                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-semibold cursor-pointer transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal 1: Add / Edit Device (Fixed Medium Size & Scrollable) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 font-sans">
          <div className="w-full max-w-xl sm:max-w-2xl rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-fadeIn">
            {/* Fixed Modal Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/80 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Cpu className="w-5 h-5 text-blue-600" />
                  <span>{editingDevice ? 'Edit Inclinometer Device Node' : 'Register New Inclinometer Node'}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingDevice ? `Update telemetry configuration and metadata for node ${formData.id}` : 'Deploy new geotechnical hardware sensor to live monitoring'}
                </p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Scrollable Modal Body */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
                {/* Primary Section: REGISTER A DEVICE IN INVENTORY (Matches NexaSense Device Registration) */}
                <div className="space-y-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                    Register a Device in Inventory
                  </div>

                  {/* Row 1: Device name / ID * & Serial number * */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">Device name / ID *</label>
                      <input
                        type="text"
                        required
                        disabled={!!editingDevice}
                        value={formData.id}
                        onChange={e => setFormData({ ...formData, id: e.target.value })}
                        placeholder="e.g. GNX-001"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">Serial number *</label>
                      <input
                        type="text"
                        required
                        value={formData.serialNumber}
                        onChange={e => setFormData({ ...formData, serialNumber: e.target.value })}
                        placeholder="e.g. GNX260001"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  {/* Row 2: Category & Device model */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">Category</label>
                      <select
                        value={formData.category || 'Datalogger'}
                        onChange={e => setFormData({ ...formData, category: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        {DEVICE_CATEGORIES.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      {(() => {
                        const { Icon, color, bg, border } = getDeviceIconMeta(formData.category, formData.deviceModel);
                        return (
                          <div className="mt-2 inline-flex items-center gap-2">
                            <span className={`w-7 h-7 rounded-lg ${bg} border ${border} inline-flex items-center justify-center`}>
                              <Icon className="w-4 h-4" style={{ color }} />
                            </span>
                            <span className="font-semibold text-slate-800">{formData.category || 'Datalogger'}</span>
                          </div>
                        );
                      })()}
                    </div>

                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">Device model</label>
                      <select
                        value={formData.deviceModel || 'GNX-GEO8'}
                        onChange={e => setFormData({ ...formData, deviceModel: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        {DEVICE_MODELS.map(m => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Row 3: Protocol & Network identity / DevEUI */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">Protocol</label>
                      <select
                        value={formData.protocol || 'LoRaWAN'}
                        onChange={e => setFormData({ ...formData, protocol: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        {DEVICE_PROTOCOLS.map(p => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">Network identity / DevEUI</label>
                      <input
                        type="text"
                        value={formData.networkIdentity || ''}
                        onChange={e => setFormData({ ...formData, networkIdentity: e.target.value })}
                        placeholder="e.g. 0018B20000000001"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Collapsible Optional Allocation, Location & Hardware Section */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowOptionalFields(prev => !prev)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100/80 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <span>Optional: Display Name, Project / Site Allocation, Coordinates &amp; Photo</span>
                    {showOptionalFields ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
                  </button>

                  {showOptionalFields && (
                    <div className="p-3.5 space-y-3.5 bg-white border-t border-slate-200">
                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">
                          Display Name <span className="text-[10px] text-slate-500 font-normal">(Optional — defaults to Device ID)</span>
                        </label>
                        <input
                          type="text"
                          value={formData.name}
                          onChange={e => setFormData({ ...formData, name: e.target.value })}
                          placeholder="e.g. Sensor Node 01"
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </div>

                {/* 1. Select Organization (Optional) */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
                    <span>1. Organization <span className="text-[10px] text-slate-500 font-normal">(Optional)</span></span>
                    {orgsList.length > 0 && <span className="text-[10px] text-slate-500 font-normal">{orgsList.length} registered</span>}
                  </label>
                  <select
                    value={formData.organizationId || ''}
                    onChange={e => {
                      const newOrgId = e.target.value;
                      setFormData(prev => ({
                        ...prev,
                        organizationId: newOrgId,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">-- No Organization (Optional) --</option>
                    {orgsList.map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </div>

                {/* 2. Select Parent Project (Optional) */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
                    <span>2. Parent Project <span className="text-[10px] text-slate-500 font-normal">(Optional)</span></span>
                    <span className="text-[10px] text-slate-500 font-normal">
                      {filteredProjects.length} available
                    </span>
                  </label>
                  <select
                    value={formData.projectId || ''}
                    onChange={e => {
                      const newProjId = e.target.value;
                      const matchedProj = projectsList.find(p => String(p.id) === String(newProjId));
                      setFormData(prev => ({
                        ...prev,
                        projectId: newProjId,
                        organizationId: prev.organizationId || (matchedProj?.organizationId ? String(matchedProj.organizationId) : ''),
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">-- No Project (Optional) --</option>
                    {filteredProjects.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>

                {/* 3. Select Location Site (Optional) */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
                    <span>3. Location Site <span className="text-[10px] text-slate-500 font-normal">(Optional)</span></span>
                    <span className="text-[10px] text-slate-500 font-normal">
                      {filteredSites.length} available
                    </span>
                  </label>
                  <select
                    value={formData.siteId || ''}
                    onChange={e => {
                      const newSiteId = e.target.value;
                      const targetSite = sitesList.find(s => String(s.id) === String(newSiteId) || String(s.siteId) === String(newSiteId));
                      const autoOrgId = formData.organizationId || targetSite?.organizationId || (projectsList.find(p => String(p.id) === String(targetSite?.projectId))?.organizationId) || '';
                      const autoProjId = formData.projectId || targetSite?.projectId || '';

                      setFormData(prev => ({
                        ...prev,
                        siteId: newSiteId,
                        organizationId: autoOrgId ? String(autoOrgId) : prev.organizationId,
                        projectId: autoProjId ? String(autoProjId) : prev.projectId,
                        // NOTE: Latitude and Longitude are strictly NOT auto-filled on site selection
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">-- No Location Site (Optional) --</option>
                    {filteredSites.map(s => (
                      <option key={s.id || s.siteId} value={s.id || s.siteId}>
                        {s.name} ({s.id || s.siteId})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 4. Select Attach to Structural Asset (Optional) */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
                    <span>4. Attach to Structural Asset <span className="text-[10px] text-slate-500 font-normal">(Optional)</span></span>
                    <span className="text-[10px] text-slate-500 font-normal">
                      {filteredStructures.length} available
                    </span>
                  </label>
                  <select
                    value={formData.structureId || ''}
                    onChange={e => {
                      const stId = e.target.value;
                      const st = structuresList.find(s => String(s.id) === String(stId));
                      setFormData(prev => ({
                        ...prev,
                        structureId: stId,
                        siteId: prev.siteId || (st?.siteId ? String(st.siteId) : ''),
                        organizationId: prev.organizationId || (st?.organizationId ? String(st.organizationId) : ''),
                        // NOTE: Latitude and Longitude are strictly NOT auto-filled on asset selection
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">-- No Asset (Standalone Node) (Optional) --</option>
                    {filteredStructures.map(st => (
                      <option key={st.id} value={st.id}>
                        {st.name} ({st.type || 'Slope Asset'})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Status & Gauge Length */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Device Status</label>
                    <select
                      value={formData.status || 'ONLINE'}
                      onChange={e => setFormData({ ...formData, status: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="ONLINE">ONLINE</option>
                      <option value="OFFLINE">OFFLINE</option>
                      <option value="MAINTENANCE">MAINTENANCE</option>
                      <option value="WARNING">WARNING</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Gauge Length (mm)</label>
                    <input
                      type="number"
                      step="1"
                      value={formData.gaugeLength_mm ?? 1000}
                      onChange={e => setFormData({ ...formData, gaugeLength_mm: e.target.value })}
                      placeholder="1000"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>

                {/* Geographic Coordinates (Fast Select: Decimal Degrees (DD) or Degrees, Minutes, Seconds (DMS)) */}
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-800 font-bold text-xs">Geographic Coordinates</span>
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
                          setDmsLat(ddToDms(formData.latitude, true));
                          setDmsLng(ddToDms(formData.longitude, false));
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
                            value={formData.latitude ?? ''}
                            onChange={e => {
                              const val = e.target.value;
                              setFormData({ ...formData, latitude: val });
                              setDmsLat(ddToDms(val, true));
                            }}
                            placeholder="e.g. 26.7271"
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-700 font-semibold mb-1">Longitude (DD)</label>
                          <input
                            type="number"
                            step="any"
                            value={formData.longitude ?? ''}
                            onChange={e => {
                              const val = e.target.value;
                              setFormData({ ...formData, longitude: val });
                              setDmsLng(ddToDms(val, false));
                            }}
                            placeholder="e.g. 88.4315"
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                      </div>
                      {(formData.latitude !== '' || formData.longitude !== '') && (
                        <div className="text-[11px] font-mono text-slate-600 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/80">
                          <span className="font-sans font-semibold text-slate-500 mr-1.5">DMS Preview:</span>
                          {formatLatLngPair(formData.latitude, formData.longitude, 'DMS')}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {/* Latitude DMS */}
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
                              setFormData(prev => ({ ...prev, latitude: dmsToDd(next) }));
                            }}
                            placeholder="Deg °"
                            className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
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
                              setFormData(prev => ({ ...prev, latitude: dmsToDd(next) }));
                            }}
                            placeholder="Min '"
                            className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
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
                              setFormData(prev => ({ ...prev, latitude: dmsToDd(next) }));
                            }}
                            placeholder='Sec "'
                            className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                          <select
                            value={dmsLat.dir}
                            onChange={e => {
                              const next = { ...dmsLat, dir: e.target.value };
                              setDmsLat(next);
                              setFormData(prev => ({ ...prev, latitude: dmsToDd(next) }));
                            }}
                            className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          >
                            <option value="N">N</option>
                            <option value="S">S</option>
                          </select>
                        </div>
                      </div>

                      {/* Longitude DMS */}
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
                              setFormData(prev => ({ ...prev, longitude: dmsToDd(next) }));
                            }}
                            placeholder="Deg °"
                            className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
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
                              setFormData(prev => ({ ...prev, longitude: dmsToDd(next) }));
                            }}
                            placeholder="Min '"
                            className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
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
                              setFormData(prev => ({ ...prev, longitude: dmsToDd(next) }));
                            }}
                            placeholder='Sec "'
                            className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                          <select
                            value={dmsLng.dir}
                            onChange={e => {
                              const next = { ...dmsLng, dir: e.target.value };
                              setDmsLng(next);
                              setFormData(prev => ({ ...prev, longitude: dmsToDd(next) }));
                            }}
                            className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          >
                            <option value="E">E</option>
                            <option value="W">W</option>
                          </select>
                        </div>
                      </div>

                      {/* Converted DD Preview */}
                      {(formData.latitude !== '' || formData.longitude !== '') && (
                        <div className="text-[11px] font-mono text-blue-700 bg-blue-50/70 px-2.5 py-1.5 rounded-lg border border-blue-200/80">
                          <span className="font-sans font-semibold text-blue-800 mr-1.5">Converted DD (Stored):</span>
                          {formatLatLngPair(formData.latitude, formData.longitude, 'DD', 6)}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Hardware Installation Photo */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Hardware Installation Photo</label>
                  <div className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/80">
                    {formData.imageUrl ? (
                      <div className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-white shadow-2xs flex-shrink-0">
                        <img
                          src={formatAssetUrl(formData.imageUrl)}
                          alt="Hardware preview"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-16 h-16 rounded-xl border-2 border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400 shadow-2xs flex-shrink-0">
                        <Camera className="w-5 h-5 text-slate-300 mb-0.5" />
                        <span className="text-[8px] font-bold text-slate-400 uppercase">No Image</span>
                      </div>
                    )}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{formData.imageUrl ? 'Replace Image' : 'Upload Image'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleImageFileSelect}
                          />
                        </label>
                        {formData.imageUrl && (
                          <button
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, imageUrl: null }))}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-semibold text-xs transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove Image</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500">
                        Upload physical hardware installation photo. Stored in server <code className="font-mono text-slate-700 font-semibold">/uploads/device_image/</code> and saved in database.
                      </p>
                    </div>
                  </div>
                </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Fixed Modal Footer */}
              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs transition-colors cursor-pointer"
                >
                  {editingDevice ? 'Save Changes' : 'Register Device'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Device Configuration (Acquisition, Communication & Power + Telemetry Sampling) */}
      {configModalOpen && selectedDevice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 font-sans">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Configure Device {selectedDevice.id}
                </h3>
                <p className="text-xs text-slate-500 font-medium">Acquisition, Communication &amp; Power + Sampling Parameters</p>
              </div>
              <button onClick={() => setConfigModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveConfig} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {/* Acquisition Section */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Acquisition</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Sampling interval (sec)</label>
                    <input
                      type="number"
                      min="1"
                      value={configForm.samplingIntervalSeconds}
                      onChange={e => setConfigForm({ ...configForm, samplingIntervalSeconds: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Transmission interval (sec)</label>
                    <input
                      type="number"
                      min="1"
                      value={configForm.transmissionIntervalSeconds}
                      onChange={e => setConfigForm({ ...configForm, transmissionIntervalSeconds: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Payload decoder</label>
                    <select
                      value={configForm.payloadDecoder}
                      onChange={e => setConfigForm({ ...configForm, payloadDecoder: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      {PAYLOAD_DECODERS.map(d => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Communication & Power Section */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Communication &amp; Power</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Network region</label>
                    <select
                      value={configForm.networkRegion}
                      onChange={e => setConfigForm({ ...configForm, networkRegion: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      {NETWORK_REGIONS.map(r => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Activation</label>
                    <select
                      value={configForm.activationMode}
                      onChange={e => setConfigForm({ ...configForm, activationMode: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      {ACTIVATION_MODES.map(a => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Power source</label>
                    <select
                      value={configForm.powerSource}
                      onChange={e => setConfigForm({ ...configForm, powerSource: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      {POWER_SOURCES.map(ps => (
                        <option key={ps} value={ps}>{ps}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Channel profile</label>
                    <select
                      value={configForm.channelProfile}
                      onChange={e => setConfigForm({ ...configForm, channelProfile: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      {CHANNEL_PROFILES.map(cp => (
                        <option key={cp} value={cp}>{cp}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="font-semibold text-slate-700">
                    Sleep Count (Minutes)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                      Current: {selectedDevice?.sleep_count !== undefined ? selectedDevice.sleep_count : '-'}M
                    </span>
                    <span className="text-[10px] font-mono text-blue-600 font-semibold bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                      Min 15M
                    </span>
                  </div>
                </div>
                <input
                  type="number"
                  required
                  min="15"
                  max="1440"
                  placeholder="e.g. 15"
                  value={configForm.sleep_count}
                  onChange={e => setConfigForm({ ...configForm, sleep_count: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <p className="text-[10px] text-slate-400 mt-1">Minimum allowed interval is 15 minutes.</p>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-slate-700 font-semibold">
                    Wake Count (Seconds)
                  </label>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                    Current: {selectedDevice?.wake_count !== undefined ? selectedDevice.wake_count : '-'}s
                  </span>
                </div>
                <input
                  type="number"
                  required
                  min="1"
                  max="3600"
                  placeholder="e.g. 30"
                  value={configForm.wake_count}
                  onChange={e => setConfigForm({ ...configForm, wake_count: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              {/* Enable / Disable Zero Calibration Offset */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">Calibrate Zero Offset</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {configForm.calibrate
                      ? 'Enabled: Zero offset calibration is applied to telemetry.'
                      : 'Disabled: Standard raw telemetry is reported.'}
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(configForm.calibrate)}
                    onChange={e => setConfigForm({ ...configForm, calibrate: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                  <span className="ml-2 text-xs font-bold text-slate-700">
                    {configForm.calibrate ? 'Enabled' : 'Disabled'}
                  </span>
                </label>
              </div>

              {/* Enable / Disable Device Operational State */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">Device Operational State</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Enable or disable sensor device telemetry tracking.
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configForm.status !== 'DISABLED' && configForm.status !== 'OFFLINE'}
                    onChange={e => setConfigForm({ ...configForm, status: e.target.checked ? 'ONLINE' : 'DISABLED' })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                  <span className="ml-2 text-xs font-bold text-slate-700">
                    {configForm.status !== 'DISABLED' && configForm.status !== 'OFFLINE' ? 'Enabled' : 'Disabled'}
                  </span>
                </label>
              </div>

              {/* Hardware Installation Photo */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Hardware Installation Photo</label>
                <div className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/80">
                  {configForm.imageUrl ? (
                    <div className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-white shadow-2xs flex-shrink-0">
                      <img
                        src={formatAssetUrl(configForm.imageUrl)}
                        alt="Hardware preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-16 h-16 rounded-xl border-2 border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400 shadow-2xs flex-shrink-0">
                      <Camera className="w-5 h-5 text-slate-300 mb-0.5" />
                      <span className="text-[8px] font-bold text-slate-400 uppercase">No Image</span>
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{configForm.imageUrl ? 'Replace Image' : 'Upload Image'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleConfigImageFileSelect}
                        />
                      </label>
                      {configForm.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setConfigForm(prev => ({ ...prev, imageUrl: null }))}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-semibold text-xs transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove Image</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Upload physical hardware installation photo. Stored in server <code className="font-mono text-slate-700 font-semibold">/uploads/device_image/</code> and saved in database.
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfigModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs transition-colors cursor-pointer"
                >
                  Deploy Configuration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
