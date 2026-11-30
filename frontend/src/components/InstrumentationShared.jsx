import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Droplet, Triangle, MoveVertical, MoveHorizontal, Gauge, AlertTriangle,
  ArrowLeftRight, ArrowDownToLine, Activity, CircleDot, Waves, Grid3x3,
  Minimize2, GitCommit, CloudRain, Droplets, Thermometer, Wind, Sprout,
  Sun, Satellite, Target, Radar, Camera, Scan, Ruler, Battery, SunDim,
  Siren, Cpu, ArrowLeft, ArrowRight, Save
} from 'lucide-react';
import { INSTRUMENT_TYPES } from '../context/InstrumentationContext';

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

export function InstrumentIcon({ type, size = 'md' }) {
  const meta = INSTRUMENT_TYPES.find(t => t.id === type);
  const Icon = ICON_MAP[meta?.icon || (type === 'device' ? 'device' : 'gauge')] || Gauge;
  const color = meta?.color || '#475569';
  const boxCls = size === 'sm' ? 'w-6 h-6 rounded-md' : 'w-7 h-7 rounded-lg';
  const iconCls = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <span
      className={`${boxCls} inline-flex items-center justify-center border border-slate-200 bg-slate-50 shrink-0`}
      style={{ color }}
    >
      <Icon className={iconCls} />
    </span>
  );
}

export function InstrumentationHeader({ breadcrumb, title, subtitle, projectContext }) {
  return (
    <div className="space-y-1">
      {breadcrumb && (
        <div className="text-[11px] font-medium text-slate-400">
          {breadcrumb}
        </div>
      )}
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span>{subtitle}</span>
        {projectContext && (
          <span className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-slate-600 font-medium text-[11px]">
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
    <div className="space-y-2 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {savedMessage ? (
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
            {savedMessage}
          </span>
        ) : <span />}

        <div className="flex items-center gap-2">
          {prevPath && (
            <button
              type="button"
              onClick={() => navigate(prevPath)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
          )}
          {onSavePreview && (
            <button
              type="button"
              onClick={onSavePreview}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer shadow-2xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save preview</span>
            </button>
          )}
          {nextPath && (
            <button
              type="button"
              onClick={() => navigate(nextPath)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold cursor-pointer shadow-xs"
            >
              <span>{nextLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <p className="text-[10px] text-slate-400 leading-relaxed">
        Local UI prototype · Registry saved in browser when supported; threshold rules, channel mappings, calibration, and commissioning records are stored locally for preview. Backend implementation blueprint is documented in{' '}
        <code>docs/INSTRUMENTATION_BACKEND_GUIDE.md</code>.
      </p>
    </div>
  );
}
