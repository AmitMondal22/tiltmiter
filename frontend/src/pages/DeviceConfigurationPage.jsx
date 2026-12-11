import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sliders, CheckCircle2, AlertTriangle, Loader2, RefreshCw, Cpu, Server, Radio, Mountain, Gauge, ExternalLink
} from 'lucide-react';
import { getDevices, configureDeviceTelemetry } from '../api/apiClient';

const PAYLOAD_DECODERS = ['GNX GEO8 v1', 'Custom decoder'];
const NETWORK_REGIONS = ['IN865', 'EU868', 'US915'];
const ACTIVATION_MODES = ['OTAA', 'ABP'];
const POWER_SOURCES = ['Solar + battery', 'Battery', 'External DC'];
const CHANNEL_PROFILES = ['8 × VW inputs', 'Model-defined'];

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

export default function DeviceConfigurationPage() {
  const navigate = useNavigate();
  const [devicesList, setDevicesList] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [configForm, setConfigForm] = useState({
    samplingIntervalSeconds: 300,
    transmissionIntervalSeconds: 900,
    payloadDecoder: 'GNX GEO8 v1',
    networkRegion: 'IN865',
    activationMode: 'OTAA',
    powerSource: 'Solar + battery',
    channelProfile: '8 × VW inputs',
    sleep_count: 15,
    wake_count: 30,
    gaugeLength_mm: 1000,
    calibrate: false,
    status: 'ONLINE',
  });

  const populateFormFromDevice = (dev) => {
    if (!dev) return;
    const ms = dev.monitoringSettings || {};
    setConfigForm({
      samplingIntervalSeconds: ms.samplingIntervalSeconds ?? 300,
      transmissionIntervalSeconds: ms.transmissionIntervalSeconds ?? 900,
      payloadDecoder: ms.payloadDecoder || 'GNX GEO8 v1',
      networkRegion: ms.networkRegion || 'IN865',
      activationMode: ms.activationMode || 'OTAA',
      powerSource: ms.powerSource || 'Solar + battery',
      channelProfile: ms.channelProfile || '8 × VW inputs',
      sleep_count: dev.sleep_count ?? 15,
      wake_count: dev.wake_count ?? 30,
      gaugeLength_mm: dev.gaugeLength_mm ?? 1000,
      calibrate: Boolean(dev.calibrate ?? dev.hasReferenceZero),
      status: dev.status || 'ONLINE',
    });
  };

  const loadDevices = async () => {
    setLoading(true);
    try {
      const res = await getDevices();
      const list = res?.devices || [];
      setDevicesList(list);
      if (list.length > 0) {
        const target = list.find(d => d.id === selectedId) || list[0];
        setSelectedId(target.id);
        populateFormFromDevice(target);
      }
    } catch {
      setDevicesList([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDevices();
  }, []);

  const selectedDevice = devicesList.find(d => d.id === selectedId) || null;

  const handleSelectDevice = (id) => {
    setSelectedId(id);
    const dev = devicesList.find(d => d.id === id);
    if (dev) populateFormFromDevice(dev);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedDevice) return;

    const sleepVal = Number(configForm.sleep_count);
    const wakeVal = Number(configForm.wake_count);
    if (!sleepVal || sleepVal < 15) {
      setMsg({ type: 'error', text: 'Sleep count must be at least 15 minutes (15M minimum).' });
      return;
    }

    setSaving(true);
    const payload = {
      sleep_count: sleepVal,
      wake_count: wakeVal > 0 ? wakeVal : 30,
      gaugeLength_mm: parseFloat(configForm.gaugeLength_mm) || 1000,
      calibrate: Boolean(configForm.calibrate),
      status: configForm.status || 'ONLINE',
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
      const updatedDev = res?.device || {
        ...selectedDevice,
        ...payload,
        monitoringSettings: { ...(selectedDevice.monitoringSettings || {}), ...payload.monitoringSettings },
      };
      setDevicesList(prev => prev.map(d => (d.id === selectedDevice.id ? { ...d, ...updatedDev } : d)));
      setMsg({ type: 'success', text: `Configuration deployed to ${selectedDevice.id} successfully.` });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error configuring device' });
    } finally {
      setSaving(false);
      setTimeout(() => setMsg({ type: '', text: '' }), 3500);
    }
  };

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

      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-blue-600" />
            <span>Device Configuration</span>
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Set acquisition, communication, power, and sampling parameters for a registered device.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadDevices}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {selectedDevice && (
            <button
              type="button"
              onClick={() => navigate(`/devices/${selectedDevice.id}`)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Device Dashboard</span>
            </button>
          )}
        </div>
      </div>

      {/* Device Selector Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Select Registered Device</label>
            <select
              value={selectedId}
              onChange={(e) => handleSelectDevice(e.target.value)}
              disabled={loading || devicesList.length === 0}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {devicesList.length === 0 ? (
                <option value="">No registered devices found</option>
              ) : (
                devicesList.map(dev => (
                  <option key={dev.id} value={dev.id}>
                    {dev.id}{dev.name && dev.name !== dev.id ? ` — ${dev.name}` : ''} ({dev.deviceModel || 'InclinoX'})
                  </option>
                ))
              )}
            </select>
          </div>

          {selectedDevice && (
            <div className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
              {(() => {
                const { Icon, color, bg, border } = getDeviceIconMeta(selectedDevice.category, selectedDevice.deviceModel);
                return (
                  <span className={`w-9 h-9 rounded-xl ${bg} border ${border} flex items-center justify-center shrink-0`}>
                    <Icon className="w-4 h-4" style={{ color }} />
                  </span>
                );
              })()}
              <div className="min-w-0 flex-1 text-xs">
                <div className="font-bold text-slate-900 truncate">
                  {selectedDevice.id} · {selectedDevice.deviceModel || 'InclinoX'}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {selectedDevice.category || 'Standalone device'} · {selectedDevice.communicationType || 'LoRaWAN'}
                  {selectedDevice.serialNumber ? ` · SN: ${selectedDevice.serialNumber}` : ''}
                </div>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                String(selectedDevice.status || 'ONLINE').toUpperCase() === 'ONLINE'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}>
                {selectedDevice.status || 'ONLINE'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Configuration Form */}
      {selectedDevice ? (
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          {/* Acquisition */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Acquisition</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Sampling interval (seconds)</label>
                <input
                  type="number"
                  min="1"
                  value={configForm.samplingIntervalSeconds}
                  onChange={e => setConfigForm({ ...configForm, samplingIntervalSeconds: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Transmission interval (seconds)</label>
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

          {/* Communication & Power */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Communication &amp; Power</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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

          {/* Hardware Sampling & Calibration */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700">Hardware Sampling &amp; Calibration</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Sleep Count (Minutes, Min 15M)</label>
                <input
                  type="number"
                  required
                  min="15"
                  max="1440"
                  value={configForm.sleep_count}
                  onChange={e => setConfigForm({ ...configForm, sleep_count: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Wake Count (Seconds)</label>
                <input
                  type="number"
                  required
                  min="1"
                  max="3600"
                  value={configForm.wake_count}
                  onChange={e => setConfigForm({ ...configForm, wake_count: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Gauge Length (mm)</label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  value={configForm.gaugeLength_mm}
                  onChange={e => setConfigForm({ ...configForm, gaugeLength_mm: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">Calibrate Zero Offset</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {configForm.calibrate ? 'Enabled: Zero offset calibration applied.' : 'Disabled: Standard raw telemetry.'}
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(configForm.calibrate)}
                    onChange={e => setConfigForm({ ...configForm, calibrate: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">Device Operational State</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {configForm.status !== 'DISABLED' && configForm.status !== 'OFFLINE' ? 'Active (ONLINE)' : 'Disabled'}
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configForm.status !== 'DISABLED' && configForm.status !== 'OFFLINE'}
                    onChange={e => setConfigForm({ ...configForm, status: e.target.checked ? 'ONLINE' : 'DISABLED' })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Deploy Configuration</span>
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No devices available. Register a device first under <strong>Devices → Device Registration</strong>.
        </div>
      )}
    </div>
  );
}

