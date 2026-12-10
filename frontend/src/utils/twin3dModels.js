import * as THREE from 'three';
import { parseTelemetry } from './telemetryHelper';

export const DEFORMATION_SCALE_BANDS = [
  { key: 'gt15', hex: '#1e3a8a', num: 0x1e3a8a, velLabel: 'More than 15 mm/yr', dispLabel: 'More than +15 mm', speed: 1.0, isAlert: false },
  { key: '10to15', hex: '#3b82f6', num: 0x3b82f6, velLabel: '10 to 15 mm/yr', dispLabel: '+10 to +15 mm', speed: 0.85, isAlert: false },
  { key: '5to10', hex: '#0ea5e9', num: 0x0ea5e9, velLabel: '5 to 10 mm/yr', dispLabel: '+5 to +10 mm', speed: 0.75, isAlert: false },
  { key: 'stable', hex: '#16a34a', num: 0x16a34a, velLabel: 'Stability', dispLabel: 'Stability (-2 to +5 mm)', speed: 0.65, isAlert: false },
  { key: 'n10to0', hex: '#eab308', num: 0xeab308, velLabel: '-10 to 0 mm/yr', dispLabel: '-10 to -2 mm', speed: 0.95, isAlert: false },
  { key: 'n20ton10', hex: '#f97316', num: 0xf97316, velLabel: '-20 to -10 mm/yr', dispLabel: '-20 to -10 mm', speed: 1.25, isAlert: true },
  { key: 'lt40', hex: '#dc2626', num: 0xdc2626, velLabel: 'More than -40 mm/yr', dispLabel: 'Critical (< -20 mm)', speed: 1.65, isAlert: true },
];

export function getDeviceDataLedProfile(liveDev, legendMode = 'velocity') {
  if (!liveDev) {
    return { ...DEFORMATION_SCALE_BANDS[3], label: 'Stability', shouldPulse: true };
  }
  const statusUpper = String(liveDev.status || '').toUpperCase();
  if (statusUpper === 'OFFLINE') {
    return { key: 'offline', hex: '#64748b', num: 0x64748b, label: 'Offline', speed: 0, isAlert: false, shouldPulse: false };
  }
  if (statusUpper === 'CRITICAL' || statusUpper === 'ALERT') {
    return { ...DEFORMATION_SCALE_BANDS[6], label: 'Critical / Alert', shouldPulse: true };
  }

  const parsed = parseTelemetry(liveDev.latestTelemetry || liveDev.rawPayload || liveDev) || {};
  const dispVal = Number(
    liveDev.displacement?.totalDisplacement_mm ??
    liveDev.totalDisplacement ??
    parsed.totalDisplacement ??
    0
  );
  const tiltVal = Number(parsed.resultantTilt ?? liveDev.resultantTilt ?? 0);
  // Use displacement (mm) directly, or approximate annual rate if velocity mode and explicit velocity absent
  const metricVal = Number.isFinite(dispVal) && dispVal !== 0
    ? (legendMode === 'velocity' && liveDev.velocityMmYr !== undefined ? Number(liveDev.velocityMmYr) : dispVal)
    : tiltVal * 10;

  if (statusUpper === 'WARNING') {
    return { ...DEFORMATION_SCALE_BANDS[5], label: 'Warning', shouldPulse: true };
  }
  if (metricVal > 15) return { ...DEFORMATION_SCALE_BANDS[0], label: '> 15', shouldPulse: true };
  if (metricVal > 10) return { ...DEFORMATION_SCALE_BANDS[1], label: '10 to 15', shouldPulse: true };
  if (metricVal > 5) return { ...DEFORMATION_SCALE_BANDS[2], label: '5 to 10', shouldPulse: true };
  if (metricVal >= -2) return { ...DEFORMATION_SCALE_BANDS[3], label: 'Stability', shouldPulse: true };
  if (metricVal >= -10) return { ...DEFORMATION_SCALE_BANDS[4], label: '-10 to 0', shouldPulse: true };
  if (metricVal >= -20) return { ...DEFORMATION_SCALE_BANDS[5], label: '-20 to -10', shouldPulse: true };
  return { ...DEFORMATION_SCALE_BANDS[6], label: 'Critical', shouldPulse: true };
}

export const PARAMETERS = [
  { key: 'resultantTilt', label: 'Resultant Tilt (°)', unit: '°' },
  { key: 'xTilt', label: 'Tilt X / Roll (°)', unit: '°' },
  { key: 'yTilt', label: 'Tilt Y / Pitch (°)', unit: '°' },
  { key: 'totalDisplacement', label: 'Displacement (mm)', unit: 'mm' },
  { key: 'temperature', label: 'Temperature (°C)', unit: '°C' },
];

export function extractMetricDisplay(rawDev, paramKey) {
  if (!rawDev) return '--';
  const parsed = parseTelemetry(rawDev.latestTelemetry || rawDev.rawPayload || rawDev) || {};
  if (rawDev.isInstrument && paramKey !== 'temperature') {
    const instVal = rawDev.lastValue ?? rawDev.latestTelemetry?.value ?? rawDev.latestTelemetry?.reading;
    if (instVal !== null && instVal !== undefined && instVal !== '--' && Number.isFinite(Number(instVal))) {
      const instUnit = rawDev.lastUnit || rawDev.measurementUnit || rawDev.latestTelemetry?.unit || '';
      return `${Number(instVal).toFixed(3)} ${instUnit}`.trim();
    }
  }
  const map = {
    resultantTilt: parsed.resultantTilt ?? rawDev.resultantTilt,
    xTilt: parsed.xTilt ?? parsed.deltaX ?? rawDev.xTilt,
    yTilt: parsed.yTilt ?? parsed.deltaY ?? rawDev.yTilt,
    totalDisplacement:
      rawDev.displacement?.totalDisplacement_mm ??
      rawDev.totalDisplacement ??
      parsed.totalDisplacement,
    temperature: parsed.temperature ?? rawDev.temperature,
  };
  const v = map[paramKey];
  if (v === null || v === undefined || v === '--') return '--';
  const num = Number(v);
  if (!Number.isFinite(num)) return '--';
  const unit = PARAMETERS.find(p => p.key === paramKey)?.unit || '';
  return `${num.toFixed(paramKey === 'temperature' ? 1 : 3)} ${unit}`.trim();
}

export function createTiltmeterLabelTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Crisp white faceplate card
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 512);

  // Outer dark industrial border
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 484, 484);

  // Dark header strip
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(28, 28, 456, 64);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GEONEXA INSTRUMENTATION', 256, 68);

  // Color wave accent bars (blue, green, navy)
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(62, 126, 86, 20);
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(160, 126, 86, 20);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(258, 126, 192, 20);

  // Brand sub-header
  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('GeoNexa', 62, 196);

  // Main "InclinoX" branding
  ctx.font = 'bold 84px sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.fillText('Inclino', 60, 294);
  ctx.fillStyle = '#ea580c';
  ctx.fillText('X', 348, 294);

  // Subtitle
  ctx.textAlign = 'center';
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('GEOTECHNICAL TILTMETER', 256, 352);

  // Bottom dark footer strip
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(28, 416, 456, 66);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('3-AXIS TELEMETRY NODE', 256, 457);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function createSensorIconTopTexture(iconKey = 'gauge', accentHex = '#2563eb', typeLabel = 'SENSOR') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Crisp metallic-white industrial faceplate
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 512);

  // Precision dark charcoal outer industrial bezel
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 16;
  ctx.strokeRect(12, 12, 488, 488);

  // Dark header bar + vibrant colored accent strip matching GeoNexa hardware
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(28, 28, 456, 74);
  ctx.fillStyle = accentHex;
  ctx.fillRect(28, 102, 456, 12);

  const upperLabel = String(typeLabel || 'SENSOR').toUpperCase().slice(0, 18);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(upperLabel, 256, 66);

  // Subtle geometric corner crosshair reticles
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(64, 166);
  ctx.lineTo(86, 166);
  ctx.moveTo(64, 166);
  ctx.lineTo(64, 188);
  ctx.moveTo(448, 166);
  ctx.lineTo(426, 166);
  ctx.moveTo(448, 166);
  ctx.lineTo(448, 188);
  ctx.moveTo(64, 426);
  ctx.lineTo(86, 426);
  ctx.moveTo(64, 426);
  ctx.lineTo(64, 404);
  ctx.moveTo(448, 426);
  ctx.lineTo(426, 426);
  ctx.moveTo(448, 426);
  ctx.lineTo(448, 404);
  ctx.stroke();

  // Center circular industrial emblem ring
  ctx.beginPath();
  ctx.arc(256, 294, 126, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(256, 294, 106, 0, Math.PI * 2);
  ctx.fillStyle = `${accentHex}18`;
  ctx.fill();

  // High-contrast crisp sensor icon centered inside emblem
  ctx.save();
  ctx.translate(256, 294);
  ctx.strokeStyle = accentHex;
  ctx.fillStyle = accentHex;
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (iconKey === 'move-horizontal' || iconKey === 'arrow-left-right') {
    ctx.beginPath();
    ctx.moveTo(-72, 0);
    ctx.lineTo(72, 0);
    ctx.moveTo(-40, -34);
    ctx.lineTo(-74, 0);
    ctx.lineTo(-40, 34);
    ctx.moveTo(40, -34);
    ctx.lineTo(74, 0);
    ctx.lineTo(40, 34);
    ctx.stroke();
  } else if (iconKey === 'move-vertical' || iconKey === 'arrow-down-to-line') {
    ctx.beginPath();
    ctx.moveTo(0, -72);
    ctx.lineTo(0, 72);
    ctx.moveTo(-34, -40);
    ctx.lineTo(0, -74);
    ctx.lineTo(34, -40);
    ctx.moveTo(-34, 40);
    ctx.lineTo(0, 74);
    ctx.lineTo(34, 40);
    ctx.stroke();
  } else if (iconKey === 'droplet' || iconKey === 'droplets') {
    ctx.beginPath();
    ctx.moveTo(0, -72);
    ctx.bezierCurveTo(54, -14, 56, 36, 36, 58);
    ctx.arc(0, 30, 44, 0.2 * Math.PI, 0.8 * Math.PI, false);
    ctx.bezierCurveTo(-56, 36, -54, -14, 0, -72);
    ctx.stroke();
  } else if (iconKey === 'triangle' || iconKey === 'alert-triangle') {
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(66, 54);
    ctx.lineTo(-66, 54);
    ctx.closePath();
    ctx.stroke();
  } else if (iconKey === 'activity') {
    ctx.beginPath();
    ctx.moveTo(-76, 4);
    ctx.lineTo(-42, 4);
    ctx.lineTo(-18, -56);
    ctx.lineTo(18, 56);
    ctx.lineTo(42, 4);
    ctx.lineTo(76, 4);
    ctx.stroke();
  } else if (iconKey === 'waves' || iconKey === 'waves-ladder') {
    ctx.beginPath();
    ctx.moveTo(-72, -22);
    ctx.quadraticCurveTo(-36, -50, 0, -22);
    ctx.quadraticCurveTo(36, 6, 72, -22);
    ctx.moveTo(-72, 24);
    ctx.quadraticCurveTo(-36, -4, 0, 24);
    ctx.quadraticCurveTo(36, 52, 72, 24);
    ctx.stroke();
  } else if (iconKey === 'thermometer') {
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(0, 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 44, 28, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, 10, 62, Math.PI * 0.82, Math.PI * 2.18);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(38, -28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 10, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Subtle dark footer strip
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(28, 448, 456, 36);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('GEONEXA NODE', 256, 467);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function buildTiltmeterDeviceGroup({ scale, statusColor, isSelected, labelTexture }) {
  const deviceGroup = new THREE.Group();
  const s = scale;

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xd1dae4,
    metalness: 0.78,
    roughness: 0.3,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.55,
    roughness: 0.42,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3ec,
    metalness: 0.08,
    roughness: 0.45,
  });
  const lidMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.04,
    roughness: 0.3,
  });
  const antennaMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.28,
    roughness: 0.42,
  });
  const ledColor = 0x3b82f6;
  const statusMat = new THREE.MeshStandardMaterial({
    color: ledColor,
    emissive: ledColor,
    emissiveIntensity: isSelected ? 1.15 : 0.8,
    roughness: 0.22,
  });

  // 1. Ground footing collar + crisp dual status ring
  const padGeo = new THREE.CylinderGeometry(s * 0.52, s * 0.68, s * 0.18, 24);
  const pad = new THREE.Mesh(padGeo, darkMetalMat);
  pad.position.y = s * 0.09;
  deviceGroup.add(pad);

  const ringGeo = new THREE.RingGeometry(s * 0.92, s * 1.38, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: statusColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: isSelected ? 0.95 : 0.78,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = s * 0.14;
  deviceGroup.add(ring);

  // 2. Vertical galvanized steel mounting post + U-bolt clamp straps & hex nuts
  const postHeight = s * 2.25;
  const postGeo = new THREE.BoxGeometry(s * 0.34, postHeight, s * 0.34);
  const post = new THREE.Mesh(postGeo, steelMat);
  post.position.y = postHeight / 2;
  deviceGroup.add(post);

  [s * 0.98, s * 1.44].forEach((cy) => {
    const clampGeo = new THREE.BoxGeometry(s * 0.45, s * 0.11, s * 0.45);
    const clamp = new THREE.Mesh(clampGeo, darkMetalMat);
    clamp.position.y = cy;
    deviceGroup.add(clamp);
  });

  // 3. Tilted brushed-steel winged bracket + IP67 GeoNexa InclinoX enclosure
  const headPivot = new THREE.Group();
  headPivot.position.set(0, postHeight * 0.92, s * 0.12);
  headPivot.rotation.x = 0.44; // Angled toward camera so faceplate & enclosure read clearly

  const boxW = s * 1.85;
  const boxH = s * 0.92;
  const boxD = s * 1.65;

  // Metallic mounting plate + flared stainless side wings
  const cradleGeo = new THREE.BoxGeometry(boxW + s * 0.48, s * 0.12, boxD + s * 0.22);
  const cradle = new THREE.Mesh(cradleGeo, steelMat);
  cradle.position.y = s * 0.06;
  headPivot.add(cradle);

  [-1, 1].forEach((dir) => {
    const wingGeo = new THREE.BoxGeometry(s * 0.09, boxH * 0.88, boxD * 0.96);
    const wing = new THREE.Mesh(wingGeo, steelMat);
    wing.position.set(dir * (boxW * 0.5 + s * 0.19), boxH * 0.44, 0);
    headPivot.add(wing);
  });

  // Lower off-white weatherproof housing
  const lowerH = boxH * 0.68;
  const bodyGeo = new THREE.BoxGeometry(boxW, lowerH, boxD);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = s * 0.12 + lowerH / 2;
  headPivot.add(body);

  // Dark charcoal weather-seal gasket band for sharp silhouette contrast
  const gasketH = boxH * 0.1;
  const gasketGeo = new THREE.BoxGeometry(boxW * 1.045, gasketH, boxD * 1.045);
  const gasket = new THREE.Mesh(gasketGeo, darkMetalMat);
  gasket.position.y = s * 0.12 + lowerH + gasketH / 2;
  headPivot.add(gasket);

  // Crisp white stepped top lid
  const lidH = boxH * 0.24;
  const lidGeo = new THREE.BoxGeometry(boxW * 1.04, lidH, boxD * 1.04);
  const lid = new THREE.Mesh(lidGeo, lidMat);
  lid.position.y = s * 0.12 + lowerH + gasketH + lidH / 2;
  headPivot.add(lid);

  const lidTopY = s * 0.12 + lowerH + gasketH + lidH;

  // 4 stainless corner lid bolt bosses
  const screwGeo = new THREE.CylinderGeometry(s * 0.085, s * 0.085, s * 0.08, 12);
  [
    [-boxW * 0.44, -boxD * 0.43],
    [boxW * 0.44, -boxD * 0.43],
    [-boxW * 0.44, boxD * 0.43],
    [boxW * 0.44, boxD * 0.43],
  ].forEach(([sx, sz]) => {
    const screw = new THREE.Mesh(screwGeo, darkMetalMat);
    screw.position.set(sx, lidTopY + s * 0.025, sz);
    headPivot.add(screw);
  });

  // Faceplate decal ("GeoNexa InclinoX")
  if (labelTexture) {
    const plateGeo = new THREE.PlaneGeometry(boxW * 0.9, boxD * 0.9);
    plateGeo.rotateX(-Math.PI / 2);
    const plateMat = new THREE.MeshBasicMaterial({ map: labelTexture });
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.y = lidTopY + s * 0.02;
    headPivot.add(plate);
  }

  // Front status LED with dark bezel collar
  const bezelGeo = new THREE.CylinderGeometry(s * 0.15, s * 0.15, s * 0.06, 14);
  bezelGeo.rotateX(Math.PI / 2);
  const bezel = new THREE.Mesh(bezelGeo, darkMetalMat);
  bezel.position.set(0, s * 0.12 + lowerH * 0.62, boxD * 0.5 + s * 0.02);
  headPivot.add(bezel);

  const ledGeo = new THREE.SphereGeometry(s * 0.11, 14, 14);
  const led = new THREE.Mesh(ledGeo, statusMat);
  led.position.set(0, s * 0.12 + lowerH * 0.62, boxD * 0.5 + s * 0.06);
  headPivot.add(led);

  const ledHaloGeo = new THREE.SphereGeometry(s * 0.18, 12, 12);
  const ledHaloMat = new THREE.MeshBasicMaterial({
    color: ledColor,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const ledHalo = new THREE.Mesh(ledHaloGeo, ledHaloMat);
  ledHalo.position.copy(led.position);
  headPivot.add(ledHalo);

  // Side RF coaxial cable gland & curved jumper wire
  const glandGeo = new THREE.CylinderGeometry(s * 0.07, s * 0.07, s * 0.16, 10);
  glandGeo.rotateZ(Math.PI / 2);
  const gland = new THREE.Mesh(glandGeo, darkMetalMat);
  gland.position.set(-boxW * 0.5 - s * 0.08, s * 0.12 + lowerH * 0.5, -boxD * 0.15);
  headPivot.add(gland);

  deviceGroup.add(headPivot);

  // Curved RF coax cable loop from box side toward antenna mount
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-boxW * 0.55, postHeight * 1.0, -boxD * 0.15),
    new THREE.Vector3(-boxW * 0.65, postHeight * 0.68, -boxD * 0.35),
    new THREE.Vector3(0, postHeight * 0.65, -boxD * 0.45),
    new THREE.Vector3(boxW * 0.48, postHeight * 0.94, -boxD * 0.36),
  ]);
  const cableGeo = new THREE.TubeGeometry(cableCurve, 18, s * 0.032, 8, false);
  const cableMesh = new THREE.Mesh(cableGeo, antennaMat);
  deviceGroup.add(cableMesh);

  // 4. Vertical black RF whip antenna with magnetic puck & ribbed spring coil
  const antX = boxW * 0.52;
  const antZ = -boxD * 0.36;
  const antBaseY = postHeight * 0.95;

  const antMountGeo = new THREE.BoxGeometry(s * 0.46, s * 0.09, s * 0.46);
  const antMount = new THREE.Mesh(antMountGeo, steelMat);
  antMount.position.set(antX, antBaseY, antZ);
  deviceGroup.add(antMount);

  const puckGeo = new THREE.CylinderGeometry(s * 0.22, s * 0.25, s * 0.18, 18);
  const puck = new THREE.Mesh(puckGeo, antennaMat);
  puck.position.set(antX, antBaseY + s * 0.13, antZ);
  deviceGroup.add(puck);

  const lowerStemGeo = new THREE.CylinderGeometry(s * 0.055, s * 0.065, s * 0.48, 10);
  const lowerStem = new THREE.Mesh(lowerStemGeo, antennaMat);
  lowerStem.position.set(antX, antBaseY + s * 0.45, antZ);
  deviceGroup.add(lowerStem);

  const coilGeo = new THREE.CylinderGeometry(s * 0.1, s * 0.1, s * 0.32, 12);
  const coil = new THREE.Mesh(coilGeo, antennaMat);
  coil.position.set(antX, antBaseY + s * 0.78, antZ);
  deviceGroup.add(coil);

  const whipLen = s * 1.6;
  const whipGeo = new THREE.CylinderGeometry(s * 0.03, s * 0.048, whipLen, 8);
  const whip = new THREE.Mesh(whipGeo, antennaMat);
  whip.position.set(antX, antBaseY + s * 0.94 + whipLen / 2, antZ);
  deviceGroup.add(whip);

  const topTipY = antBaseY + s * 0.94 + whipLen;
  const tipGeo = new THREE.SphereGeometry(s * 0.068, 10, 10);
  const tip = new THREE.Mesh(tipGeo, antennaMat);
  tip.position.set(antX, topTipY, antZ);
  deviceGroup.add(tip);

  return {
    deviceGroup,
    topHeight: topTipY,
    focusHeight: postHeight * 1.05,
    blinkMeta: {
      statusMat,
      ledHaloMat,
      ringMat,
      ledMesh: led,
      ledHaloMesh: ledHalo,
      statusColor,
    },
  };
}

export function buildInstrumentSensorGroup({ scale, isSelected, sensorType = '', accentColor = 0x1d4ed8, iconTexture = null }) {
  const deviceGroup = new THREE.Group();
  const s = scale;
  const tLower = String(sensorType || '').toLowerCase();

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.78,
    roughness: 0.25,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.08,
    roughness: 0.35,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.48,
    roughness: 0.42,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0xf97316 : accentColor,
    metalness: 0.32,
    roughness: 0.32,
  });

  // 1. Crackmeter / Joint Meter / Extensometer (clean twin golden-amber anchor blocks + brushed steel legs + 3-part silver/white/brass transducer rod)
  if (tLower.includes('crack') || tLower.includes('joint') || tLower.includes('extenso') || tLower.includes('tension')) {
    const amberBlockMat = new THREE.MeshStandardMaterial({
      color: 0xf6a924,
      metalness: 0.14,
      roughness: 0.28,
      emissive: isSelected ? 0x542c00 : 0x3b2100,
      emissiveIntensity: isSelected ? 0.36 : 0.2,
    });
    const amberFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffc954,
      metalness: 0.1,
      roughness: 0.22,
      emissive: isSelected ? 0x603300 : 0x452700,
      emissiveIntensity: isSelected ? 0.4 : 0.24,
    });
    const silverCollarMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.72,
      roughness: 0.24,
    });
    const pureWhiteTubeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.08,
      roughness: 0.2,
      emissive: 0x334155,
      emissiveIntensity: 0.16,
    });
    const brassCollarMat = new THREE.MeshStandardMaterial({
      color: 0xeed08d,
      metalness: 0.6,
      roughness: 0.24,
      emissive: 0x2b2009,
      emissiveIntensity: 0.12,
    });

    const baseY = s * 0.36;
    const centerY = baseY + s * 0.48;
    const legGeo = new THREE.CylinderGeometry(s * 0.11, s * 0.14, s * 0.72, 14);
    const amberCoreGeo = new THREE.BoxGeometry(s * 0.56, s * 0.88, s * 0.48);
    const amberBevelGeo = new THREE.BoxGeometry(s * 0.44, s * 0.74, s * 0.54);

    [-s * 0.88, s * 0.88].forEach((bx) => {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(bx, baseY - s * 0.26, 0);
      deviceGroup.add(leg);

      const amberCore = new THREE.Mesh(amberCoreGeo, amberBlockMat);
      amberCore.position.set(bx, centerY, 0);
      deviceGroup.add(amberCore);

      const amberFace = new THREE.Mesh(amberBevelGeo, amberFaceMat);
      amberFace.position.set(bx, centerY, 0);
      deviceGroup.add(amberFace);
    });

    // Brushed steel horizontal mounting shaft & end fittings connecting both golden-amber blocks
    const coreAxleGeo = new THREE.CylinderGeometry(s * 0.055, s * 0.055, s * 1.24, 14);
    coreAxleGeo.rotateZ(Math.PI / 2);
    const coreAxle = new THREE.Mesh(coreAxleGeo, steelMat);
    coreAxle.position.set(0, centerY, 0);
    deviceGroup.add(coreAxle);

    const endNutGeo = new THREE.CylinderGeometry(s * 0.095, s * 0.095, s * 0.1, 16);
    endNutGeo.rotateZ(Math.PI / 2);
    [-s * 0.57, s * 0.57].forEach((nx) => {
      const nut = new THREE.Mesh(endNutGeo, steelMat);
      nut.position.set(nx, centerY, 0);
      deviceGroup.add(nut);
    });

    // 3-segment transducer bar: left cool-silver collar, center bright-white tube, right champagne-brass collar
    const collarLen = s * 0.2;
    const collarGeoL = new THREE.CylinderGeometry(s * 0.132, s * 0.132, collarLen, 18);
    collarGeoL.rotateZ(Math.PI / 2);
    const leftCollar = new THREE.Mesh(collarGeoL, silverCollarMat);
    leftCollar.position.set(-s * 0.42, centerY, 0);
    deviceGroup.add(leftCollar);

    const centerTubeGeo = new THREE.CylinderGeometry(s * 0.142, s * 0.142, s * 0.54, 20);
    centerTubeGeo.rotateZ(Math.PI / 2);
    const centerTube = new THREE.Mesh(centerTubeGeo, pureWhiteTubeMat);
    centerTube.position.set(0, centerY, 0);
    deviceGroup.add(centerTube);

    const collarGeoR = new THREE.CylinderGeometry(s * 0.132, s * 0.132, collarLen, 18);
    collarGeoR.rotateZ(Math.PI / 2);
    const rightCollar = new THREE.Mesh(collarGeoR, brassCollarMat);
    rightCollar.position.set(s * 0.42, centerY, 0);
    deviceGroup.add(rightCollar);

    if (isSelected) {
      const selRingGeo = new THREE.RingGeometry(s * 1.15, s * 1.28, 32);
      selRingGeo.rotateX(-Math.PI / 2);
      const selRingMat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      const selRing = new THREE.Mesh(selRingGeo, selRingMat);
      selRing.position.y = s * 0.04;
      deviceGroup.add(selRing);
    }

    return {
      deviceGroup,
      topHeight: baseY + s * 1.08,
      focusHeight: centerY,
      blinkMeta: null,
    };
  }

  // 2. Piezometer / Water Level / Seepage Standpipe (PZ-01 style: clear tube with blue water column & white cap)
  if (tLower.includes('piezo') || tLower.includes('water') || tLower.includes('seepage')) {
    const padGeo = new THREE.CylinderGeometry(s * 0.48, s * 0.56, s * 0.14, 24);
    const pad = new THREE.Mesh(padGeo, darkMetalMat);
    pad.position.y = s * 0.07;
    deviceGroup.add(pad);

    const glassH = s * 2.1;
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.32,
      roughness: 0.08,
      clearcoat: 1.0,
      depthWrite: false,
    });
    const tubeGeo = new THREE.CylinderGeometry(s * 0.36, s * 0.36, glassH, 24);
    const tube = new THREE.Mesh(tubeGeo, glassMat);
    tube.position.y = s * 0.14 + glassH / 2;
    tube.renderOrder = 2;
    deviceGroup.add(tube);

    const waterH = glassH * 0.58;
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.85,
      roughness: 0.15,
    });
    const waterGeo = new THREE.CylinderGeometry(s * 0.28, s * 0.28, waterH, 20);
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = s * 0.14 + waterH / 2;
    water.renderOrder = 1;
    deviceGroup.add(water);

    const capRingGeo = new THREE.CylinderGeometry(s * 0.4, s * 0.4, s * 0.1, 24);
    const capRing = new THREE.Mesh(capRingGeo, darkMetalMat);
    capRing.position.y = s * 0.14 + glassH + s * 0.05;
    deviceGroup.add(capRing);

    const capGeo = new THREE.CylinderGeometry(s * 0.39, s * 0.41, s * 0.28, 24);
    const cap = new THREE.Mesh(capGeo, whiteMat);
    cap.position.y = s * 0.14 + glassH + s * 0.24;
    deviceGroup.add(cap);

    const topY = s * 0.14 + glassH + s * 0.4;
    return {
      deviceGroup,
      topHeight: topY,
      focusHeight: s * 0.14 + glassH * 0.55,
      blinkMeta: null,
    };
  }

  // 3. Inclinometer / Tiltmeter / Settlement Probe (INC-01..03 style: yellow vertical probe with guide slots)
  if (tLower.includes('inclin') || tLower.includes('tilt') || tLower.includes('settle') || tLower.includes('converg')) {
    const yellowMat = new THREE.MeshStandardMaterial({
      color: isSelected ? 0xf97316 : 0xfacc15,
      metalness: 0.25,
      roughness: 0.35,
    });
    const ferruleGeo = new THREE.CylinderGeometry(s * 0.26, s * 0.16, s * 0.42, 20);
    const ferrule = new THREE.Mesh(ferruleGeo, darkMetalMat);
    ferrule.position.y = s * 0.21;
    deviceGroup.add(ferrule);

    const bodyH = s * 1.78;
    const bodyGeo = new THREE.CylinderGeometry(s * 0.35, s * 0.35, bodyH, 24);
    const body = new THREE.Mesh(bodyGeo, yellowMat);
    body.position.y = s * 0.42 + bodyH / 2;
    deviceGroup.add(body);

    // Dual dark guide slot ribs on front/sides
    const ribGeo = new THREE.BoxGeometry(s * 0.1, bodyH * 0.72, s * 0.74);
    const rib = new THREE.Mesh(ribGeo, darkMetalMat);
    rib.position.y = s * 0.42 + bodyH * 0.48;
    deviceGroup.add(rib);

    const collarGeo = new THREE.CylinderGeometry(s * 0.38, s * 0.38, s * 0.14, 24);
    const collar = new THREE.Mesh(collarGeo, darkMetalMat);
    collar.position.y = s * 0.42 + bodyH + s * 0.07;
    deviceGroup.add(collar);

    const topCapMat = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.35 });
    const topCapGeo = new THREE.CylinderGeometry(s * 0.28, s * 0.34, s * 0.12, 24);
    const topCap = new THREE.Mesh(topCapGeo, topCapMat);
    topCap.position.y = s * 0.42 + bodyH + s * 0.18;
    deviceGroup.add(topCap);

    return {
      deviceGroup,
      topHeight: s * 0.42 + bodyH + s * 0.32,
      focusHeight: s * 0.42 + bodyH * 0.65,
      blinkMeta: null,
    };
  }

  // 4. Survey Prism / GNSS / Radar / Camera / LiDAR (SP-01 style: 3-leg yellow tripod + optical head)
  if (tLower.includes('prism') || tLower.includes('gnss') || tLower.includes('radar') || tLower.includes('camera') || tLower.includes('lidar')) {
    const tripodYellowMat = new THREE.MeshStandardMaterial({
      color: isSelected ? 0xf97316 : 0xfacc15,
      metalness: 0.28,
      roughness: 0.35,
    });
    const headY = s * 1.48;
    const legSpread = s * 0.72;
    const legGeo = new THREE.CylinderGeometry(s * 0.065, s * 0.048, s * 1.68, 10);

    [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((ang) => {
      const lx = Math.cos(ang) * legSpread * 0.5;
      const lz = Math.sin(ang) * legSpread * 0.5;
      const leg = new THREE.Mesh(legGeo, tripodYellowMat);
      leg.position.set(lx, headY * 0.5, lz);
      leg.lookAt(Math.cos(ang) * legSpread, 0, Math.sin(ang) * legSpread);
      leg.rotateX(Math.PI / 2);
      deviceGroup.add(leg);
    });

    const mountGeo = new THREE.CylinderGeometry(s * 0.26, s * 0.3, s * 0.16, 18);
    const mount = new THREE.Mesh(mountGeo, darkMetalMat);
    mount.position.y = headY;
    deviceGroup.add(mount);

    const headGeo = new THREE.BoxGeometry(s * 0.64, s * 0.52, s * 0.54);
    const head = new THREE.Mesh(headGeo, tripodYellowMat);
    head.position.y = headY + s * 0.34;
    deviceGroup.add(head);

    const lensGeo = new THREE.CylinderGeometry(s * 0.17, s * 0.17, s * 0.16, 18);
    lensGeo.rotateX(Math.PI / 2);
    const lens = new THREE.Mesh(lensGeo, darkMetalMat);
    lens.position.set(0, headY + s * 0.34, s * 0.28);
    deviceGroup.add(lens);

    return {
      deviceGroup,
      topHeight: headY + s * 0.72,
      focusHeight: headY + s * 0.28,
      blinkMeta: null,
    };
  }

  // 5. Load Cell / Earth Pressure Cell (Elevated machined steel force transducer + strain collar on pedestal)
  if (tLower.includes('load') || tLower.includes('pressure')) {
    const skirtGeo = new THREE.CylinderGeometry(s * 0.45, s * 0.52, s * 0.68, 22);
    const skirt = new THREE.Mesh(skirtGeo, darkMetalMat);
    skirt.position.y = s * 0.08;
    deviceGroup.add(skirt);

    const diskY = s * 0.42;
    const baseGeo = new THREE.CylinderGeometry(s * 0.86, s * 0.92, s * 0.16, 28);
    const base = new THREE.Mesh(baseGeo, darkMetalMat);
    base.position.y = diskY + s * 0.08;
    deviceGroup.add(base);

    const ringGeo = new THREE.CylinderGeometry(s * 0.74, s * 0.78, s * 0.42, 28);
    const ring = new THREE.Mesh(ringGeo, steelMat);
    ring.position.y = diskY + s * 0.16 + s * 0.21;
    deviceGroup.add(ring);

    const collarGeo = new THREE.CylinderGeometry(s * 0.8, s * 0.8, s * 0.2, 28);
    const collar = new THREE.Mesh(collarGeo, accentMat);
    collar.position.y = diskY + s * 0.16 + s * 0.21;
    deviceGroup.add(collar);

    const boreGeo = new THREE.CylinderGeometry(s * 0.3, s * 0.3, s * 0.5, 20);
    const bore = new THREE.Mesh(boreGeo, darkMetalMat);
    bore.position.y = diskY + s * 0.16 + s * 0.25;
    deviceGroup.add(bore);

    const bootGeo = new THREE.BoxGeometry(s * 0.36, s * 0.22, s * 0.26);
    const boot = new THREE.Mesh(bootGeo, darkMetalMat);
    boot.position.set(s * 0.8, diskY + s * 0.36, 0);
    deviceGroup.add(boot);

    return {
      deviceGroup,
      topHeight: diskY + s * 0.82,
      focusHeight: diskY + s * 0.38,
      blinkMeta: null,
    };
  }

  // 6. Vibration / Strain / Accelerometer / General Sensor Module (SMA-01 style: clean rugged faceplate box)
  const plinthGeo = new THREE.BoxGeometry(s * 1.48, s * 0.18, s * 1.18);
  const plinth = new THREE.Mesh(plinthGeo, darkMetalMat);
  plinth.position.y = s * 0.09;
  deviceGroup.add(plinth);

  const housingGeo = new THREE.BoxGeometry(s * 1.32, s * 0.96, s * 0.96);
  const housing = new THREE.Mesh(housingGeo, whiteMat);
  housing.position.y = s * 0.18 + s * 0.48;
  deviceGroup.add(housing);

  const bandGeo = new THREE.BoxGeometry(s * 1.38, s * 0.14, s * 1.02);
  const band = new THREE.Mesh(bandGeo, accentMat);
  band.position.y = s * 0.18 + s * 0.9;
  deviceGroup.add(band);

  if (iconTexture) {
    const faceGeo = new THREE.PlaneGeometry(s * 1.06, s * 0.74);
    const faceMat = new THREE.MeshBasicMaterial({ map: iconTexture });
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.set(0, s * 0.18 + s * 0.46, s * 0.49);
    deviceGroup.add(face);
  }

  return {
    deviceGroup,
    topHeight: s * 1.35,
    focusHeight: s * 0.68,
    blinkMeta: null,
  };
}
