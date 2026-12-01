import React, { useState } from 'react';
import { useInstrumentation } from '../../context/InstrumentationContext';
import {
  InstrumentIcon,
  InstrumentationHeader,
  InstrumentationFooterNav,
} from '../../components/InstrumentationShared';

export default function ChannelMappingPage() {
  const {
    projectContext,
    selectedDatalogger,
    channels,
    instruments,
    assignChannelInstrument,
  } = useInstrumentation();

  const [savedMsg, setSavedMsg] = useState('');

  const handleSavePreview = () => {
    setSavedMsg('Channel mapping preview saved locally.');
    setTimeout(() => setSavedMsg(''), 3000);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 font-sans">
      <InstrumentationHeader
        breadcrumb="Instrumentation / Channel Mapping"
        title="Channel Mapping"
        subtitle="Assign compatible instruments to the datalogger inputs."
        projectContext={projectContext}
      />

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
          <InstrumentIcon type="device" size="sm" />
          <span>{selectedDatalogger} · 8-CHANNEL VIBRATING-WIRE DATALOGGER (PREVIEW)</span>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3 w-1/4">CHANNEL</th>
                <th className="py-2.5 px-3 w-1/4">INTERFACE</th>
                <th className="py-2.5 px-3 w-1/2">ASSIGNED INSTRUMENT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {channels.map(ch => {
                const assignedInst = instruments.find(i => i.id === ch.instrumentId);
                return (
                  <tr key={ch.channel} className="hover:bg-slate-50/60">
                    <td className="py-3 px-3 font-medium text-slate-700 align-middle">
                      {ch.channel}
                    </td>
                    <td className="py-3 px-3 text-slate-600 align-middle">
                      {ch.interfaceType}
                    </td>
                    <td className="py-2.5 px-3 space-y-1.5">
                      {assignedInst && (
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                          <InstrumentIcon type={assignedInst.type} size="sm" />
                          <span>{assignedInst.id}</span>
                        </div>
                      )}
                      <select
                        value={ch.instrumentId}
                        onChange={e => assignChannelInstrument(ch.channel, e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                      >
                        <option value="Unassigned">Unassigned</option>
                        {instruments.map(inst => (
                          <option key={inst.id} value={inst.id}>
                            {inst.id}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="text-[11px] text-slate-500">
          Only compatible instruments should appear in the channel selection in production.
        </p>
      </div>

      <InstrumentationFooterNav
        prevPath="/instrumentation/registration"
        nextPath="/instrumentation/calibration"
        onSavePreview={handleSavePreview}
        savedMessage={savedMsg}
      />
    </div>
  );
}
