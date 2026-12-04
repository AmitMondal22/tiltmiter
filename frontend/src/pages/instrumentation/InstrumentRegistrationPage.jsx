import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sliders, X, Trash2, Pencil, ArrowRight } from 'lucide-react';
import { useInstrumentation, INSTRUMENT_TYPES } from '../../context/InstrumentationContext';
import {
  InstrumentIcon,
  InstrumentationHeader,
  InstrumentationFooterNav,
} from '../../components/InstrumentationShared';

export default function InstrumentRegistrationPage() {
  const navigate = useNavigate();
  const {
    projectContext,
    instruments,
    dataloggers,
    setSelectedDatalogger,
    setSelectedInstrument,
    refreshInstrumentation,
    registerInstrument,
    updateInstrumentById,
    updateInstrumentThresholds,
    deleteInstrumentById,
  } = useInstrumentation();

  useEffect(() => {
    refreshInstrumentation();
  }, [refreshInstrumentation]);

  const availableDevices = (dataloggers || []).map(d => d.id);

  const [form, setForm] = useState({
    type: 'Piezometer',
    id: '',
    serialNumber: '',
    manufacturer: '',
    associatedDevice: dataloggers?.[0]?.id || '',
  });

  useEffect(() => {
    if (availableDevices.length > 0 && (!form.associatedDevice || !availableDevices.includes(form.associatedDevice))) {
      setForm(prev => ({ ...prev, associatedDevice: availableDevices[0] }));
    }
  }, [dataloggers, form.associatedDevice]);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [thresholdModalInst, setThresholdModalInst] = useState(null);
  const [thresholdForm, setThresholdForm] = useState({ warning: '', critical: '', unit: '' });
  const [editModalInst, setEditModalInst] = useState(null);
  const [editForm, setEditForm] = useState({
    type: 'Piezometer',
    serialNumber: '',
    manufacturer: '',
    associatedDevice: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.associatedDevice) {
      setFeedback({ type: 'error', text: 'Please select an associated device.' });
      return;
    }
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

  const saveThresholds = async (e) => {
    e.preventDefault();
    if (!thresholdModalInst) return;
    try {
      await updateInstrumentThresholds(thresholdModalInst.id, {
        warning: Number(thresholdForm.warning),
        critical: Number(thresholdForm.critical),
        unit: thresholdForm.unit,
      });
      setFeedback({ type: 'ok', text: `Thresholds updated for ${thresholdModalInst.id}.` });
      setThresholdModalInst(null);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update thresholds.' });
    }
    setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
  };

  const openEditModal = (inst) => {
    setEditModalInst(inst);
    setEditForm({
      type: inst.type || 'Piezometer',
      serialNumber: inst.serialNumber || '',
      manufacturer: inst.manufacturer || '',
      associatedDevice:
        inst.associatedDevice && inst.associatedDevice !== 'Unassigned'
          ? inst.associatedDevice
          : (availableDevices[0] || ''),
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editModalInst) return;
    if (!editForm.associatedDevice) {
      setFeedback({ type: 'error', text: 'Please select an associated datalogger.' });
      return;
    }
    setSavingEdit(true);
    try {
      await updateInstrumentById(editModalInst.id, {
        instrumentType: editForm.type,
        serialNumber: editForm.serialNumber,
        manufacturer: editForm.manufacturer,
        associatedDeviceId: editForm.associatedDevice,
      });
      setFeedback({ type: 'ok', text: `Updated ${editModalInst.id}.` });
      setEditModalInst(null);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update instrument.' });
    } finally {
      setSavingEdit(false);
    }
    setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
  };

  const handleDeleteInstrument = async (inst) => {
    if (!window.confirm(`Delete instrument "${inst.id}"?`)) return;
    try {
      await deleteInstrumentById(inst.id);
      setFeedback({ type: 'ok', text: `Instrument ${inst.id} deleted.` });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to delete instrument.' });
    }
    setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
  };

  const cardCls = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-xs';
  const inputCls = 'w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500';

  return (
    <div className="max-w-7xl mx-auto space-y-4 font-sans">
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
            <label className="text-xs font-semibold text-slate-700 block">Associated datalogger *</label>
            <select
              required
              value={form.associatedDevice}
              onChange={e => setForm(p => ({ ...p, associatedDevice: e.target.value }))}
              className={inputCls}
            >
              {availableDevices.length === 0 ? (
                <option value="">No dataloggers registered</option>
              ) : (
                availableDevices.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={availableDevices.length === 0}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-xs disabled:opacity-50"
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
                <th className="py-2.5 px-3 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {instruments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    No instruments registered yet.
                  </td>
                </tr>
              ) : (
                instruments.map(inst => (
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
                  <td className="py-2.5 px-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(inst)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 text-[11px] font-semibold cursor-pointer"
                        title="Edit instrument"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedInstrument(inst.id);
                          if (inst.associatedDevice && inst.associatedDevice !== 'Unassigned') {
                            setSelectedDatalogger(inst.associatedDevice);
                          }
                          navigate('/instrumentation/channel-mapping');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold cursor-pointer"
                        title={
                          inst.associatedDevice && inst.associatedDevice !== 'Unassigned'
                            ? `Open Channel Mapping for ${inst.associatedDevice}`
                            : 'Open Channel Mapping'
                        }
                      >
                        <span>Channel Mapping</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteInstrument(inst)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-semibold cursor-pointer"
                        title="Delete instrument"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
              )}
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

      {/* Edit Instrument Modal (Instrument ID is locked) */}
      {editModalInst && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <InstrumentIcon type={editForm.type} size="sm" />
                <span>Edit Instrument · {editModalInst.id}</span>
              </div>
              <button type="button" onClick={() => setEditModalInst(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-4 space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 block">Instrument ID (Locked)</label>
                <input
                  type="text"
                  disabled
                  value={editModalInst.id}
                  className={`${inputCls} bg-slate-100 text-slate-500 font-mono`}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 block">Instrument type</label>
                <select
                  value={editForm.type}
                  onChange={e => setEditForm(p => ({ ...p, type: e.target.value }))}
                  className={inputCls}
                >
                  {INSTRUMENT_TYPES.map(t => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 block">Serial number</label>
                <input
                  type="text"
                  value={editForm.serialNumber}
                  onChange={e => setEditForm(p => ({ ...p, serialNumber: e.target.value }))}
                  placeholder="e.g. SN-PZ-2026-002"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 block">Manufacturer</label>
                <input
                  type="text"
                  value={editForm.manufacturer}
                  onChange={e => setEditForm(p => ({ ...p, manufacturer: e.target.value }))}
                  placeholder="e.g. Geokon / IoTBlitz"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 block">Associated datalogger *</label>
                <select
                  required
                  value={editForm.associatedDevice}
                  onChange={e => setEditForm(p => ({ ...p, associatedDevice: e.target.value }))}
                  className={inputCls}
                >
                  {availableDevices.length === 0 ? (
                    <option value="">No dataloggers registered</option>
                  ) : (
                    availableDevices.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))
                  )}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditModalInst(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit || availableDevices.length === 0}
                  className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
