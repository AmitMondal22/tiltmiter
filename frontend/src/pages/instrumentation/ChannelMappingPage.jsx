import React, { useState, useEffect } from 'react';
import { useInstrumentation, INSTRUMENT_TYPES } from '../../context/InstrumentationContext';
import {
  InstrumentIcon,
  InstrumentationHeader,
  InstrumentationFooterNav,
} from '../../components/InstrumentationShared';

const CHANNEL_INTERFACES = Array.from(
  new Set([
    'Vibrating wire',
    'RS485 / Modbus',
    '4-20 mA',
    'Digital',
    'Pulse counter',
    'Analog',
    'SDI-12',
    'Thermistor',
    'Wheatstone bridge',
    'Potentiometric',
    ...INSTRUMENT_TYPES.flatMap(t => t.compatibleInterfaces || []),
  ])
);

export default function ChannelMappingPage() {
  const {
    projectContext,
    dataloggers,
    selectedDatalogger,
    setSelectedDatalogger,
    channels,
    instruments,
    refreshInstrumentation,
    assignChannelInstrument,
    assignChannelInterface,
    saveChannelMappings,
  } = useInstrumentation();

  useEffect(() => {
    refreshInstrumentation();
  }, [refreshInstrumentation]);

  const [savedMsg, setSavedMsg] = useState('');
  const loggerOptions = dataloggers || [];

  const handleSavePreview = async () => {
    try {
      const res = await saveChannelMappings();
      setSavedMsg(res?.ok ? `Channel mapping saved for ${selectedDatalogger}.` : (res?.error || 'Failed to save mapping.'));
    } catch (err) {
      setSavedMsg(err.message || 'Error saving channel mapping.');
    }
    setTimeout(() => setSavedMsg(''), 3500);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4 font-sans">
      <InstrumentationHeader
        breadcrumb="Instrumentation / Channel Mapping"
        title="Channel Mapping"
        subtitle="Assign compatible instruments to the datalogger inputs."
        projectContext={projectContext}
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-blue-600">
            <InstrumentIcon type="device" size="sm" />
            <span>{selectedDatalogger || 'NO DATALOGGER'} · 8-CHANNEL VIBRATING-WIRE DATALOGGER</span>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">Datalogger:</label>
            <select
              value={selectedDatalogger}
              onChange={e => setSelectedDatalogger(e.target.value)}
              className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
            >
              {loggerOptions.length === 0 ? (
                <option value="">No dataloggers registered</option>
              ) : (
                loggerOptions.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.id}{d.deviceModel ? ` (${d.deviceModel})` : ''}
                  </option>
                ))
              )}
            </select>
          </div>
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
                      <select
                        value={ch.interfaceType || ''}
                        onChange={e => assignChannelInterface(ch.channel, e.target.value)}
                        className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="">-- None --</option>
                        {CHANNEL_INTERFACES.map(iface => (
                          <option key={iface} value={iface}>{iface}</option>
                        ))}
                      </select>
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
                        className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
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
