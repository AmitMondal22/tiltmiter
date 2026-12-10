import { useNavigate } from 'react-router-dom';
import {
  Droplet, Triangle, MoveVertical, MoveHorizontal, Gauge, AlertTriangle,
  ArrowLeftRight, ArrowDownToLine, Activity, CircleDot, Waves, Grid3x3,
  Minimize2, GitCommit, CloudRain, Droplets, Thermometer, Wind, Sprout,
  Sun, Satellite, Target, Radar, Camera, Scan, Ruler, Battery, SunDim,
  Siren, Cpu, ArrowLeft, ArrowRight, Save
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

export function InstrumentIcon({ type, size = 'md', variant = 'light' }) {
  const meta = getInstrumentTypeMeta(type);
  const Icon = ICON_MAP[meta?.icon || (type === 'device' ? 'device' : 'gauge')] || Gauge;
  const color = meta?.color || '#475569';
  const boxCls =
    size === 'xs'
      ? 'w-4 h-4 rounded-md'
      : size === 'sm'
      ? 'w-6.5 h-6.5 rounded-lg'
      : 'w-7 h-7 rounded-full';
  const iconCls =
    size === 'xs'
      ? 'w-2.5 h-2.5'
      : size === 'sm'
      ? 'w-3.5 h-3.5'
      : 'w-4 h-4';
  const customStyle =
    variant === 'badge'
      ? { color, backgroundColor: `${color}30`, borderColor: `${color}66` }
      : { color, backgroundColor: `${color}12`, borderColor: `${color}2e` };

  return (
    <span
      className={`${boxCls} inline-flex items-center justify-center border shrink-0`}
      style={customStyle}
    >
      <Icon className={iconCls} />
    </span>
  );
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
