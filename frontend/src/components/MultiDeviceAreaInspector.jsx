import React, { useEffect, useMemo, useState } from 'react';
import {
  Cpu, X, ChevronLeft, ChevronRight, Battery, Signal,
  AlertTriangle, ExternalLink, TrendingUp, MapPin, Search, Layers
} from 'lucide-react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts';
import { getDeviceTelemetry } from '../api/apiClient';
import { formatBatteryPercentage, formatCSQPercentage } from '../utils/telemetryHelper';
import { formatHHMM, formatFullDateTime } from '../utils/dateHelper';

export default function MultiDeviceAreaInspector({
  devices = [],
  sites = [],
  alertRulesList = [],
  sourceLabel = 'Area Selection',
  onRemoveDevice,
  onFocusDevice,
  onOpenDashboard,
  onClose,
}) {
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState('');
  const [telemetryByDevice, setTelemetryByDevice] = useState({});
  const [loadingIds, setLoadingIds] = useState(() => new Set());

  const deviceIds = useMemo(
    () => devices.map(d => String(d.id || d.deviceId)),
    [devices]
  );

  // Fetch 24h Tilt X / Y telemetry for all selected devices not yet cached
  useEffect(() => {
    const missing = deviceIds.filter(id => telemetryByDevice[id] === undefined);
    if (missing.length === 0) return;

    let cancelled = false;
    setLoadingIds(prev => {
      const next = new Set(prev);
      missing.forEach(id => next.add(id));
      return next;
    });

    const parseNum = (v) => {
      if (v === null || v === undefined || v === '' || v === '--') return null;
      const n = typeof v === 'number' ? v : parseFloat(v);
      return !Number.isNaN(n) ? Number(n.toFixed(2)) : null;
    };

    const fetchBatch = async () => {
      // Fetch in chunks of 6 so we don't flood the browser connection pool
      for (let i = 0; i < missing.length; i += 6) {
        if (cancelled) return;
        const batch = missing.slice(i, i + 6);
        const results = await Promise.all(
          batch.map(async (devId) => {
            try {
              const res = await getDeviceTelemetry(devId, null, null, '24h');
              const rows = res?.telemetry || res?.data || res?.history || (Array.isArray(res) ? res : []);
              const formatted = rows
                .map((pt) => {
                  const ts = pt.timestamp || pt.time || pt.createdAt;
                  const xVal = parseNum(pt.tilt?.roll ?? pt.roll ?? pt.presentX ?? pt.xTilt ?? pt.deltaX);
                  const yVal = parseNum(pt.tilt?.pitch ?? pt.pitch ?? pt.presentY ?? pt.yTilt ?? pt.deltaY);
                  if (xVal === null && yVal === null) return null;
                  return {
                    timeLabel: ts ? formatHHMM(ts) : '--',
                    fullTime: ts ? formatFullDateTime(ts) : '--',
                    xTilt: xVal,
                    yTilt: yVal,
                  };
                })
                .filter(Boolean);
              return [devId, formatted];
            } catch {
              return [devId, []];
            }
          })
        );

        if (cancelled) return;
        setTelemetryByDevice(prev => ({
          ...prev,
          ...Object.fromEntries(results),
        }));
        setLoadingIds(prev => {
          const next = new Set(prev);
          batch.forEach(id => next.delete(id));
          return next;
        });
      }
    };

    fetchBatch();

    return () => {
      cancelled = true;
    };
  }, [deviceIds.join(',')]);

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return devices;
    return devices.filter(d =>
      (d.name || '').toLowerCase().includes(q) ||
      String(d.id || d.deviceId || '').toLowerCase().includes(q)
    );
  }, [devices, search]);

  const isDeviceOnline = (dev) => {
    const s = String(dev?.status || 'ONLINE').toUpperCase().trim();
    return !['OFFLINE', 'DISABLED', 'INACTIVE', 'DISCONNECTED', 'RETIRED'].includes(s);
  };

  const summary = useMemo(() => {
    if (!devices.length) return { avgDisp: 0, maxDisp: 0, avgTilt: 0, maxTilt: 0, online: 0, offline: 0 };
    const disps = devices.map(d => Number(d.totalDisplacement ?? d.displacement?.totalDisplacement_mm ?? 0.18));
    const tilts = devices.map(d => Number(d.resultantTilt ?? d.tilt?.tilt ?? 0.2));
    const online = devices.filter(isDeviceOnline).length;
    return {
      avgDisp: disps.reduce((a, b) => a + b, 0) / disps.length,
      maxDisp: Math.max(...disps),
      avgTilt: tilts.reduce((a, b) => a + b, 0) / tilts.length,
      maxTilt: Math.max(...tilts),
      online,
      offline: devices.length - online,
    };
  }, [devices]);

  if (!devices || devices.length === 0) return null;

  return (
    <div
      className={`absolute bg-white/96 backdrop-blur-md rounded-2xl border border-slate-200 shadow-2xl p-4 flex flex-col animate-fadeIn pointer-events-auto ${
        expanded
          ? 'inset-3 z-30 overflow-hidden'
          : 'right-3 top-3 bottom-3 w-[380px] max-w-[92vw] z-20'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 mb-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setExpanded(prev => !prev)}
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-600 transition-colors cursor-pointer shrink-0"
            title={expanded ? 'Collapse Panel' : 'Expand All Selected Devices Grid'}
          >
            {expanded ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-blue-600 uppercase tracking-wider truncate">
              MULTI-DEVICE INSPECTOR · {sourceLabel}
            </div>
            <div className="font-bold text-slate-900 text-sm">
              {devices.length} Device{devices.length === 1 ? '' : 's'} Selected
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Clear Area Selection"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Summary KPI Bar + Search */}
      <div className="space-y-2 mb-3 shrink-0">
        <div className="grid grid-cols-4 gap-1.5 text-[10px]">
          <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-100">
            <div className="text-emerald-700 font-bold uppercase">Online</div>
            <div className="font-mono font-bold text-emerald-900 text-xs mt-0.5">
              {summary.online}/{devices.length}
            </div>
          </div>
          <div className="p-2 rounded-xl bg-blue-50 border border-blue-100">
            <div className="text-blue-600 font-bold uppercase">Avg Disp</div>
            <div className="font-mono font-bold text-blue-900 text-xs mt-0.5">
              {summary.avgDisp.toFixed(2)} mm
            </div>
          </div>
          <div className="p-2 rounded-xl bg-purple-50 border border-purple-100">
            <div className="text-purple-600 font-bold uppercase">Avg Tilt</div>
            <div className="font-mono font-bold text-purple-900 text-xs mt-0.5">
              {summary.avgTilt.toFixed(2)}°
            </div>
          </div>
          <div className="p-2 rounded-xl bg-amber-50 border border-amber-100">
            <div className="text-amber-700 font-bold uppercase">Max Tilt</div>
            <div className="font-mono font-bold text-amber-900 text-xs mt-0.5">
              {summary.maxTilt.toFixed(2)}°
            </div>
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Filter selected devices by name or ID..."
            className="w-full h-8 pl-8 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Scrollable List/Grid of Full Device Detail Cards */}
      <div
        className={`flex-1 overflow-y-auto pr-1 ${
          expanded ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 content-start' : 'space-y-4'
        }`}
      >
        {filteredDevices.map((dev) => {
          const devId = String(dev.id || dev.deviceId);
          const siteName =
            sites.find(s => String(s.id) === String(dev.siteId) || String(s.siteId) === String(dev.siteId))?.name ||
            'Standalone';
          const isOnline = isDeviceOnline(dev);
          const chartData = telemetryByDevice[devId] || [];
          const isLoadingChart = loadingIds.has(devId);

          const devRules = alertRulesList.filter(r =>
            Array.isArray(r.deviceIds) && r.deviceIds.includes(dev.id)
          );
          const primaryRule = devRules[0];
          const unit = primaryRule?.parameter === 'displacement' ? 'mm' : '°';
          const cVal = primaryRule ? (primaryRule.criticalThreshold ?? primaryRule.thresholdValue ?? (unit === 'mm' ? 10 : 2)) : 2;
          const wVal = primaryRule ? (primaryRule.warningThreshold ?? (unit === 'mm' ? 5 : 1)) : 1;
          const iVal = primaryRule ? (primaryRule.infoThreshold ?? (unit === 'mm' ? 2 : 0.5)) : 0.5;

          const dispVal = Number(dev.totalDisplacement ?? dev.displacement?.totalDisplacement_mm ?? 0.12).toFixed(2);
          const tiltVal = Number(dev.resultantTilt ?? dev.tilt?.tilt ?? 0.2).toFixed(1);

          return (
            <div
              key={devId}
              className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-3 flex flex-col justify-between"
            >
              {/* Card Header */}
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <Cpu className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                      SENSOR NODE INSPECTOR
                    </div>
                    <div className="font-bold text-slate-900 text-xs truncate">
                      {dev.name || devId}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onFocusDevice?.(dev)}
                    title="Locate on map"
                    className="p-1 rounded-lg bg-slate-50 hover:bg-blue-50 text-slate-500 hover:text-blue-600 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveDevice?.(devId)}
                    title="Remove from selection"
                    className="p-1 rounded-lg bg-slate-50 hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Tilt X / Y Angle (Last 24h) Chart */}
              <div>
                <div className="text-[11px] font-bold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Tilt X / Y Angle (Last 24h)</span>
                  <div className="flex items-center gap-2 text-[10px] font-mono">
                    <span className="flex items-center gap-1 text-blue-600 font-bold">
                      <span className="w-2 h-2 rounded-full bg-blue-600 inline-block" />X
                    </span>
                    <span className="flex items-center gap-1 text-emerald-600 font-bold">
                      <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block" />Y
                    </span>
                  </div>
                </div>
                <div className="w-full h-32 rounded-xl border border-slate-200 bg-slate-50/70 p-1">
                  {isLoadingChart ? (
                    <div className="w-full h-full flex items-center justify-center gap-2 text-[11px] font-semibold text-slate-500">
                      <div className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                      <span>Loading 24h chart...</span>
                    </div>
                  ) : chartData.length === 0 ? (
                    <div className="w-full h-full flex flex-col items-center justify-center text-center text-[10px] text-slate-400">
                      <TrendingUp className="w-4 h-4 text-slate-300 mb-0.5" />
                      <span>No 24h tilt data available</span>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="timeLabel"
                          tick={{ fontSize: 9, fill: '#64748b' }}
                          tickLine={false}
                          minTickGap={20}
                        />
                        <YAxis
                          tick={{ fontSize: 9, fill: '#64748b' }}
                          tickLine={false}
                          tickFormatter={(v) => `${v}°`}
                        />
                        <Tooltip
                          contentStyle={{
                            fontSize: '10px',
                            borderRadius: '8px',
                            border: '1px solid #e2e8f0',
                            padding: '5px 7px',
                          }}
                          labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ''}
                          formatter={(val, name) => [`${Number(val).toFixed(2)}°`, name === 'xTilt' ? 'Tilt X' : 'Tilt Y']}
                        />
                        <Line type="monotone" dataKey="xTilt" name="xTilt" stroke="#2563eb" strokeWidth={1.8} dot={false} isAnimationActive={false} />
                        <Line type="monotone" dataKey="yTilt" name="yTilt" stroke="#10b981" strokeWidth={1.8} dot={false} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Metadata Block */}
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1 font-mono text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 font-sans">Device ID:</span>
                  <span className="font-bold text-slate-900">{devId}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 font-sans">Location Site:</span>
                  <span className="font-bold text-slate-900 truncate max-w-[170px] text-right">{siteName}</span>
                </div>
                <div className="flex justify-between gap-2 items-center">
                  <span className="text-slate-500 font-sans">Operational Status:</span>
                  <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                    isOnline ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}>
                    {isOnline ? 'NORMAL' : (dev.status || 'OFFLINE')}
                  </span>
                </div>
              </div>

              {/* Displacement & Resultant Tilt */}
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2 rounded-xl bg-blue-50 border border-blue-100">
                  <div className="text-[10px] text-blue-600 font-bold uppercase">Displacement</div>
                  <div className="text-sm font-bold text-blue-900 font-mono mt-0.5">{dispVal} mm</div>
                </div>
                <div className="p-2 rounded-xl bg-purple-50 border border-purple-100">
                  <div className="text-[10px] text-purple-600 font-bold uppercase">Resultant Tilt</div>
                  <div className="text-sm font-bold text-purple-900 font-mono mt-0.5">{tiltVal}°</div>
                </div>
              </div>

              {/* Battery & Signal */}
              <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-100 font-mono text-[11px]">
                <div className="flex items-center gap-1.5 font-bold text-emerald-600">
                  <Battery className="w-3.5 h-3.5" />
                  <span>{formatBatteryPercentage(dev.battery ?? dev.batteryVoltage)}</span>
                </div>
                <div className="flex items-center gap-1.5 font-bold text-blue-600">
                  <Signal className="w-3.5 h-3.5" />
                  <span>{formatCSQPercentage(dev.signal ?? dev.signalStrength)}</span>
                </div>
              </div>

              {/* Alert Thresholds */}
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                  <span className="flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 text-rose-500" />
                    <span>Alert Thresholds</span>
                  </span>
                  <span className="text-slate-400 font-normal">
                    {primaryRule ? (primaryRule.ruleName || primaryRule.parameter) : 'TILT Angle Alert'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 font-mono text-[10px] text-center">
                  <div className="px-1 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                    Crit: {cVal}{unit}
                  </div>
                  <div className="px-1 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 font-bold">
                    Warn: {wVal}{unit}
                  </div>
                  <div className="px-1 py-0.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 font-bold">
                    Info: {iVal}{unit}
                  </div>
                </div>
              </div>

              {/* Open Device Live Dashboard */}
              <button
                type="button"
                onClick={() => onOpenDashboard?.(devId)}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] shadow-xs transition-colors cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Device Live Dashboard</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
