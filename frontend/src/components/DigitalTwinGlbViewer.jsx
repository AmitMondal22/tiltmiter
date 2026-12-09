import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeft, ChevronDown, ChevronRight, Compass, Crosshair, Cpu, Eye, EyeOff, Plus, RotateCcw,
  CheckCircle2, Layers, LineChart, MapPin, Move, Share2, SlidersHorizontal, Trash2, User, X, Zap, ZoomIn, ZoomOut
} from 'lucide-react';
import { formatAssetUrl, updateDigitalTwinDevices } from '../api/apiClient';
import { parseTelemetry, formatBatteryPercentage, formatCSQPercentage } from '../utils/telemetryHelper';
import { getInstrumentTypeMeta, isSensorInTwinScope, normalizeLegacyInstrumentId } from '../utils/twinSensorHelper';
import { InstrumentIcon } from './InstrumentationShared';
import MergedSensorDataDrawer from './MergedSensorDataDrawer';

const DEFORMATION_SCALE_BANDS = [
  { key: 'gt15', hex: '#1e3a8a', num: 0x1e3a8a, velLabel: 'More than 15 mm/yr', dispLabel: 'More than +15 mm', speed: 1.0, isAlert: false },
  { key: '10to15', hex: '#3b82f6', num: 0x3b82f6, velLabel: '10 to 15 mm/yr', dispLabel: '+10 to +15 mm', speed: 0.85, isAlert: false },
  { key: '5to10', hex: '#0ea5e9', num: 0x0ea5e9, velLabel: '5 to 10 mm/yr', dispLabel: '+5 to +10 mm', speed: 0.75, isAlert: false },
  { key: 'stable', hex: '#16a34a', num: 0x16a34a, velLabel: 'Stability', dispLabel: 'Stability (-2 to +5 mm)', speed: 0.65, isAlert: false },
  { key: 'n10to0', hex: '#eab308', num: 0xeab308, velLabel: '-10 to 0 mm/yr', dispLabel: '-10 to -2 mm', speed: 0.95, isAlert: false },
  { key: 'n20ton10', hex: '#f97316', num: 0xf97316, velLabel: '-20 to -10 mm/yr', dispLabel: '-20 to -10 mm', speed: 1.25, isAlert: true },
  { key: 'lt40', hex: '#dc2626', num: 0xdc2626, velLabel: 'More than -40 mm/yr', dispLabel: 'Critical (< -20 mm)', speed: 1.65, isAlert: true },
];

function getDeviceDataLedProfile(liveDev, legendMode = 'velocity') {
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
 
const PARAMETERS = [
  { key: 'resultantTilt', label: 'Resultant Tilt (°)', unit: '°' },
  { key: 'xTilt', label: 'Tilt X / Roll (°)', unit: '°' },
  { key: 'yTilt', label: 'Tilt Y / Pitch (°)', unit: '°' },
  { key: 'totalDisplacement', label: 'Displacement (mm)', unit: 'mm' },
  { key: 'temperature', label: 'Temperature (°C)', unit: '°C' },
];

function extractMetricDisplay(rawDev, paramKey) {
  if (!rawDev) return '--';
  const parsed = parseTelemetry(rawDev.latestTelemetry || rawDev.rawPayload || rawDev) || {};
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

function createTiltmeterLabelTexture() {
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

function createSensorIconTopTexture(iconKey = 'gauge', accentHex = '#2563eb', typeLabel = 'SENSOR') {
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

function buildTiltmeterDeviceGroup({ scale, statusColor, isSelected, labelTexture }) {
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

function buildInstrumentSensorGroup({ scale, isSelected, sensorType = '', accentColor = 0x1d4ed8, iconTexture = null }) {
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

  // 1. Crackmeter / Joint Meter / Extensometer (CM-01 style: twin end anchor blocks + stainless telescoping rod)
  if (tLower.includes('crack') || tLower.includes('joint') || tLower.includes('extenso') || tLower.includes('tension')) {
    const blockGeo = new THREE.BoxGeometry(s * 0.72, s * 0.62, s * 0.68);
    const footGeo = new THREE.BoxGeometry(s * 0.84, s * 0.1, s * 0.8);

    [-s * 0.88, s * 0.88].forEach((bx) => {
      const foot = new THREE.Mesh(footGeo, darkMetalMat);
      foot.position.set(bx, s * 0.05, 0);
      deviceGroup.add(foot);

      const block = new THREE.Mesh(blockGeo, whiteMat);
      block.position.set(bx, s * 0.1 + s * 0.31, 0);
      deviceGroup.add(block);
    });

    const shaftGeo = new THREE.CylinderGeometry(s * 0.13, s * 0.13, s * 1.78, 16);
    shaftGeo.rotateZ(Math.PI / 2);
    const shaft = new THREE.Mesh(shaftGeo, steelMat);
    shaft.position.set(0, s * 0.42, 0);
    deviceGroup.add(shaft);

    const barrelGeo = new THREE.CylinderGeometry(s * 0.22, s * 0.22, s * 0.68, 18);
    barrelGeo.rotateZ(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, accentMat);
    barrel.position.set(0, s * 0.42, 0);
    deviceGroup.add(barrel);

    const endCapGeo = new THREE.BoxGeometry(s * 0.42, s * 0.42, s * 0.06);
    const face = new THREE.Mesh(endCapGeo, darkMetalMat);
    face.position.set(-s * 0.88, s * 0.42, s * 0.35);
    deviceGroup.add(face);

    return {
      deviceGroup,
      topHeight: s * 0.95,
      focusHeight: s * 0.42,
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

  // 5. Load Cell / Earth Pressure Cell (Industrial pancake/donut force transducer + strain collar)
  if (tLower.includes('load') || tLower.includes('pressure')) {
    const baseGeo = new THREE.CylinderGeometry(s * 0.82, s * 0.9, s * 0.16, 28);
    const base = new THREE.Mesh(baseGeo, darkMetalMat);
    base.position.y = s * 0.08;
    deviceGroup.add(base);

    const ringGeo = new THREE.CylinderGeometry(s * 0.72, s * 0.76, s * 0.36, 28);
    const ring = new THREE.Mesh(ringGeo, steelMat);
    ring.position.y = s * 0.16 + s * 0.18;
    deviceGroup.add(ring);

    const collarGeo = new THREE.CylinderGeometry(s * 0.78, s * 0.78, s * 0.18, 28);
    const collar = new THREE.Mesh(collarGeo, accentMat);
    collar.position.y = s * 0.16 + s * 0.18;
    deviceGroup.add(collar);

    const boreGeo = new THREE.CylinderGeometry(s * 0.3, s * 0.3, s * 0.44, 20);
    const bore = new THREE.Mesh(boreGeo, darkMetalMat);
    bore.position.y = s * 0.16 + s * 0.22;
    deviceGroup.add(bore);

    const bootGeo = new THREE.BoxGeometry(s * 0.34, s * 0.2, s * 0.24);
    const boot = new THREE.Mesh(bootGeo, darkMetalMat);
    boot.position.set(s * 0.78, s * 0.34, 0);
    deviceGroup.add(boot);

    return {
      deviceGroup,
      topHeight: s * 0.78,
      focusHeight: s * 0.36,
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

export default function DigitalTwinGlbViewer({
  twin,
  allDevices = [],
  sites = [],
  onBack,
  onTwinUpdated,
  canEdit = true,
}) {
  const containerRef = useRef(null);
  const badgeRefs = useRef({});
  const hoverReadoutRef = useRef(null);
  const fpsHudRef = useRef(null);

  // Three.js mutable refs
  const threeRef = useRef({
    scene: null,
    camera: null,
    renderer: null,
    controls: null,
    modelRoot: null,
    markersGroup: null,
    raycaster: new THREE.Raycaster(),
    meshes: [],
    center: new THREE.Vector3(),
    maxDim: 100,
    pinPositions: {},
    blinkTargets: [],
    connectionsGroup: null,
    connectionDotSets: [],
    fps: {
      yaw: 0,
      pitch: -0.08,
      eyeHeight: 16,
      isLooking: false,
      lastX: 0,
      lastY: 0,
      keys: new Set(),
      lastFrameMs: 0,
    },
    tps: {
      yaw: 0.65,
      pitch: 0.36,
      followDist: 45,
      avatarPos: new THREE.Vector3(),
      focusOffsetY: 18,
    },
  });

  const [mappedDevices, setMappedDevices] = useState(() =>
    Array.isArray(twin?.devices) ? twin.devices : []
  );
  const [selectedParam, setSelectedParam] = useState('resultantTilt');
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [pinMode, setPinMode] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [blinkEnabled, setBlinkEnabled] = useState(true);
  const [viewMode, setViewMode] = useState('orbit'); // 'orbit' | 'fps' | 'tps'
  const [bgTheme, setBgTheme] = useState('light'); // 'light' | 'dark'
  const [showInspector, setShowInspector] = useState(false);
  const [showLegend, setShowLegend] = useState(true);
  const [legendMode, setLegendMode] = useState('velocity'); // 'velocity' | 'displacement'
  const [showDataDrawer, setShowDataDrawer] = useState(false);

  const [loadState, setLoadState] = useState(() =>
    twin?.glbUrl
      ? { status: 'loading', progress: 0, error: '' }
      : { status: 'error', progress: 0, error: 'No .glb file uploaded for this Digital Twin yet.' }
  );
  const [pickInfo, setPickInfo] = useState(null);
  const [savingPins, setSavingPins] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null);
  const [expandedDeviceIds, setExpandedDeviceIds] = useState({});
  const [connectionsByDevice, setConnectionsByDevice] = useState({});
  const sizeCommitTimerRef = useRef(null);

  // Keep refs of interaction state so canvas pointer handlers read latest values without rebuilding WebGL
  const interactionStateRef = useRef({ pinMode, selectedDeviceId, mappedDevices, canEdit, blinkEnabled, viewMode });
  useEffect(() => {
    interactionStateRef.current = { pinMode, selectedDeviceId, mappedDevices, canEdit, blinkEnabled, viewMode };
  }, [pinMode, selectedDeviceId, mappedDevices, canEdit, blinkEnabled, viewMode]);

  // Map all platform devices & instruments by ID for fast telemetry lookup
  const liveDeviceById = useMemo(() => {
    const map = {};
    allDevices.forEach(d => {
      const key = d?.id ?? d?.deviceId;
      if (key !== undefined && key !== null && key !== '') {
        const sKey = String(key);
        map[sKey] = d;
        if (d.isInstrument && !sKey.startsWith('INST-INST')) {
          map[`INST-${sKey}`] = d;
        }
      }
    });
    return map;
  }, [allDevices]);

  // Enriched device objects for the MergedSensorDataDrawer (Graph & Table)
  const drawerDevices = useMemo(() => {
    return mappedDevices.map(m => {
      const rawId = String(m.deviceId);
      const canonicalId = liveDeviceById[rawId] ? rawId : normalizeLegacyInstrumentId(rawId);
      const live = liveDeviceById[canonicalId] || liveDeviceById[rawId] || {};
      return {
        ...live,
        id: rawId,
        deviceId: rawId,
        name: live.name || m.name || canonicalId,
        siteId: live.siteId || m.siteId || twin?.siteId || null,
        type: live.type || live.deviceModel || m.sensorType || 'Inclinometer',
      };
    });
  }, [mappedDevices, liveDeviceById, twin?.siteId]);

  // Lookup map of placed entries keyed by both raw ID and canonical instrument ID
  const mappedEntryById = useMemo(() => {
    const map = {};
    mappedDevices.forEach(m => {
      const rawId = String(m.deviceId);
      map[rawId] = m;
      const canonicalId = normalizeLegacyInstrumentId(rawId);
      if (canonicalId && !map[canonicalId]) {
        map[canonicalId] = m;
      }
    });
    return map;
  }, [mappedDevices]);

  // Strict project-scoped devices and nested child sensors inside each device
  const { projectDeviceTree, standaloneSensors } = useMemo(() => {
    const scopedEntries = allDevices.filter(d => isSensorInTwinScope(d, twin));
    const deviceNodes = new Map();
    const sensorNodes = [];

    scopedEntries.forEach(entry => {
      const id = String(entry.id ?? entry.deviceId);
      if (!id) return;
      if (entry.isInstrument) {
        sensorNodes.push(entry);
      } else {
        deviceNodes.set(id, { device: entry, sensors: [] });
      }
    });

    // Ensure already-pinned parent devices also appear in the tree
    mappedDevices.forEach(m => {
      const rawId = String(m.deviceId);
      const canonicalId = liveDeviceById[rawId] ? rawId : normalizeLegacyInstrumentId(rawId);
      const live = liveDeviceById[canonicalId] || liveDeviceById[rawId];
      if (!live?.isInstrument && !m.isInstrument && !deviceNodes.has(rawId)) {
        deviceNodes.set(rawId, {
          device: {
            ...(live || {}),
            id: rawId,
            deviceId: rawId,
            name: live?.name || m.name || rawId,
            isInstrument: false,
          },
          sensors: [],
        });
      }
    });

    const unattachedSensors = [];
    sensorNodes.forEach(sensor => {
      const parentId = sensor.associatedDeviceId ? String(sensor.associatedDeviceId) : '';
      if (parentId && deviceNodes.has(parentId)) {
        deviceNodes.get(parentId).sensors.push(sensor);
      } else {
        unattachedSensors.push(sensor);
      }
    });

    return {
      projectDeviceTree: Array.from(deviceNodes.values()),
      standaloneSensors: unattachedSensors,
    };
  }, [allDevices, twin, mappedDevices, liveDeviceById]);

  const unplacedProjectCount = useMemo(() => {
    let count = 0;
    projectDeviceTree.forEach(({ device, sensors }) => {
      if (!mappedEntryById[String(device.id)]) count += 1;
      sensors.forEach(s => {
        if (!mappedEntryById[String(s.id)]) count += 1;
      });
    });
    standaloneSensors.forEach(s => {
      if (!mappedEntryById[String(s.id)]) count += 1;
    });
    return count;
  }, [projectDeviceTree, standaloneSensors, mappedEntryById]);

  const activePinnedDevice = useMemo(
    () => mappedDevices.find(m => String(m.deviceId) === String(selectedDeviceId)) || null,
    [mappedDevices, selectedDeviceId]
  );

  // Only show child sensors in 3D once their parent device is clicked/expanded (or connections active / sensor selected)
  const visibleMappedDevices = useMemo(() => {
    return mappedDevices.filter(dev => {
      const id = String(dev.deviceId);
      const live = liveDeviceById[id];
      const isInstrumentNode = Boolean(live?.isInstrument || dev?.isInstrument);
      if (!isInstrumentNode) return true;
      const parentId = live?.associatedDeviceId || dev?.associatedDeviceId;
      if (!parentId) return false;
      const pKey = String(parentId);
      if (expandedDeviceIds[pKey] || connectionsByDevice[pKey]) return true;
      if (String(selectedDeviceId) === id || (pinMode && String(selectedDeviceId) === id)) return true;
      return false;
    });
  }, [mappedDevices, liveDeviceById, expandedDeviceIds, connectionsByDevice, selectedDeviceId, pinMode]);

  const activeLiveRecord = activePinnedDevice ? liveDeviceById[String(activePinnedDevice.deviceId)] : null;
  const activeDeviceScale =
    activePinnedDevice && Number.isFinite(Number(activePinnedDevice.scale)) && Number(activePinnedDevice.scale) > 0
      ? Math.min(4, Math.max(0.25, Number(activePinnedDevice.scale)))
      : 1;

  useEffect(() => {
    return () => {
      if (sizeCommitTimerRef.current) {
        clearTimeout(sizeCommitTimerRef.current);
      }
    };
  }, []);

  const persistDevicesJsonb = async (nextDevices, noticeText = 'Device positions saved to PostgreSQL') => {
    if (!twin?.id) return;
    setSavingPins(true);
    setSaveFeedback(null);
    try {
      const res = await updateDigitalTwinDevices(twin.id, nextDevices);
      const updated = res?.digitalTwin;
      if (updated) {
        onTwinUpdated?.(updated);
      }
      setSaveFeedback({ type: 'success', text: noticeText });
      setTimeout(() => setSaveFeedback(null), 2800);
    } catch (err) {
      setSaveFeedback({ type: 'error', text: err?.message || 'Failed to save positions' });
    } finally {
      setSavingPins(false);
    }
  };

  const persistRef = useRef(persistDevicesJsonb);
  useEffect(() => {
    persistRef.current = persistDevicesJsonb;
  });

  // Build Three.js Scene + Load GLB Model
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 560;

    const scene = new THREE.Scene();
    scene.background = null;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 20000);
    camera.position.set(120, 120, 120);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.background = 'transparent';
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    container.appendChild(renderer.domElement);

    // Subtle environment IBL without blowing out satellite textures
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRenderTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRenderTarget.texture;
    scene.environmentIntensity = 0.22;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.zoomSpeed = 1.25;
    controls.zoomToCursor = true;
    controls.maxPolarAngle = Math.PI * 0.485;

    // Balanced daylight rig (preserves rich greens and mountain ridge shadows)
    scene.add(new THREE.AmbientLight(0xffffff, 0.45));
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.45);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.05);
    sun.position.set(200, 350, 180);
    scene.add(sun);
    scene.add(sun.target);
    const fillLight = new THREE.DirectionalLight(0xbae6fd, 0.25);
    fillLight.position.set(-180, 180, -160);
    scene.add(fillLight);
    scene.add(fillLight.target);

    const markersGroup = new THREE.Group();
    scene.add(markersGroup);

    const connectionsGroup = new THREE.Group();
    scene.add(connectionsGroup);

    threeRef.current.scene = scene;
    threeRef.current.camera = camera;
    threeRef.current.renderer = renderer;
    threeRef.current.controls = controls;
    threeRef.current.markersGroup = markersGroup;
    threeRef.current.connectionsGroup = connectionsGroup;
    threeRef.current.meshes = [];

    const glbAssetUrl = formatAssetUrl(twin?.glbUrl);
    if (glbAssetUrl) {
      const loader = new GLTFLoader();
      loader.load(
        glbAssetUrl,
        (gltf) => {
          const root = gltf.scene;
          threeRef.current.modelRoot = root;

          // Auto-convert Z-up GIS terrain exports (X,Y wide footprint, Z elevation) to Three.js Y-up
          const rawBox = new THREE.Box3().setFromObject(root);
          const rawSize = new THREE.Vector3();
          rawBox.getSize(rawSize);
          if (rawSize.z > 0 && rawSize.z < Math.min(rawSize.x, rawSize.y) * 0.65) {
            root.rotation.x = -Math.PI / 2;
            root.updateMatrixWorld(true);
          }

          const meshList = [];
          root.traverse((obj) => {
            if (obj.isMesh) {
              meshList.push(obj);
              obj.frustumCulled = false;
              if (obj.geometry && !obj.geometry.attributes?.normal) {
                obj.geometry.computeVertexNormals();
              }
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              mats.forEach((m) => {
                if (!m) return;
                m.side = THREE.DoubleSide;
                if (m.map) {
                  m.map.colorSpace = THREE.SRGBColorSpace;
                  m.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
                  m.map.needsUpdate = true;
                }
                if (typeof m.metalness === 'number' && m.metalness > 0.35) {
                  m.metalness = 0.05;
                }
                if (typeof m.roughness === 'number' && m.roughness < 0.35) {
                  m.roughness = 0.85;
                }
                m.depthWrite = true;
                m.needsUpdate = true;
              });
            }
          });
          threeRef.current.meshes = meshList;
          scene.add(root);

          // Frame camera tightly around the upright terrain center
          const box = new THREE.Box3().setFromObject(root);
          const center = new THREE.Vector3();
          const size = new THREE.Vector3();
          box.getCenter(center);
          box.getSize(size);
          const maxDim = Math.max(size.x, size.y, size.z, 10);

          threeRef.current.center.copy(center);
          threeRef.current.maxDim = maxDim;

          // Position sun at an oblique angle so terrain ridges have natural depth
          sun.position.set(center.x + maxDim * 0.85, center.y + maxDim * 0.9, center.z + maxDim * 0.55);
          sun.target.position.copy(center);
          sun.target.updateMatrixWorld();
          fillLight.position.set(center.x - maxDim * 0.8, center.y + maxDim * 0.6, center.z - maxDim * 0.7);
          fillLight.target.position.copy(center);
          fillLight.target.updateMatrixWorld();

          camera.near = 0.05;
          camera.far = Math.max(5000, maxDim * 10);
          camera.updateProjectionMatrix();

          controls.minDistance = 0.25;
          controls.maxDistance = Math.max(500, maxDim * 4);
          controls.target.copy(center);
          camera.position.set(
            center.x + maxDim * 0.42,
            center.y + maxDim * 0.36,
            center.z + maxDim * 0.52
          );
          controls.update();

          setLoadState({ status: 'loaded', progress: 100, error: '' });
        },
        (xhr) => {
          if (xhr.total > 0) {
            const pct = Math.min(99, Math.round((xhr.loaded / xhr.total) * 100));
            setLoadState({ status: 'loading', progress: pct, error: '' });
          }
        },
        (err) => {
          console.error('[GLTFLoader Error]', err);
          setLoadState({
            status: 'error',
            progress: 0,
            error: 'Failed to load .glb model. Ensure the backend server is running and the file is an uncompressed/standard glTF 2.0 .glb.',
          });
        }
      );
    }

    // Pointer handling for direct 3D device drag-to-shift + click-to-pin/inspect
    const pointerDownPos = { x: 0, y: 0 };
    const ndc = new THREE.Vector2();
    let dragState = null; // { deviceId, deviceGroup, startX, startY, isDragging, lastHit }

    const getCanvasNdc = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      return ndc;
    };

    const findDeviceGroupHit = () => {
      if (markersGroup.children.length === 0) return null;
      const pinHits = threeRef.current.raycaster.intersectObjects(markersGroup.children, true);
      if (pinHits.length === 0) return null;
      let obj = pinHits[0].object;
      while (obj && !obj.userData?.deviceId && obj.parent) obj = obj.parent;
      return obj?.userData?.deviceId ? obj : null;
    };

    const releaseActiveDrag = () => {
      if (threeRef.current.fps.isLooking) {
        threeRef.current.fps.isLooking = false;
        renderer.domElement.style.cursor = '';
      }
      if (!dragState) return;
      dragState = null;
      if (interactionStateRef.current.viewMode !== 'fps') {
        controls.enabled = true;
      }
      renderer.domElement.style.cursor = '';
    };

    const onPointerDown = (e) => {
      pointerDownPos.x = e.clientX;
      pointerDownPos.y = e.clientY;

      const { pinMode: isPinning, canEdit: allowEdit, viewMode: curViewMode } = interactionStateRef.current;
      if (e.button === 0 && allowEdit && !isPinning) {
        getCanvasNdc(e.clientX, e.clientY);
        threeRef.current.raycaster.setFromCamera(ndc, camera);
        const hitGroup = findDeviceGroupHit();
        if (hitGroup) {
          controls.enabled = false;
          dragState = {
            deviceId: String(hitGroup.userData.deviceId),
            deviceGroup: hitGroup,
            startX: e.clientX,
            startY: e.clientY,
            isDragging: false,
            lastHit: null,
          };
          renderer.domElement.style.cursor = 'grabbing';
          return;
        }
      }

      if (curViewMode === 'fps' || curViewMode === 'tps') {
        const fps = threeRef.current.fps;
        fps.isLooking = true;
        fps.lastX = e.clientX;
        fps.lastY = e.clientY;
        renderer.domElement.style.cursor = 'move';
      }
    };

    const onPointerMove = (e) => {
      const { pinMode: isPinning, canEdit: allowEdit, viewMode: curViewMode } = interactionStateRef.current;

      if ((curViewMode === 'fps' || curViewMode === 'tps') && threeRef.current.fps.isLooking && !dragState) {
        const fps = threeRef.current.fps;
        const dx = e.clientX - fps.lastX;
        const dy = e.clientY - fps.lastY;
        fps.lastX = e.clientX;
        fps.lastY = e.clientY;
        if (curViewMode === 'fps') {
          fps.yaw -= dx * 0.004;
          fps.pitch = Math.max(-1.35, Math.min(1.35, fps.pitch - dy * 0.004));
        } else {
          const tps = threeRef.current.tps;
          tps.yaw -= dx * 0.0045;
          tps.pitch = Math.max(-0.12, Math.min(1.15, tps.pitch + dy * 0.004));
        }
        return;
      }

      getCanvasNdc(e.clientX, e.clientY);
      threeRef.current.raycaster.setFromCamera(ndc, camera);

      if (dragState) {
        const moveDist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
        if (!dragState.isDragging && moveDist > 4) {
          dragState.isDragging = true;
          setSelectedDeviceId(dragState.deviceId);
        }
        if (dragState.isDragging && threeRef.current.meshes.length > 0) {
          const hits = threeRef.current.raycaster.intersectObjects(threeRef.current.meshes, false);
          if (hits.length > 0) {
            const h = hits[0];
            const coords = {
              meshName: h.object?.name || 'TerrainNode',
              x: Number(h.point.x.toFixed(3)),
              y: Number(h.point.y.toFixed(3)),
              z: Number(h.point.z.toFixed(3)),
            };
            dragState.deviceGroup.position.set(coords.x, coords.y, coords.z);
            const { topHeight = 0, focusHeight = 0 } = dragState.deviceGroup.userData || {};
            threeRef.current.pinPositions[dragState.deviceId] = {
              x: coords.x,
              y: coords.y + topHeight,
              z: coords.z,
              focusY: coords.y + focusHeight,
            };
            dragState.lastHit = coords;
            renderer.domElement.style.cursor = 'move';
            if (hoverReadoutRef.current) {
              hoverReadoutRef.current.textContent = `Relocating ${dragState.deviceId}: mesh=${coords.meshName} | x=${coords.x} y=${coords.y} z=${coords.z}`;
            }
          }
        }
        return;
      }

      if (!isPinning && findDeviceGroupHit()) {
        renderer.domElement.style.cursor = allowEdit ? 'grab' : 'pointer';
      } else {
        renderer.domElement.style.cursor = '';
      }

      if (threeRef.current.meshes.length === 0) return;
      const hits = threeRef.current.raycaster.intersectObjects(threeRef.current.meshes, false);
      if (hits.length > 0 && hoverReadoutRef.current) {
        const h = hits[0];
        const meshLabel = (h.object?.name || 'Terrain').replaceAll('_', ' ');
        hoverReadoutRef.current.textContent = `${meshLabel} (${h.point.x.toFixed(1)}, ${h.point.y.toFixed(1)}, ${h.point.z.toFixed(1)})`;
      }
    };

    const onPointerUp = (e) => {
      const { pinMode: isPinning, selectedDeviceId: targetDevId, mappedDevices: curDevices, canEdit: allowEdit, viewMode: curViewMode } = interactionStateRef.current;

      if (threeRef.current.fps.isLooking) {
        threeRef.current.fps.isLooking = false;
        renderer.domElement.style.cursor = '';
      }

      if (dragState) {
        const finished = dragState;
        releaseActiveDrag();
        if (finished.isDragging) {
          if (finished.lastHit) {
            const updatedList = curDevices.map(item =>
              String(item.deviceId) === String(finished.deviceId)
                ? { ...item, ...finished.lastHit }
                : item
            );
            setPickInfo(finished.lastHit);
            setMappedDevices(updatedList);
            setSelectedDeviceId(finished.deviceId);
            setShowInspector(true);
            persistRef.current?.(
              updatedList,
              `Relocated ${finished.deviceId} to (${finished.lastHit.x}, ${finished.lastHit.y}, ${finished.lastHit.z})`
            );
          }
          return;
        }
        setSelectedDeviceId(finished.deviceId);
        setExpandedDeviceIds(prev => ({ ...prev, [String(finished.deviceId)]: true }));
        setShowInspector(true);
        return;
      }

      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > (isPinning ? 12 : 6)) return; // Ignore orbit/look drags

      getCanvasNdc(e.clientX, e.clientY);
      threeRef.current.raycaster.setFromCamera(ndc, camera);

      // 1. Check if clicking a 3D device marker (unless actively placing/relocating via click)
      if (!isPinning) {
        const hitGroup = findDeviceGroupHit();
        if (hitGroup?.userData?.deviceId) {
          const hitId = String(hitGroup.userData.deviceId);
          setSelectedDeviceId(hitId);
          setExpandedDeviceIds(prev => ({ ...prev, [hitId]: true }));
          setShowInspector(true);
          return;
        }
      }

      if ((curViewMode === 'fps' || curViewMode === 'tps') && !isPinning) {
        // Still allow inspecting terrain coordinate on click in FPS / TPS mode
        if (threeRef.current.meshes.length === 0) return;
        const hits = threeRef.current.raycaster.intersectObjects(threeRef.current.meshes, false);
        if (hits.length > 0) {
          const hit = hits[0];
          setPickInfo({
            meshName: hit.object?.name || 'TerrainNode',
            x: Number(hit.point.x.toFixed(3)),
            y: Number(hit.point.y.toFixed(3)),
            z: Number(hit.point.z.toFixed(3)),
          });
        }
        return;
      }

      // 2. Raycast against GLB structure mesh
      if (threeRef.current.meshes.length === 0) return;
      const meshHits = threeRef.current.raycaster.intersectObjects(threeRef.current.meshes, false);
      if (meshHits.length === 0) return;

      const hit = meshHits[0];
      const meshName = hit.object?.name || 'TerrainNode';
      const coords = {
        meshName,
        x: Number(hit.point.x.toFixed(3)),
        y: Number(hit.point.y.toFixed(3)),
        z: Number(hit.point.z.toFixed(3)),
      };
      setPickInfo(coords);

      // 3. If Pin/Relocate Mode is active & a device is chosen, place it at these 3D coordinates and save JSONB
      if (isPinning && allowEdit && targetDevId) {
        const updatedList = curDevices.map(item =>
          String(item.deviceId) === String(targetDevId)
            ? { ...item, ...coords }
            : item
        );
        setMappedDevices(updatedList);
        setPinMode(false);
        persistRef.current?.(updatedList, `Pinned ${targetDevId} at (${coords.x}, ${coords.y}, ${coords.z})`);
      }
    };

    const onWheelFps = (e) => {
      const mode = interactionStateRef.current.viewMode;
      if (mode !== 'fps' && mode !== 'tps') return;
      e.preventDefault();
      const maxDim = threeRef.current.maxDim || 100;
      if (mode === 'fps') {
        const fps = threeRef.current.fps;
        const step = Math.max(0.8, maxDim * 0.008);
        fps.eyeHeight = Math.max(2, Math.min(maxDim * 0.5, fps.eyeHeight - Math.sign(e.deltaY) * step));
      } else {
        const tps = threeRef.current.tps;
        const step = Math.max(2, maxDim * 0.015);
        tps.followDist = Math.max(maxDim * 0.028, Math.min(maxDim * 0.45, tps.followDist + Math.sign(e.deltaY) * step));
      }
    };

    const onKeyDown = (e) => {
      const mode = interactionStateRef.current.viewMode;
      if (mode !== 'fps' && mode !== 'tps') return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const code = e.code;
      if (code === 'Escape') {
        setViewMode('orbit');
        return;
      }
      if (
        code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD' ||
        code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' ||
        code === 'ShiftLeft' || code === 'ShiftRight' ||
        code === 'Space' || code === 'KeyE' || code === 'KeyQ' || code === 'KeyC'
      ) {
        if (code === 'Space' || code.startsWith('Arrow')) e.preventDefault();
        threeRef.current.fps.keys.add(code);
      }
    };

    const onKeyUp = (e) => {
      threeRef.current.fps.keys.delete(e.code);
    };

    const clearFpsKeys = () => {
      threeRef.current.fps.keys.clear();
      releaseActiveDrag();
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown, true);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', releaseActiveDrag);
    renderer.domElement.addEventListener('wheel', onWheelFps, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearFpsKeys);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    // Animation loop + FPS terrain walker + blinking hardware LEDs + smooth HUD badge projection
    let animId = null;
    const tempVec = new THREE.Vector3();
    const downRay = new THREE.Raycaster();
    const downOrigin = new THREE.Vector3();
    const downDir = new THREE.Vector3(0, -1, 0);
    const offLedColor = new THREE.Color(0x0f172a);
    const animate = (nowMs = 0) => {
      animId = requestAnimationFrame(animate);

      const tSec = nowMs * 0.001;
      const { blinkEnabled: shouldBlink, viewMode: curViewMode } = interactionStateRef.current;
      const targets = threeRef.current.blinkTargets;
      if (targets.length > 0) {
        for (let i = 0; i < targets.length; i++) {
          const item = targets[i];
          let level = item.shouldPulse ? 1 : 0.08;
          if (shouldBlink && item.shouldPulse) {
            const speed = item.speed || (item.isAlert ? 1.5 : 0.65);
            const wave = Math.sin((tSec * speed + item.phase) * Math.PI * 2);
            // Smooth heartbeat pulse colored directly by live device deformation/alert data
            level = wave > 0.1 ? Math.min(1, (wave - 0.1) / 0.35) : 0;
          }
          item.statusMat.color.copy(offLedColor).lerp(item.onColor, 0.14 + level * 0.86);
          item.statusMat.emissive.copy(item.onColor);
          item.statusMat.emissiveIntensity = 0.06 + level * (item.isSelected ? 2.3 : 1.85);
          item.ledHaloMat.color.copy(item.onColor);
          item.ledHaloMat.opacity = level * (item.isSelected ? 0.68 : 0.55);
          const haloScale = 0.75 + level * 0.52;
          item.ledHaloMesh.scale.setScalar(haloScale);
          item.ledMesh.scale.setScalar(0.92 + level * 0.18);
          item.ringMat.color.copy(item.onColor);
          item.ringMat.opacity = (item.isSelected ? 0.65 : 0.45) + level * 0.35;
        }
      }

      const dotSets = threeRef.current.connectionDotSets;
      if (dotSets && dotSets.length > 0) {
        const flowSpeed = 2.4;
        for (let i = 0; i < dotSets.length; i++) {
          const set = dotSets[i];
          const count = set.dots.length;
          for (let j = 0; j < count; j++) {
            const dot = set.dots[j];
            const wave = 0.5 + 0.5 * Math.sin((j / Math.max(1, count)) * Math.PI * 3 - tSec * flowSpeed + set.phase);
            dot.material.opacity = 0.25 + 0.72 * wave;
            dot.scale.setScalar(0.75 + 0.5 * wave);
          }
        }
      }

      if (curViewMode === 'fps' || curViewMode === 'tps') {
        const fps = threeRef.current.fps;
        const tps = threeRef.current.tps;
        const dt = fps.lastFrameMs ? Math.min(0.05, Math.max(0.001, (nowMs - fps.lastFrameMs) * 0.001)) : 0.016;
        fps.lastFrameMs = nowMs;

        const maxDim = threeRef.current.maxDim || 100;
        const center = threeRef.current.center;
        const keys = fps.keys;
        const isFast = keys.has('ShiftLeft') || keys.has('ShiftRight');
        const moveSpeed = Math.max(6, maxDim * 0.14) * (isFast ? 2.4 : 1);

        let forward = 0;
        let strafe = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;

        if (curViewMode === 'fps') {
          if (keys.has('Space') || keys.has('KeyE')) {
            fps.eyeHeight = Math.min(maxDim * 0.5, fps.eyeHeight + moveSpeed * 0.35 * dt);
          }
          if (keys.has('KeyC') || keys.has('KeyQ')) {
            fps.eyeHeight = Math.max(2, fps.eyeHeight - moveSpeed * 0.35 * dt);
          }

          if (forward !== 0 || strafe !== 0) {
            const len = Math.hypot(forward, strafe);
            const nf = forward / len;
            const ns = strafe / len;
            const sinY = Math.sin(fps.yaw);
            const cosY = Math.cos(fps.yaw);
            const dx = (-sinY * nf + cosY * ns) * moveSpeed * dt;
            const dz = (-cosY * nf - sinY * ns) * moveSpeed * dt;
            const bound = maxDim * 0.72;
            camera.position.x = Math.max(center.x - bound, Math.min(center.x + bound, camera.position.x + dx));
            camera.position.z = Math.max(center.z - bound, Math.min(center.z + bound, camera.position.z + dz));
          }

          if (threeRef.current.meshes.length > 0) {
            downOrigin.set(camera.position.x, center.y + maxDim * 2, camera.position.z);
            downRay.set(downOrigin, downDir);
            const gHits = downRay.intersectObjects(threeRef.current.meshes, false);
            if (gHits.length > 0) {
              const targetY = gHits[0].point.y + fps.eyeHeight;
              camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 10);
            }
          }

          camera.rotation.order = 'YXZ';
          camera.rotation.set(fps.pitch, fps.yaw, 0);

          if (fpsHudRef.current) {
            const hdg = Math.round((((-fps.yaw * 180) / Math.PI) % 360 + 360) % 360);
            fpsHudRef.current.textContent = `HDG ${String(hdg).padStart(3, '0')}° • ALT ${camera.position.y.toFixed(1)}m • EYE ${fps.eyeHeight.toFixed(1)}m`;
          }
        } else {
          // Third-Person View (TPS): terrain-following over-the-shoulder chase camera (no avatar mesh)
          if (forward !== 0 || strafe !== 0) {
            const len = Math.hypot(forward, strafe);
            const nf = forward / len;
            const ns = strafe / len;
            const sinY = Math.sin(tps.yaw);
            const cosY = Math.cos(tps.yaw);
            const dx = (-sinY * nf + cosY * ns) * moveSpeed * dt;
            const dz = (-cosY * nf - sinY * ns) * moveSpeed * dt;
            const bound = maxDim * 0.72;
            tps.avatarPos.x = Math.max(center.x - bound, Math.min(center.x + bound, tps.avatarPos.x + dx));
            tps.avatarPos.z = Math.max(center.z - bound, Math.min(center.z + bound, tps.avatarPos.z + dz));
          }

          if (threeRef.current.meshes.length > 0) {
            downOrigin.set(tps.avatarPos.x, center.y + maxDim * 2, tps.avatarPos.z);
            downRay.set(downOrigin, downDir);
            const gHits = downRay.intersectObjects(threeRef.current.meshes, false);
            if (gHits.length > 0) {
              tps.avatarPos.y += (gHits[0].point.y - tps.avatarPos.y) * Math.min(1, dt * 14);
            }
          }

          const lookFocusY = tps.avatarPos.y + (tps.focusOffsetY || Math.max(4, maxDim * 0.028));
          const horizDist = Math.cos(tps.pitch) * tps.followDist;
          const vertDist = Math.sin(tps.pitch) * tps.followDist;
          const camX = tps.avatarPos.x + Math.sin(tps.yaw) * horizDist;
          const camZ = tps.avatarPos.z + Math.cos(tps.yaw) * horizDist;
          let camY = lookFocusY + vertDist;

          if (threeRef.current.meshes.length > 0) {
            downOrigin.set(camX, center.y + maxDim * 2, camZ);
            downRay.set(downOrigin, downDir);
            const cHits = downRay.intersectObjects(threeRef.current.meshes, false);
            if (cHits.length > 0) {
              camY = Math.max(camY, cHits[0].point.y + Math.max(2.5, maxDim * 0.015));
            }
          }

          camera.position.set(camX, camY, camZ);
          camera.lookAt(tps.avatarPos.x, lookFocusY, tps.avatarPos.z);

          if (fpsHudRef.current) {
            const hdg = Math.round((((-tps.yaw * 180) / Math.PI) % 360 + 360) % 360);
            fpsHudRef.current.textContent = `HDG ${String(hdg).padStart(3, '0')}° • ALT ${tps.avatarPos.y.toFixed(1)}m • DIST ${tps.followDist.toFixed(0)}m`;
          }
        }
      } else {
        threeRef.current.fps.lastFrameMs = 0;
        controls.update();
      }

      renderer.render(scene, camera);

      const cw = renderer.domElement.clientWidth;
      const ch = renderer.domElement.clientHeight;
      const positions = threeRef.current.pinPositions;
      for (const devId of Object.keys(badgeRefs.current)) {
        const el = badgeRefs.current[devId];
        const pos = positions[devId];
        if (!el) continue;
        if (!pos) {
          el.style.display = 'none';
          continue;
        }
        tempVec.set(pos.x, pos.y, pos.z).project(camera);
        if (tempVec.z > 1 || tempVec.z < -1) {
          el.style.display = 'none';
          continue;
        }
        const sx = (tempVec.x * 0.5 + 0.5) * cw;
        const sy = (-tempVec.y * 0.5 + 0.5) * ch;
        el.style.display = 'flex';
        const halfW = (el.offsetWidth || 84) * 0.5 + 8;
        const fullH = (el.offsetHeight || 22) * 1.2 + 8;
        const clampedX = Math.max(halfW, Math.min(Math.max(halfW, cw - halfW), sx));
        const clampedY = Math.max(fullH, Math.min(Math.max(fullH, ch - 8), sy));
        const liftPct = el.dataset.compact === '1' ? '-115%' : '-132%';
        el.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, ${liftPct})`;
      }
    };
    animate();

    return () => {
      if (animId) cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown, true);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', releaseActiveDrag);
      renderer.domElement.removeEventListener('wheel', onWheelFps);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearFpsKeys);
      controls.dispose();
      envRenderTarget.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [twin?.id, twin?.glbUrl]);

  // Toggle wireframe mode on loaded GLB meshes
  useEffect(() => {
    threeRef.current.meshes.forEach(mesh => {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach(m => {
        if (m) m.wireframe = wireframe;
      });
    });
  }, [wireframe, loadState.status]);

  // Rebuild 3D GeoNexa InclinoX device models whenever mappedDevices / live telemetry / selection / model bounds update
  useEffect(() => {
    const threeState = threeRef.current;
    const group = threeState.markersGroup;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children.pop();
      child.traverse(o => {
        o.geometry?.dispose?.();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
          m?.map?.dispose?.();
          m?.dispose?.();
        });
      });
    }

    const { center, maxDim } = threeState;
    const baseScale = Math.max(0.55, maxDim * 0.022);
    const labelTexture = visibleMappedDevices.length > 0 ? createTiltmeterLabelTexture() : null;
    const sensorIconTextures = new Map();
    const nextPositions = {};
    const nextBlinkTargets = [];

    visibleMappedDevices.forEach((dev, idx) => {
      const id = String(dev.deviceId);
      const hasCoords = dev.x !== null && dev.x !== undefined && dev.y !== null && dev.y !== undefined && dev.z !== null && dev.z !== undefined;
      const sizeFactor =
        Number.isFinite(Number(dev.scale)) && Number(dev.scale) > 0
          ? Math.min(4, Math.max(0.25, Number(dev.scale)))
          : 1;
      const deviceScale = baseScale * sizeFactor;

      // Place pinned sensors at exact GLB coordinates; unpinned sensors in an orderly halo near model center
      let px, py, pz;
      if (hasCoords) {
        px = Number(dev.x);
        py = Number(dev.y);
        pz = Number(dev.z);
      } else {
        const angle = (idx / Math.max(1, visibleMappedDevices.length)) * Math.PI * 2;
        const radius = maxDim * 0.14;
        px = center.x + Math.cos(angle) * radius;
        py = center.y + maxDim * 0.08;
        pz = center.z + Math.sin(angle) * radius;
      }

      const live = liveDeviceById[id];
      const ledProfile = getDeviceDataLedProfile(live, legendMode);
      const isSelected = String(selectedDeviceId) === id;
      const statusColor = ledProfile.num;

      const isInstrumentNode = Boolean(live?.isInstrument || dev?.isInstrument);
      const effectiveScale = isInstrumentNode ? deviceScale * 0.54 : deviceScale;
      const sensorTypeStr = live?.type || dev?.sensorType || '';
      const sensorMeta = getInstrumentTypeMeta(sensorTypeStr);
      const sensorAccent = sensorMeta?.color || '#1d4ed8';
      let sensorIconTex = null;
      if (isInstrumentNode) {
        const texKey = `${sensorMeta?.icon || 'gauge'}:${sensorAccent}:${sensorTypeStr}`;
        if (!sensorIconTextures.has(texKey)) {
          sensorIconTextures.set(
            texKey,
            createSensorIconTopTexture(sensorMeta?.icon || 'gauge', sensorAccent, sensorMeta?.label || sensorTypeStr || 'SENSOR')
          );
        }
        sensorIconTex = sensorIconTextures.get(texKey);
      }
      const { deviceGroup, topHeight, focusHeight, blinkMeta } = isInstrumentNode
        ? buildInstrumentSensorGroup({
            scale: effectiveScale,
            isSelected,
            sensorType: sensorTypeStr,
            accentColor: new THREE.Color(sensorAccent).getHex(),
            iconTexture: sensorIconTex,
          })
        : buildTiltmeterDeviceGroup({
            scale: effectiveScale,
            statusColor,
            isSelected,
            labelTexture,
          });
      deviceGroup.position.set(px, py, pz);
      deviceGroup.rotation.y = 0.65;
      deviceGroup.userData = { deviceId: id, topHeight, focusHeight };

      if (blinkMeta) {
        nextBlinkTargets.push({
          ...blinkMeta,
          onColor: new THREE.Color(ledProfile.hex),
          isAlert: ledProfile.isAlert,
          speed: ledProfile.speed,
          shouldPulse: ledProfile.shouldPulse,
          isSelected,
          phase: idx * 0.37,
        });
      }

      group.add(deviceGroup);
      nextPositions[id] = { x: px, y: py + topHeight, z: pz, focusY: py + focusHeight, scale: sizeFactor };
    });

    threeState.pinPositions = nextPositions;
    threeState.blinkTargets = nextBlinkTargets;

    return () => {
      threeState.blinkTargets = [];
      labelTexture?.dispose?.();
      sensorIconTextures.forEach(tex => tex?.dispose?.());
      sensorIconTextures.clear();
    };
  }, [visibleMappedDevices, liveDeviceById, selectedDeviceId, loadState.status, legendMode]);

  // Render toggleable 3D connectivity dots between parent devices and their pinned child sensors
  useEffect(() => {
    const threeState = threeRef.current;
    const connGroup = threeState.connectionsGroup;
    if (!connGroup) return;

    const clearConnections = () => {
      while (connGroup.children.length > 0) {
        const child = connGroup.children.pop();
        child.traverse(o => {
          o.geometry?.dispose?.();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach(m => m?.dispose?.());
        });
      }
      threeState.connectionDotSets = [];
    };

    clearConnections();

    const { pinPositions, maxDim } = threeState;
    const baseScale = Math.max(0.55, (maxDim || 100) * 0.022);
    const dotRadius = Math.max(0.08, baseScale * 0.048);
    const sharedDotGeo = new THREE.SphereGeometry(dotRadius, 10, 10);
    const nextDotSets = [];

    projectDeviceTree.forEach(({ device, sensors }) => {
      const devId = String(device.id ?? device.deviceId);
      if (!connectionsByDevice[devId] || sensors.length === 0) return;

      const placedDev = mappedEntryById[devId];
      if (!placedDev) return;
      const devPin = pinPositions[String(placedDev.deviceId)];
      if (!devPin) return;

      const devAnchorPos = new THREE.Vector3(devPin.x, devPin.focusY ?? devPin.y, devPin.z);

      sensors.forEach((sensor, sIdx) => {
        const placedSensor = mappedEntryById[String(sensor.id)];
        if (!placedSensor) return;
        const sPin = pinPositions[String(placedSensor.deviceId)];
        if (!sPin) return;

        const sensorPos = new THREE.Vector3(sPin.x, sPin.focusY ?? sPin.y, sPin.z);
        const dist = sensorPos.distanceTo(devAnchorPos);
        if (dist < 0.01) return;

        const midPos = sensorPos.clone().add(devAnchorPos).multiplyScalar(0.5);
        midPos.y += Math.min(Math.max(baseScale * 2.5, (maxDim || 100) * 0.032), dist * 0.14);
        const curve = new THREE.QuadraticBezierCurve3(sensorPos, midPos, devAnchorPos);

        const dotColorHex = getInstrumentTypeMeta(sensor.type)?.color || '#38bdf8';
        const dotCount = Math.min(26, Math.max(14, Math.round(dist / Math.max(dotRadius * 14, 1))));
        const dots = [];
        for (let i = 1; i < dotCount; i++) {
          const t = i / dotCount;
          const pt = curve.getPointAt(t);
          const dotMat = new THREE.MeshBasicMaterial({
            color: dotColorHex,
            transparent: true,
            opacity: 0.85,
          });
          const dotMesh = new THREE.Mesh(sharedDotGeo, dotMat);
          dotMesh.position.copy(pt);
          connGroup.add(dotMesh);
          dots.push(dotMesh);
        }

        nextDotSets.push({ dots, phase: sIdx * 0.8 });
      });
    });

    if (nextDotSets.length === 0) {
      sharedDotGeo.dispose();
    }
    threeState.connectionDotSets = nextDotSets;

    return () => {
      clearConnections();
      sharedDotGeo.dispose();
    };
  }, [connectionsByDevice, projectDeviceTree, mappedEntryById, visibleMappedDevices, loadState.status, selectedDeviceId]);

  // Sync OrbitControls vs First-Person (FPS) vs Third-Person (TPS) camera placement
  useEffect(() => {
    const threeState = threeRef.current;
    const { controls, camera, center, maxDim, meshes, pinPositions, fps, tps } = threeState;
    if (!controls || !camera) return;

    if (viewMode === 'fps') {
      controls.enabled = false;
      fps.eyeHeight = Math.max(4, maxDim * 0.032);
      fps.keys.clear();
      fps.lastFrameMs = 0;

      const selectedPos = selectedDeviceId ? pinPositions[String(selectedDeviceId)] : null;
      const lookTarget = selectedPos
        ? new THREE.Vector3(selectedPos.x, selectedPos.focusY ?? selectedPos.y, selectedPos.z)
        : center.clone();

      const standDist = selectedPos ? Math.max(20, maxDim * 0.085) : Math.max(30, maxDim * 0.18);
      const spawnX = lookTarget.x + standDist * 0.65;
      const spawnZ = lookTarget.z + standDist * 0.78;
      let groundY = selectedPos ? (selectedPos.focusY ?? center.y) - maxDim * 0.02 : center.y;

      if (meshes.length > 0) {
        const downRay = new THREE.Raycaster(
          new THREE.Vector3(spawnX, center.y + maxDim * 2, spawnZ),
          new THREE.Vector3(0, -1, 0)
        );
        const hits = downRay.intersectObjects(meshes, false);
        if (hits.length > 0) {
          groundY = hits[0].point.y;
        }
      }

      camera.position.set(spawnX, groundY + fps.eyeHeight, spawnZ);
      const dx = lookTarget.x - camera.position.x;
      const dy = lookTarget.y - camera.position.y;
      const dz = lookTarget.z - camera.position.z;
      const horiz = Math.hypot(dx, dz) || 1;
      fps.yaw = Math.atan2(-dx, -dz);
      fps.pitch = Math.max(-1.25, Math.min(1.25, Math.atan2(dy, horiz)));
      camera.rotation.order = 'YXZ';
      camera.rotation.set(fps.pitch, fps.yaw, 0);
    } else if (viewMode === 'tps') {
      controls.enabled = false;
      fps.keys.clear();
      fps.lastFrameMs = 0;
      camera.rotation.order = 'XYZ';

      const selectedPos = selectedDeviceId ? pinPositions[String(selectedDeviceId)] : null;
      const targetPt = selectedPos
        ? new THREE.Vector3(selectedPos.x, selectedPos.focusY ?? selectedPos.y, selectedPos.z)
        : center.clone();

      let groundY = center.y;
      if (meshes.length > 0) {
        const hits = new THREE.Raycaster(
          new THREE.Vector3(targetPt.x, center.y + maxDim * 2, targetPt.z),
          new THREE.Vector3(0, -1, 0)
        ).intersectObjects(meshes, false);
        if (hits.length > 0) groundY = hits[0].point.y;
      }

      tps.avatarPos.set(targetPt.x, groundY, targetPt.z);
      tps.focusOffsetY = Math.max(4, maxDim * 0.028);
      tps.followDist = selectedPos ? Math.max(22, maxDim * 0.095) : Math.max(35, maxDim * 0.16);
      tps.pitch = 0.34;
      tps.yaw = 0.65;

      const lookY = groundY + tps.focusOffsetY;
      camera.position.set(
        targetPt.x + Math.sin(tps.yaw) * Math.cos(tps.pitch) * tps.followDist,
        lookY + Math.sin(tps.pitch) * tps.followDist,
        targetPt.z + Math.cos(tps.yaw) * Math.cos(tps.pitch) * tps.followDist
      );
      camera.lookAt(targetPt.x, lookY, targetPt.z);
    } else {
      fps.keys.clear();
      fps.isLooking = false;
      camera.rotation.order = 'XYZ';
      const forward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(fps.pitch, fps.yaw, 0, 'YXZ'));
      controls.target.copy(camera.position).addScaledVector(forward, Math.max(30, maxDim * 0.25));
      controls.enabled = true;
      controls.update();
    }
  }, [viewMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleResetView = () => {
    const { controls, camera, center, maxDim, meshes, fps, tps } = threeRef.current;
    if (!controls || !camera) return;
    if (viewMode === 'fps') {
      fps.eyeHeight = Math.max(4, maxDim * 0.032);
      const spawnX = center.x + maxDim * 0.16;
      const spawnZ = center.z + maxDim * 0.22;
      let groundY = center.y;
      if (meshes.length > 0) {
        const hits = new THREE.Raycaster(
          new THREE.Vector3(spawnX, center.y + maxDim * 2, spawnZ),
          new THREE.Vector3(0, -1, 0)
        ).intersectObjects(meshes, false);
        if (hits.length > 0) groundY = hits[0].point.y;
      }
      camera.position.set(spawnX, groundY + fps.eyeHeight, spawnZ);
      const dx = center.x - spawnX;
      const dz = center.z - spawnZ;
      fps.yaw = Math.atan2(-dx, -dz);
      fps.pitch = -0.06;
      camera.rotation.order = 'YXZ';
      camera.rotation.set(fps.pitch, fps.yaw, 0);
      return;
    }
    if (viewMode === 'tps') {
      let groundY = center.y;
      if (meshes.length > 0) {
        const hits = new THREE.Raycaster(
          new THREE.Vector3(center.x, center.y + maxDim * 2, center.z),
          new THREE.Vector3(0, -1, 0)
        ).intersectObjects(meshes, false);
        if (hits.length > 0) groundY = hits[0].point.y;
      }
      tps.avatarPos.set(center.x, groundY, center.z);
      tps.focusOffsetY = Math.max(4, maxDim * 0.028);
      tps.followDist = Math.max(35, maxDim * 0.16);
      tps.pitch = 0.34;
      tps.yaw = 0.65;
      return;
    }
    controls.target.copy(center);
    camera.position.set(center.x + maxDim * 0.42, center.y + maxDim * 0.36, center.z + maxDim * 0.52);
    controls.update();
  };

  const handleFocusDevice = (dev, { closeUp = false } = {}) => {
    const id = String(dev.deviceId);
    const live = liveDeviceById[id];
    const isInstrumentNode = Boolean(live?.isInstrument || dev?.isInstrument);
    setSelectedDeviceId(id);
    if (!isInstrumentNode) {
      setExpandedDeviceIds(prev => ({
        ...prev,
        [id]: true,
      }));
    }
    setShowInspector(true);
    const pos = threeRef.current.pinPositions[id];
    const { controls, camera, maxDim, center, meshes, fps, tps } = threeRef.current;
    if (pos && controls && camera) {
      const sizeFactor = pos.scale || 1;
      const fy = pos.focusY ?? pos.y;
      const baseScale = Math.max(0.55, (maxDim || 100) * 0.022);
      const nodeScale = baseScale * sizeFactor * (isInstrumentNode ? 0.46 : 1);
      if (viewMode === 'fps') {
        const dist = Math.max(4, nodeScale * (closeUp ? 3.2 : 6.0));
        const sx = pos.x + dist * 0.65;
        const sz = pos.z + dist * 0.78;
        let groundY = fy - maxDim * 0.02;
        if (meshes.length > 0) {
          const hits = new THREE.Raycaster(
            new THREE.Vector3(sx, center.y + maxDim * 2, sz),
            new THREE.Vector3(0, -1, 0)
          ).intersectObjects(meshes, false);
          if (hits.length > 0) groundY = hits[0].point.y;
        }
        camera.position.set(sx, groundY + fps.eyeHeight, sz);
        const dx = pos.x - sx;
        const dy = fy - camera.position.y;
        const dz = pos.z - sz;
        fps.yaw = Math.atan2(-dx, -dz);
        fps.pitch = Math.max(-1.25, Math.min(1.25, Math.atan2(dy, Math.hypot(dx, dz) || 1)));
        camera.rotation.order = 'YXZ';
        camera.rotation.set(fps.pitch, fps.yaw, 0);
        return;
      }
      if (viewMode === 'tps') {
        let groundY = fy - maxDim * 0.02;
        if (meshes.length > 0) {
          const hits = new THREE.Raycaster(
            new THREE.Vector3(pos.x, center.y + maxDim * 2, pos.z),
            new THREE.Vector3(0, -1, 0)
          ).intersectObjects(meshes, false);
          if (hits.length > 0) groundY = hits[0].point.y;
        }
        tps.avatarPos.set(pos.x, groundY, pos.z);
        tps.followDist = Math.max(6, nodeScale * (closeUp ? 3.5 : 7.0));
        return;
      }
      const dist = Math.max(1.5, nodeScale * (closeUp ? 2.8 : 5.2));
      controls.target.set(pos.x, fy, pos.z);
      camera.position.set(pos.x + dist * 0.62, fy + dist * 0.58, pos.z + dist * 0.76);
      controls.update();
    }
  };

  const handleStepZoom = (factor) => {
    const { controls, camera } = threeRef.current;
    if (!controls || !camera || viewMode !== 'orbit') return;
    const offset = camera.position.clone().sub(controls.target);
    const nextDist = Math.max(
      controls.minDistance || 0.25,
      Math.min(controls.maxDistance || 5000, offset.length() * factor)
    );
    offset.setLength(nextDist);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  };

  const handleAddSensorToTwin = async (sensorId) => {
    if (!sensorId) return;
    const found = allDevices.find(d => String(d.id ?? d.deviceId) === String(sensorId));
    if (!found) return;
    const resolvedId = String(found.id ?? found.deviceId);
    if (mappedDevices.some(m => String(m.deviceId) === resolvedId)) {
      setSelectedDeviceId(resolvedId);
      setPinMode(true);
      return;
    }
    const nextList = [
      ...mappedDevices,
      {
        deviceId: resolvedId,
        name: found.name || resolvedId,
        siteId: found.siteId || null,
        isInstrument: Boolean(found.isInstrument),
        sensorType: found.type || null,
        associatedDeviceId: found.associatedDeviceId || null,
        meshName: null,
        x: null,
        y: null,
        z: null,
        scale: 1,
      },
    ];
    setMappedDevices(nextList);
    setSelectedDeviceId(resolvedId);
    setPinMode(true);
    await persistDevicesJsonb(nextList, `Added ${found.name || resolvedId} — click on the 3D model to pin its spot`);
  };

  const handleDeviceScaleChange = (deviceId, rawScale, immediate = false) => {
    const clamped = Number(Math.min(4, Math.max(0.25, Number(rawScale) || 1)).toFixed(2));
    const updatedList = mappedDevices.map(item =>
      String(item.deviceId) === String(deviceId)
        ? { ...item, scale: clamped }
        : item
    );
    setMappedDevices(updatedList);
    if (sizeCommitTimerRef.current) {
      clearTimeout(sizeCommitTimerRef.current);
      sizeCommitTimerRef.current = null;
    }
    const commit = () => persistDevicesJsonb(updatedList, `Device ${deviceId} size set to ${clamped}x`);
    if (immediate) {
      commit();
    } else {
      sizeCommitTimerRef.current = setTimeout(commit, 350);
    }
  };

  const handleNudgeDevice = async (deviceId, axis, deltaSign) => {
    const step = Number(Math.max(0.5, Math.round((threeRef.current.maxDim || 100) * 0.005 * 10) / 10));
    const delta = deltaSign * step;
    const { center, maxDim } = threeRef.current;
    const updatedList = mappedDevices.map(item => {
      if (String(item.deviceId) !== String(deviceId)) return item;
      const baseX = item.x !== null && item.x !== undefined ? Number(item.x) : Number(center.x.toFixed(3));
      const baseY = item.y !== null && item.y !== undefined ? Number(item.y) : Number((center.y + maxDim * 0.08).toFixed(3));
      const baseZ = item.z !== null && item.z !== undefined ? Number(item.z) : Number(center.z.toFixed(3));
      const next = {
        ...item,
        meshName: item.meshName || 'ManualShift',
        x: axis === 'x' ? Number((baseX + delta).toFixed(3)) : baseX,
        y: axis === 'y' ? Number((baseY + delta).toFixed(3)) : baseY,
        z: axis === 'z' ? Number((baseZ + delta).toFixed(3)) : baseZ,
      };
      return next;
    });
    setMappedDevices(updatedList);
    const moved = updatedList.find(m => String(m.deviceId) === String(deviceId));
    if (moved) {
      await persistDevicesJsonb(updatedList, `Shifted ${deviceId} to (${moved.x}, ${moved.y}, ${moved.z})`);
    }
  };

  const handleRemoveSensorFromTwin = async (deviceId) => {
    const nextList = mappedDevices.filter(m => String(m.deviceId) !== String(deviceId));
    setMappedDevices(nextList);
    if (String(selectedDeviceId) === String(deviceId)) {
      setSelectedDeviceId('');
      setPinMode(false);
    }
    await persistDevicesJsonb(nextList, `Removed ${deviceId} from Digital Twin`);
  };

  return (
    <div className="twin-modern-ui relative flex flex-col h-[calc(100vh-5.5rem)] min-h-[560px] gap-3">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-2.5 shadow-xs shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to List
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">{twin?.name}</h2>
            <p className="text-[11px] text-slate-500 truncate">
              {twin?.Organization?.name || `Org #${twin?.organizationId || '-'}`} &bull;{' '}
              {twin?.Project?.name || `Project #${twin?.projectId || '-'}`} &bull;{' '}
              {twin?.Site?.name || twin?.location || 'Location'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {saveFeedback?.text && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold text-[11px] ${
                saveFeedback.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {saveFeedback.text}
            </span>
          )}
          {savingPins && (
            <span className="text-[11px] text-blue-600 font-semibold">Saving…</span>
          )}
          {loadState.status === 'loading' && (
            <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 font-semibold text-[11px]">
              Loading {loadState.progress > 0 ? `${loadState.progress}%` : '3D Model…'}
            </span>
          )}
          {loadState.status === 'error' && (
            <span className="px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-red-700 font-semibold text-[11px]">
              {loadState.error || 'Model load error'}
            </span>
          )}
          <select
            value={selectedParam}
            onChange={e => setSelectedParam(e.target.value)}
            className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white text-[11.5px] font-semibold text-slate-800 focus:outline-none focus:border-blue-500 cursor-pointer"
            title="Active telemetry metric displayed on 3D sensor labels"
          >
            {PARAMETERS.map(p => (
              <option key={p.key} value={p.key}>{p.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowDataDrawer(v => !v)}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border text-[11.5px] font-semibold cursor-pointer transition-colors ${
              showDataDrawer
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-white border-slate-200 text-slate-800 hover:bg-blue-50 hover:border-blue-200'
            }`}
            title="Toggle Live Telemetry Graph & Table Drawer"
          >
            <LineChart className="w-3.5 h-3.5" />
            <span>Graph &amp; Table</span>
          </button>
          <button
            type="button"
            onClick={() => setShowInspector(v => !v)}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border text-[11.5px] font-semibold cursor-pointer transition-colors ${
              showInspector
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-200 text-slate-800 hover:bg-blue-50 hover:border-blue-200'
            }`}
            title="Toggle Project Devices & Sensors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Devices ({projectDeviceTree.length})</span>
            {unplacedProjectCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                  showInspector ? 'bg-blue-500 text-white' : 'bg-blue-50 text-blue-700 border border-blue-200'
                }`}
              >
                +{unplacedProjectCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main Split Workspace: Full-Width 3D GLB Canvas (+ Optional Inspector Drawer) */}
      <div className="flex-1 flex flex-col lg:flex-row gap-3 min-h-0">
        {/* Left Inspector Drawer (Hidden by default on load) */}
        {showInspector && (
        <aside className="w-full lg:w-[316px] shrink-0 bg-white border border-slate-200/80 rounded-2xl shadow-sm flex flex-col overflow-hidden">
          {/* Sleek Drawer Header */}
          <div className="px-4 py-3 border-b border-slate-100 flex items-start justify-between gap-2 bg-white">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-[13px] font-semibold text-slate-900 tracking-tight">
                  Devices &amp; Sensors
                </h3>
                <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-[10px] font-medium text-slate-600 tabular-nums">
                  {projectDeviceTree.length}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400 truncate">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{twin?.Site?.name || twin?.location || 'No site location'}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowInspector(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
              title="Close Inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Slim Quick Focus Bar (shown when placed items exist) */}
          {visibleMappedDevices.length > 0 && (
            <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/40 flex items-center gap-2">
              <select
                value={selectedDeviceId}
                onChange={e => {
                  const id = e.target.value;
                  setSelectedDeviceId(id);
                  const found = visibleMappedDevices.find(m => String(m.deviceId) === String(id));
                  if (found) handleFocusDevice(found);
                }}
                className="flex-1 min-w-0 h-7.5 px-2.5 rounded-lg border border-slate-200/90 bg-white text-[11.5px] font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                title="Focus 3D camera on a placed device or sensor"
              >
                <option value="">All active ({visibleMappedDevices.length})</option>
                {visibleMappedDevices.map(m => (
                  <option key={m.deviceId} value={m.deviceId}>
                    {m.name || m.deviceId}
                  </option>
                ))}
              </select>
              {canEdit && selectedDeviceId && (
                <button
                  type="button"
                  onClick={() => setPinMode(p => !p)}
                  className={`h-7.5 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                    pinMode
                      ? 'bg-orange-500 text-white hover:bg-orange-600'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                  title="Click on the 3D terrain to place or relocate"
                >
                  <Crosshair className="w-3 h-3" />
                  <span>{pinMode ? 'Cancel' : 'Move'}</span>
                </button>
              )}
            </div>
          )}

          {/* Scrollable Project Devices with Collapsible Sensor Dropdowns */}
          <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50/30">
            {projectDeviceTree.length === 0 && standaloneSensors.length === 0 ? (
              <div className="p-5 text-[12px] text-slate-400 text-center leading-relaxed">
                No devices are assigned to this project/site yet.
              </div>
            ) : (
              <div className="p-3 space-y-2.5">
                {projectDeviceTree.map(({ device, sensors }) => {
                  const devId = String(device.id ?? device.deviceId);
                  const placedDev = mappedEntryById[devId];
                  const isDevPinned = Boolean(
                    placedDev && placedDev.x !== null && placedDev.y !== null && placedDev.z !== null
                  );
                  const isDevSelected = Boolean(placedDev && String(selectedDeviceId) === String(placedDev.deviceId));
                  const metricStr = extractMetricDisplay(device, selectedParam);
                  const isExpanded = Boolean(expandedDeviceIds[devId]);
                  const pinnedChildCount = sensors.filter(s => {
                    const entry = mappedEntryById[String(s.id)];
                    return entry && entry.x !== null && entry.y !== null && entry.z !== null;
                  }).length;

                  return (
                    <div
                      key={devId}
                      className={`rounded-xl border overflow-hidden transition-all bg-white ${
                        isDevSelected
                          ? 'border-blue-500/80 ring-2 ring-blue-500/15 shadow-xs'
                          : 'border-slate-200/85 hover:border-slate-300 shadow-2xs'
                      }`}
                    >
                      {/* Clean Device Header Row */}
                      <div
                        onClick={() => {
                          if (placedDev) {
                            handleFocusDevice(placedDev);
                          } else {
                            setExpandedDeviceIds(prev => ({ ...prev, [devId]: !prev[devId] }));
                          }
                        }}
                        className="group px-3.5 py-3 cursor-pointer hover:bg-slate-50/50 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative w-8 h-8 rounded-lg bg-slate-100/90 border border-slate-200/70 flex items-center justify-center text-slate-700 shrink-0">
                              <Cpu className="w-4 h-4" />
                              <span
                                className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                                  isDevPinned
                                    ? 'bg-emerald-500'
                                    : placedDev
                                    ? 'bg-amber-500'
                                    : 'bg-slate-300'
                                }`}
                                title={isDevPinned ? 'Pinned on 3D' : placedDev ? 'Unpinned' : 'Not placed'}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-semibold text-slate-900 leading-snug truncate">
                                {device.name || devId}
                              </div>
                              <div className="text-[10.5px] text-slate-400 font-medium truncate">
                                {device.deviceModel ? `${device.deviceModel} · ${devId}` : devId}
                              </div>
                            </div>
                          </div>

                          {placedDev ? (
                            <span className="font-mono text-[11px] font-semibold text-slate-700 bg-slate-100/90 px-2 py-0.5 rounded-md tabular-nums shrink-0">
                              {metricStr}
                            </span>
                          ) : (
                            canEdit && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddSensorToTwin(devId);
                                }}
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                Place
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      {/* Sleek Action & Sensor Expand Bar */}
                      {(sensors.length > 0 || placedDev) && (
                        <div className="border-t border-slate-100 px-3 py-1.5 flex items-center justify-between gap-2 bg-white">
                          {sensors.length > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDeviceIds(prev => ({
                                  ...prev,
                                  [devId]: !prev[devId],
                                }))
                              }
                              className="inline-flex items-center gap-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                              )}
                              <span>Sensors ({sensors.length})</span>
                              <span className="text-[10px] text-slate-400 tabular-nums">
                                {pinnedChildCount}/{sensors.length}
                              </span>
                            </button>
                          ) : (
                            <span className="text-[10.5px] text-slate-400">
                              {isDevPinned ? 'Pinned on 3D' : 'Unpinned'}
                            </span>
                          )}

                          <div className="flex items-center gap-1 shrink-0">
                            {sensors.length > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConnectionsByDevice(prev => ({
                                    ...prev,
                                    [devId]: !prev[devId],
                                  }));
                                }}
                                className={`inline-flex items-center gap-1 h-6 px-2 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors ${
                                  connectionsByDevice[devId]
                                    ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                                }`}
                                title="Toggle 3D connectivity dots between device and sensors"
                              >
                                <Share2 className="w-3 h-3" />
                                <span>Links</span>
                              </button>
                            )}
                            {placedDev && canEdit && (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedDeviceId(String(placedDev.deviceId));
                                    setPinMode(true);
                                  }}
                                  className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition-colors"
                                  title={isDevPinned ? 'Relocate device on 3D' : 'Pin device on 3D'}
                                >
                                  <Move className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveSensorFromTwin(String(placedDev.deviceId));
                                  }}
                                  className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
                                  title="Remove device from 3D"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}

                          {isExpanded && sensors.length > 0 && (
                            <div className="divide-y divide-slate-100 border-t border-slate-100 bg-white">
                              {sensors.map(sensor => {
                                const sId = String(sensor.id);
                                const placedSensor = mappedEntryById[sId];
                                const placedId = placedSensor ? String(placedSensor.deviceId) : sId;
                                const isSensorPinned = Boolean(
                                  placedSensor &&
                                    placedSensor.x !== null &&
                                    placedSensor.y !== null &&
                                    placedSensor.z !== null
                                );
                                const isSensorSelected = Boolean(
                                  placedSensor && String(selectedDeviceId) === placedId
                                );
                                const sMetric = extractMetricDisplay(sensor, selectedParam);

                                return (
                                  <div
                                    key={sId}
                                    onClick={() => {
                                      if (placedSensor) handleFocusDevice(placedSensor);
                                    }}
                                    className={`group/item px-3.5 py-2.5 transition-colors flex items-center justify-between gap-2.5 ${
                                      placedSensor ? 'cursor-pointer' : ''
                                    } ${
                                      isSensorSelected
                                        ? 'bg-blue-50/70 border-l-2 border-l-blue-600'
                                        : 'hover:bg-slate-50/80'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <InstrumentIcon type={sensor.type} size="sm" />
                                      <div className="min-w-0">
                                        <div className="text-[12px] font-semibold text-slate-900 truncate">
                                          {sId}
                                        </div>
                                        <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 truncate">
                                          <span className="truncate">{sensor.type}</span>
                                          <span className="text-slate-300">&bull;</span>
                                          <span
                                            className={
                                              isSensorPinned
                                                ? 'text-emerald-600 font-medium'
                                                : placedSensor
                                                ? 'text-amber-600 font-medium'
                                                : 'text-slate-400'
                                            }
                                          >
                                            {isSensorPinned ? 'Pinned' : placedSensor ? 'Unpinned' : 'Ready'}
                                          </span>
                                        </div>
                                      </div>
                                    </div>

                                    {!placedSensor ? (
                                      canEdit && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleAddSensorToTwin(sId);
                                          }}
                                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10.5px] font-semibold shrink-0 cursor-pointer"
                                        >
                                          <Plus className="w-3 h-3" />
                                          Place
                                        </button>
                                      )
                                    ) : (
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span className="font-mono text-[11px] font-semibold text-slate-700">
                                          {sMetric}
                                        </span>
                                        {canEdit && (
                                          <div className="flex items-center gap-0.5 opacity-65 group-hover/item:opacity-100">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedDeviceId(placedId);
                                                setPinMode(true);
                                              }}
                                              className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                                              title={isSensorPinned ? 'Relocate sensor on 3D' : 'Pin sensor on 3D'}
                                            >
                                              <Move className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleRemoveSensorFromTwin(placedId);
                                              }}
                                              className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                              title="Remove sensor from 3D"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                    </div>
                  );
                })}

                {standaloneSensors.length > 0 && standaloneSensors.map(sensor => {
                  const sId = String(sensor.id);
                  const placedSensor = mappedEntryById[sId];
                  const placedId = placedSensor ? String(placedSensor.deviceId) : sId;
                  const isSensorPinned = Boolean(
                    placedSensor &&
                      placedSensor.x !== null &&
                      placedSensor.y !== null &&
                      placedSensor.z !== null
                  );
                  return (
                    <div
                      key={sId}
                      onClick={() => {
                        if (placedSensor) handleFocusDevice(placedSensor);
                      }}
                      className="px-3 py-2.5 rounded-xl border border-slate-200/90 bg-white flex items-center justify-between gap-2 cursor-pointer hover:border-blue-300"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <InstrumentIcon type={sensor.type} size="sm" />
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-semibold text-slate-900 truncate">
                            {sensor.name || sId}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 truncate">
                            {sensor.type} · {sId}
                          </div>
                        </div>
                      </div>
                      {!placedSensor ? (
                        canEdit && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAddSensorToTwin(sId);
                            }}
                            className="inline-flex items-center gap-1 h-6.5 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10.5px] font-semibold shrink-0 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Place
                          </button>
                        )
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          <span className={`text-[10px] font-mono ${isSensorPinned ? 'text-emerald-700' : 'text-amber-600'}`}>
                            {isSensorPinned ? 'Pinned' : 'Unpinned'}
                          </span>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedDeviceId(placedId);
                                  setPinMode(true);
                                }}
                                className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                                title={isSensorPinned ? 'Relocate sensor on 3D' : 'Pin sensor on 3D'}
                              >
                                <Move className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveSensorFromTwin(placedId);
                                }}
                                className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                title="Remove sensor from 3D"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Clean Pinned Footer */}
          <div className="shrink-0 bg-slate-50/80 border-t border-slate-100 px-3.5 py-2 space-y-0.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-500">Status</span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {loadState.status === 'loading' ? 'Loading…' : loadState.status === 'error' ? 'Error' : 'Ready'}
              </span>
            </div>
            <div
              ref={hoverReadoutRef}
              className="text-[10.5px] font-mono text-slate-500 truncate"
            >
              {pickInfo
                ? `${(pickInfo.meshName || 'Terrain').replaceAll('_', ' ')} (${pickInfo.x}, ${pickInfo.y}, ${pickInfo.z})`
                : 'Hover surface to inspect coordinates'}
            </div>
          </div>
        </aside>
        )}

        {/* Main 3D GLB Viewport */}
        <div
          className={`flex-1 relative rounded-2xl overflow-hidden border border-slate-200 shadow-inner min-h-[420px] ${
            bgTheme === 'dark' ? 'bg-[#090d16]' : 'bg-white'
          }`}
          style={{
            backgroundColor: bgTheme === 'dark' ? '#090d16' : '#ffffff',
            backgroundImage:
              bgTheme === 'dark'
                ? 'linear-gradient(to right, rgba(255, 255, 255, 0.19) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.19) 1px, transparent 1px)'
                : 'linear-gradient(to right, rgba(139, 69, 19, 0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(139, 69, 19, 0.28) 1px, transparent 1px)',
            backgroundSize: '12px 12px',
          }}
        >
          <div
            ref={containerRef}
            className={`w-full h-full ${pinMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
          />

          {/* Floating 3D Sensor HUD Badges */}
          {showLabels &&
            visibleMappedDevices.map(dev => {
              const id = String(dev.deviceId);
              const live = liveDeviceById[id];
              const isSel = String(selectedDeviceId) === id;
              const isPinned = dev.x !== null && dev.y !== null && dev.z !== null;
              const metricStr = extractMetricDisplay(live, selectedParam);
              const ledProfile = getDeviceDataLedProfile(live, legendMode);
              const isInstrumentBadge = Boolean(live?.isInstrument || dev?.isInstrument);
              const badgeIconType = isInstrumentBadge ? (live?.type || dev?.sensorType || 'Crackmeter') : null;
              const compactLabel = isInstrumentBadge
                ? normalizeLegacyInstrumentId(live?.id || id)
                : (dev.name || id);
              return (
                <button
                  key={id}
                  type="button"
                  data-compact={isInstrumentBadge ? '1' : '0'}
                  ref={el => {
                    if (el) badgeRefs.current[id] = el;
                    else delete badgeRefs.current[id];
                  }}
                  onClick={() => handleFocusDevice(dev)}
                  style={{ display: 'none', position: 'absolute', top: 0, left: 0 }}
                  className={`z-10 backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap border ${
                    isInstrumentBadge
                      ? `relative flex-col items-start px-2.5 py-1.5 rounded-xl border-white/85 shadow-xl ${
                          isSel
                            ? 'bg-orange-600/90 text-white'
                            : ledProfile.isAlert
                            ? 'bg-rose-950/90 text-white hover:bg-rose-900'
                            : 'bg-slate-900/82 text-white hover:bg-slate-900/95'
                        }`
                      : `items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold shadow-xl ${
                          isSel
                            ? 'bg-orange-500/95 border-orange-300 text-white'
                            : isPinned
                            ? 'bg-slate-900/90 border-slate-600/80 text-white hover:bg-slate-800'
                            : 'bg-slate-900/90 border-amber-400/70 text-amber-200 hover:bg-slate-800'
                        }`
                  }`}
                >
                  {isInstrumentBadge ? (
                    <>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${blinkEnabled && ledProfile.shouldPulse ? 'animate-pulse' : ''}`}
                          style={{
                            backgroundColor: ledProfile.hex,
                            boxShadow: ledProfile.shouldPulse ? `0 0 6px ${ledProfile.hex}` : 'none',
                          }}
                        />
                        {badgeIconType && <InstrumentIcon type={badgeIconType} size="xs" variant="badge" />}
                        <span className="text-[11px] font-bold tracking-tight leading-none">{compactLabel}</span>
                      </div>
                      <div className="mt-0.5 pl-0.5 font-mono text-[10px] font-semibold text-emerald-300 leading-tight">
                        &Delta;: {metricStr}
                      </div>
                      <span
                        className={`pointer-events-none absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-2.5 h-2.5 rotate-45 border-r border-b border-white/85 ${
                          isSel ? 'bg-orange-600/90' : ledProfile.isAlert ? 'bg-rose-950/90' : 'bg-slate-900/90'
                        }`}
                      />
                    </>
                  ) : (
                    <>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${blinkEnabled && ledProfile.shouldPulse ? 'animate-pulse' : ''}`}
                        style={{
                          backgroundColor: ledProfile.hex,
                          boxShadow: ledProfile.shouldPulse ? `0 0 6px ${ledProfile.hex}` : 'none',
                        }}
                      />
                      <span>{compactLabel}</span>
                      <span className="font-mono text-sky-200">{metricStr}</span>
                    </>
                  )}
                </button>
              );
            })}

          {/* Pinning Banner Prompt */}
          {pinMode && selectedDeviceId && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold shadow-xl">
              <Crosshair className="w-4 h-4 animate-pulse" />
              <span>Click anywhere on the 3D GLB model to place {selectedDeviceId}</span>
              <button
                type="button"
                onClick={() => setPinMode(false)}
                className="ml-1 p-0.5 rounded hover:bg-orange-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* First-Person (FPS) / Third-Person (TPS) View HUD Label + Controls Legend */}
          {(viewMode === 'fps' || viewMode === 'tps') && (
            <>
              <div
                className={`absolute top-3 left-3 z-20 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 backdrop-blur-md border text-white shadow-xl ${
                  viewMode === 'fps' ? 'border-sky-400/50' : 'border-orange-400/60'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full animate-pulse ${
                    viewMode === 'fps' ? 'bg-sky-400' : 'bg-orange-400'
                  }`}
                />
                <span
                  className={`text-[11px] font-extrabold tracking-wide uppercase ${
                    viewMode === 'fps' ? 'text-sky-300' : 'text-orange-300'
                  }`}
                >
                  {viewMode === 'fps' ? 'First-Person View (FPS)' : 'Third-Person View (TPS)'}
                </span>
                <span
                  ref={fpsHudRef}
                  className="text-[10px] font-mono text-slate-200 border-l border-slate-700 pl-2"
                >
                  HDG 000&deg; &bull; ALT 0.0m
                </span>
                <button
                  type="button"
                  onClick={() => setViewMode('orbit')}
                  className="ml-1 px-2 py-0.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-[10px] font-bold text-white cursor-pointer"
                >
                  Exit
                </button>
              </div>

              {/* Minimal FPS Center Reticle (First-Person only) */}
              {viewMode === 'fps' && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                  <div className="relative w-5 h-5 opacity-75">
                    <span className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-slate-900/70 shadow-[0_0_2px_#fff]" />
                    <span className="absolute top-1/2 left-0 right-0 h-px -translate-y-1/2 bg-slate-900/70 shadow-[0_0_2px_#fff]" />
                    <span className="absolute left-1/2 top-1/2 w-1.5 h-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-sky-400 bg-white/80" />
                  </div>
                </div>
              )}

              {/* Compact Bottom-Left Walker Controls Strip */}
              <div className="pointer-events-none absolute bottom-3 left-3 z-20 px-3 py-1.5 rounded-xl bg-slate-900/85 backdrop-blur-md border border-slate-700 text-[10px] font-medium text-slate-200 shadow-lg">
                <span className={`font-bold ${viewMode === 'fps' ? 'text-sky-300' : 'text-orange-300'}`}>Drag</span>{' '}
                {viewMode === 'fps' ? 'Look' : 'Orbit View'} &bull;{' '}
                <span className={`font-bold ${viewMode === 'fps' ? 'text-sky-300' : 'text-orange-300'}`}>WASD / Arrows</span>{' '}
                {viewMode === 'fps' ? 'Walk' : 'Move'} &bull;{' '}
                <span className={`font-bold ${viewMode === 'fps' ? 'text-sky-300' : 'text-orange-300'}`}>Shift</span> Sprint &bull;{' '}
                <span className={`font-bold ${viewMode === 'fps' ? 'text-sky-300' : 'text-orange-300'}`}>
                  {viewMode === 'fps' ? 'Scroll / Q·E' : 'Scroll'}
                </span>{' '}
                {viewMode === 'fps' ? 'Eye Height' : 'Zoom'} &bull;{' '}
                <span className={`font-bold ${viewMode === 'fps' ? 'text-sky-300' : 'text-orange-300'}`}>Esc</span> Orbit
              </div>
            </>
          )}

          {/* Top-Right 3D Viewport Controls */}
          <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center justify-end gap-1.5">
            <div className="inline-flex items-center rounded-xl bg-white/95 border border-slate-200 shadow-md p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('orbit')}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  viewMode === 'orbit' ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
                title="Standard Orbit Overview Camera"
              >
                Orbit
              </button>
              <button
                type="button"
                onClick={() => setViewMode(m => (m === 'fps' ? 'orbit' : 'fps'))}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  viewMode === 'fps' ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
                title="First-Person View (FPS)"
              >
                <Compass className={`w-3 h-3 ${viewMode === 'fps' ? 'text-white' : 'text-sky-600'}`} />
                FPS
              </button>
              <button
                type="button"
                onClick={() => setViewMode(m => (m === 'tps' ? 'orbit' : 'tps'))}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  viewMode === 'tps' ? 'bg-orange-500 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
                title="Third-Person View (TPS)"
              >
                <User className={`w-3 h-3 ${viewMode === 'tps' ? 'text-white' : 'text-orange-500'}`} />
                TPS
              </button>
            </div>
            <button
              type="button"
              onClick={() => setBgTheme(t => (t === 'light' ? 'dark' : 'light'))}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold shadow-md cursor-pointer transition-colors ${
                bgTheme === 'dark'
                  ? 'bg-slate-900 text-white border-slate-700 hover:bg-slate-800'
                  : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
              }`}
              title="Toggle Black (Dark) / White (Light) viewport background"
            >
              <span
                className="w-3.5 h-3.5 rounded-[3px] border border-slate-400 shrink-0"
                style={{ background: 'linear-gradient(135deg, #090d16 50%, #ffffff 50%)' }}
              />
              {bgTheme === 'dark' ? 'Dark' : 'Light'}
            </button>
            <button
              type="button"
              onClick={() => setBlinkEnabled(v => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold shadow-md cursor-pointer ${
                blinkEnabled
                  ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                  : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
              }`}
              title="Toggle blinking status lights on 3D devices"
            >
              <Zap className={`w-3.5 h-3.5 ${blinkEnabled ? 'animate-pulse' : 'text-slate-400'}`} />
              Blink
            </button>
            <button
              type="button"
              onClick={() => {
                const anyActive = Object.values(connectionsByDevice).some(Boolean);
                if (anyActive) {
                  setConnectionsByDevice({});
                } else {
                  const next = {};
                  projectDeviceTree.forEach(({ device, sensors }) => {
                    if (sensors.length > 0) next[String(device.id ?? device.deviceId)] = true;
                  });
                  setConnectionsByDevice(next);
                }
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold shadow-md cursor-pointer transition-colors ${
                Object.values(connectionsByDevice).some(Boolean)
                  ? 'bg-sky-600 text-white border-sky-600 hover:bg-sky-700'
                  : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
              }`}
              title="Toggle 3D connectivity dots between devices and their sensors"
            >
              <Share2 className="w-3.5 h-3.5" />
              Connections
            </button>
            <button
              type="button"
              onClick={() => setShowLabels(v => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/95 hover:bg-white text-slate-800 border border-slate-200 text-[11px] font-bold shadow-md cursor-pointer"
              title="Toggle 3D sensor labels"
            >
              {showLabels ? <Eye className="w-3.5 h-3.5 text-blue-600" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
              Labels
            </button>
            <button
              type="button"
              onClick={() => setWireframe(w => !w)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold shadow-md cursor-pointer ${
                wireframe ? 'bg-blue-600 text-white border-blue-600' : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
              }`}
              title="Toggle 3D mesh wireframe"
            >
              <Layers className="w-3.5 h-3.5" />
              Mesh
            </button>
            <button
              type="button"
              onClick={() => setShowLegend(v => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold shadow-md cursor-pointer ${
                showLegend ? 'bg-slate-800 text-white border-slate-800' : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
              }`}
              title="Toggle Deformation / Device LED Scale"
            >
              Scale
            </button>
            {viewMode === 'orbit' && (
              <div className="inline-flex items-center rounded-xl bg-white/95 border border-slate-200 shadow-md p-0.5">
                <button
                  type="button"
                  onClick={() => handleStepZoom(0.68)}
                  className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStepZoom(1.45)}
                  className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={handleResetView}
              className="p-1.5 rounded-xl bg-white/95 hover:bg-white text-slate-800 border border-slate-200 shadow-md cursor-pointer"
              title="Reset 3D camera view"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Deformation / LED Color Scale Card (matches Screenshot 2) */}
          {showLegend && !showDataDrawer && (
            <div className="absolute bottom-3 left-3 z-20 w-56 rounded-2xl bg-white/96 backdrop-blur-md border border-slate-200 shadow-xl p-3 text-xs">
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
                <div>
                  <div className="text-[11px] font-extrabold tracking-wider uppercase text-slate-800">
                    DEVICE LIGHT SCALE
                  </div>
                  <div className="text-[10px] font-mono uppercase text-slate-500 mt-0.5">
                    {legendMode === 'velocity' ? 'DEFORMATION VELOCITY' : 'DISPLACEMENT (MM)'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLegend(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Hide scale"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-0.5 my-2.5">
                <button
                  type="button"
                  onClick={() => setLegendMode('velocity')}
                  className={`py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                    legendMode === 'velocity' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  Velocity
                </button>
                <button
                  type="button"
                  onClick={() => setLegendMode('displacement')}
                  className={`py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                    legendMode === 'displacement' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  Disp (mm)
                </button>
              </div>

              <div className="space-y-1.5">
                {DEFORMATION_SCALE_BANDS.map(band => (
                  <div key={band.key} className="flex items-center gap-2 text-[11px] text-slate-700 font-medium">
                    <span
                      className="w-3 h-3 rounded-xs shrink-0 border border-black/10"
                      style={{ backgroundColor: band.hex }}
                    />
                    <span className="truncate">
                      {legendMode === 'velocity' ? band.velLabel : band.dispLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Selected Device / Sensor Live Telemetry Overlay Card */}
          {activePinnedDevice && (
            <div className="absolute bottom-3 right-3 z-20 w-[290px] rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-xl p-3.5 text-xs space-y-2.5">
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  {activeLiveRecord?.isInstrument || activePinnedDevice.isInstrument ? (
                    <InstrumentIcon
                      type={activeLiveRecord?.type || activePinnedDevice.sensorType || 'Crackmeter'}
                      size="md"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200/70 flex items-center justify-center text-slate-700 shrink-0">
                      <Cpu className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-[12.5px] text-slate-900 leading-tight truncate">
                      {activeLiveRecord?.isInstrument || activePinnedDevice.isInstrument
                        ? normalizeLegacyInstrumentId(activePinnedDevice.deviceId)
                        : activePinnedDevice.name || activePinnedDevice.deviceId}
                    </div>
                    <div className="text-[10.5px] text-slate-400 truncate">
                      {activeLiveRecord?.isInstrument || activePinnedDevice.isInstrument
                        ? `${activeLiveRecord?.type || activePinnedDevice.sensorType || 'Sensor'}${activePinnedDevice.associatedDeviceId ? ` · ${activePinnedDevice.associatedDeviceId}` : ''}`
                        : activeLiveRecord?.deviceModel || activePinnedDevice.deviceId}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDeviceId('')}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {activeLiveRecord ? (
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="px-2.5 py-1.5 rounded-xl bg-slate-50/90 border border-slate-100">
                    <div className="text-[10px] font-medium text-slate-400">Displacement</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {extractMetricDisplay(activeLiveRecord, 'totalDisplacement')}
                    </div>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-slate-50/90 border border-slate-100">
                    <div className="text-[10px] font-medium text-slate-400">Resultant Tilt</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {extractMetricDisplay(activeLiveRecord, 'resultantTilt')}
                    </div>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-slate-50/90 border border-slate-100">
                    <div className="text-[10px] font-medium text-slate-400">Tilt X / Y</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {extractMetricDisplay(activeLiveRecord, 'xTilt')} / {extractMetricDisplay(activeLiveRecord, 'yTilt')}
                    </div>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-slate-50/90 border border-slate-100">
                    <div className="text-[10px] font-medium text-slate-400">Battery / Signal</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {formatBatteryPercentage(activeLiveRecord.batteryVoltage ?? activeLiveRecord.battery)} /{' '}
                      {formatCSQPercentage(activeLiveRecord.csq ?? activeLiveRecord.signalStrength)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-400 py-1">
                  Live telemetry record unavailable.
                </div>
              )}

              {canEdit && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2 bg-slate-50/80 border border-slate-200/70 rounded-xl px-2.5 py-1.5">
                    <span className="text-[10.5px] font-medium text-slate-500 shrink-0">Scale</span>
                    <input
                      type="range"
                      min="0.25"
                      max="3.0"
                      step="0.05"
                      value={Math.min(3, activeDeviceScale)}
                      onChange={e => handleDeviceScaleChange(activePinnedDevice.deviceId, e.target.value, false)}
                      className="flex-1 accent-blue-600 cursor-pointer h-1.5"
                      title="Adjust 3D marker size"
                    />
                    <span className="font-mono text-[10.5px] font-semibold text-slate-700 tabular-nums w-9 text-right">
                      {activeDeviceScale.toFixed(2)}&times;
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1 text-[10px]">
                    {['x', 'y', 'z'].map((axis) => (
                      <div key={axis} className="flex items-center justify-between bg-slate-50/80 border border-slate-200/70 rounded-lg px-1 py-0.5">
                        <button
                          type="button"
                          onClick={() => handleNudgeDevice(activePinnedDevice.deviceId, axis, -1)}
                          className="px-1.5 py-0.5 rounded hover:bg-white font-semibold text-slate-600 cursor-pointer"
                          title={`Shift ${axis.toUpperCase()} -`}
                        >
                          &minus;
                        </button>
                        <span className="font-mono font-semibold uppercase text-slate-500">{axis}</span>
                        <button
                          type="button"
                          onClick={() => handleNudgeDevice(activePinnedDevice.deviceId, axis, 1)}
                          className="px-1.5 py-0.5 rounded hover:bg-white font-semibold text-slate-600 cursor-pointer"
                          title={`Shift ${axis.toUpperCase()} +`}
                        >
                          +
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleFocusDevice(activePinnedDevice, { closeUp: true })}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      title="Zoom in close to inspect PCBA & enclosure"
                    >
                      <ZoomIn className="w-3.5 h-3.5 text-blue-600" />
                      Zoom In
                    </button>
                    <button
                      type="button"
                      onClick={() => setPinMode(true)}
                      className="flex-1 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      Relocate
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Live Telemetry Graph & Table Drawer (matches Screenshot 1) */}
      <MergedSensorDataDrawer
        open={showDataDrawer}
        onClose={() => setShowDataDrawer(false)}
        devices={drawerDevices}
        sites={sites}
        autoCheckAll={true}
        onFocusDevice={(dev) => {
          const found = mappedDevices.find(m => String(m.deviceId) === String(dev.id || dev.deviceId));
          if (found) handleFocusDevice(found);
        }}
      />
    </div>
  );
}
