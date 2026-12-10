import { useNavigate } from 'react-router-dom';
import {
  Droplet, Triangle, MoveVertical, MoveHorizontal, Gauge, AlertTriangle,
  ArrowLeftRight, ArrowDownToLine, Activity, CircleDot, Waves, Grid3x3,
  Minimize2, GitCommit, CloudRain, Droplets, Thermometer, Wind, Sprout,
  Sun, Satellite, Target, Radar, Camera, Scan, Ruler, Battery, SunDim,
  Siren, Cpu, ArrowLeft, ArrowRight, Save,
  AudioWaveform, Cable, Zap, Binary, Timer, Scale, SlidersHorizontal,
  Radio, Globe, Focus, CircuitBoard, ToggleRight, Minus
} from 'lucide-react';
import { getInstrumentTypeMeta } from '../utils/twinSensorHelper';

const ICON_MAP = {
  droplet: Droplet,
  triangle: Triangle,
  'move-vertical': MoveVertical,
  'move-horizontal': MoveHorizontal,
  gauge: Gauge,
  'alert-triangle': AlertTriangle,
  'arrow-left-right': ArrowLeftRight,
  'arrow-down-to-line': ArrowDownToLine,
  activity: Activity,
  'circle-dot': CircleDot,
  waves: Waves,
  grid: Grid3x3,
  'minimize-2': Minimize2,
  'git-commit': GitCommit,
  'cloud-rain': CloudRain,
  'waves-ladder': Waves,
  droplets: Droplets,
  thermometer: Thermometer,
  wind: Wind,
  sprout: Sprout,
  sun: Sun,
  satellite: Satellite,
  target: Target,
  radar: Radar,
  camera: Camera,
  scan: Scan,
  ruler: Ruler,
  battery: Battery,
  'sun-dim': SunDim,
  siren: Siren,
  device: Cpu,
};

const ICON_SIZE_CLASSES = {
  xs: { box: 'w-4 h-4 rounded-md', icon: 'w-2.5 h-2.5' },
  sm: { box: 'w-6 h-6 rounded-lg', icon: 'w-3.5 h-3.5' },
  md: { box: 'w-7 h-7 rounded-full', icon: 'w-4 h-4' },
};

function TintedIconBadge({ Icon, color, size = 'md', variant = 'light' }) {
  const dims = ICON_SIZE_CLASSES[size] || ICON_SIZE_CLASSES.md;
  const customStyle =
    variant === 'badge'
      ? { color, backgroundColor: `${color}30`, borderColor: `${color}66` }
      : { color, backgroundColor: `${color}12`, borderColor: `${color}2e` };

  return (
    <span
      className={`${dims.box} inline-flex items-center justify-center border shrink-0`}
      style={customStyle}
    >
      <Icon className={dims.icon} />
    </span>
  );
}

const INTERFACE_ICON_META = {
  '': { Icon: Minus, color: '#94a3b8' },
  'Vibrating wire': { Icon: AudioWaveform, color: '#0284c7' },
  'RS485 / Modbus': { Icon: Cable, color: '#2563eb' },
  '4-20 mA': { Icon: Zap, color: '#d97706' },
  'Digital': { Icon: Binary, color: '#7c3aed' },
  'Pulse counter': { Icon: Timer, color: '#0891b2' },
  'Analog': { Icon: Activity, color: '#ec4899' },
  'SDI-12': { Icon: ArrowLeftRight, color: '#059669' },
  'Thermistor': { Icon: Thermometer, color: '#dc2626' },
  'Wheatstone bridge': { Icon: Scale, color: '#ca8a04' },
  'Potentiometric': { Icon: SlidersHorizontal, color: '#9333ea' },
  'LoRaWAN': { Icon: Radio, color: '#ea580c' },
  'Ultrasonic': { Icon: Radar, color: '#0369a1' },
  'Ethernet / 4G': { Icon: Globe, color: '#4f46e5' },
  'Optical / RTS': { Icon: Focus, color: '#7e22ce' },
  'Satellite': { Icon: Satellite, color: '#4338ca' },
  'I2C': { Icon: CircuitBoard, color: '#16a34a' },
  'Relay / 4G': { Icon: ToggleRight, color: '#e11d48' },
};

/** Resolve icon component and accent color for a channel interface type. */
function getInterfaceMeta(interfaceType) {
  return INTERFACE_ICON_META[interfaceType || ''] || { Icon: Cpu, color: '#64748b' };
}

/** Tinted icon badge representing a datalogger channel interface option. */
export function InterfaceIcon({ type, size = 'sm', variant = 'light' }) {
  const { Icon, color } = getInterfaceMeta(type);
  return <TintedIconBadge Icon={Icon} color={color} size={size} variant={variant} />;
}

export function InstrumentIcon({ type, size = 'md', variant = 'light' }) {
  const meta = getInstrumentTypeMeta(type);
  const Icon = ICON_MAP[meta?.icon || (type === 'device' ? 'device' : 'gauge')] || Gauge;
  const color = meta?.color || '#475569';
  return <TintedIconBadge Icon={Icon} color={color} size={size} variant={variant} />;
}

export function InstrumentationHeader({ breadcrumb, title, subtitle, projectContext }) {
  return (
    <div className="space-y-1">
      {breadcrumb && (
        <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
          {breadcrumb}
        </div>
      )}
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">{title}</h1>
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>{subtitle}</span>
        {projectContext && (
          <span className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium text-[11px]">
            {projectContext}
          </span>
        )}
      </div>
    </div>
  );
}

export function InstrumentationFooterNav({
  prevPath,
  nextPath,
  nextLabel = 'Next page',
  onSavePreview,
  savedMessage,
}) {
  const navigate = useNavigate();

  return (
    <div className="pt-1 pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {savedMessage ? (
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 px-3 py-1 rounded-lg">
              {savedMessage}
            </span>
          ) : (
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              Instrumentation records, channel mappings, calibration profiles, installations, and commissioning checklists are persisted to PostgreSQL.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {prevPath && (
            <button
              type="button"
              onClick={() => navigate(prevPath)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
          )}
          {onSavePreview && (
            <button
              type="button"
              onClick={onSavePreview}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer shadow-2xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          )}
          {nextPath && (
            <button
              type="button"
              onClick={() => navigate(nextPath)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
            >
              <span>{nextLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
