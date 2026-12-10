/**
 * Shared 2D hardware-style SVG device & sensor icon resolver for the Dashboard map,
 * sidebar layers, and inspector headers.
 */

export function resolveDevice2dMeta(device) {
  if (!device) {
    return { kind: 'tiltmeter', label: 'Tiltmeter', accent: '#059669' };
  }

  const isInstrument = Boolean(device.isInstrument || device.instrumentType || device.sensorType);
  const rawType = String(device.instrumentType || device.sensorType || device.type || '').toLowerCase();
  const model = String(device.deviceModel || '').toLowerCase();
  const category = String(device.category || '').toLowerCase();
  const name = String(device.name || device.deviceName || '').toLowerCase();
  const id = String(device.id || device.deviceId || '').toLowerCase();
  const combined = `${rawType} ${model} ${category} ${name} ${id}`;

  // Explicit instrument / sensor types first
  if (rawType.includes('crack') || rawType.includes('joint') || rawType.includes('extenso') || rawType.includes('tension')) {
    return { kind: 'crackmeter', label: device.instrumentType || 'Crackmeter', accent: '#f59e0b' };
  }
  if (rawType.includes('piezo') || rawType.includes('water') || rawType.includes('seepage')) {
    return { kind: 'piezometer', label: device.instrumentType || 'Piezometer', accent: '#0ea5e9' };
  }
  if (rawType.includes('inclinom')) {
    return { kind: 'inclinometer', label: device.instrumentType || 'Inclinometer', accent: '#eab308' };
  }
  if (rawType.includes('load') || rawType.includes('pressure') || rawType.includes('strain') || rawType.includes('convergence')) {
    return { kind: 'loadcell', label: device.instrumentType || 'Load Cell', accent: '#d97706' };
  }
  if (rawType.includes('prism') || rawType.includes('gnss') || rawType.includes('radar') || rawType.includes('lidar') || rawType.includes('insar')) {
    return { kind: 'prism', label: device.instrumentType || 'Survey Prism', accent: '#7c3aed' };
  }
  if (rawType.includes('vibrat') || rawType.includes('geophone') || rawType.includes('rockfall')) {
    return { kind: 'vibration', label: device.instrumentType || 'Vibration Sensor', accent: '#ef4444' };
  }
  if (rawType.includes('weather') || rawType.includes('rain') || rawType.includes('temp') || rawType.includes('anemometer') || rawType.includes('soil')) {
    return { kind: 'weather', label: device.instrumentType || 'Weather / Env Sensor', accent: '#0284c7' };
  }

  // Standalone Tiltmeters / InclinoX nodes
  if (rawType.includes('tilt') || model.includes('inclinox') || name.includes('tiltmeter') || name.includes('tiltmiter') || id.startsWith('tilt')) {
    return { kind: 'tiltmeter', label: 'Tiltmeter', accent: '#2563eb' };
  }

  // Multi-channel Dataloggers / Gateways (e.g. GNX-GEO8)
  if (!isInstrument && (category.includes('datalogger') || model.includes('gnx-geo') || model.includes('logger') || name.includes('logger') || name.includes('gateway') || id.startsWith('dl'))) {
    return { kind: 'datalogger', label: device.deviceModel ? `Datalogger (${device.deviceModel})` : 'Datalogger', accent: '#0284c7' };
  }

  // Fallback keyword checks on device name/model/id when category wasn't specific
  if (combined.includes('crack') || combined.includes('joint') || combined.includes('extenso')) {
    return { kind: 'crackmeter', label: 'Crackmeter', accent: '#f59e0b' };
  }
  if (combined.includes('piezo') || combined.includes('water') || combined.includes('seepage')) {
    return { kind: 'piezometer', label: 'Piezometer', accent: '#0ea5e9' };
  }
  if (combined.includes('inclinom') || combined.includes('ipi')) {
    return { kind: 'inclinometer', label: 'Inclinometer', accent: '#eab308' };
  }
  if (combined.includes('load') || combined.includes('pressure') || combined.includes('strain')) {
    return { kind: 'loadcell', label: 'Load Cell', accent: '#d97706' };
  }
  if (combined.includes('prism') || combined.includes('gnss') || combined.includes('radar')) {
    return { kind: 'prism', label: 'Survey Prism', accent: '#7c3aed' };
  }
  if (combined.includes('vibrat') || combined.includes('geophone') || combined.includes('rockfall')) {
    return { kind: 'vibration', label: 'Vibration Sensor', accent: '#ef4444' };
  }
  if (combined.includes('weather') || combined.includes('rain') || combined.includes('temp')) {
    return { kind: 'weather', label: 'Environmental Sensor', accent: '#0284c7' };
  }

  return { kind: 'tiltmeter', label: device.deviceModel || 'Tiltmeter', accent: '#2563eb' };
}

export function getDevice2dSvgInner(kind, statusColor = '#10b981') {
  switch (kind) {
    case 'datalogger':
      return `
        <!-- Top antenna & RF arcs -->
        <line x1="23" y1="9" x2="23" y2="3" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/>
        <path d="M19.5 4.2 A4.5 4.5 0 0 1 26.5 4.2" fill="none" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round"/>
        <!-- Mounting lugs -->
        <rect x="2.5" y="14" width="3" height="7" rx="1" fill="#334155"/>
        <rect x="26.5" y="14" width="3" height="7" rx="1" fill="#334155"/>
        <!-- Main rugged gateway chassis -->
        <rect x="5" y="8.5" width="22" height="19" rx="3.2" fill="#f8fafc" stroke="#0f172a" stroke-width="1.8"/>
        <!-- Dark display / channel header -->
        <rect x="7.5" y="11" width="17" height="6.5" rx="1.5" fill="#0f172a"/>
        <circle cx="10.2" cy="14.2" r="1.4" fill="${statusColor}"/>
        <line x1="13" y1="13.2" x2="22" y2="13.2" stroke="#38bdf8" stroke-width="1.3" stroke-linecap="round"/>
        <line x1="13" y1="15.5" x2="19.5" y2="15.5" stroke="#94a3b8" stroke-width="1.1" stroke-linecap="round"/>
        <!-- Multi-channel ports row -->
        <rect x="7.8" y="20" width="3.2" height="4.5" rx="0.8" fill="#0284c7"/>
        <rect x="12.2" y="20" width="3.2" height="4.5" rx="0.8" fill="#f59e0b"/>
        <rect x="16.6" y="20" width="3.2" height="4.5" rx="0.8" fill="#10b981"/>
        <rect x="21" y="20" width="3.2" height="4.5" rx="0.8" fill="#64748b"/>
      `;

    case 'crackmeter':
      return `
        <!-- Steel horizontal axle -->
        <line x1="8" y1="16" x2="24" y2="16" stroke="#475569" stroke-width="2"/>
        <!-- 3-segment piston rod (silver / white / champagne brass) -->
        <rect x="9.5" y="13.8" width="3" height="4.4" rx="0.8" fill="#cbd5e1" stroke="#334155" stroke-width="0.9"/>
        <rect x="13.2" y="13.4" width="5.6" height="5.2" rx="1" fill="#ffffff" stroke="#334155" stroke-width="1"/>
        <rect x="19.5" y="13.8" width="3" height="4.4" rx="0.8" fill="#eed08d" stroke="#334155" stroke-width="0.9"/>
        <!-- Twin golden-amber anchor blocks -->
        <rect x="2" y="8" width="7" height="16" rx="1.8" fill="#f59e0b" stroke="#0f172a" stroke-width="1.6"/>
        <rect x="3.5" y="10" width="4" height="12" rx="0.8" fill="#fcd34d"/>
        <rect x="23" y="8" width="7" height="16" rx="1.8" fill="#f59e0b" stroke="#0f172a" stroke-width="1.6"/>
        <rect x="24.5" y="10" width="4" height="12" rx="0.8" fill="#fcd34d"/>
        <circle cx="5.5" cy="9.5" r="1.2" fill="${statusColor}"/>
      `;

    case 'piezometer':
      return `
        <!-- Clear standpipe housing & base -->
        <rect x="10.5" y="4" width="11" height="23" rx="3" fill="#e0f2fe" stroke="#0f172a" stroke-width="1.7"/>
        <!-- Blue water column -->
        <rect x="12" y="12.5" width="8" height="13" rx="1.5" fill="#0ea5e9"/>
        <line x1="12" y1="12.5" x2="20" y2="12.5" stroke="#7dd3fc" stroke-width="1.5"/>
        <!-- Top sensor cap & status LED -->
        <rect x="9.5" y="2.5" width="13" height="4.5" rx="1.6" fill="#0f172a"/>
        <circle cx="16" cy="4.7" r="1.3" fill="${statusColor}"/>
        <rect x="8.5" y="26.2" width="15" height="3.2" rx="1.2" fill="#334155"/>
      `;

    case 'inclinometer':
      return `
        <!-- Yellow probe borehole tube -->
        <rect x="10.5" y="4" width="11" height="23.5" rx="4.5" fill="#facc15" stroke="#0f172a" stroke-width="1.7"/>
        <!-- Center vertical axis slot -->
        <rect x="14.5" y="8.5" width="3" height="14.5" rx="1.5" fill="#0f172a"/>
        <!-- Orange guide collar -->
        <rect x="9.2" y="14" width="13.6" height="3.8" rx="1.2" fill="#ea580c" stroke="#0f172a" stroke-width="1"/>
        <!-- Top cap LED -->
        <rect x="11.5" y="2.5" width="9" height="3.5" rx="1.2" fill="#0f172a"/>
        <circle cx="16" cy="4.2" r="1.2" fill="${statusColor}"/>
      `;

    case 'loadcell':
      return `
        <!-- Steel load transducer ring -->
        <circle cx="16" cy="16.5" r="11.5" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.8"/>
        <!-- Orange strain collar -->
        <circle cx="16" cy="16.5" r="8.2" fill="none" stroke="#d97706" stroke-width="3.2"/>
        <!-- Center anchor bore -->
        <circle cx="16" cy="16.5" r="3.8" fill="#0f172a"/>
        <!-- Cable boot & status LED -->
        <rect x="24.5" y="14" width="5" height="5" rx="1.2" fill="#334155" stroke="#0f172a" stroke-width="1.2"/>
        <circle cx="16" cy="7" r="1.4" fill="${statusColor}"/>
      `;

    case 'prism':
      return `
        <!-- Yellow survey tripod legs -->
        <line x1="16" y1="15" x2="7.5" y2="29" stroke="#ca8a04" stroke-width="2.4" stroke-linecap="round"/>
        <line x1="16" y1="15" x2="16" y2="29.5" stroke="#eab308" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="16" y1="15" x2="24.5" y2="29" stroke="#ca8a04" stroke-width="2.4" stroke-linecap="round"/>
        <!-- Prism housing & cyan lens -->
        <rect x="9" y="5" width="14" height="11" rx="2.5" fill="#facc15" stroke="#0f172a" stroke-width="1.7"/>
        <circle cx="16" cy="10.5" r="3.4" fill="#0f172a"/>
        <circle cx="16" cy="10.5" r="1.8" fill="#38bdf8"/>
        <circle cx="20.5" cy="7" r="1.2" fill="${statusColor}"/>
      `;

    case 'vibration':
      return `
        <!-- Seismic monitor housing -->
        <rect x="4" y="6" width="24" height="20" rx="3.5" fill="#f8fafc" stroke="#0f172a" stroke-width="1.8"/>
        <!-- Dark waveform screen -->
        <rect x="6.8" y="9" width="18.4" height="12" rx="1.8" fill="#0f172a"/>
        <polyline points="8,15 11.5,15 13.5,11 16,19.5 18.5,12 20.5,15 24,15" fill="none" stroke="#f97316" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="9.2" cy="23.4" r="1.3" fill="${statusColor}"/>
        <rect x="13" y="22.5" width="11" height="1.8" rx="0.9" fill="#64748b"/>
      `;

    case 'weather':
      return `
        <!-- Mast -->
        <line x1="16" y1="11" x2="16" y2="28.5" stroke="#334155" stroke-width="2.4" stroke-linecap="round"/>
        <line x1="10" y1="28.5" x2="22" y2="28.5" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>
        <!-- Anemometer crossarm -->
        <line x1="6" y1="8.5" x2="26" y2="8.5" stroke="#0f172a" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="6" cy="8.5" r="2.2" fill="#0284c7" stroke="#0f172a" stroke-width="1.1"/>
        <circle cx="26" cy="8.5" r="2.2" fill="#0284c7" stroke="#0f172a" stroke-width="1.1"/>
        <!-- Radiation shield -->
        <rect x="11" y="12.5" width="10" height="8" rx="2" fill="#f8fafc" stroke="#0f172a" stroke-width="1.5"/>
        <line x1="12" y1="15.2" x2="20" y2="15.2" stroke="#94a3b8" stroke-width="1.2"/>
        <line x1="12" y1="17.8" x2="20" y2="17.8" stroke="#94a3b8" stroke-width="1.2"/>
        <circle cx="16" cy="6" r="1.4" fill="${statusColor}"/>
      `;

    case 'tiltmeter':
    default:
      return `
        <!-- Side mounting bracket flanges -->
        <rect x="2.5" y="11" width="3.5" height="10" rx="1" fill="#334155"/>
        <rect x="26" y="11" width="3.5" height="10" rx="1" fill="#334155"/>
        <!-- Top antenna stub -->
        <rect x="14.2" y="2.2" width="3.6" height="4" rx="1.1" fill="#0f172a"/>
        <!-- Upright white InclinoX tiltmeter housing -->
        <rect x="5.5" y="5.5" width="21" height="22.5" rx="3.8" fill="#ffffff" stroke="#0f172a" stroke-width="1.9"/>
        <!-- Brand top stripe & LED -->
        <rect x="8.5" y="7.8" width="9.5" height="2" rx="1" fill="#2563eb"/>
        <circle cx="22.2" cy="8.8" r="1.6" fill="${statusColor}"/>
        <!-- Precision inclinometer gauge circle -->
        <circle cx="16" cy="18" r="6.8" fill="#0f172a"/>
        <!-- Tilt arc & crosshair needle -->
        <path d="M11.2 18 A4.8 4.8 0 0 1 20.8 18" fill="none" stroke="#38bdf8" stroke-width="1.4" stroke-linecap="round"/>
        <line x1="11.5" y1="19.6" x2="20.5" y2="16.4" stroke="#f97316" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="16" cy="18" r="1.6" fill="#ffffff"/>
      `;
  }
}

export function getDevice2dSvg(device, { size = 24, statusColor = '#10b981' } = {}) {
  const { kind } = resolveDevice2dMeta(device);
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;flex-shrink:0;">${getDevice2dSvgInner(kind, statusColor)}</svg>`;
}
