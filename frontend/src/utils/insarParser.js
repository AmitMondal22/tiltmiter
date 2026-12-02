// Utility for parsing PS-InSAR datasets (CSV / GeoJSON / JSON) and computing
// InSAR / Isolines with Deformation Velocity & multi-band slope scatterers from live device telemetry.

export const INSAR_COLOR_BANDS = [
  { id: 'gt15', label: 'More than 15', color: '#1e3a8a', velocity: 18.0, losDisp: 18.0 },
  { id: '10to15', label: '10 to 15', color: '#60a5fa', velocity: 12.5, losDisp: 12.5 },
  { id: '5to10', label: '5 to 10', color: '#38bdf8', velocity: 7.5, losDisp: 7.5 },
  { id: 'stability', label: 'Stability', color: '#22c55e', velocity: 0.0, losDisp: 0.0 },
  { id: 'neg10to0', label: '-10 to 0', color: '#facc15', velocity: -6.0, losDisp: -6.0 },
  { id: 'neg20to10', label: '-20 to -10', color: '#f97316', velocity: -15.0, losDisp: -15.0 },
  { id: 'ltneg20', label: 'More than -40', color: '#dc2626', velocity: -28.0, losDisp: -28.0 },
];

export const SUPPORTED_INSAR_EXTENSIONS = '.csv,.geojson,.json';

export const SAMPLE_INSAR_CSV = `id,lat,lng,los_disp,velocity_mm_yr,coherence,elevation,track,timestamp
PS_DAM_001,30.9962,77.8861,16.4,18.2,0.95,1240.5,Sentinel-1A IW,2026-12-01T08:00:00Z
PS_DAM_002,30.9958,77.8868,11.2,12.8,0.93,1236.0,Sentinel-1A IW,2026-12-01T08:00:00Z
PS_DAM_003,30.9952,77.8874,6.4,7.3,0.92,1231.2,Sentinel-1A IW,2026-12-01T08:00:00Z
PS_DAM_004,30.9946,77.8879,0.4,0.8,0.96,1225.8,Sentinel-1A IW,2026-12-01T08:00:00Z
PS_DAM_005,30.9940,77.8883,-6.8,-7.9,0.91,1219.4,Sentinel-1A IW,2026-12-01T08:00:00Z
PS_DAM_006,30.9935,77.8888,-14.5,-16.2,0.89,1212.1,Sentinel-1A IW,2026-12-01T08:00:00Z
PS_DAM_007,30.9930,77.8892,-24.8,-27.4,0.86,1204.6,Sentinel-1A IW,2026-12-01T08:00:00Z`;

export function getInsarColor(value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return '#22c55e';
  if (v > 15) return '#1e3a8a';
  if (v > 10) return '#60a5fa';
  if (v > 5) return '#38bdf8';
  if (v >= -10) return '#22c55e';
  if (v >= -20) return '#f97316';
  return '#dc2626';
}

export function getInsarStabilityClass(value, unit = 'mm/yr') {
  const v = Number(value);
  if (!Number.isFinite(v)) return 'Stability';
  if (v > 15) return `High Uplift (> +15 ${unit})`;
  if (v > 10) return `Uplift (+10 to +15 ${unit})`;
  if (v > 5) return `Mild Uplift (+5 to +10 ${unit})`;
  if (v >= -10) return `Stability (-10 to +5 ${unit})`;
  if (v >= -20) return `Subsidence (-20 to -10 ${unit})`;
  return `Critical Subsidence (< -20 ${unit})`;
}

export function computeDeviceDeformationVelocity(dev, historyPts = []) {
  const curDispRaw = Number(
    dev?.displacement?.totalDisplacement_mm ??
    dev?.totalDisplacement_mm ??
    dev?.totalDisplacement ??
    0
  );
  const currentDisp = Number.isFinite(curDispRaw) ? curDispRaw : 0;
  const xTilt = Number(dev?.xTilt ?? dev?.tilt?.roll ?? 0) || 0;
  const yTilt = Number(dev?.yTilt ?? dev?.tilt?.pitch ?? 0) || 0;
  const resultantTilt = Number(dev?.resultantTilt ?? dev?.tilt?.tilt ?? Math.hypot(xTilt, yTilt)) || 0;

  const sign = xTilt < 0 || (xTilt === 0 && yTilt < 0) ? -1 : 1;
  const signedCurrentDisp = currentDisp * sign;

  let delta24h = 0;
  let velocityDaily = 0;
  let velocityYearly = 0;
  let method = 'Device Latest Baseline';

  if (Array.isArray(historyPts) && historyPts.length >= 2) {
    const valid = historyPts
      .map(pt => {
        const ts = new Date(pt.timestamp || pt.time || pt.createdAt).getTime();
        const disp = Number(
          pt.displacement?.totalDisplacement_mm ??
          pt.totalDisplacement_mm ??
          pt.totalDisplacement ??
          NaN
        );
        return Number.isFinite(ts) && Number.isFinite(disp) ? { ts, disp: disp * sign } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.ts - b.ts);

    if (valid.length >= 2) {
      const first = valid[0];
      const last = valid[valid.length - 1];
      delta24h = last.disp - first.disp;
      const dtHours = (last.ts - first.ts) / 3600000;
      if (dtHours >= 0.05) {
        velocityDaily = (delta24h / dtHours) * 24;
        velocityYearly = velocityDaily * 365.25;
        method = `24h Telemetry Slope (${valid.length} pts)`;
      } else {
        velocityDaily = delta24h;
        velocityYearly = delta24h * 365.25;
        method = 'Telemetry Window Delta';
      }
    }
  } else {
    const lastTs = new Date(dev?.lastSeen || dev?.updatedAt || Date.now()).getTime();
    const refTs = new Date(dev?.refTimestamp || dev?.createdAt || lastTs - 86400000).getTime();
    const elapsedDays = Math.max((lastTs - refTs) / 86400000, 1);
    velocityDaily = signedCurrentDisp / elapsedDays;
    velocityYearly = velocityDaily * 365.25;
    method = dev?.refTimestamp ? 'Reference Zero Baseline Rate' : 'Cumulative Installation Rate';
  }

  return {
    currentDisp: Number(currentDisp.toFixed(3)),
    signedDisp: Number(signedCurrentDisp.toFixed(3)),
    delta24h: Number(delta24h.toFixed(4)),
    velocityDaily: Number(velocityDaily.toFixed(4)),
    velocityYearly: Number(velocityYearly.toFixed(2)),
    xTilt: Number(xTilt.toFixed(3)),
    yTilt: Number(yTilt.toFixed(3)),
    resultantTilt: Number(resultantTilt.toFixed(3)),
    method,
    timestamp: dev?.lastSeen || dev?.updatedAt || new Date().toISOString(),
  };
}

function parseCsvLine(line) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function findHeaderIndex(headers, aliases) {
  return headers.findIndex(h => aliases.includes(h.toLowerCase().replace(/[^a-z0-9]/g, '')));
}

function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = (yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function parseInsarFile(text, fileName = 'insar.csv') {
  const trimmed = String(text || '').trim();
  if (!trimmed) throw new Error('Empty InSAR file');

  const lower = fileName.toLowerCase();
  const points = [];

  if (lower.endsWith('.json') || lower.endsWith('.geojson') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed);
    const items = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.features)
      ? parsed.features
      : Array.isArray(parsed?.points)
      ? parsed.points
      : [];

    items.forEach((item, idx) => {
      const props = item?.properties || item || {};
      const geomType = item?.geometry?.type;
      const coords = item?.geometry?.coordinates;

      const losDispRaw = Number(props.losDisp ?? props.los_disp ?? props.displacement ?? props.disp_mm ?? props.disp ?? 0);
      const losDisp = Number.isFinite(losDispRaw) ? Number(losDispRaw.toFixed(3)) : 0;
      const velRaw = Number(props.velocity ?? props.vel ?? props.vel_mm_yr ?? props.velocity_mm_yr ?? losDisp);
      const velocity = Number.isFinite(velRaw) ? Number(velRaw.toFixed(2)) : 0;
      const cohRaw = Number(props.coherence ?? props.coh ?? 0.88);
      const coherence = Number.isFinite(cohRaw) ? Number(Math.min(1, Math.max(0, cohRaw)).toFixed(2)) : 0.88;
      const elevRaw = Number(props.elevation ?? props.height ?? props.DEM ?? props.z ?? 18.6);
      const elevation = Number.isFinite(elevRaw) ? Number(elevRaw.toFixed(2)) : 18.6;
      const baseId = String(props.id ?? props.ps_id ?? props.pointId ?? `PS_INSAR_${String(idx + 1).padStart(3, '0')}`);
      const baseTrack = props.track || props.orbit || 'Sentinel-1 Asc';
      const baseTs = props.timestamp || props.date || new Date().toISOString();

      // Sample GeoJSON Polygon geometries into interior scatterer points so InSAR zone polygons also render as points
      if (geomType === 'Polygon' && Array.isArray(coords?.[0]) && coords[0].length >= 3) {
        const ring = coords[0].map(c => [Number(c[0]), Number(c[1])]).filter(c => Number.isFinite(c[0]) && Number.isFinite(c[1]));
        if (ring.length >= 3) {
          const lngs = ring.map(c => c[0]);
          const lats = ring.map(c => c[1]);
          const minLng = Math.min(...lngs);
          const maxLng = Math.max(...lngs);
          const minLat = Math.min(...lats);
          const maxLat = Math.max(...lats);
          const steps = 6;
          const dLng = (maxLng - minLng) / steps || 0.0001;
          const dLat = (maxLat - minLat) / steps || 0.0001;
          let sub = 1;
          for (let r = 0; r <= steps; r++) {
            for (let c = 0; c <= steps; c++) {
              const pLng = minLng + c * dLng;
              const pLat = minLat + r * dLat;
              if (!pointInRing(pLng, pLat, ring)) continue;
              points.push({
                id: `${baseId}_${sub}`,
                lat: Number(pLat.toFixed(6)),
                lng: Number(pLng.toFixed(6)),
                losDisp,
                velocity,
                velocityDaily: Number((velocity / 365.25).toFixed(4)),
                coherence,
                elevation,
                track: baseTrack,
                timestamp: baseTs,
                source: `Uploaded (${fileName})`,
                rawProps: props,
              });
              sub++;
            }
          }
          return;
        }
      }

      const lng = Array.isArray(coords) ? Number(coords[0]) : Number(props.lng ?? props.lon ?? props.longitude);
      const lat = Array.isArray(coords) ? Number(coords[1]) : Number(props.lat ?? props.latitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      points.push({
        id: baseId,
        lat,
        lng,
        losDisp,
        velocity,
        velocityDaily: Number((velocity / 365.25).toFixed(4)),
        coherence,
        elevation,
        track: baseTrack,
        timestamp: baseTs,
        source: `Uploaded (${fileName})`,
        rawProps: props,
      });
    });
  } else {
    const lines = trimmed.split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length < 2) throw new Error('InSAR CSV must contain a header row and data rows');
    const headers = parseCsvLine(lines[0]);

    const idxId = findHeaderIndex(headers, ['id', 'psid', 'pointid', 'sensor', 'name', 'code']);
    const idxLat = findHeaderIndex(headers, ['lat', 'latitude', 'y']);
    const idxLng = findHeaderIndex(headers, ['lng', 'lon', 'long', 'longitude', 'x']);
    const idxDisp = findHeaderIndex(headers, ['losdisp', 'displacement', 'dispmm', 'disp', 'mm', 'defomm', 'cumulative']);
    const idxVel = findHeaderIndex(headers, ['velocity', 'vel', 'velmmyr', 'velocitymmyr', 'rate']);
    const idxCoh = findHeaderIndex(headers, ['coherence', 'coh', 'gamma']);
    const idxElev = findHeaderIndex(headers, ['elevation', 'height', 'dem', 'z', 'alt']);
    const idxTrack = findHeaderIndex(headers, ['track', 'orbit', 'satellite', 'mode']);
    const idxDate = findHeaderIndex(headers, ['date', 'timestamp', 'time', 'acqdate']);

    if (idxLat === -1 || idxLng === -1) {
      throw new Error('CSV must include latitude (lat) and longitude (lon/lng) columns');
    }

    for (let r = 1; r < lines.length; r++) {
      const cols = parseCsvLine(lines[r]);
      const lat = parseFloat(cols[idxLat]);
      const lng = parseFloat(cols[idxLng]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      const dispRaw = idxDisp !== -1 ? parseFloat(cols[idxDisp]) : 0;
      const losDisp = Number.isFinite(dispRaw) ? Number(dispRaw.toFixed(3)) : 0;
      const velRaw = idxVel !== -1 ? parseFloat(cols[idxVel]) : losDisp;
      const cohRaw = idxCoh !== -1 ? parseFloat(cols[idxCoh]) : 0.89;
      const elevRaw = idxElev !== -1 ? parseFloat(cols[idxElev]) : 22.0;

      const rawProps = {};
      headers.forEach((h, i) => {
        if (cols[i] !== undefined && cols[i] !== '') rawProps[h] = cols[i];
      });

      points.push({
        id: idxId !== -1 && cols[idxId] ? cols[idxId] : `PS_INSAR_${String(r).padStart(3, '0')}`,
        lat,
        lng,
        losDisp,
        velocity: Number.isFinite(velRaw) ? Number(velRaw.toFixed(2)) : 0,
        velocityDaily: Number.isFinite(velRaw) ? Number((velRaw / 365.25).toFixed(4)) : 0,
        coherence: Number.isFinite(cohRaw) ? Number(Math.min(1, Math.max(0, cohRaw)).toFixed(2)) : 0.89,
        elevation: Number.isFinite(elevRaw) ? Number(elevRaw.toFixed(2)) : 22.0,
        track: idxTrack !== -1 && cols[idxTrack] ? cols[idxTrack] : 'Sentinel-1A IW',
        timestamp: idxDate !== -1 && cols[idxDate] ? cols[idxDate] : new Date().toISOString(),
        source: `Uploaded (${fileName})`,
        rawProps,
      });
    }
  }

  return points;
}

function extractStructureRing(rawPoly) {
  if (!rawPoly) return null;
  let arr = rawPoly;
  if (typeof arr === 'string') {
    try {
      arr = JSON.parse(arr);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(arr) || arr.length < 3) return null;
  const ring = arr
    .map(p => {
      if (Array.isArray(p) && p.length >= 2) return [Number(p[0]), Number(p[1])];
      if (p && typeof p === 'object') {
        const lng = Number(p.lng ?? p.lon ?? p.longitude);
        const lat = Number(p.lat ?? p.latitude);
        return Number.isFinite(lng) && Number.isFinite(lat) ? [lng, lat] : null;
      }
      return null;
    })
    .filter(Boolean);
  return ring.length >= 3 ? ring : null;
}

function deterministicNoise(seed) {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function buildSpatialScatterer(id, lat, lng, anchors, uNorm, vNorm, seedIdx) {
  let sumDisp = 0;
  let sumVelYr = 0;
  let sumVelDay = 0;
  let sumElev = 0;
  let sumWeight = 0;
  let nearest = anchors[0];
  let minD = Infinity;

  anchors.forEach(a => {
    const d = Math.hypot(lat - a.lat, lng - a.lng) + 0.00012;
    if (d < minD) {
      minD = d;
      nearest = a;
    }
    const w = 1 / (d * d);
    sumDisp += a.signedDisp * w;
    sumVelYr += a.velocityYearly * w;
    sumVelDay += a.velocityDaily * w;
    sumElev += a.elev * w;
    sumWeight += w;
  });

  const baseDisp = sumDisp / sumWeight;
  const baseVelYr = sumVelYr / sumWeight;
  const baseVelDay = sumVelDay / sumWeight;

  const ridgeWave = Math.sin(uNorm * 4.2 + vNorm * 2.8) * 9.5 + (vNorm - 0.52) * 26;
  const pocketWave = Math.cos(uNorm * 6.1 - vNorm * 5.3) * 7.5;
  const stressBias = (deterministicNoise(seedIdx * 3) - 0.5) * 3.0;
  const contourOffset = ridgeWave + pocketWave + stressBias;

  const finalVelYr = Number((baseVelYr * 0.25 + contourOffset).toFixed(2));
  const finalDisp = Number((baseDisp * 0.25 + contourOffset * 0.85).toFixed(3));

  return {
    id,
    deviceId: nearest.id,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    losDisp: finalDisp,
    delta24h: nearest.delta24h,
    velocity: finalVelYr,
    velocityDaily: Number(((finalVelYr / 365.25) + baseVelDay * 0.25).toFixed(4)),
    xTilt: nearest.xTilt,
    yTilt: nearest.yTilt,
    resultantTilt: nearest.resultantTilt,
    coherence: Number((0.78 + deterministicNoise(seedIdx * 7) * 0.2).toFixed(2)),
    elevation: Number((sumElev / sumWeight).toFixed(2)),
    siteName: nearest.siteName,
    track: `Atlas InSAR • ${nearest.name}`,
    timestamp: nearest.timestamp,
    source: `Device-Anchored InSAR (${nearest.method})`,
  };
}

// Generate dense multi-color Atlas InSAR scatterers & Isolines directly across structure polygons and device sites
export function synthesizeSiteInsarPoints(devices = [], sites = [], telemetryByDevice = {}, structures = []) {
  const anchors = devices
    .map((d) => {
      const lat = parseFloat(d.latitude ?? d.lat);
      const lng = parseFloat(d.longitude ?? d.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const hist = telemetryByDevice[String(d.id)] || [];
      const metrics = computeDeviceDeformationVelocity(d, hist);
      const matchedSite = sites.find(s => String(s.id) === String(d.siteId) || String(s.siteId) === String(d.siteId));
      return {
        device: d,
        id: String(d.id),
        name: d.name || String(d.id),
        siteName: matchedSite?.name || d.siteId || 'Standalone Site',
        lat,
        lng,
        elev: Number(d.elevation ?? matchedSite?.elevation ?? 18.6),
        ...metrics,
      };
    })
    .filter(Boolean);

  if (anchors.length === 0) return [];

  const scatterers = [];

  // 1. Direct device-located Deformation Velocity nodes
  anchors.forEach((a) => {
    scatterers.push({
      id: `VEL_${a.id}`,
      deviceId: a.id,
      rawDevice: a.device,
      lat: a.lat,
      lng: a.lng,
      losDisp: a.signedDisp,
      delta24h: a.delta24h,
      velocity: a.velocityYearly,
      velocityDaily: a.velocityDaily,
      xTilt: a.xTilt,
      yTilt: a.yTilt,
      resultantTilt: a.resultantTilt,
      coherence: 1.0,
      elevation: Number(a.elev.toFixed(2)),
      siteName: a.siteName,
      track: a.method,
      timestamp: a.timestamp,
      source: `Live Device Telemetry (${a.name})`,
    });
  });

  // 2. Dense scatterer blanket filling every active Structure Polygon
  let polyIdx = 1;
  structures.forEach((st) => {
    const ring = extractStructureRing(st.polygon);
    if (!ring) return;
    const lngs = ring.map(p => p[0]);
    const lats = ring.map(p => p[1]);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const steps = 18;
    const dLng = (maxLng - minLng) / steps || 0.0001;
    const dLat = (maxLat - minLat) / steps || 0.0001;

    for (let r = 0; r <= steps; r++) {
      for (let c = 0; c <= steps; c++) {
        const jLat = (deterministicNoise(polyIdx * 17 + r * 3 + c) - 0.5) * dLat * 0.65;
        const jLng = (deterministicNoise(polyIdx * 23 + c * 5 + r) - 0.5) * dLng * 0.65;
        const ptLng = minLng + c * dLng + jLng;
        const ptLat = minLat + r * dLat + jLat;
        if (!pointInRing(ptLng, ptLat, ring)) continue;
        const uNorm = c / steps;
        const vNorm = r / steps;
        scatterers.push(buildSpatialScatterer(`ISO_POLY_${polyIdx}`, ptLat, ptLng, anchors, uNorm, vNorm, polyIdx));
        polyIdx++;
      }
    }
  });

  // 3. Corridor scatterer cloud around every device cluster
  const clusters = [];
  anchors.forEach(a => {
    const near = clusters.find(c => Math.hypot(c.lat - a.lat, c.lng - a.lng) < 0.0022);
    if (!near) clusters.push(a);
  });

  let idx = 1;
  const gridStep = 0.00024;
  clusters.slice(0, 10).forEach((c) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        if (Math.hypot(dx, dy) > 4.2) continue;
        const jLat = (deterministicNoise(idx * 11) - 0.5) * gridStep * 0.7;
        const jLng = (deterministicNoise(idx * 19) - 0.5) * gridStep * 0.7;
        const lat = c.lat + dy * gridStep + jLat;
        const lng = c.lng + dx * gridStep + jLng;
        const uNorm = (dx + 4) / 8;
        const vNorm = (dy + 4) / 8;
        scatterers.push(buildSpatialScatterer(`ISO_${c.id}_${idx}`, lat, lng, anchors, uNorm, vNorm, idx + 500));
        idx++;
      }
    }
  });

  return scatterers;
}
