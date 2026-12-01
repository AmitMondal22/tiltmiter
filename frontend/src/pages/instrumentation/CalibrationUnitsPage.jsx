import React, { useState, useEffect } from 'react';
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
    calibrations,
    refreshInstrumentation,
    updateCalibration,
  } = useInstrumentation();

  useEffect(() => {
    refreshInstrumentation();
  }, [refreshInstrumentation]);

  const [selectedId, setSelectedId] = useState(instruments[0]?.id || '');

  useEffect(() => {
    if (instruments.length > 0 && (!selectedId || !instruments.some(i => i.id === selectedId))) {
      setSelectedId(instruments[0].id);
    }
  }, [instruments, selectedId]);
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

  const cardCls = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4';
  const inputCls = 'w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500';

  return (
    <div className="max-w-7xl mx-auto space-y-5 font-sans">
      <InstrumentationHeader
        breadcrumb="Instrumentation / Calibration & Units"
        title="Calibration & Units"
        subtitle="Convert raw sensor readings into validated engineering values."
        projectContext={projectContext}
      />

      {/* Card 1: Calibration Parameters */}
      <div className={cardCls}>
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          CALIBRATION PARAMETERS
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">Instrument</label>
            <select
              value={selectedId}
              onChange={e => setSelectedId(e.target.value)}
              className={inputCls}
            >
              {instruments.length === 0 ? (
                <option value="">No instruments registered</option>
              ) : (
                instruments.map(i => (
                  <option key={i.id} value={i.id}>{i.id}</option>
                ))
              )}
            </select>
            {activeInst && (
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 pt-0.5">
                <InstrumentIcon type={activeInst.type} size="sm" />
                <span>{activeInst.id}</span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">Raw input unit</label>
            <input
              type="text"
              value={form.rawUnit}
              onChange={e => setForm(p => ({ ...p, rawUnit: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Engineering unit</label>
            <input
              type="text"
              value={form.engineeringUnit}
              onChange={e => setForm(p => ({ ...p, engineeringUnit: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Calibration method</label>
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

      {/* Card 2: Baseline & Validation */}
      <div className={cardCls}>
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
          BASELINE &amp; VALIDATION
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Zero / reference reading</label>
            <input
              type="text"
              value={form.zeroReading}
              onChange={e => setForm(p => ({ ...p, zeroReading: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Calibration coefficients</label>
            <input
              type="text"
              placeholder="Enter certificate coefficients"
              value={form.coefficients}
              onChange={e => setForm(p => ({ ...p, coefficients: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">Temperature correction</label>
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
            <label className="text-xs font-semibold text-slate-700 block">Calibration date</label>
            <input
              type="date"
              value={form.calibrationDate}
              onChange={e => setForm(p => ({ ...p, calibrationDate: e.target.value }))}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      <InstrumentationFooterNav
        prevPath="/instrumentation/channel-mapping"
        nextPath="/instrumentation/installation"
        onSavePreview={handleSavePreview}
        savedMessage={savedMsg}
      />
    </div>
  );
}
