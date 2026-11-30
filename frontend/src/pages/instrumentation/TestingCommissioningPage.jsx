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
    refreshInstrumentation,
    getChecklistForInstrument,
    toggleCommissioningCheck,
    saveCommissioning,
  } = useInstrumentation();

  useEffect(() => {
    refreshInstrumentation();
  }, [refreshInstrumentation]);

  const [selectedId, setSelectedId] = useState(instruments[0]?.id || '');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (instruments.length > 0 && (!selectedId || !instruments.some(i => i.id === selectedId))) {
      setSelectedId(instruments[0].id);
    }
  }, [instruments, selectedId]);

  const activeInst = instruments.find(i => i.id === selectedId) || instruments[0];
  const checklist = getChecklistForInstrument(selectedId);
  const confirmedCount = checklist.filter(c => c.confirmed).length;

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
    <div className="max-w-7xl mx-auto space-y-5 font-sans">
      <InstrumentationHeader
        breadcrumb="Instrumentation / Testing & Commissioning"
        title="Testing & Commissioning"
        subtitle="Confirm connectivity, baseline and measurement quality before activation."
        projectContext={projectContext}
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
              COMMISSIONING CHECKLIST
            </div>
            {activeInst && (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <InstrumentIcon type={activeInst.type} size="sm" />
                <span>{activeInst.id}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <select
              value={selectedId}
              onChange={e => setSelectedId(e.target.value)}
              className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
            >
              {instruments.length === 0 ? (
                <option value="">No instruments registered</option>
              ) : (
                instruments.map(i => (
                  <option key={i.id} value={i.id}>
                    {i.id} ({i.type})
                  </option>
                ))
              )}
            </select>

            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
              {confirmedCount} / {checklist.length} confirmed
            </span>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3 w-1/3">TEST</th>
                <th className="py-2.5 px-3 w-1/2">SAMPLE RESULT</th>
                <th className="py-2.5 px-3 text-right">CONFIRM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {checklist.map(item => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-3 font-medium text-slate-800">
                    {item.test}
                  </td>
                  <td className="py-3.5 px-3 text-slate-600">
                    {item.sampleResult}
                  </td>
                  <td className="py-3.5 px-3 text-right">
                    <input
                      type="checkbox"
                      checked={Boolean(item.confirmed)}
                      disabled={!selectedId}
                      onChange={() => toggleCommissioningCheck(selectedId, item.id)}
                      aria-label={`Confirm ${item.test}`}
                      className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-[11px] text-slate-500">
          Confirming all 5 checks promotes the instrument status to <strong>COMMISSIONED</strong> in PostgreSQL.
        </p>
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
