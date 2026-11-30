import React, { useState, useEffect } from 'react';
import { Sliders, X } from 'lucide-react';
import { useInstrumentation, INSTRUMENT_TYPES } from '../../context/InstrumentationContext';
import {
  InstrumentIcon,
  InstrumentationHeader,
  InstrumentationFooterNav,
} from '../../components/InstrumentationShared';

export default function InstrumentRegistrationPage() {
  const {
    projectContext,
    instruments,
    nonGatewayDevices,
    refreshInstrumentation,
    registerInstrument,
    updateInstrumentThresholds,
  } = useInstrumentation();

  useEffect(() => {
    refreshInstrumentation();
  }, [refreshInstrumentation]);

  const availableDevices = [
    'Not assigned',
    ...(nonGatewayDevices || []).map(d => d.id),
  ];

  const [form, setForm] = useState({
    type: 'Piezometer',
    id: '',
    serialNumber: '',
    manufacturer: '',
    associatedDevice: 'Not assigned',
    latitude: '',
    longitude: '',
  });
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [thresholdModalInst, setThresholdModalInst] = useState(null);
  const [thresholdForm, setThresholdForm] = useState({ warning: '', critical: '', unit: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await registerInstrument(form);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error });
      return;
    }
    setFeedback({ type: 'ok', text: `Registered ${res.instrument.id} (${res.instrument.type})` });
    setForm(prev => ({
      ...prev,
      id: '',
      serialNumber: '',
      manufacturer: '',
      latitude: '',
      longitude: '',
    }));
    setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
  };

  const openThresholdModal = (inst) => {
    setThresholdModalInst(inst);
    setThresholdForm({
      warning: inst.thresholds?.warning ?? '',
      critical: inst.thresholds?.critical ?? '',
      unit: inst.thresholds?.unit ?? '',
    });
  };

  const saveThresholds = (e) => {
    e.preventDefault();
    if (!thresholdModalInst) return;
    updateInstrumentThresholds(thresholdModalInst.id, {
      warning: Number(thresholdForm.warning),
      critical: Number(thresholdForm.critical),
      unit: thresholdForm.unit,
    });
    setThresholdModalInst(null);
  };

  const cardCls = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-xs';
  const inputCls = 'w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500';

  return (
    <div className="max-w-7xl mx-auto space-y-5 font-sans">
      <InstrumentationHeader
        breadcrumb="Instrumentation / Instrument Registration"
        title="Instrument Registration"
        subtitle="Create an independent record for each physical instrument."
        projectContext={projectContext}
      />

      {feedback.text && (
        <div
          className={`px-3.5 py-2 rounded-lg border text-xs font-semibold ${
            feedback.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Card 1: Instrument Registration Form */}
      <form onSubmit={handleSubmit} className={`${cardCls} space-y-4`}>
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          INSTRUMENT REGISTRATION
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Instrument type</label>
            <select
              value={form.type}
              onChange={e => setForm(p => ({ ...p, type: e.target.value }))}
              className={inputCls}
            >
              {INSTRUMENT_TYPES.map(t => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Map icon</label>
            <div className="h-9 flex items-center gap-2.5">
              <InstrumentIcon type={form.type} />
              <span className="text-xs font-medium text-slate-700">{form.type}</span>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Instrument ID *</label>
            <input
              type="text"
              required
              placeholder="e.g. PZ-002"
              value={form.id}
              onChange={e => setForm(p => ({ ...p, id: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Serial number</label>
            <input
              type="text"
              placeholder="e.g. SN-PZ-2026-002"
              value={form.serialNumber}
              onChange={e => setForm(p => ({ ...p, serialNumber: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Manufacturer</label>
            <input
              type="text"
              placeholder="e.g. Geokon / IoTBlitz"
              value={form.manufacturer}
              onChange={e => setForm(p => ({ ...p, manufacturer: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Associated device</label>
            <select
              value={form.associatedDevice}
              onChange={e => setForm(p => ({ ...p, associatedDevice: e.target.value }))}
              className={inputCls}
            >
              {availableDevices.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Latitude (optional)</label>
            <input
              type="number"
              step="any"
              placeholder="e.g. 27.0680"
              value={form.latitude}
              onChange={e => setForm(p => ({ ...p, latitude: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Longitude (optional)</label>
            <input
              type="number"
              step="any"
              placeholder="e.g. 88.2650"
              value={form.longitude}
              onChange={e => setForm(p => ({ ...p, longitude: e.target.value }))}
              className={inputCls}
            />
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
          >
            Register instrument
          </button>
        </div>
      </form>

      {/* Card 2: Instrument Register Table */}
      <div className={`${cardCls} space-y-3`}>
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          INSTRUMENT REGISTER · CURRENT SITE
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3">INSTRUMENT</th>
                <th className="py-2.5 px-3">TYPE</th>
                <th className="py-2.5 px-3">DEVICE</th>
                <th className="py-2.5 px-3">THRESHOLDS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {instruments.map(inst => (
                <tr key={inst.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-semibold text-slate-800">
                    <div className="flex items-center gap-2">
                      <InstrumentIcon type={inst.type} size="sm" />
                      <span>{inst.id}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">
                    <div className="flex items-center gap-2">
                      <InstrumentIcon type={inst.type} size="sm" />
                      <span>{inst.type}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">
                    {inst.associatedDevice && inst.associatedDevice !== 'Not assigned' && inst.associatedDevice !== 'Unassigned' ? (
                      <div className="flex items-center gap-2">
                        <InstrumentIcon type={inst.associatedDevice === inst.id ? inst.type : 'device'} size="sm" />
                        <span>{inst.associatedDevice}</span>
                      </div>
                    ) : (
                      <span className="text-slate-400">Unassigned</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => openThresholdModal(inst)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <Sliders className="w-3 h-3 text-slate-500" />
                      <span>Configure</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Card 3: Instrument Icon Master */}
      <div className={`${cardCls} space-y-3`}>
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          INSTRUMENT ICON MASTER
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {INSTRUMENT_TYPES.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setForm(p => ({ ...p, type: t.id }))}
              className={`flex items-center gap-2 p-1.5 rounded-xl text-left text-[11px] transition-colors cursor-pointer ${
                form.type === t.id
                  ? 'bg-blue-50 text-blue-900 font-semibold ring-1 ring-blue-300'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <InstrumentIcon type={t.id} size="sm" />
              <span className="truncate">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      <InstrumentationFooterNav
        prevPath="/devices"
        nextPath="/instrumentation/channel-mapping"
      />

      {/* Thresholds Configure Modal */}
      {thresholdModalInst && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <InstrumentIcon type={thresholdModalInst.type} size="sm" />
                <span>Thresholds · {thresholdModalInst.id}</span>
              </div>
              <button type="button" onClick={() => setThresholdModalInst(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveThresholds} className="p-4 space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-amber-700 block">Warning Threshold ({thresholdForm.unit})</label>
                <input
                  type="number"
                  step="any"
                  value={thresholdForm.warning}
                  onChange={e => setThresholdForm(p => ({ ...p, warning: e.target.value }))}
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-rose-700 block">Critical Threshold ({thresholdForm.unit})</label>
                <input
                  type="number"
                  step="any"
                  value={thresholdForm.critical}
                  onChange={e => setThresholdForm(p => ({ ...p, critical: e.target.value }))}
                  className={inputCls}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setThresholdModalInst(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer">
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
