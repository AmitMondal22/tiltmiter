import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  Crosshair,
  SlidersHorizontal,
  TrendingUp,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart as RechartsLineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getDeviceTelemetry } from '../api/apiClient';
import { normalizeLegacyInstrumentId } from '../utils/twinSensorHelper';
import { InstrumentIcon } from './InstrumentationShared';

function formatHHMM(ts) {
  if (!ts) return '--';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '--';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatFullDateTime(ts) {
  if (!ts) return '--';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '--';
  return d.toLocaleString([], {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function parseNum(v) {
  if (v === null || v === undefined || v === '' || v === '--') return null;
  const n = typeof v === 'number' ? v : parseFloat(v);
  return !Number.isNaN(n) && Number.isFinite(n) ? Number(n.toFixed(2)) : null;
}

export default function DigitalTwinSensorPopup({
  popupRef,
  tailRef,
  pinnedDevice,
  liveRecord,
  alertRules = [],
  canEdit = true,
  deviceScale = 1,
  onScaleChange,
  onNudge,
  onZoomIn,
  onRelocate,
  onClose,
}) {
  const [chartState, setChartState] = useState({
    targetKey: '',
    tiltPts: [],
    instPts: [],
    unit: '',
  });
  const [showPinControls, setShowPinControls] = useState(false);

  const isInstrument = Boolean(liveRecord?.isInstrument || pinnedDevice?.isInstrument);
  const displayId = isInstrument
    ? normalizeLegacyInstrumentId(liveRecord?.id || pinnedDevice?.deviceId)
    : (pinnedDevice?.deviceId || liveRecord?.id || '');
  const fetchTargetId = useMemo(() => {
    if (isInstrument) {
      return String(
        liveRecord?.associatedDeviceId ||
          pinnedDevice?.associatedDeviceId ||
          pinnedDevice?.deviceId ||
          ''
      );
    }
    return String(pinnedDevice?.deviceId || liveRecord?.id || '');
  }, [isInstrument, liveRecord?.associatedDeviceId, liveRecord?.id, pinnedDevice?.associatedDeviceId, pinnedDevice?.deviceId]);

  const requestKey = fetchTargetId ? `${fetchTargetId}::${displayId}` : '';

  useEffect(() => {
    if (!fetchTargetId) return;

    let cancelled = false;
    const matchTargetUpper = String(displayId || '').toUpperCase();
    const rawIdUpper = String(pinnedDevice?.deviceId || '').toUpperCase();

    getDeviceTelemetry(fetchTargetId, null, null, '24h')
      .then((res) => {
        if (cancelled) return;
        const rows = res?.telemetry || res?.data || res?.history || (Array.isArray(res) ? res : []);
        const tiltPts = [];
        const instPts = [];
        let resolvedUnit = liveRecord?.lastUnit || liveRecord?.measurementUnit || '';

        rows.forEach((pt) => {
          const ts = pt.timestamp || pt.time || pt.createdAt;
          const timeLabel = ts ? formatHHMM(ts) : '--';
          const fullTime = ts ? formatFullDateTime(ts) : '--';

          const xVal = parseNum(pt.tilt?.roll ?? pt.roll ?? pt.presentX ?? pt.xTilt ?? pt.deltaX);
          const yVal = parseNum(pt.tilt?.pitch ?? pt.pitch ?? pt.presentY ?? pt.yTilt ?? pt.deltaY);
          if (xVal !== null || yVal !== null) {
            tiltPts.push({ timeLabel, fullTime, xTilt: xVal, yTilt: yVal });
          }

          if (isInstrument) {
            const nested = pt.rawPayload?.sensors || pt.sensors || null;
            if (Array.isArray(nested)) {
              const matched = nested.find((sp) => {
                const spId = String(sp?.instrumentId ?? sp?.sensorId ?? sp?.id ?? '').toUpperCase();
                return (
                  spId &&
                  (spId === matchTargetUpper ||
                    spId === rawIdUpper ||
                    normalizeLegacyInstrumentId(spId).toUpperCase() === matchTargetUpper)
                );
              });
              if (matched) {
                const val = parseNum(matched.value ?? matched.reading ?? matched.rawValue);
                if (val !== null) {
                  if (!resolvedUnit && matched.unit) resolvedUnit = matched.unit;
                  instPts.push({ timeLabel, fullTime, value: val });
                }
              }
            }
          }
        });

        setChartState({
          targetKey: requestKey,
          tiltPts,
          instPts,
          unit: resolvedUnit || '',
        });
      })
      .catch(() => {
        if (!cancelled) {
          setChartState({
            targetKey: requestKey,
            tiltPts: [],
            instPts: [],
            unit: '',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fetchTargetId, requestKey, displayId, pinnedDevice?.deviceId, isInstrument, liveRecord?.lastUnit, liveRecord?.measurementUnit]);

  const chartLoading = Boolean(requestKey) && chartState.targetKey !== requestKey;
  const tiltChartData = chartState.targetKey === requestKey ? chartState.tiltPts : [];
  const sensorChartData = chartState.targetKey === requestKey ? chartState.instPts : [];
  const sensorChartUnit = chartState.targetKey === requestKey ? chartState.unit : '';

  const useSensorSeries = isInstrument && sensorChartData.length > 0;
  const activeChartData = useSensorSeries ? sensorChartData : tiltChartData;

  const thresholdInfo = useMemo(() => {
    const devRules = (alertRules || []).filter(
      (r) =>
        Array.isArray(r.deviceIds) &&
        (r.deviceIds.includes(pinnedDevice?.deviceId) ||
          r.deviceIds.includes(displayId) ||
          (liveRecord?.associatedDeviceId && r.deviceIds.includes(liveRecord.associatedDeviceId)))
    );
    const primaryRule = devRules[0];
    const instThresh = liveRecord?.thresholds || null;

    if (primaryRule) {
      const unit = primaryRule.parameter === 'displacement' ? 'mm' : '°';
      return {
        label: primaryRule.ruleName || primaryRule.parameter || 'Rule',
        unit,
        crit: primaryRule.criticalThreshold ?? primaryRule.thresholdValue ?? (unit === 'mm' ? 10 : 2),
        warn: primaryRule.warningThreshold ?? (unit === 'mm' ? 5 : 1),
        info: primaryRule.infoThreshold ?? (unit === 'mm' ? 2 : 0.5),
      };
    }

    if (instThresh && (instThresh.crit != null || instThresh.critical != null || instThresh.criticalThreshold != null)) {
      const unit = instThresh.unit || liveRecord?.lastUnit || liveRecord?.measurementUnit || '';
      return {
        label: liveRecord?.type || 'Sensor Limits',
        unit,
        crit: instThresh.criticalThreshold ?? instThresh.crit ?? instThresh.critical ?? '--',
        warn: instThresh.warningThreshold ?? instThresh.warn ?? instThresh.warning ?? '--',
        info: instThresh.infoThreshold ?? instThresh.info ?? '--',
      };
    }

    return {
      label: 'Default Tilt',
      unit: '°',
      crit: 2,
      warn: 1,
      info: 0.5,
    };
  }, [alertRules, pinnedDevice?.deviceId, displayId, liveRecord]);

  const sensorReading = liveRecord?.lastValue ?? liveRecord?.latestTelemetry?.value ?? null;
  const sensorUnit = liveRecord?.lastUnit || liveRecord?.latestTelemetry?.unit || liveRecord?.measurementUnit || '';
  const hasInstrumentReading = isInstrument && sensorReading !== null && sensorReading !== undefined;

  const totalDispVal =
    liveRecord?.totalDisplacement ?? liveRecord?.totalDisp ?? liveRecord?.displacement?.totalDisplacement_mm ?? null;
  const resTiltVal =
    liveRecord?.resultantTilt ?? liveRecord?.tilt?.tilt ?? null;
  const tempVal =
    liveRecord?.temperature ?? liveRecord?.environment?.temperature ?? liveRecord?.latestTelemetry?.temperature ?? null;

  return (
    <div
      ref={popupRef}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{ right: '12px', bottom: '12px' }}
      className="twin-sidebar-panel absolute z-30 w-[214px] rounded-2xl bg-white/98 backdrop-blur-xl border border-slate-200/90 shadow-[0_16px_38px_-10px_rgba(15,23,42,0.24),0_0_0_1px_rgba(15,23,42,0.03)] p-2 text-[9.5px] space-y-1.5 select-none"
    >
      {/* Clean Single-Line Header */}
      <div className="flex items-center justify-between gap-1.5 pb-1 border-b border-slate-100">
        <div className="flex items-center gap-1.5 min-w-0">
          {isInstrument ? (
            <InstrumentIcon
              type={liveRecord?.type || pinnedDevice?.sensorType || 'Crackmeter'}
              size="xs"
            />
          ) : (
            <div className="w-4 h-4 rounded-md bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-800 shrink-0">
              <Cpu className="w-2.5 h-2.5" />
            </div>
          )}
          <span className="font-extrabold text-[10px] text-slate-950 leading-none truncate">
            {displayId}
          </span>
          <span className="text-[8px] font-semibold text-slate-400 truncate leading-none">
            {isInstrument
              ? `${liveRecord?.type || pinnedDevice?.sensorType || ''}`
              : 'Tiltmeter'}
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={onRelocate}
                className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition-colors"
                title="Move sensor on 3D GLB"
              >
                <Crosshair className="w-2.5 h-2.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowPinControls((v) => !v)}
                className={`p-0.5 rounded-md cursor-pointer transition-colors ${
                  showPinControls
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                }`}
                title="Adjust 3D scale & position"
              >
                <SlidersHorizontal className="w-2.5 h-2.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
            title="Close popup"
          >
            <X className="w-2.5 h-2.5" />
          </button>
        </div>
      </div>

      {/* Crisp 24h Graph */}
      <div>
        <div className="text-[8px] font-bold text-slate-600 mb-1 flex items-center justify-between gap-1 leading-none">
          <span className="truncate">
            {useSensorSeries
              ? `${liveRecord?.type || 'Sensor'} (24h)`
              : 'Tilt X / Y (24h)'}
          </span>
          {useSensorSeries ? (
            <span className="flex items-center gap-1 text-[7.5px] font-mono text-blue-600 font-bold shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600 inline-block" />
              {sensorChartUnit || 'Val'}
            </span>
          ) : (
            <div className="flex items-center gap-1.5 text-[7.5px] font-mono shrink-0">
              <span className="flex items-center gap-0.5 text-blue-600 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-600 inline-block" />X
              </span>
              <span className="flex items-center gap-0.5 text-emerald-600 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 inline-block" />Y
              </span>
            </div>
          )}
        </div>

        <div className="w-full h-[96px] rounded-xl border border-slate-200/75 bg-gradient-to-b from-slate-50/90 to-white px-1 py-1">
          {chartLoading ? (
            <div className="w-full h-full flex items-center justify-center gap-1 text-[8.5px] font-semibold text-slate-500">
              <div className="w-2.5 h-2.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <span>Loading...</span>
            </div>
          ) : activeChartData.length === 0 ? (
            <div className="w-full h-full flex flex-col items-center justify-center text-center text-[8.5px] text-slate-400">
              <TrendingUp className="w-3.5 h-3.5 text-slate-300 mb-0.5" />
              <span>No 24h data</span>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <RechartsLineChart data={activeChartData} margin={{ top: 4, right: 6, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={true} horizontal={true} />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fontSize: 7.5, fill: '#64748b', fontWeight: 500 }}
                  axisLine={{ stroke: '#cbd5e1', strokeWidth: 1 }}
                  tickLine={false}
                  minTickGap={24}
                  tickCount={4}
                />
                <YAxis
                  width={26}
                  tick={{ fontSize: 7.5, fill: '#64748b', fontWeight: 500 }}
                  axisLine={{ stroke: '#cbd5e1', strokeWidth: 1 }}
                  tickLine={false}
                  tickCount={4}
                  padding={{ top: 8, bottom: 8 }}
                  domain={['auto', 'auto']}
                  tickFormatter={(v) => `${v}${useSensorSeries ? '' : '°'}`}
                />
                <Tooltip
                  contentStyle={{
                    fontSize: '8.5px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                    padding: '4px 6px',
                  }}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ''}
                  formatter={(val, name) => [
                    `${Number(val).toFixed(2)}${useSensorSeries ? ` ${sensorChartUnit}` : '°'}`,
                    name === 'value' ? (liveRecord?.type || 'Value') : name === 'xTilt' ? 'Tilt X' : 'Tilt Y',
                  ]}
                />
                {useSensorSeries ? (
                  <Line
                    type="monotone"
                    dataKey="value"
                    name="value"
                    stroke="#2563eb"
                    strokeWidth={1.8}
                    dot={activeChartData.length <= 2 ? { r: 2 } : false}
                    isAnimationActive={false}
                  />
                ) : (
                  <>
                    <Line
                      type="monotone"
                      dataKey="xTilt"
                      name="xTilt"
                      stroke="#2563eb"
                      strokeWidth={1.8}
                      dot={activeChartData.length <= 2 ? { r: 2 } : false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="yTilt"
                      name="yTilt"
                      stroke="#10b981"
                      strokeWidth={1.8}
                      dot={activeChartData.length <= 2 ? { r: 2 } : false}
                      isAnimationActive={false}
                    />
                  </>
                )}
              </RechartsLineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Dual KPI Cards (Compact Single-Line) */}
      <div className="grid grid-cols-2 gap-1.5">
        <div className="px-2 py-1 rounded-lg bg-blue-50/75 border border-blue-200/60 flex items-center justify-between gap-1 min-w-0">
          <span className="text-[7.5px] text-blue-600 font-extrabold uppercase tracking-wider shrink-0">
            {hasInstrumentReading ? 'Read' : 'Disp'}
          </span>
          <span className="text-[9.5px] font-bold text-blue-950 font-mono tabular-nums truncate">
            {hasInstrumentReading
              ? `${Number(sensorReading).toFixed(2)}${sensorUnit ? ` ${sensorUnit}` : ''}`
              : totalDispVal !== null && totalDispVal !== undefined
              ? `${Number(totalDispVal).toFixed(2)} mm`
              : '--'}
          </span>
        </div>
        <div className="px-2 py-1 rounded-lg bg-violet-50/75 border border-violet-200/60 flex items-center justify-between gap-1 min-w-0">
          <span className="text-[7.5px] text-violet-600 font-extrabold uppercase tracking-wider shrink-0">
            {hasInstrumentReading ? 'Temp' : 'Tilt'}
          </span>
          <span className="text-[9.5px] font-bold text-violet-950 font-mono tabular-nums truncate">
            {hasInstrumentReading
              ? tempVal !== null && tempVal !== undefined
                ? `${Number(tempVal).toFixed(1)} °C`
                : '--'
              : resTiltVal !== null && resTiltVal !== undefined
              ? `${Number(resTiltVal).toFixed(1)}°`
              : '--'}
          </span>
        </div>
      </div>

      {/* Alert Thresholds (Micro Strip) */}
      <div className="px-1.5 py-1 rounded-lg bg-slate-50/90 border border-slate-200/70 flex items-center justify-between gap-1">
        <span className="flex items-center gap-0.5 text-[7.5px] font-bold text-slate-600 shrink-0" title={thresholdInfo.label}>
          <AlertTriangle className="w-2.5 h-2.5 text-rose-500" />
          <span>Alert</span>
        </span>
        <div className="flex items-center gap-1 font-mono text-[7.5px] min-w-0">
          <span className="px-1.5 py-0.2 rounded-md bg-rose-50 border border-rose-200/80 text-rose-700 font-bold truncate">
            C:{thresholdInfo.crit}{thresholdInfo.unit}
          </span>
          <span className="px-1.5 py-0.2 rounded-md bg-amber-50 border border-amber-200/80 text-amber-700 font-bold truncate">
            W:{thresholdInfo.warn}{thresholdInfo.unit}
          </span>
          <span className="px-1.5 py-0.2 rounded-md bg-sky-50 border border-sky-200/80 text-sky-700 font-bold truncate">
            I:{thresholdInfo.info}{thresholdInfo.unit}
          </span>
        </div>
      </div>

      {/* Optional Collapsible 3D Pin Controls */}
      {canEdit && showPinControls && (
        <div className="space-y-1.5 pt-1.5 border-t border-slate-100">
          <div className="flex items-center gap-1.5 bg-slate-50/80 border border-slate-200/70 rounded-lg px-2 py-1">
            <span className="text-[9.5px] font-semibold text-slate-500 shrink-0">Scale</span>
            <input
              type="range"
              min="0.01"
              max="3.0"
              step="0.01"
              value={Math.min(3, deviceScale)}
              onChange={(e) => onScaleChange?.(pinnedDevice.deviceId, e.target.value, false)}
              className="flex-1 accent-blue-600 cursor-pointer h-1"
            />
            <span className="font-mono text-[9.5px] font-semibold text-slate-700 tabular-nums w-8 text-right">
              {deviceScale.toFixed(2)}&times;
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 text-[9.5px]">
            {['x', 'y', 'z'].map((axis) => (
              <div
                key={axis}
                className="flex items-center justify-between bg-slate-50/80 border border-slate-200/70 rounded-md px-1 py-0.5"
              >
                <button
                  type="button"
                  onClick={() => onNudge?.(pinnedDevice.deviceId, axis, -1)}
                  className="px-1 rounded hover:bg-white font-semibold text-slate-600 cursor-pointer"
                >
                  &minus;
                </button>
                <span className="font-mono font-semibold uppercase text-slate-500">{axis}</span>
                <button
                  type="button"
                  onClick={() => onNudge?.(pinnedDevice.deviceId, axis, 1)}
                  className="px-1 rounded hover:bg-white font-semibold text-slate-600 cursor-pointer"
                >
                  +
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onZoomIn}
              className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <ZoomIn className="w-3 h-3 text-blue-600" />
              Zoom
            </button>
            <button
              type="button"
              onClick={onRelocate}
              className="flex-1 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Crosshair className="w-3 h-3" />
              Relocate
            </button>
          </div>
        </div>
      )}

      {/* Map Callout Pointer Tail pointing down to the 3D sensor */}
      <svg
        ref={tailRef}
        width="16"
        height="9"
        viewBox="0 0 16 9"
        style={{ display: 'none', left: '50%' }}
        className="pointer-events-none absolute -bottom-[8.5px] -translate-x-1/2 overflow-visible drop-shadow-xs"
      >
        <polygon points="0,0 16,0 8,8" fill="rgba(255, 255, 255, 0.98)" />
        <polyline
          points="0.5,0 8,8 15.5,0"
          fill="none"
          stroke="rgba(203, 213, 225, 0.95)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
