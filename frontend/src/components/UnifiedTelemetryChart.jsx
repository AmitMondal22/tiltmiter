import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import { formatHHMM, formatFullDateTime } from '../utils/dateHelper';

const METRIC_OPTIONS = [
  { id: 'tilt', label: 'X / Y Tilt Change (°)', unit: '°' },
  { id: 'displacement', label: 'X / Y Displacement (mm)', unit: 'mm' },
  { id: 'acceleration', label: 'X / Y / Z Acceleration (g)', unit: 'g' },
  { id: 'temperature', label: 'Temperature (°C)', unit: '°C' },
];

const HEALTH_METRIC_OPTIONS = [
  { id: 'temperature', label: 'Enclosure Temperature (°C)', unit: '°C' },
  { id: 'battery', label: 'Battery Voltage (V)', unit: 'V' },
  { id: 'signal', label: 'Signal Strength (CSQ)', unit: '' },
];

const CHART_TYPES = [
  { id: 'line', label: 'Line' },
  { id: 'area', label: 'Area' },
  { id: 'bar', label: 'Bar' },
];

const parseNum = (v) => {
  if (v === null || v === undefined || v === '' || v === '--') return null;
  const n = typeof v === 'number' ? v : parseFloat(v);
  return !isNaN(n) ? Number(n.toFixed(3)) : null;
};

const CHART_SERIES_PALETTE = ['#2563eb', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4', '#84cc16', '#6366f1'];

const extractPackets = (pt) => {
  if (!pt || typeof pt !== 'object') return [];
  const raw = pt.rawPayload && typeof pt.rawPayload === 'object' ? pt.rawPayload : {};
  const list = [];
  const pushArr = (arr) => {
    if (Array.isArray(arr)) arr.forEach(item => { if (item && typeof item === 'object') list.push(item); });
  };
  pushArr(pt.sensors);
  pushArr(pt.sensorPackets);
  pushArr(raw.sensors);
  pushArr(raw.sensorPackets);

  const pushChannels = (chSrc) => {
    if (Array.isArray(chSrc)) {
      chSrc.forEach(item => { if (item && typeof item === 'object') list.push(item); });
    } else if (chSrc && typeof chSrc === 'object') {
      Object.entries(chSrc).forEach(([key, val]) => {
        if (val && typeof val === 'object') list.push({ channelCode: key, ...val });
      });
    }
  };
  pushChannels(pt.channels);
  pushChannels(raw.channels);
  return list;
};

const matchPacketValue = (packets, ch) => {
  const idUpper = String(ch.id || '').toUpperCase();
  const chUpper = String(ch.channelCode || '').toUpperCase();
  const matched = packets.find((p) => {
    const pId = String(p.instrumentId || p.sensorId || p.id || '').toUpperCase();
    const pCh = String(p.channelCode || p.channel || '').toUpperCase();
    return (idUpper && pId === idUpper) || (chUpper && chUpper !== 'LINKED' && pCh === chUpper);
  });
  if (!matched) return null;
  return parseNum(
    matched.value ??
    matched.reading ??
    matched.displacement?.totalDisplacement_mm ??
    matched.tilt?.tilt ??
    matched.rawValue ??
    matched.raw
  );
};

export default function UnifiedTelemetryChart({
  telemetryHistory = [],
  loading = false,
  deviceCategory = 'Standalone device',
  chartMode = 'auto', // 'auto' | 'sensors' | 'health'
  sensorChannels = [],
  title = '',
}) {
  const isSensorsMode = chartMode === 'sensors';
  const isHealthFocused = chartMode === 'health' || (chartMode === 'auto' && (deviceCategory === 'Datalogger' || deviceCategory === 'Gateway'));

  const resolvedSensorChannels = useMemo(() => {
    if (!isSensorsMode) return [];
    const byId = new Map();
    sensorChannels.forEach((ch) => {
      if (ch?.id) byId.set(String(ch.id).toUpperCase(), ch);
    });
    if (Array.isArray(telemetryHistory)) {
      telemetryHistory.forEach((pt) => {
        extractPackets(pt).forEach((p) => {
          const pId = String(p.instrumentId || p.sensorId || p.id || p.channelCode || p.channel || '').trim();
          if (!pId) return;
          const key = pId.toUpperCase();
          if (!byId.has(key)) {
            const pCh = p.channelCode || p.channel || '';
            const pType = p.instrumentType || p.type || '';
            byId.set(key, {
              id: pId,
              channelCode: pCh,
              instrumentType: pType,
              unit: p.unit || p.engineeringUnit || '',
              label: `${pCh ? `${pCh} · ` : ''}${pId}${pType ? ` (${pType})` : ''}`,
            });
          }
        });
      });
    }
    return Array.from(byId.values());
  }, [isSensorsMode, sensorChannels, telemetryHistory]);

  const availableMetrics = useMemo(() => {
    if (isSensorsMode) {
      if (resolvedSensorChannels.length === 0) {
        return [{ id: 'sensors_all', label: 'Connected Sensor Data', unit: '' }];
      }
      return [
        { id: 'sensors_all', label: `All Connected Sensors (${resolvedSensorChannels.length})`, unit: '' },
        ...resolvedSensorChannels.map(ch => ({
          id: `sensor:${ch.id}`,
          label: ch.label || ch.id,
          unit: ch.unit || '',
        })),
      ];
    }
    return isHealthFocused ? HEALTH_METRIC_OPTIONS : METRIC_OPTIONS;
  }, [isSensorsMode, isHealthFocused, resolvedSensorChannels]);

  const [metric, setMetric] = useState(isSensorsMode ? 'sensors_all' : isHealthFocused ? 'temperature' : 'tilt');
  const [chartType, setChartType] = useState('line');
  const [thickness, setThickness] = useState(2);
  const [showDots, setShowDots] = useState(true);
  const [colorPrimary, setColorPrimary] = useState('#2563eb');
  const [colorSecondary, setColorSecondary] = useState('#10b981');
  const [colorTertiary, setColorTertiary] = useState('#8b5cf6');

  useEffect(() => {
    if (!availableMetrics.some(m => m.id === metric)) {
      setMetric(availableMetrics[0].id);
    }
  }, [availableMetrics, metric]);

  const activeMetric = availableMetrics.find(m => m.id === metric) || availableMetrics[0];

  const chartData = useMemo(() => {
    if (isSensorsMode) {
      const targetChannels = metric === 'sensors_all'
        ? resolvedSensorChannels
        : resolvedSensorChannels.filter(ch => `sensor:${ch.id}` === metric);

      if (targetChannels.length === 0) return [];

      const rows = (Array.isArray(telemetryHistory) ? telemetryHistory : [])
        .map((pt) => {
          const ts = pt.timestamp || pt.time || pt.createdAt;
          const timeLabel = ts ? formatHHMM(ts) : '--';
          const fullTime = ts ? formatFullDateTime(ts) : '--';
          const packets = extractPackets(pt);
          if (packets.length === 0) return null;

          const row = { timeLabel, fullTime };
          let hasAny = false;
          targetChannels.forEach((ch, idx) => {
            const val = matchPacketValue(packets, ch);
            if (val !== null) {
              row[`s${idx + 1}`] = val;
              hasAny = true;
            }
          });
          return hasAny ? row : null;
        })
        .filter(Boolean);

      if (rows.length > 0) return rows;

      // Fallback: if sensors already reported a latest lastValue via Instrument table
      const latestValues = targetChannels
        .map((ch, idx) => ({ idx, val: parseNum(ch.lastValue), ts: ch.lastReadingAt }))
        .filter(item => item.val !== null);

      if (latestValues.length > 0) {
        const refTs = latestValues.find(v => v.ts)?.ts || new Date().toISOString();
        const row = {
          timeLabel: formatHHMM(refTs),
          fullTime: formatFullDateTime(refTs),
        };
        latestValues.forEach(item => {
          row[`s${item.idx + 1}`] = item.val;
        });
        return [row];
      }

      return [];
    }

    if (!Array.isArray(telemetryHistory) || telemetryHistory.length === 0) return [];
    return telemetryHistory
      .map((pt) => {
        const ts = pt.timestamp || pt.time || pt.createdAt;
        const timeLabel = ts ? formatHHMM(ts) : '--';
        const fullTime = ts ? formatFullDateTime(ts) : '--';

        if (metric === 'tilt') {
          const x = parseNum(pt.tilt?.roll ?? pt.roll ?? pt.presentX ?? pt.xTilt ?? pt.deltaX);
          const y = parseNum(pt.tilt?.pitch ?? pt.pitch ?? pt.presentY ?? pt.yTilt ?? pt.deltaY);
          if (x === null && y === null) return null;
          return { timeLabel, fullTime, s1: x, s2: y };
        }

        if (metric === 'displacement') {
          const rawDisp = pt.displacement || pt.rawPayload?.displacement || {};
          const x = parseNum(rawDisp.xDisplacement_mm ?? pt.xDisplacement_mm ?? pt.xDisp ?? pt.xDisplacement);
          const y = parseNum(rawDisp.yDisplacement_mm ?? pt.yDisplacement_mm ?? pt.yDisp ?? pt.yDisplacement);
          if (x === null && y === null) return null;
          return { timeLabel, fullTime, s1: x, s2: y };
        }

        if (metric === 'acceleration') {
          const x = parseNum(pt.axG ?? pt.ax ?? pt.acceleration?.ax ?? pt.acceleration?.x);
          const y = parseNum(pt.ayG ?? pt.ay ?? pt.acceleration?.ay ?? pt.acceleration?.y);
          const z = parseNum(pt.azG ?? pt.az ?? pt.acceleration?.az ?? pt.acceleration?.z);
          if (x === null && y === null && z === null) return null;
          return { timeLabel, fullTime, s1: x, s2: y, s3: z };
        }

        if (metric === 'battery') {
          const batt = parseNum(pt.batteryVoltage ?? pt.power?.batteryVoltage ?? pt.battery);
          if (batt === null) return null;
          return { timeLabel, fullTime, s1: batt };
        }

        if (metric === 'signal') {
          const sig = parseNum(pt.network?.csq ?? pt.csq ?? pt.signalStrength ?? pt.signal);
          if (sig === null) return null;
          return { timeLabel, fullTime, s1: sig };
        }

        const temp = parseNum(pt.environment?.temperature_c ?? pt.environment?.temperature ?? pt.temperature ?? pt.temp);
        if (temp === null) return null;
        return { timeLabel, fullTime, s1: temp };
      })
      .filter(Boolean);
  }, [telemetryHistory, metric, isSensorsMode, resolvedSensorChannels]);

  const seriesConfig = useMemo(() => {
    if (isSensorsMode) {
      const targetChannels = metric === 'sensors_all'
        ? resolvedSensorChannels
        : resolvedSensorChannels.filter(ch => `sensor:${ch.id}` === metric);

      return targetChannels.map((ch, idx) => {
        const color = idx === 0
          ? colorPrimary
          : idx === 1
          ? colorSecondary
          : idx === 2
          ? colorTertiary
          : CHART_SERIES_PALETTE[idx % CHART_SERIES_PALETTE.length];
        return {
          key: `s${idx + 1}`,
          name: `${ch.id}${ch.unit ? ` (${ch.unit})` : ''}`,
          color,
        };
      });
    }

    if (metric === 'tilt') {
      return [
        { key: 's1', name: 'Tilt X (°)', color: colorPrimary },
        { key: 's2', name: 'Tilt Y (°)', color: colorSecondary },
      ];
    }
    if (metric === 'displacement') {
      return [
        { key: 's1', name: 'X Disp (mm)', color: colorPrimary },
        { key: 's2', name: 'Y Disp (mm)', color: colorSecondary },
      ];
    }
    if (metric === 'acceleration') {
      return [
        { key: 's1', name: 'Acc X (g)', color: colorPrimary },
        { key: 's2', name: 'Acc Y (g)', color: colorSecondary },
        { key: 's3', name: 'Acc Z (g)', color: colorTertiary },
      ];
    }
    if (metric === 'battery') {
      return [{ key: 's1', name: 'Battery (V)', color: colorPrimary }];
    }
    if (metric === 'signal') {
      return [{ key: 's1', name: 'Signal (CSQ)', color: colorSecondary }];
    }
    return [{ key: 's1', name: 'Temperature (°C)', color: colorPrimary }];
  }, [isSensorsMode, resolvedSensorChannels, metric, colorPrimary, colorSecondary, colorTertiary]);

  const renderChart = () => {
    const commonAxis = (
      <>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="timeLabel" tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} minTickGap={22} />
        <YAxis
          tick={{ fontSize: 10, fill: '#64748b' }}
          tickLine={false}
          domain={[
            (dataMin) => {
              if (!Number.isFinite(dataMin)) return 0;
              return Number((dataMin - Math.max(Math.abs(dataMin) * 0.1, 1)).toFixed(1));
            },
            (dataMax) => {
              if (!Number.isFinite(dataMax)) return 4;
              return Number((dataMax + Math.max(Math.abs(dataMax) * 0.1, 1)).toFixed(1));
            },
          ]}
          tickFormatter={(v) => `${Number.isInteger(v) ? v : Number(v).toFixed(1)}${activeMetric.unit}`}
        />
        <Tooltip
          contentStyle={{
            fontSize: '11px',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '8px 10px',
          }}
          labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ''}
          formatter={(val, name) => [`${Number(val).toFixed(2)} ${activeMetric.unit}`, name]}
        />
      </>
    );

    if (chartType === 'area') {
      return (
        <AreaChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 4 }}>
          {commonAxis}
          {seriesConfig.map((s) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
              fill={s.color}
              fillOpacity={0.18}
              strokeWidth={thickness}
              connectNulls
              dot={showDots ? { r: 3.5, fill: s.color, stroke: '#ffffff', strokeWidth: 1.5 } : false}
              activeDot={{ r: 5.5, fill: s.color, stroke: '#ffffff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      );
    }

    if (chartType === 'bar') {
      return (
        <BarChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 4 }}>
          {commonAxis}
          {seriesConfig.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.name}
              fill={s.color}
              barSize={Math.max(4, thickness * 4)}
              radius={[3, 3, 0, 0]}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      );
    }

    return (
      <LineChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 4 }}>
        {commonAxis}
        {seriesConfig.map((s) => (
          <Line
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.name}
            stroke={s.color}
            strokeWidth={thickness}
            connectNulls
            dot={showDots ? { r: 3.5, fill: s.color, stroke: '#ffffff', strokeWidth: 1.5 } : false}
            activeDot={{ r: 5.5, fill: s.color, stroke: '#ffffff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-3">
      {/* Toolbar: Metric Selector, Chart Type (Line / Area / Bar), Color & Thickness */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
        {/* Metric Selector */}
        <div className="flex items-center gap-2 flex-wrap">
          {title && (
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 pr-1">
              {title}
            </span>
          )}
          <select
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
          >
            {availableMetrics.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          {/* Chart Type Switcher: Line / Area / Bar */}
          <div className="flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5">
            {CHART_TYPES.map((ct) => (
              <button
                key={ct.id}
                type="button"
                onClick={() => setChartType(ct.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                  chartType === ct.id
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ct.label}
              </button>
            ))}
          </div>
        </div>

        {/* Color & Thickness Controls */}
        <div className="flex items-center gap-3 flex-wrap text-[11px] font-bold text-slate-700">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">Color:</span>
            <input
              type="color"
              value={colorPrimary}
              onChange={(e) => setColorPrimary(e.target.value)}
              className="w-6 h-6 rounded border border-slate-200 cursor-pointer p-0 bg-transparent"
              title="Primary Series Color"
            />
            {seriesConfig.length >= 2 && (
              <input
                type="color"
                value={colorSecondary}
                onChange={(e) => setColorSecondary(e.target.value)}
                className="w-6 h-6 rounded border border-slate-200 cursor-pointer p-0 bg-transparent"
                title="Secondary Series Color"
              />
            )}
            {seriesConfig.length >= 3 && (
              <input
                type="color"
                value={colorTertiary}
                onChange={(e) => setColorTertiary(e.target.value)}
                className="w-6 h-6 rounded border border-slate-200 cursor-pointer p-0 bg-transparent"
                title="Tertiary Series Color"
              />
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">Thickness:</span>
            <input
              type="range"
              min="1"
              max="6"
              step="0.5"
              value={thickness}
              onChange={(e) => setThickness(parseFloat(e.target.value))}
              className="w-20 accent-blue-600 cursor-pointer"
              title={`Thickness: ${thickness}px`}
            />
            <span className="text-slate-800 w-7">{thickness}px</span>
          </div>

          {chartType !== 'bar' && (
            <button
              type="button"
              onClick={() => setShowDots((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                showDots
                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
              title="Toggle data point dots"
            >
              Dots: {showDots ? 'ON' : 'OFF'}
            </button>
          )}
        </div>
      </div>

      {/* Series Legend */}
      <div className="flex items-center gap-3 text-[11px]">
        {seriesConfig.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5 font-bold text-slate-700">
            <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: s.color }} />
            <span>{s.name}</span>
          </span>
        ))}
      </div>

      {/* Single Unified Chart */}
      <div className="w-full h-64 rounded-xl border border-slate-100 bg-slate-50/50 p-2">
        {loading ? (
          <div className="w-full h-full flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
            <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <span>Loading 24h telemetry...</span>
          </div>
        ) : chartData.length === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-xs text-slate-400 text-center px-4">
            <TrendingUp className="w-6 h-6 text-slate-300 mb-1" />
            <span>
              {isSensorsMode
                ? resolvedSensorChannels.length > 0
                  ? `No sensor telemetry packets recorded yet for ${resolvedSensorChannels.map(c => c.id).join(', ')}`
                  : 'No connected instruments mapped to plot sensor data'
                : `No 24h ${activeMetric.label} data available`}
            </span>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {renderChart()}
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

