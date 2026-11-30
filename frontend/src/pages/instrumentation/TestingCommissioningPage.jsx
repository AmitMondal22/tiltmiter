import React, { useState } from 'react';
import { useInstrumentation } from '../../context/InstrumentationContext';
import {
  InstrumentationHeader,
  InstrumentationFooterNav,
} from '../../components/InstrumentationShared';

export default function TestingCommissioningPage() {
  const {
    projectContext,
    commissioningChecklist,
    toggleCommissioningCheck,
  } = useInstrumentation();

  const [savedMsg, setSavedMsg] = useState('');

  const confirmedCount = commissioningChecklist.filter(c => c.confirmed).length;

  const handleSavePreview = () => {
    setSavedMsg(`Commissioning preview saved (${confirmedCount}/${commissioningChecklist.length} verified).`);
    setTimeout(() => setSavedMsg(''), 3000);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 font-sans">
      <InstrumentationHeader
        breadcrumb="Instrumentation / Testing & Commissioning"
        title="Testing & Commissioning"
        subtitle="Confirm connectivity, baseline and measurement quality before activation."
        projectContext={projectContext}
      />

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
            COMMISSIONING CHECKLIST
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
            {confirmedCount} / {commissioningChecklist.length} confirmed
          </span>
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
              {commissioningChecklist.map(item => (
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
                      onChange={() => toggleCommissioningCheck(item.id)}
                      aria-label={`Confirm ${item.test}`}
                      className="w-4 h-4 accent-emerald-700 rounded cursor-pointer"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-[11px] text-slate-500">
          All results are illustrative. Actual commissioning requires real readings and engineer approval.
        </p>
      </div>

      <InstrumentationFooterNav
        prevPath="/instrumentation/installation"
        nextPath="/devices"
        nextLabel="Finish"
        onSavePreview={handleSavePreview}
        savedMessage={savedMsg}
      />
    </div>
  );
}
