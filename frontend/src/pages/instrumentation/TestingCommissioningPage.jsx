import React, { useState, useEffect } from 'react';
import { useInstrumentation } from '../../context/InstrumentationContext';
import {
  InstrumentIcon,
  InstrumentationHeader,
  InstrumentationFooterNav,
} from '../../components/InstrumentationShared';

export default function TestingCommissioningPage() {
  const {
    projectContext,
    instruments,
    selectedInstrument: selectedId,
    setSelectedInstrument: setSelectedId,
    refreshInstrumentation,
    getChecklistForInstrument,
    toggleCommissioningCheck,
    saveCommissioning,
  } = useInstrumentation();

  useEffect(() => {
    refreshInstrumentation();
  }, [refreshInstrumentation]);

  const [savedMsg, setSavedMsg] = useState('');

  const activeInst = instruments.find(i => i.id === selectedId) || instruments[0];
  const checklist = getChecklistForInstrument(selectedId);
  const confirmedCount = checklist.filter(c => c.confirmed).length;
  const totalChecks = checklist.length || 5;
  const isAllConfirmed = totalChecks > 0 && confirmedCount === totalChecks;
  const progressPct = Math.round((confirmedCount / totalChecks) * 100);

  const handleSavePreview = async () => {
    if (!selectedId) return;
    try {
      const res = await saveCommissioning(selectedId);
      setSavedMsg(res?.message || `Commissioning saved (${confirmedCount}/${checklist.length} verified).`);
    } catch (err) {
      setSavedMsg(err.message || 'Error saving commissioning checklist.');
    }
    setTimeout(() => setSavedMsg(''), 3500);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4 font-sans">
      <InstrumentationHeader
        breadcrumb="Instrumentation / Testing & Commissioning"
        title="Testing & Commissioning"
        subtitle="Confirm connectivity, baseline and measurement quality before activation."
        projectContext={projectContext}
      />

      {/* Unified Master-Detail Commissioning Workspace */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xs overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Pane: Interactive Commissioning Checklist */}
          <div className="lg:col-span-8 p-5 sm:p-6 space-y-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-700">
            {/* Header + Status */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-700/70">
              <div className="flex items-center gap-2.5">
                {activeInst && <InstrumentIcon type={activeInst.type} size="sm" />}
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {activeInst ? activeInst.id : 'No Instrument Selected'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {activeInst ? `${activeInst.type} · Pre-activation verification` : 'Register an instrument first'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                  isAllConfirmed
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60'
                    : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60'
                }`}>
                  {isAllConfirmed ? 'COMMISSIONED' : `${confirmedCount} / ${totalChecks} Verified`}
                </span>
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                  Step 5 of 5
                </span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  COMMISSIONING CHECKLIST
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  {progressPct}% complete
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isAllConfirmed ? 'bg-emerald-500' : 'bg-blue-600'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Checklist Items */}
            <div className="space-y-2">
              {checklist.map(item => {
                const checked = Boolean(item.confirmed);
                return (
                  <label
                    key={item.id}
                    className={`flex items-center justify-between gap-4 p-3 rounded-xl border transition-colors cursor-pointer ${
                      checked
                        ? 'border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/35 dark:bg-emerald-950/20'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/30 hover:bg-slate-50 dark:hover:bg-slate-700/30'
                    }`}
                  >
                    <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-2 gap-1 sm:gap-4 items-center">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {item.test}
                      </span>
                      <span className="text-xs font-mono text-slate-600 dark:text-slate-300">
                        {item.sampleResult}
                      </span>
                    </div>

                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!selectedId}
                      onChange={() => toggleCommissioningCheck(selectedId, item.id)}
                      aria-label={`Confirm ${item.test}`}
                      className="w-4 h-4 accent-blue-600 rounded cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
              Confirming all {totalChecks} checks promotes the instrument status to <strong className="text-slate-700 dark:text-slate-200">COMMISSIONED</strong> in PostgreSQL.
            </p>
          </div>

          {/* Right Pane: Select Instrument + Readiness Summary */}
          <div className="lg:col-span-4 bg-slate-50/70 dark:bg-slate-900/40 p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  SELECT INSTRUMENT
                </span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  {instruments.length}
                </span>
              </div>

              {instruments.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                  No instruments registered yet.
                </div>
              ) : (
                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-0.5">
                  {instruments.map(inst => {
                    const isSelected = inst.id === (activeInst?.id || selectedId);
                    const instChecks = getChecklistForInstrument(inst.id);
                    const instDone = instChecks.filter(c => c.confirmed).length;
                    const instTotal = instChecks.length || 5;
                    const instReady = instTotal > 0 && instDone === instTotal;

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
                          instReady
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300'
                        }`}>
                          {instDone}/{instTotal}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Readiness Summary Card */}
            {activeInst && (
              <div className="rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5 space-y-2 text-[11px]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  READINESS SUMMARY
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Status</span>
                  <span className={`font-semibold ${
                    isAllConfirmed ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                  }`}>
                    {isAllConfirmed ? 'COMMISSIONED' : 'PENDING REVIEW'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Datalogger</span>
                  <span className="font-mono font-medium text-slate-700 dark:text-slate-200 truncate">
                    {activeInst.associatedDevice || 'Unassigned'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Checks confirmed</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                    {confirmedCount} / {totalChecks}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <InstrumentationFooterNav
        prevPath="/instrumentation/installation"
        nextPath="/devices/registration"
        nextLabel="Finish"
        onSavePreview={handleSavePreview}
        savedMessage={savedMsg}
      />
    </div>
  );
}
