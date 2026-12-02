import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine
} from 'recharts';
import {
  X, ChevronDown, ChevronRight, ChevronUp, Plus, Minus, RotateCcw,
  Download, Table2, LineChart as LineChartIcon, Layers,
  Search, MapPin, Maximize2, Minimize2
} from 'lucide-react';
import { getDeviceTelemetry } from '../api/apiClient';
import { formatBatteryPercentage, formatCSQPercentage } from '../utils/telemetryHelper';
import { formatHHMM, formatFullDateTime } from '../utils/dateHelper';

const LINE_COLORS = [
  '#2563eb', '#16a34a', '#ea580c', '#7c3aed', '#0891b2',
  '#db2777', '#ca8a04', '#dc2626', '#0d9488', '#4f46e5',
  '#65a30d', '#9333ea',
];

const METRICS = [
  { key: 'totalDisplacement', label: 'Displacement (mm)', unit: 'mm' },
  { key: 'xTilt', label: 'Tilt X / Roll (°)', unit: '°' },
  { key: 'yTilt', label: 'Tilt Y / Pitch (°)', unit: '°' },
  { key: 'resultantTilt', label: 'Resultant Tilt (°)', unit: '°' },
  { key: 'temperature', label: 'Temperature (°C)', unit: '°C' },
];

export default function MergedSensorDataDrawer({
  open,
  onClose,
  devices = [],
  sites = [],
  uploadedLayers = [],
  areaUploadedFeatures = null,
  selectionLabel = null,
  autoCheckAll = false,
  onClearAreaFilter = null,
  onFocusDevice,
  onOpenDeviceDashboard,
}) {
  const DEFAULT_DRAWER_HEIGHT = 340;
  const MIN_DRAWER_HEIGHT = 180;
  const getMaxDrawerHeight = () =>
    typeof window !== 'undefined' ? Math.max(360, Math.round(window.innerHeight * 0.86)) : 760;

  const [viewMode, setViewMode] = useState('split'); // 'split' | 'graph' | 'table'
  const [drawerHeight, setDrawerHeight] = useState(DEFAULT_DRAWER_HEIGHT);
  const [isResizing, setIsResizing] = useState(false);
  const resizeRef = useRef({ active: false, startY: 0, startHeight: DEFAULT_DRAWER_HEIGHT });
  const [metric, setMetric] = useState('totalDisplacement');
  const [relativeBaseline, setRelativeBaseline] = useState(true); // Δ from first reading so multi-sensor offsets don't flatten small changes
  const [autoScaleY, setAutoScaleY] = useState(true); // Tight Y-axis domain around [min, max] instead of forcing 0 baseline
  const [checkedIds, setCheckedIds] = useState(() => new Set());
  const [openGroups, setOpenGroups] = useState({});
  const [tableSearch, setTableSearch] = useState('');
  const [sortKey, setSortKey] = useState('name');
  const [sortDir, setSortDir] = useState('asc');
  const [zoomWindow, setZoomWindow] = useState(100); // percentage of points from end (20..100)
  const [telemetryByDevice, setTelemetryByDevice] = useState({});
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);

  // Smooth drag-to-resize (move drawer edge up or down)
  useEffect(() => {
    if (!isResizing) return;
    const onMove = (e) => {
      if (!resizeRef.current.active) return;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const deltaY = resizeRef.current.startY - clientY;
      const next = Math.min(getMaxDrawerHeight(), Math.max(MIN_DRAWER_HEIGHT, resizeRef.current.startHeight + deltaY));
      setDrawerHeight(next);
    };
    const onEnd = () => {
      resizeRef.current.active = false;
      setIsResizing(false);
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, [isResizing]);

  const startDrawerResize = (e) => {
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    resizeRef.current = { active: true, startY: clientY, startHeight: drawerHeight };
    setIsResizing(true);
    document.body.style.userSelect = 'none';
  };

  const nudgeDrawerHeight = (delta) => {
    setDrawerHeight((h) => Math.min(getMaxDrawerHeight(), Math.max(MIN_DRAWER_HEIGHT, h + delta)));
  };

  // Initialize checked devices: if area-selected (autoCheckAll), check all devices in drawn area; otherwise default first 8
  useEffect(() => {
    if (!open) return;
    if (devices.length === 0) {
      setCheckedIds(new Set());
      return;
    }
    if (autoCheckAll) {
      setCheckedIds(new Set(devices.slice(0, 20).map(d => String(d.id || d.deviceId))));
      return;
    }
    setCheckedIds(prev => {
      if (prev.size > 0) return prev;
      return new Set(devices.slice(0, 8).map(d => String(d.id || d.deviceId)));
    });
  }, [open, autoCheckAll, devices.map(d => d.id || d.deviceId).join(',')]);

  const checkedList = useMemo(
    () => devices.filter(d => checkedIds.has(String(d.id || d.deviceId))),
    [devices, checkedIds]
  );

  // Fetch 24h telemetry for checked devices not yet cached
  useEffect(() => {
    if (!open) return;
    const missing = checkedList
      .map(d => String(d.id || d.deviceId))
      .filter(id => telemetryByDevice[id] === undefined)
      .slice(0, 15);
    if (missing.length === 0) return;

    let cancelled = false;
    setLoadingTelemetry(true);

    const parseNum = (v) => {
      if (v === null || v === undefined || v === '' || v === '--') return null;
      const n = typeof v === 'number' ? v : parseFloat(v);
      return Number.isFinite(n) ? n : null;
    };

    const run = async () => {
      for (let i = 0; i < missing.length; i += 5) {
        if (cancelled) return;
        const batch = missing.slice(i, i + 5);
        const resEntries = await Promise.all(
          batch.map(async (devId) => {
            try {
              const res = await getDeviceTelemetry(devId, null, null, '24h');
              const rows = res?.telemetry || res?.data || res?.history || (Array.isArray(res) ? res : []);
              const parsed = rows
                .map((pt) => {
                  const ts = pt.timestamp || pt.time || pt.createdAt;
                  if (!ts) return null;
                  const ms = new Date(ts).getTime();
                  if (Number.isNaN(ms)) return null;
                  const xTilt = parseNum(pt.tilt?.roll ?? pt.roll ?? pt.presentX ?? pt.xTilt ?? pt.deltaX);
                  const yTilt = parseNum(pt.tilt?.pitch ?? pt.pitch ?? pt.presentY ?? pt.yTilt ?? pt.deltaY);
                  const resultantTilt =
                    parseNum(pt.resultantTilt ?? pt.tilt?.tilt) ??
                    (xTilt !== null && yTilt !== null ? Math.hypot(xTilt, yTilt) : null);
                  const totalDisplacement = parseNum(
                    pt.displacement?.totalDisplacement_mm ?? pt.totalDisplacement_mm ?? pt.totalDisplacement ?? pt.totalDisp
                  );
                  const temperature = parseNum(pt.temperature ?? pt.temp ?? pt.environment?.temperature);
                  return {
                    ms,
                    timeLabel: formatHHMM(ts),
                    fullTime: formatFullDateTime(ts),
                    xTilt,
                    yTilt,
                    resultantTilt,
                    totalDisplacement,
                    temperature,
                  };
                })
                .filter(Boolean);
              return [devId, parsed];
            } catch {
              return [devId, []];
            }
          })
        );
        if (cancelled) return;
        setTelemetryByDevice(prev => ({ ...prev, ...Object.fromEntries(resEntries) }));
      }
      if (!cancelled) setLoadingTelemetry(false);
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [open, checkedList.map(d => d.id || d.deviceId).join(',')]);

  // Merge time-series into unified chart rows at 5s resolution & optional Δ relative baseline
  const { chartData, yDomain, yTickDecimals } = useMemo(() => {
    const bucketMap = new Map();

    checkedList.forEach(dev => {
      const id = String(dev.id || dev.deviceId);
      const pts = [...(telemetryByDevice[id] || [])].sort((a, b) => a.ms - b.ms);
      if (pts.length === 0) return;

      pts.forEach(pt => {
        const val = pt[metric];
        if (val === null || val === undefined || !Number.isFinite(val)) return;
        const bucketMs = Math.floor(pt.ms / 5000) * 5000;
        if (!bucketMap.has(bucketMs)) {
          bucketMap.set(bucketMs, {
            ts: bucketMs,
            timeLabel: pt.timeLabel,
            fullTime: pt.fullTime,
          });
        }
        bucketMap.get(bucketMs)[id] = val;
      });
    });

    let sorted = Array.from(bucketMap.values()).sort((a, b) => a.ts - b.ts);
    if (zoomWindow < 100 && sorted.length > 4) {
      const keepCount = Math.max(4, Math.round((sorted.length * zoomWindow) / 100));
      sorted = sorted.slice(sorted.length - keepCount);
    }

    // Apply Δ relative baseline (subtract each sensor's first value in the visible window)
    if (relativeBaseline && sorted.length > 0) {
      const baselines = {};
      checkedList.forEach(dev => {
        const id = String(dev.id || dev.deviceId);
        for (const row of sorted) {
          if (typeof row[id] === 'number') {
            baselines[id] = row[id];
            break;
          }
        }
      });
      sorted = sorted.map(row => {
        const nextRow = { ...row };
        Object.keys(baselines).forEach(id => {
          if (typeof row[id] === 'number') {
            nextRow[id] = Number((row[id] - baselines[id]).toFixed(5));
          }
        });
        return nextRow;
      });
    }

    // Compute exact Y-axis domain so small fluctuations aren't flattened by a 0 baseline
    let minV = Infinity;
    let maxV = -Infinity;
    const activeIds = checkedList.map(dev => String(dev.id || dev.deviceId));
    sorted.forEach(row => {
      activeIds.forEach(id => {
        const v = row[id];
        if (typeof v === 'number' && Number.isFinite(v)) {
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
      });
    });

    let domain = [0, 'auto'];
    let decimals = 2;
    if (Number.isFinite(minV) && Number.isFinite(maxV)) {
      const span = maxV - minV;
      if (autoScaleY) {
        if (span < 1e-6) {
          const pad = metric === 'temperature' ? 0.5 : 0.005;
          domain = [Number((minV - pad).toFixed(4)), Number((maxV + pad).toFixed(4))];
          decimals = metric === 'temperature' ? 1 : 3;
        } else {
          const pad = span * 0.15;
          domain = [Number((minV - pad).toFixed(5)), Number((maxV + pad).toFixed(5))];
          decimals = span < 0.05 ? 4 : span < 0.5 ? 3 : span < 10 ? 2 : 1;
        }
      } else {
        decimals = maxV - Math.min(0, minV) < 1 ? 3 : 2;
      }
    }

    return { chartData: sorted, yDomain: domain, yTickDecimals: decimals };
  }, [checkedList, telemetryByDevice, metric, zoomWindow, relativeBaseline, autoScaleY]);

  // Group devices by site for right-side Sensor checklist
  const groupedSensors = useMemo(() => {
    const groups = new Map();
    devices.forEach(dev => {
      const siteName =
        sites.find(s => String(s.id) === String(dev.siteId) || String(s.siteId) === String(dev.siteId))?.name ||
        'Assigned Sensors';
      if (!groups.has(siteName)) groups.set(siteName, []);
      groups.get(siteName).push(dev);
    });
    return Array.from(groups.entries());
  }, [devices, sites]);

  // Merge hardware devices + uploaded GIS map points/shapes into unified table rows
  const mergedTableRows = useMemo(() => {
    const deviceRows = devices.map(dev => {
      const id = String(dev.id || dev.deviceId);
      const siteName =
        sites.find(s => String(s.id) === String(dev.siteId) || String(s.siteId) === String(dev.siteId))?.name ||
        'Standalone';
      const statusStr = String(dev.status || 'ONLINE').toUpperCase();
      const isOnline = !['OFFLINE', 'DISABLED', 'INACTIVE', 'DISCONNECTED', 'RETIRED'].includes(statusStr);
      return {
        rowKey: `dev-${id}`,
        kind: 'Sensor',
        id,
        name: dev.name || id,
        type: dev.sensorType || dev.type || 'Inclinometer',
        site: siteName,
        lat: dev.latitude !== null && dev.latitude !== undefined ? Number(dev.latitude) : null,
        lng: dev.longitude !== null && dev.longitude !== undefined ? Number(dev.longitude) : null,
        xTilt: Number(dev.xTilt ?? dev.tilt?.roll ?? 0),
        yTilt: Number(dev.yTilt ?? dev.tilt?.pitch ?? 0),
        resultantTilt: Number(dev.resultantTilt ?? dev.tilt?.tilt ?? 0),
        totalDisplacement: Number(dev.totalDisplacement ?? dev.displacement?.totalDisplacement_mm ?? 0),
        temperature: dev.temperature !== null && dev.temperature !== undefined ? Number(dev.temperature) : null,
        battery: formatBatteryPercentage(dev.battery ?? dev.batteryVoltage),
        signal: formatCSQPercentage(dev.signal ?? dev.signalStrength),
        status: isOnline ? 'NORMAL' : statusStr,
        isOnline,
        rawDevice: dev,
      };
    });

    const sourceGisFeatures = Array.isArray(areaUploadedFeatures)
      ? areaUploadedFeatures
      : (uploadedLayers || [])
          .filter(l => l && l.visible !== false)
          .flatMap(l =>
            (l.featureCollection?.features || []).map(f => ({
              ...f,
              properties: {
                ...f.properties,
                layerName: l.documentName || l.fileName,
                layerFormat: l.format || 'GIS',
              },
            }))
          );

    const mapUploadRows = sourceGisFeatures.map((f, idx) => {
      let lat = null;
      let lng = null;
      if (f.geometry?.type === 'Point' && Array.isArray(f.geometry.coordinates)) {
        lng = Number(f.geometry.coordinates[0]);
        lat = Number(f.geometry.coordinates[1]);
      } else if (f.geometry?.type === 'LineString' && f.geometry.coordinates?.length) {
        lng = Number(f.geometry.coordinates[0][0]);
        lat = Number(f.geometry.coordinates[0][1]);
      } else if (f.geometry?.type === 'Polygon' && f.geometry.coordinates?.[0]?.length) {
        lng = Number(f.geometry.coordinates[0][0][0]);
        lat = Number(f.geometry.coordinates[0][0][1]);
      }
      const fmt = f.properties?.layerFormat || 'GIS';
      return {
        rowKey: `gis-${f.properties?.__fid || idx}-${idx}`,
        kind: fmt,
        id: f.properties?.__fid || `${fmt}-${idx + 1}`,
        name: f.properties?.name || `Map Feature ${idx + 1}`,
        type: f.geometry?.type || 'Feature',
        site: f.properties?.layerName || f.properties?.folder || fmt,
        lat: Number.isFinite(lat) ? lat : null,
        lng: Number.isFinite(lng) ? lng : null,
        xTilt: null,
        yTilt: null,
        resultantTilt: null,
        totalDisplacement: null,
        temperature: null,
        battery: '--',
        signal: '--',
        status: 'PLOTTED',
        isOnline: true,
        rawDevice: null,
      };
    });

    const combined = [...deviceRows, ...mapUploadRows];
    const q = tableSearch.trim().toLowerCase();
    const filtered = q
      ? combined.filter(r =>
          r.name.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          r.site.toLowerCase().includes(q) ||
          r.type.toLowerCase().includes(q) ||
          r.kind.toLowerCase().includes(q)
        )
      : combined;

    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [devices, sites, uploadedLayers, areaUploadedFeatures, tableSearch, sortKey, sortDir]);

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const toggleDeviceCheck = (id) => {
    setCheckedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExportCsv = () => {
    const headers = ['Source', 'ID', 'Name', 'Type', 'Location/Layer', 'Lat', 'Lng', 'Tilt X (°)', 'Tilt Y (°)', 'Resultant Tilt (°)', 'Displacement (mm)', 'Temp (°C)', 'Battery', 'Signal', 'Status'];
    const lines = [
      headers.join(','),
      ...mergedTableRows.map(r => [
        r.kind, r.id, r.name, r.type, r.site,
        r.lat !== null ? r.lat.toFixed(6) : '',
        r.lng !== null ? r.lng.toFixed(6) : '',
        r.xTilt !== null ? r.xTilt.toFixed(3) : '',
        r.yTilt !== null ? r.yTilt.toFixed(3) : '',
        r.resultantTilt !== null ? r.resultantTilt.toFixed(3) : '',
        r.totalDisplacement !== null ? r.totalDisplacement.toFixed(3) : '',
        r.temperature !== null ? r.temperature.toFixed(1) : '',
        r.battery, r.signal, r.status,
      ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `merged-map-sensor-data-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!open) return null;

  const metricMeta = METRICS.find(m => m.key === metric) || METRICS[0];
  const maxDrawerHeight = getMaxDrawerHeight();
  const isMaximized = drawerHeight >= maxDrawerHeight - 40;

  const formatYTick = (val) => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return val;
    return Number(val.toFixed(yTickDecimals)).toString();
  };

  const renderChartPane = (isFull = false) => (
    <div className={isFull ? 'flex-1 relative p-3 min-h-0 flex flex-col' : 'relative p-2.5 min-h-0 flex flex-col'}>
      <div className="flex-1 min-h-0 w-full">
        {loadingTelemetry && chartData.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-500">
            Loading multi-sensor 24h data...
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-400">
            Check sensors on the right to plot their 24h curves.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={isFull ? { top: 10, right: 44, left: 4, bottom: 0 } : { top: 8, right: 36, left: -4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="timeLabel" tick={{ fontSize: 10, fill: '#64748b' }} minTickGap={24} />
              <YAxis
                domain={yDomain}
                allowDataOverflow={false}
                tickFormatter={formatYTick}
                tick={{ fontSize: 10, fill: '#64748b' }}
                unit={` ${metricMeta.unit}`}
                width={isFull ? 68 : 64}
              />
              {relativeBaseline && (
                <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="4 4" strokeWidth={1} />
              )}
              <Tooltip
                contentStyle={{ fontSize: '11px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                labelFormatter={(_, p) => p?.[0]?.payload?.fullTime || ''}
                formatter={(value, name) => [
                  typeof value === 'number'
                    ? `${relativeBaseline && value > 0 ? '+' : ''}${value.toFixed(4)} ${metricMeta.unit}`
                    : value,
                  relativeBaseline ? `${name} (Δ)` : name,
                ]}
              />
              {checkedList.map((dev, idx) => {
                const id = String(dev.id || dev.deviceId);
                return (
                  <Line
                    key={id}
                    type="linear"
                    dataKey={id}
                    name={dev.name || id}
                    stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                    strokeWidth={isFull ? 2 : 1.75}
                    dot={chartData.length <= 45 ? { r: isFull ? 2.2 : 1.75, strokeWidth: 1 } : false}
                    activeDot={{ r: 4, strokeWidth: 1.5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
      {/* Chart Zoom Stack */}
      <div
        className={`absolute ${isFull ? 'right-4 bottom-4' : 'right-3 bottom-3'} flex flex-col bg-white border border-slate-200 rounded-xl shadow-md overflow-hidden`}
      >
        <button
          type="button"
          onClick={() => setZoomWindow(z => Math.max(20, z - 20))}
          title="Zoom in time window"
          className="p-1.5 hover:bg-slate-100 border-b border-slate-100 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-slate-700" />
        </button>
        <button
          type="button"
          onClick={() => setZoomWindow(z => Math.min(100, z + 20))}
          title="Zoom out time window"
          className="p-1.5 hover:bg-slate-100 border-b border-slate-100 cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5 text-slate-700" />
        </button>
        <button
          type="button"
          onClick={() => setZoomWindow(100)}
          title="Reset zoom"
          className="p-1.5 hover:bg-slate-100 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-slate-700" />
        </button>
      </div>
    </div>
  );

  return (
    <div
      style={{ height: `${drawerHeight}px` }}
      className={`absolute bottom-0 left-0 right-0 z-30 bg-white/98 backdrop-blur-md border-t border-slate-200 shadow-2xl flex flex-col pointer-events-auto ${
        isResizing ? 'transition-none' : 'transition-[height] duration-150'
      }`}
    >
      {/* Drag Handle to Move Section Up / Down */}
      <div
        onMouseDown={startDrawerResize}
        onTouchStart={startDrawerResize}
        role="separator"
        aria-orientation="horizontal"
        aria-label="Drag to move panel up or down"
        title="Drag up or down to resize panel"
        className="group h-2.5 w-full flex items-center justify-center cursor-ns-resize bg-slate-100/90 hover:bg-blue-50 border-b border-slate-200/80 shrink-0 select-none"
      >
        <span className="w-10 h-1 rounded-full bg-slate-300 group-hover:bg-blue-500 transition-colors" />
      </div>

      {/* Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 border-b border-slate-200 bg-slate-50/90 shrink-0">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-slate-500">Time</span>
          <select
            value={metric}
            onChange={e => setMetric(e.target.value)}
            className="h-7 px-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 font-bold text-xs cursor-pointer focus:outline-none"
          >
            {METRICS.map(m => (
              <option key={m.key} value={m.key}>
                {relativeBaseline ? `${m.label} (Δ)` : m.label}
              </option>
            ))}
          </select>

          {/* Scale Mode: Δ Relative vs Absolute & Auto Y */}
          <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setRelativeBaseline(true)}
              title="Subtract each sensor's initial reading (Δ) so small variations show clearly across sensors"
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer ${
                relativeBaseline ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Δ Change
            </button>
            <button
              type="button"
              onClick={() => setRelativeBaseline(false)}
              title="Plot raw sensor values"
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer ${
                !relativeBaseline ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Absolute
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAutoScaleY(a => !a)}
            title={autoScaleY ? 'Auto-zoom Y axis to data range (click to anchor at 0)' : 'Y axis anchored at 0 (click to auto-zoom)'}
            className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
              autoScaleY ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            Auto Y
          </button>

          {/* View Mode Switcher: Split / Full Graph / Table */}
          <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                viewMode === 'split' ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Graph &amp; Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('graph')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                viewMode === 'graph' ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LineChartIcon className="w-3.5 h-3.5" />
              Full graph
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                viewMode === 'table' ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Table ({mergedTableRows.length})
            </button>
          </div>

          {selectionLabel && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold">
              <span>{selectionLabel} &bull; {devices.length} sensor{devices.length === 1 ? '' : 's'}</span>
              {onClearAreaFilter && (
                <button
                  type="button"
                  onClick={onClearAreaFilter}
                  className="text-sky-600 hover:text-sky-900 underline ml-1 cursor-pointer"
                >
                  Clear area
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <div className="relative hidden sm:block">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={tableSearch}
              onChange={e => setTableSearch(e.target.value)}
              placeholder="Search sensors & maps..."
              className="h-7 pl-7 pr-2.5 rounded-lg border border-slate-200 bg-white text-[11px] w-44 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px] cursor-pointer"
            title="Export merged table to CSV"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>

          <div className="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => nudgeDrawerHeight(120)}
              className="p-1.5 hover:bg-slate-100 text-slate-600 border-r border-slate-200 cursor-pointer"
              title="Move section up (increase height)"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => nudgeDrawerHeight(-120)}
              className="p-1.5 hover:bg-slate-100 text-slate-600 cursor-pointer"
              title="Move section down (decrease height)"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setDrawerHeight(isMaximized ? DEFAULT_DRAWER_HEIGHT : maxDrawerHeight)}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
            title={isMaximized ? 'Restore default drawer height' : 'Maximize drawer height'}
          >
            {isMaximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            title="Close drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Split Content */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left: Graph &/or Unified Data Table */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {viewMode === 'split' ? (
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              {/* Graph Half */}
              {renderChartPane(false)}

              {/* Table Half */}
              <div className="overflow-auto min-h-0">
                <MergedDataTable
                  rows={mergedTableRows}
                  checkedIds={checkedIds}
                  onToggleCheck={toggleDeviceCheck}
                  onFocusRow={(r) => {
                    if (r.rawDevice) onFocusDevice?.(r.rawDevice);
                    else if (r.lat !== null && r.lng !== null) onFocusDevice?.({ latitude: r.lat, longitude: r.lng });
                  }}
                  onOpenDashboard={onOpenDeviceDashboard}
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                />
              </div>
            </div>
          ) : viewMode === 'graph' ? (
            renderChartPane(true)
          ) : (
            <div className="flex-1 overflow-auto min-h-0">
              <MergedDataTable
                rows={mergedTableRows}
                checkedIds={checkedIds}
                onToggleCheck={toggleDeviceCheck}
                onFocusRow={(r) => {
                  if (r.rawDevice) onFocusDevice?.(r.rawDevice);
                  else if (r.lat !== null && r.lng !== null) onFocusDevice?.({ latitude: r.lat, longitude: r.lng });
                }}
                onOpenDashboard={onOpenDeviceDashboard}
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={toggleSort}
              />
            </div>
          )}
        </div>

        {/* Right: Sensor Checklist Tree (Matching Screenshot 2) */}
        <aside className="w-60 sm:w-64 shrink-0 border-l border-slate-200 bg-slate-50/60 flex flex-col overflow-hidden">
          <div className="px-3 py-2 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700">
            <span>Sensor ({checkedIds.size}/{devices.length})</span>
            <div className="flex items-center gap-1.5 text-[10px]">
              <button
                type="button"
                onClick={() => setCheckedIds(new Set(devices.map(d => String(d.id || d.deviceId))))}
                className="text-blue-600 hover:underline cursor-pointer"
              >
                All
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => setCheckedIds(new Set())}
                className="text-slate-500 hover:underline cursor-pointer"
              >
                None
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5 text-xs">
            {groupedSensors.map(([groupName, groupDevs]) => {
              const isOpen = openGroups[groupName] ?? true;
              const allChecked = groupDevs.every(d => checkedIds.has(String(d.id || d.deviceId)));
              return (
                <div key={groupName}>
                  <div className="flex items-center gap-1.5 py-1 px-1 rounded hover:bg-slate-100">
                    <button
                      type="button"
                      onClick={() => setOpenGroups(p => ({ ...p, [groupName]: !isOpen }))}
                      className="text-slate-500 cursor-pointer"
                    >
                      {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </button>
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={(e) => {
                        setCheckedIds(prev => {
                          const next = new Set(prev);
                          groupDevs.forEach(d => {
                            const id = String(d.id || d.deviceId);
                            if (e.target.checked) next.add(id);
                            else next.delete(id);
                          });
                          return next;
                        });
                      }}
                      className="accent-rose-600 w-3.5 h-3.5 cursor-pointer"
                    />
                    <span className="font-bold text-slate-800 truncate flex-1">{groupName}</span>
                  </div>
                  {isOpen && (
                    <div className="ml-5 space-y-0.5 mt-0.5">
                      {groupDevs.map((dev, idx) => {
                        const id = String(dev.id || dev.deviceId);
                        const isChecked = checkedIds.has(id);
                        const color = LINE_COLORS[idx % LINE_COLORS.length];
                        return (
                          <label
                            key={id}
                            className="flex items-center gap-2 py-1 px-1.5 rounded hover:bg-white cursor-pointer text-[11px]"
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleDeviceCheck(id)}
                              className="accent-rose-600 w-3.5 h-3.5 cursor-pointer shrink-0"
                            />
                            <span
                              className="w-3 h-0.5 rounded-full shrink-0"
                              style={{ backgroundColor: isChecked ? color : '#cbd5e1' }}
                            />
                            <span className="truncate font-mono text-slate-700">{dev.name || id}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}

function MergedDataTable({
  rows,
  checkedIds,
  onToggleCheck,
  onFocusRow,
  onOpenDashboard,
  sortKey,
  sortDir,
  onSort,
}) {
  const thCls = 'px-2.5 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 cursor-pointer hover:text-slate-900 whitespace-nowrap select-none';
  const sortArrow = (k) => (sortKey === k ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '');

  return (
    <table className="w-full text-left border-collapse text-[11px]">
      <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 z-10">
        <tr>
          <th className="px-2.5 py-2 w-8">Plot</th>
          <th className={thCls} onClick={() => onSort('kind')}>Source{sortArrow('kind')}</th>
          <th className={thCls} onClick={() => onSort('name')}>Name / ID{sortArrow('name')}</th>
          <th className={thCls} onClick={() => onSort('type')}>Type{sortArrow('type')}</th>
          <th className={thCls} onClick={() => onSort('site')}>Site / Layer{sortArrow('site')}</th>
          <th className={thCls} onClick={() => onSort('totalDisplacement')}>Disp (mm){sortArrow('totalDisplacement')}</th>
          <th className={thCls} onClick={() => onSort('resultantTilt')}>Tilt (°){sortArrow('resultantTilt')}</th>
          <th className={thCls} onClick={() => onSort('xTilt')}>X / Y (°){sortArrow('xTilt')}</th>
          <th className={thCls}>Bat / Sig</th>
          <th className={thCls} onClick={() => onSort('status')}>Status{sortArrow('status')}</th>
          <th className="px-2.5 py-2 text-[10px] font-bold uppercase text-slate-500">Map</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map(r => (
          <tr key={r.rowKey} className="hover:bg-blue-50/40">
            <td className="px-2.5 py-1.5">
              {r.kind === 'Sensor' ? (
                <input
                  type="checkbox"
                  checked={checkedIds.has(r.id)}
                  onChange={() => onToggleCheck(r.id)}
                  className="accent-rose-600 w-3.5 h-3.5 cursor-pointer"
                />
              ) : (
                <span className="text-[9px] text-slate-400">—</span>
              )}
            </td>
            <td className="px-2.5 py-1.5">
              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                r.kind === 'Sensor' ? 'bg-blue-50 text-blue-700' : 'bg-violet-50 text-violet-700'
              }`}>
                {r.kind}
              </span>
            </td>
            <td className="px-2.5 py-1.5 font-semibold text-slate-800 whitespace-nowrap">
              {r.kind === 'Sensor' ? (
                <button
                  type="button"
                  onClick={() => onOpenDashboard?.(r.id)}
                  className="hover:text-blue-600 hover:underline cursor-pointer text-left"
                >
                  {r.name}
                </button>
              ) : (
                <span>{r.name}</span>
              )}
              <div className="text-[9px] font-mono text-slate-400">{r.id}</div>
            </td>
            <td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap">{r.type}</td>
            <td className="px-2.5 py-1.5 text-slate-600 max-w-[140px] truncate" title={r.site}>{r.site}</td>
            <td className="px-2.5 py-1.5 font-mono font-bold text-blue-800">
              {r.totalDisplacement !== null ? r.totalDisplacement.toFixed(2) : '--'}
            </td>
            <td className="px-2.5 py-1.5 font-mono font-bold text-purple-800">
              {r.resultantTilt !== null ? r.resultantTilt.toFixed(2) : '--'}
            </td>
            <td className="px-2.5 py-1.5 font-mono text-slate-600 whitespace-nowrap">
              {r.xTilt !== null ? `${r.xTilt.toFixed(2)} / ${r.yTilt?.toFixed(2) ?? '0.00'}` : '--'}
            </td>
            <td className="px-2.5 py-1.5 font-mono text-[10px] text-slate-600 whitespace-nowrap">
              {r.battery} / {r.signal}
            </td>
            <td className="px-2.5 py-1.5">
              <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                r.status === 'NORMAL'
                  ? 'bg-emerald-100 text-emerald-800'
                  : r.status === 'PLOTTED'
                  ? 'bg-sky-100 text-sky-800'
                  : 'bg-amber-100 text-amber-800'
              }`}>
                {r.status}
              </span>
            </td>
            <td className="px-2.5 py-1.5">
              <button
                type="button"
                onClick={() => onFocusRow(r)}
                disabled={r.lat === null || r.lng === null}
                title="Locate on map"
                className="p-1 rounded hover:bg-blue-100 text-blue-600 disabled:opacity-30 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
