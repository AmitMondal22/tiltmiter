import { useState } from 'react';
import { Clock, Cpu, Flag, Info, Satellite, SlidersHorizontal, X } from 'lucide-react';
import { computeDeviceDeformationVelocity, getInsarColor, getInsarStabilityClass } from '../utils/insarParser';
import { formatBatteryPercentage, formatCSQPercentage, parseTelemetry } from '../utils/telemetryHelper';

function formatMatrixTimestamp(ts) {
  if (!ts) return '--';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function InSarFormatCard({
  item, // Either { kind: 'insar', data: insarPoint } OR { kind: 'device', data: device, siteName, structureName, history }
  insarMetric = 'velocity',
  onClose,
  onOpenFullDeviceInspector,
}) {
  const [showCharacteristics, setShowCharacteristics] = useState(true);

  if (!item?.data) return null;

  const isInsar = item.kind === 'insar';
  const d = item.data;

  let title;
  let coordText;
  let columns;
  let badgeColor;
  let badgeText;
  let characteristics = [];

  if (isInsar) {
    title = d.id || 'PS_INSAR';
    coordText = `Lat: ${Number(d.lat).toFixed(5)}° / Lng: ${Number(d.lng).toFixed(5)}°`;
    const tsStr = formatMatrixTimestamp(d.timestamp);
    const activeVal = insarMetric === 'velocity' ? d.velocity : d.losDisp;
    badgeColor = getInsarColor(activeVal);
    badgeText = insarMetric === 'velocity'
      ? `${Number(d.velocity ?? 0).toFixed(2)} mm/yr`
      : `${Number(d.losDisp ?? 0).toFixed(2)} mm`;

    columns = [
      { label: 'Deform. Vel', value: `${Number(d.velocity ?? 0).toFixed(2)} mm/yr`, time: tsStr },
      { label: 'Daily Rate', value: `${Number(d.velocityDaily ?? 0).toFixed(4)} mm/d`, time: tsStr },
      { label: 'Disp (mm)', value: `${Number(d.losDisp ?? 0).toFixed(3)} mm`, time: tsStr },
      { label: '24h Δ', value: d.delta24h !== undefined ? `${Number(d.delta24h).toFixed(4)} mm` : '--', time: tsStr },
      { label: 'Tilt Res.', value: d.resultantTilt !== undefined ? `${Number(d.resultantTilt).toFixed(3)}°` : '--', time: tsStr },
      { label: 'Coherence', value: `${Number(d.coherence ?? 0.94).toFixed(2)} γ`, time: tsStr },
    ];
    characteristics = [
      ['Point / Node ID', d.id],
      ['Source Device', d.deviceId || '--'],
      ['Data Origin', d.source || 'Live Device Telemetry'],
      ['Velocity Method', d.track || 'Device Telemetry'],
      ['Site / Corridor', d.siteName || 'Mapped Area'],
      ['Acquisition / Last Seen', formatMatrixTimestamp(d.timestamp)],
      ['Deformation Velocity', `${Number(d.velocity ?? 0).toFixed(2)} mm/yr`],
      ['Daily Deformation Rate', `${Number(d.velocityDaily ?? 0).toFixed(4)} mm/day`],
      ['Cumulative Disp (LOS)', `${Number(d.losDisp ?? 0).toFixed(3)} mm`],
      ['24h Displacement Δ', d.delta24h !== undefined ? `${Number(d.delta24h).toFixed(4)} mm` : '--'],
      ['Tilt X / Y', d.xTilt !== undefined ? `${d.xTilt}° / ${d.yTilt}°` : '--'],
      ['Stability Class', getInsarStabilityClass(activeVal, insarMetric === 'velocity' ? 'mm/yr' : 'mm')],
      ['Coherence (γ)', String(Number(d.coherence ?? 0.94).toFixed(2))],
      ['Elevation / DEM', `${Number(d.elevation ?? 0).toFixed(2)} m`],
      ['Latitude', `${Number(d.lat).toFixed(6)}°`],
      ['Longitude', `${Number(d.lng).toFixed(6)}°`],
    ];
    if (d.rawProps && typeof d.rawProps === 'object') {
      Object.entries(d.rawProps).slice(0, 8).forEach(([k, v]) => {
        if (!['lat', 'latitude', 'lng', 'lon', 'longitude'].includes(k.toLowerCase())) {
          characteristics.push([k, String(v)]);
        }
      });
    }
  } else {
    const parsed = parseTelemetry(d.latestTelemetry || d.rawPayload || d) || {};
    const velStats = computeDeviceDeformationVelocity(d, item.history || []);
    const disp = velStats.currentDisp;
    const resTilt = velStats.resultantTilt;
    const xTilt = velStats.xTilt;
    const yTilt = velStats.yTilt;
    const temp = d.temperature ?? parsed.temperature ?? d.environment?.temperature;
    const bat = formatBatteryPercentage(d.batteryVoltage ?? d.battery);
    const sig = formatCSQPercentage(d.csq ?? d.signalStrength);
    const tsStr = formatMatrixTimestamp(velStats.timestamp);

    badgeColor = getInsarColor(insarMetric === 'velocity' ? velStats.velocityYearly : velStats.signedDisp);
    badgeText = `${velStats.velocityYearly.toFixed(2)} mm/yr`;

    title = d.name || d.id;
    coordText = d.latitude && d.longitude
      ? `Lat: ${Number(d.latitude).toFixed(5)}° / Lng: ${Number(d.longitude).toFixed(5)}°`
      : 'Coords: --';

    columns = [
      { label: 'Deform. Vel', value: `${velStats.velocityYearly.toFixed(2)} mm/yr`, time: tsStr },
      { label: 'Daily Rate', value: `${velStats.velocityDaily.toFixed(4)} mm/d`, time: tsStr },
      { label: 'Disp (mm)', value: `${disp.toFixed(3)} mm`, time: tsStr },
      { label: 'Tilt Res.', value: `${resTilt.toFixed(3)}°`, time: tsStr },
      { label: 'Roll X / Y', value: `${xTilt.toFixed(2)}° / ${yTilt.toFixed(2)}°`, time: tsStr },
      { label: 'Temp', value: temp !== undefined && temp !== null && !Number.isNaN(Number(temp)) ? `${Number(temp).toFixed(1)} °C` : '--', time: tsStr },
    ];

    const settings = d.monitoringSettings || {};
    characteristics = [
      ['Device ID', d.id],
      ['Device Name', d.name || d.id],
      ['Location / Site', item.siteName || d.siteId || 'Standalone'],
      ['Structure / Asset', item.structureName || d.structureType || '--'],
      ['Operational Status', d.status || 'ONLINE'],
      ['Deformation Velocity', `${velStats.velocityYearly.toFixed(2)} mm/yr`],
      ['Daily Deformation Rate', `${velStats.velocityDaily.toFixed(4)} mm/day`],
      ['24h Δ Displacement', `${velStats.delta24h.toFixed(4)} mm`],
      ['Velocity Source', velStats.method],
      ['Stability Class', getInsarStabilityClass(velStats.velocityYearly, 'mm/yr')],
      ['Calibration Status', d.hasReferenceZero || d.calibrate ? 'Zero-Calibrated' : 'Factory Baseline'],
      ['Gauge Length', `${d.gaugeLength_mm || 1000} mm`],
      ['Upload / Sleep Interval', `${d.sleep_count ?? settings.uploadIntervalMinutes ?? 15} min`],
      ['Wake Sampling', `${d.wake_count ?? settings.wakeCountSeconds ?? 30} s`],
      ['Maker / Model', `Inclinox • ${d.structureType || 'Biaxial Tiltmeter'}`],
      ['Firmware / Hardware', `${d.firmwareVersion || 'v2.4.1'} / ${d.hardwareVersion || 'HW-v3.0'}`],
      ['Communication', d.communicationType || '4G/LTE'],
      ['Installation Point', d.installationPoint || '--'],
      ['Elevation', d.elevation !== undefined && d.elevation !== null ? `${Number(d.elevation).toFixed(2)} m` : '--'],
      ['Battery / Signal', `${bat} / ${sig}`],
      ['Last Telemetry', tsStr],
    ];
  }

  return (
    <>
      {/* Center Floating Data Format Matrix Card (matching reference screenshot) */}
      <div className="fixed lg:absolute top-16 left-1/2 -translate-x-1/2 z-30 w-[94vw] max-w-[700px] bg-white/98 backdrop-blur-md border border-slate-200 rounded-2xl shadow-2xl p-3 sm:p-3.5 text-xs pointer-events-auto animate-fadeIn">
        {/* Top Row: ID + Coords + Close */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border"
              style={{ borderColor: badgeColor, backgroundColor: `${badgeColor}18` }}
            >
              {isInsar ? (
                <Satellite className="w-4 h-4" style={{ color: badgeColor }} />
              ) : (
                <Cpu className="w-4 h-4" style={{ color: badgeColor }} />
              )}
            </div>
            <span className="font-extrabold text-slate-900 text-sm truncate">{title}</span>
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white shrink-0"
              style={{ backgroundColor: badgeColor }}
            >
              {badgeText}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-slate-500">{coordText}</span>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
              title="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Action Pills Row: Characteristics & Information */}
        <div className="flex items-center justify-end gap-2 py-2">
          <button
            type="button"
            onClick={() => setShowCharacteristics(v => !v)}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border text-[11px] font-bold transition-colors cursor-pointer ${
              showCharacteristics
                ? 'bg-rose-50 border-rose-400 text-rose-700 shadow-2xs'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            Characteristics
          </button>

          {!isInsar && onOpenFullDeviceInspector && (
            <button
              type="button"
              onClick={() => onOpenFullDeviceInspector(d)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer"
            >
              <Info className="w-3 h-3 text-blue-600" />
              Information
            </button>
          )}
        </div>

        {/* Multi-Parameter Horizontal Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-slate-50/40">
          <table className="w-full text-center border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700">
                <th className="py-1.5 px-2.5 text-left text-[10px] text-slate-400 uppercase tracking-wider w-14">Field</th>
                {columns.map(col => (
                  <th key={col.label} className="py-1.5 px-2.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <span>{col.label}</span>
                      <Flag className="w-2.5 h-2.5 text-slate-400" />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-[11px]">
              <tr className="border-b border-slate-100 bg-white">
                <td className="py-2 px-2.5 text-left font-bold text-slate-500">Value</td>
                {columns.map(col => (
                  <td key={col.label} className="py-2 px-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {col.value}
                  </td>
                ))}
              </tr>
              <tr className="bg-slate-50/60 text-slate-500">
                <td className="py-1.5 px-2.5 text-left">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                </td>
                {columns.map(col => (
                  <td key={col.label} className="py-1.5 px-2.5 font-mono text-[10px] whitespace-nowrap">
                    {col.time}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Right-Side Characteristics Metadata Panel (matching screenshot) */}
      {showCharacteristics && (
        <aside className="fixed lg:absolute top-0 right-0 bottom-0 z-30 w-72 sm:w-80 bg-white/98 backdrop-blur-md border-l border-slate-200 shadow-2xl flex flex-col pointer-events-auto animate-fadeIn">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50/80 shrink-0">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Characteristics</h3>
              <p className="text-[10px] font-mono text-slate-500 truncate max-w-[200px]">{title}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowCharacteristics(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              title="Close characteristics"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-2 divide-y divide-slate-100 text-xs">
            {characteristics.map(([k, v]) => (
              <div key={k} className="py-2.5 flex items-start justify-between gap-3">
                <span className="text-slate-500 leading-snug">{k}</span>
                <span className="text-slate-900 font-semibold text-right break-words max-w-[55%]">
                  {v ?? '--'}
                </span>
              </div>
            ))}
          </div>
        </aside>
      )}
    </>
  );
}
