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
  const PAGE_SIZE = 5;
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(instruments.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedInstruments = instruments.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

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
    <div className="space-y-4 font-sans">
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

      {/* Top Row: Registration Form (Left) + Instrument Icon Master (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Left: Instrument Registration Form */}
        <form onSubmit={handleSubmit} className={`${cardCls} xl:col-span-7 flex flex-col justify-between space-y-4`}>
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-700/70">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                INSTRUMENT REGISTRATION
              </div>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800/60">
                Step 1 of 5
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Instrument type</label>
                <div className="flex items-center gap-2">
                  <InstrumentIcon type={form.type} />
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
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Instrument ID *</label>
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
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Serial number</label>
                <input
                  type="text"
                  placeholder="e.g. SN-PZ-2026-002"
                  value={form.serialNumber}
                  onChange={e => setForm(p => ({ ...p, serialNumber: e.target.value }))}
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Manufacturer</label>
                <input
                  type="text"
                  placeholder="e.g. Geokon / IoTBlitz"
                  value={form.manufacturer}
                  onChange={e => setForm(p => ({ ...p, manufacturer: e.target.value }))}
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Associated datalogger *</label>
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

        {/* Right: Instrument Icon Master */}
        <div className={`${cardCls} xl:col-span-5 flex flex-col space-y-3`}>
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-700/70 shrink-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              INSTRUMENT ICON MASTER
            </div>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              {INSTRUMENT_TYPES.length} types · click to select
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[250px] overflow-y-auto pr-1">
            {INSTRUMENT_TYPES.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setForm(p => ({ ...p, type: t.id }))}
                className={`flex items-center gap-2 p-2 rounded-xl border text-left text-[11px] transition-all cursor-pointer ${
                  form.type === t.id
                    ? 'bg-blue-50/90 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-900 dark:text-blue-200 font-semibold shadow-2xs'
                    : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/40 hover:border-slate-200/80 dark:hover:border-slate-700'
                }`}
              >
                <InstrumentIcon type={t.id} size="sm" />
                <span className="truncate">{t.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Full-Width Bottom Card: Instrument Register Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-700/70">
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            INSTRUMENT REGISTER · CURRENT SITE
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-slate-700 text-blue-700 dark:text-slate-300 border border-blue-100 dark:border-slate-600">
            {instruments.length} total
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-center border-collapse text-xs">
            <thead>
              <tr className="border-b border-blue-100 dark:border-slate-700 bg-blue-50/60 dark:bg-slate-900/60 text-blue-700 dark:text-slate-300 font-semibold text-[12px]">
                <th className="py-3.5 px-4">Instrument</th>
                <th className="py-3.5 px-4">Type</th>
                <th className="py-3.5 px-4">Device</th>
                <th className="py-3.5 px-4">Thresholds</th>
                <th className="py-3.5 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
              {instruments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400 dark:text-slate-500">
                    No instruments registered yet.
                  </td>
                </tr>
              ) : (
                paginatedInstruments.map(inst => (
                <tr key={inst.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-700/30 transition-colors">
                  <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    <div className="inline-flex items-center justify-center gap-2">
                      <InstrumentIcon type={inst.type} size="sm" />
                      <span>{inst.id}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    <div className="inline-flex items-center justify-center gap-2">
                      <InstrumentIcon type={inst.type} size="sm" />
                      <span>{inst.type}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {inst.associatedDevice && inst.associatedDevice !== 'Not assigned' && inst.associatedDevice !== 'Unassigned' ? (
                      <div className="inline-flex items-center justify-center gap-2">
                        <InstrumentIcon type={inst.associatedDevice === inst.id ? inst.type : 'device'} size="sm" />
                        <span>{inst.associatedDevice}</span>
                      </div>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">Unassigned</span>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openThresholdModal(inst)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg border border-blue-200 dark:border-slate-700 bg-blue-50/70 dark:bg-slate-800 hover:bg-blue-100 hover:border-blue-300 text-blue-700 dark:text-slate-200 text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      <Sliders className="w-3 h-3" />
                      <span>Configure</span>
                    </button>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="inline-flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(inst)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-slate-700 bg-blue-50 dark:bg-slate-800 hover:bg-blue-100 hover:border-blue-300 text-blue-700 dark:text-slate-200 text-[11px] font-semibold transition-colors cursor-pointer"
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
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 hover:border-blue-300 text-blue-700 dark:text-blue-300 text-[11px] font-semibold transition-colors cursor-pointer"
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
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 hover:border-red-300 text-red-700 dark:text-red-300 text-[11px] font-semibold transition-colors cursor-pointer"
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

        {instruments.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-100 dark:border-slate-700/70 bg-slate-50/50 dark:bg-slate-900/30 text-xs text-slate-600 dark:text-slate-400">
            <span>
              Showing <span className="font-semibold text-slate-800 dark:text-slate-200">{(safePage - 1) * PAGE_SIZE + 1}</span> to{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">{Math.min(safePage * PAGE_SIZE, instruments.length)}</span> of{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">{instruments.length}</span> entries
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                Previous
              </button>
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(pageNum => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setCurrentPage(pageNum)}
                  className={`min-w-7 h-7 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    pageNum === safePage
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {pageNum}
                </button>
              ))}
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        )}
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
