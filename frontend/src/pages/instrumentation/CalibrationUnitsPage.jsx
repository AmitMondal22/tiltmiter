import React, { useState, useEffect } from 'react';
import { Save, Search } from 'lucide-react';
import { useInstrumentation } from '../../context/InstrumentationContext';
import {
  InstrumentIcon,
  InstrumentationHeader,
  InstrumentationFooterNav,
} from '../../components/InstrumentationShared';

const CALIBRATION_METHODS = [
  'Manufacturer formula',
  'Linear scale + offset',
  'Polynomial (2nd order)',
  'Tare / Reference zero',
];

const TEMP_CORRECTIONS = [
  'Disabled',
  'Linear thermal drift',
  'Polynomial thermal compensation',
];

export default function CalibrationUnitsPage() {
  const {
    projectContext,
    instruments,
    dataloggers,
    calibrations,
    selectedInstrument: selectedId,
    setSelectedInstrument: setSelectedId,
    refreshInstrumentation,
    updateCalibration,
  } = useInstrumentation();

  useEffect(() => {
    refreshInstrumentation();
  }, [refreshInstrumentation]);
  const [form, setForm] = useState({
    rawUnit: 'Hz',
    engineeringUnit: 'kPa',
    method: 'Manufacturer formula',
    zeroReading: '2450.0',
    coefficients: '',
    tempCorrection: 'Disabled',
    calibrationDate: '2026-11-28',
  });
  const [savedMsg, setSavedMsg] = useState('');
  const [loggerFilter, setLoggerFilter] = useState('ALL');
  const [tableSearch, setTableSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 5;

  useEffect(() => {
    const existing = calibrations[selectedId];
    if (existing) {
      setForm({
        rawUnit: existing.rawUnit || 'Hz',
        engineeringUnit: existing.engineeringUnit || 'kPa',
        method: existing.method || 'Manufacturer formula',
        zeroReading: existing.zeroReading ?? '0.0',
        coefficients: existing.coefficients || '',
        tempCorrection: existing.tempCorrection || 'Disabled',
        calibrationDate: existing.calibrationDate || new Date().toISOString().slice(0, 10),
      });
    }
  }, [selectedId, calibrations]);

  const activeInst = instruments.find(i => i.id === selectedId) || instruments[0];

  const dataloggerOptions = (() => {
    const byId = new Map();
    (dataloggers || []).forEach((d) => {
      if (d?.id) byId.set(String(d.id).toUpperCase(), { id: d.id, label: `${d.id}${d.deviceModel ? ` (${d.deviceModel})` : ''}` });
    });
    instruments.forEach((inst) => {
      const devId = String(inst.associatedDevice || '').trim();
      if (devId && devId !== 'Unassigned' && !byId.has(devId.toUpperCase())) {
        byId.set(devId.toUpperCase(), { id: devId, label: devId });
      }
    });
    return Array.from(byId.values());
  })();

  const loggerFilteredInstruments = loggerFilter === 'ALL'
    ? instruments
    : instruments.filter(
        inst => String(inst.associatedDevice || '').toUpperCase() === loggerFilter.toUpperCase()
      );

  const filteredInstruments = loggerFilteredInstruments.filter((inst) => {
    if (!tableSearch.trim()) return true;
    const q = tableSearch.toLowerCase();
    const cal = calibrations?.[inst.id] || {};
    return (
      String(inst.id || '').toLowerCase().includes(q) ||
      String(inst.type || '').toLowerCase().includes(q) ||
      String(inst.associatedDevice || '').toLowerCase().includes(q) ||
      String(cal.method || '').toLowerCase().includes(q) ||
      String(cal.engineeringUnit || '').toLowerCase().includes(q)
    );
  });
  const totalPages = Math.max(1, Math.ceil(filteredInstruments.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedInstruments = filteredInstruments.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const handleSavePreview = async () => {
    if (!selectedId) return;
    try {
      await updateCalibration(selectedId, form);
      setSavedMsg(`Calibration saved for ${selectedId}.`);
    } catch (err) {
      setSavedMsg(err.message || 'Error saving calibration.');
    }
    setTimeout(() => setSavedMsg(''), 3000);
  };

  const inputCls = 'w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500 transition-colors';

  return (
    <div className="space-y-4 font-sans">
      <InstrumentationHeader
        breadcrumb="Instrumentation / Calibration & Units"
        title="Calibration & Units"
        subtitle="Convert raw sensor readings into validated engineering values."
        projectContext={projectContext}
      />

      {/* Unified Master-Detail Calibration Workspace */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xs overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Pane: Calibration Sheet for Selected Instrument */}
          <div className="lg:col-span-8 p-5 sm:p-6 space-y-5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-700">
            {/* Selected Instrument Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-700/70">
              <div className="flex items-center gap-2.5">
                {activeInst && <InstrumentIcon type={activeInst.type} size="sm" />}
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {activeInst ? activeInst.id : 'No Instrument Selected'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {activeInst ? `${activeInst.type} · Conversion & baseline profile` : 'Register an instrument first'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-800/60 text-blue-700 dark:text-blue-300 text-[11px] font-mono font-medium">
                  {form.rawUnit || '--'} → {form.engineeringUnit || '--'}
                </span>
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                  Step 3 of 5
                </span>
              </div>
            </div>

            {/* Section 1: Calibration Parameters */}
            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                CALIBRATION PARAMETERS
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Raw input unit</label>
                  <input
                    type="text"
                    value={form.rawUnit}
                    onChange={e => setForm(p => ({ ...p, rawUnit: e.target.value }))}
                    className={inputCls}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Engineering unit</label>
                  <input
                    type="text"
                    value={form.engineeringUnit}
                    onChange={e => setForm(p => ({ ...p, engineeringUnit: e.target.value }))}
                    className={inputCls}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Calibration method</label>
                  <select
                    value={form.method}
                    onChange={e => setForm(p => ({ ...p, method: e.target.value }))}
                    className={inputCls}
                  >
                    {CALIBRATION_METHODS.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Section 2: Baseline & Validation */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-700/70">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                BASELINE &amp; VALIDATION
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Zero / reference reading</label>
                  <input
                    type="text"
                    value={form.zeroReading}
                    onChange={e => setForm(p => ({ ...p, zeroReading: e.target.value }))}
                    className={inputCls}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Calibration coefficients</label>
                  <input
                    type="text"
                    placeholder="Enter certificate coefficients"
                    value={form.coefficients}
                    onChange={e => setForm(p => ({ ...p, coefficients: e.target.value }))}
                    className={inputCls}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Temperature correction</label>
                  <select
                    value={form.tempCorrection}
                    onChange={e => setForm(p => ({ ...p, tempCorrection: e.target.value }))}
                    className={inputCls}
                  >
                    {TEMP_CORRECTIONS.map(tc => (
                      <option key={tc} value={tc}>{tc}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Calibration date</label>
                  <input
                    type="date"
                    value={form.calibrationDate}
                    onChange={e => setForm(p => ({ ...p, calibrationDate: e.target.value }))}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Save Calibration Action Row (Before Table) */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-3">
              <div>
                {savedMsg && (
                  <span className="inline-flex items-center px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                    {savedMsg}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleSavePreview}
                disabled={!selectedId}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-xs disabled:opacity-50 transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Calibration</span>
              </button>
            </div>
          </div>

          {/* Right Pane: Clickable Instrument List + Active Profile Summary */}
          <div className="lg:col-span-4 bg-slate-50/70 dark:bg-slate-900/40 p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  SELECT INSTRUMENT
                </span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  {loggerFilteredInstruments.length}
                </span>
              </div>

              {loggerFilteredInstruments.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                  {instruments.length === 0 ? 'No instruments registered yet.' : 'No instruments mapped to this datalogger.'}
                </div>
              ) : (
                <div className="space-y-2 max-h-[240px] overflow-y-auto pr-0.5">
                  {loggerFilteredInstruments.map(inst => {
                    const isSelected = inst.id === (activeInst?.id || selectedId);
                    const cal = calibrations?.[inst.id];
                    const rawU = isSelected ? form.rawUnit : (cal?.rawUnit || 'Hz');
                    const engU = isSelected ? form.engineeringUnit : (cal?.engineeringUnit || 'kPa');

                    return (
                      <button
                        key={inst.id}
                        type="button"
                        onClick={() => setSelectedId(inst.id)}
                        className={`w-full flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-white dark:bg-slate-800 border-blue-300 dark:border-blue-700 ring-1 ring-blue-500/20 shadow-2xs'
                            : 'bg-white/60 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/70 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <InstrumentIcon type={inst.type} size="sm" />
                          <div className="min-w-0">
                            <div className={`text-xs font-semibold truncate ${
                              isSelected ? 'text-blue-700 dark:text-blue-300' : 'text-slate-800 dark:text-slate-100'
                            }`}>
                              {inst.id}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {inst.type}
                            </div>
                          </div>
                        </div>

                        <span className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-mono font-medium ${
                          isSelected
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                            : 'bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300'
                        }`}>
                          {rawU} → {engU}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Profile Summary Card */}
            {activeInst && (
              <div className="rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5 space-y-2 text-[11px]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  ACTIVE PROFILE SUMMARY
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Zero reference</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                    {form.zeroReading || '0.0'} {form.rawUnit || ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Formula</span>
                  <span className="font-medium text-slate-700 dark:text-slate-200 truncate">{form.method}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Thermal drift</span>
                  <span className="font-medium text-slate-700 dark:text-slate-200 truncate">{form.tempCorrection}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* All Instruments Calibration Overview */}
      {instruments.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100 dark:border-slate-700/70">
            <div className="flex items-center gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                CALIBRATION PROFILES · ALL INSTRUMENTS
              </div>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium">
                {filteredInstruments.length} total
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Datalogger:</label>
                <select
                  value={loggerFilter}
                  onChange={e => {
                    const nextLogger = e.target.value;
                    setLoggerFilter(nextLogger);
                    setCurrentPage(1);
                    if (nextLogger !== 'ALL') {
                      const matching = instruments.filter(
                        i => String(i.associatedDevice || '').toUpperCase() === nextLogger.toUpperCase()
                      );
                      if (matching.length > 0 && !matching.some(i => i.id === selectedId)) {
                        setSelectedId(matching[0].id);
                      }
                    }
                  }}
                  className="h-7.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="ALL">All Dataloggers</option>
                  {dataloggerOptions.map(dl => (
                    <option key={dl.id} value={dl.id}>{dl.label}</option>
                  ))}
                </select>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  placeholder="Filter instruments..."
                  value={tableSearch}
                  onChange={e => {
                    setTableSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-7.5 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 w-44 sm:w-52"
                />
              </div>
              <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
                Click a row to edit
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-center border-collapse text-xs">
              <thead>
                <tr className="border-b border-blue-100 dark:border-slate-700 bg-blue-50/60 dark:bg-slate-900/60 text-blue-700 dark:text-slate-300 font-semibold text-[12px]">
                  <th className="py-3 px-4">Instrument</th>
                  <th className="py-3 px-4">Conversion</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Zero Reading</th>
                  <th className="py-3 px-4">Coefficients</th>
                  <th className="py-3 px-4">Calibrated On</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
                {paginatedInstruments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      No matching calibration profiles found.
                    </td>
                  </tr>
                ) : (
                  paginatedInstruments.map(inst => {
                    const isSelected = inst.id === (activeInst?.id || selectedId);
                    const cal = calibrations?.[inst.id] || {};
                    const rawU = isSelected ? form.rawUnit : (cal.rawUnit || 'Hz');
                    const engU = isSelected ? form.engineeringUnit : (cal.engineeringUnit || 'kPa');
                    const method = isSelected ? form.method : (cal.method || 'Manufacturer formula');
                    const zero = isSelected ? form.zeroReading : (cal.zeroReading ?? '0.0');
                    const coeff = isSelected ? form.coefficients : (cal.coefficients || '--');
                    const calDate = isSelected ? form.calibrationDate : (cal.calibrationDate || '--');

                    return (
                      <tr
                        key={inst.id}
                        onClick={() => setSelectedId(inst.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50/70 dark:bg-blue-950/30'
                            : 'hover:bg-blue-50/40 dark:hover:bg-slate-700/30'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                          <div className="inline-flex items-center justify-center gap-2">
                            <InstrumentIcon type={inst.type} size="sm" />
                            <span>{inst.id}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-blue-700 dark:text-blue-300 whitespace-nowrap">
                          {rawU} → {engU}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">{method}</td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {zero} {rawU}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {coeff || '--'}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {calDate || '--'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {filteredInstruments.length > PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-slate-100 dark:border-slate-700/70 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredInstruments.length)} of {filteredInstruments.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage === 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed font-medium"
                >
                  Prev
                </button>
                {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pg) => (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => setCurrentPage(pg)}
                    className={`w-7 h-7 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                      pg === safePage
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {pg}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={safePage === totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed font-medium"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <InstrumentationFooterNav
        prevPath="/instrumentation/channel-mapping"
        nextPath="/instrumentation/installation"
      />
    </div>
  );
}
