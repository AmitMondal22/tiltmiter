// Browser KML -> GeoJSON parser supporting Points, LineStrings, Polygons, MultiGeometry,
// Folders, Document Styles, StyleMaps, inline Placemark Styles, AABBGGRR alpha, and ExtendedData.

function parseKmlColor(kmlColor, fallbackHex = '#2563eb', fallbackAlpha = 1) {
  if (!kmlColor || typeof kmlColor !== 'string') {
    return { hex: fallbackHex, alpha: fallbackAlpha };
  }
  const clean = kmlColor.trim().replace('#', '');
  // KML colors are AABBGGRR (8 hex chars)
  if (clean.length === 8) {
    const aa = parseInt(clean.slice(0, 2), 16);
    const bb = clean.slice(2, 4);
    const gg = clean.slice(4, 6);
    const rr = clean.slice(6, 8);
    const alpha = Number.isNaN(aa) ? fallbackAlpha : Number((aa / 255).toFixed(2));
    return { hex: `#${rr}${gg}${bb}`, alpha };
  }
  if (clean.length === 6) {
    return { hex: `#${clean}`, alpha: fallbackAlpha };
  }
  return { hex: fallbackHex, alpha: fallbackAlpha };
}

function extractStyleObj(styleEl) {
  if (!styleEl) return {};
  const iconEl = styleEl.getElementsByTagName('IconStyle')[0];
  const lineEl = styleEl.getElementsByTagName('LineStyle')[0];
  const polyEl = styleEl.getElementsByTagName('PolyStyle')[0];

  const iconColorRaw = iconEl?.getElementsByTagName('color')[0]?.textContent;
  const lineColorRaw = lineEl?.getElementsByTagName('color')[0]?.textContent;
  const lineWidthRaw = lineEl?.getElementsByTagName('width')[0]?.textContent;
  const polyColorRaw = polyEl?.getElementsByTagName('color')[0]?.textContent;
  const polyFillRaw = polyEl?.getElementsByTagName('fill')[0]?.textContent;
  const polyOutlineRaw = polyEl?.getElementsByTagName('outline')[0]?.textContent;

  const parsedPoint = iconColorRaw ? parseKmlColor(iconColorRaw, '#4f7df3', 1) : null;
  const parsedLine = lineColorRaw ? parseKmlColor(lineColorRaw, '#0b66e4', 1) : null;
  const parsedPoly = polyColorRaw ? parseKmlColor(polyColorRaw, '#16a34a', 0.30) : null;

  const lineWidth = lineWidthRaw !== undefined && !Number.isNaN(parseFloat(lineWidthRaw))
    ? Math.max(1, Math.min(10, parseFloat(lineWidthRaw)))
    : undefined;

  return {
    ...(parsedPoint ? { pointColor: parsedPoint.hex } : {}),
    ...(parsedLine ? { lineColor: parsedLine.hex } : {}),
    ...(lineWidth !== undefined ? { lineWidth } : {}),
    ...(parsedPoly ? {
      polyColor: parsedPoly.hex,
      polyOpacity: polyFillRaw?.trim() === '0' ? 0 : Math.min(0.65, Math.max(0.12, parsedPoly.alpha)),
    } : {}),
    ...(polyOutlineRaw?.trim() === '0' ? { polyOutline: false } : {}),
  };
}

function parseCoordinatesString(coordText) {
  if (!coordText) return [];
  return coordText
    .trim()
    .split(/\s+/)
    .map(token => {
      const parts = token.split(',').map(Number);
      if (parts.length >= 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
        return parts.length >= 3 && !Number.isNaN(parts[2])
          ? [parts[0], parts[1], parts[2]]
          : [parts[0], parts[1]];
      }
      return null;
    })
    .filter(Boolean);
}

function extractExtendedData(placemarkEl) {
  const data = {};
  const dataNodes = placemarkEl.getElementsByTagName('Data');
  for (let i = 0; i < dataNodes.length; i++) {
    const key = dataNodes[i].getAttribute('name');
    const valNode = dataNodes[i].getElementsByTagName('value')[0];
    if (key) data[key] = valNode ? valNode.textContent?.trim() : '';
  }
  const simpleNodes = placemarkEl.getElementsByTagName('SimpleData');
  for (let i = 0; i < simpleNodes.length; i++) {
    const key = simpleNodes[i].getAttribute('name');
    if (key) data[key] = simpleNodes[i].textContent?.trim() || '';
  }
  return data;
}

function extractGeometries(node) {
  const geometries = [];

  const points = node.getElementsByTagName('Point');
  for (let i = 0; i < points.length; i++) {
    const coordEl = points[i].getElementsByTagName('coordinates')[0];
    const coords = parseCoordinatesString(coordEl?.textContent);
    if (coords.length > 0) {
      geometries.push({ type: 'Point', coordinates: coords[0] });
    }
  }

  const lines = node.getElementsByTagName('LineString');
  for (let i = 0; i < lines.length; i++) {
    const coordEl = lines[i].getElementsByTagName('coordinates')[0];
    const coords = parseCoordinatesString(coordEl?.textContent);
    if (coords.length >= 2) {
      geometries.push({ type: 'LineString', coordinates: coords });
    }
  }

  const polygons = node.getElementsByTagName('Polygon');
  for (let i = 0; i < polygons.length; i++) {
    const outer = polygons[i].getElementsByTagName('outerBoundaryIs')[0];
    const coordEl = (outer || polygons[i]).getElementsByTagName('coordinates')[0];
    const ring = parseCoordinatesString(coordEl?.textContent);
    if (ring.length >= 3) {
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        ring.push([...first]);
      }
      geometries.push({ type: 'Polygon', coordinates: [ring] });
    }
  }

  return geometries;
}

function getDirectChildText(el, tagName) {
  for (let i = 0; i < el.children.length; i++) {
    if (el.children[i].tagName === tagName) {
      return el.children[i].textContent?.trim() || '';
    }
  }
  return '';
}

function getDirectChildEl(el, tagName) {
  for (let i = 0; i < el.children.length; i++) {
    if (el.children[i].tagName === tagName) {
      return el.children[i];
    }
  }
  return null;
}

export function parseKmlToGeoJson(kmlText, fileName = 'imported.kml') {
  const parser = new DOMParser();
  const xml = parser.parseFromString(kmlText, 'text/xml');

  const parseError = xml.getElementsByTagName('parsererror')[0];
  if (parseError) {
    throw new Error('Invalid KML/XML file format.');
  }

  // Build document-level style lookup table
  const styles = {};
  const styleEls = xml.getElementsByTagName('Style');
  for (let i = 0; i < styleEls.length; i++) {
    const id = styleEls[i].getAttribute('id');
    if (!id) continue;
    styles[`#${id}`] = extractStyleObj(styleEls[i]);
  }

  const styleMaps = {};
  const styleMapEls = xml.getElementsByTagName('StyleMap');
  for (let i = 0; i < styleMapEls.length; i++) {
    const id = styleMapEls[i].getAttribute('id');
    if (!id) continue;
    const pairs = styleMapEls[i].getElementsByTagName('Pair');
    for (let j = 0; j < pairs.length; j++) {
      const key = getDirectChildText(pairs[j], 'key');
      const styleUrl = getDirectChildText(pairs[j], 'styleUrl');
      if (key === 'normal' && styleUrl && styles[styleUrl]) {
        styleMaps[`#${id}`] = styles[styleUrl];
      }
    }
  }

  const docEl = xml.getElementsByTagName('Document')[0];
  const documentName = (docEl && getDirectChildText(docEl, 'name')) || fileName;

  const features = [];
  const stats = { points: 0, lines: 0, polygons: 0, folders: new Set() };
  let idx = 0;

  function walkNode(node, folderName = 'Root') {
    if (!node || !node.children) return;

    for (let i = 0; i < node.children.length; i++) {
      const child = node.children[i];
      if (child.tagName === 'Folder' || child.tagName === 'Document') {
        const subName = getDirectChildText(child, 'name') || folderName;
        if (child.tagName === 'Folder') stats.folders.add(subName);
        walkNode(child, subName);
      } else if (child.tagName === 'Placemark') {
        const name = getDirectChildText(child, 'name') || `Feature ${idx + 1}`;
        const description = getDirectChildText(child, 'description') || '';
        const styleUrl = getDirectChildText(child, 'styleUrl');
        const inlineStyleEl = getDirectChildEl(child, 'Style');
        const resolvedStyle = {
          ...(styles[styleUrl] || styleMaps[styleUrl] || {}),
          ...(inlineStyleEl ? extractStyleObj(inlineStyleEl) : {}),
        };
        const extData = extractExtendedData(child);
        const geoms = extractGeometries(child);

        geoms.forEach((geom) => {
          idx += 1;
          if (geom.type === 'Point') stats.points += 1;
          else if (geom.type === 'LineString') stats.lines += 1;
          else if (geom.type === 'Polygon') stats.polygons += 1;

          const pointColor = resolvedStyle.pointColor || '#4f7df3';
          const lineColor = resolvedStyle.lineColor || (geom.type === 'Polygon' ? (resolvedStyle.polyColor || '#15803d') : '#0b66e4');
          const polyColor = resolvedStyle.polyColor || '#22c55e';
          const polyOpacity = resolvedStyle.polyOpacity !== undefined ? resolvedStyle.polyOpacity : 0.28;
          const lineWidth = resolvedStyle.lineWidth || (geom.type === 'LineString' ? 4 : 3);

          const color =
            geom.type === 'Point'
              ? pointColor
              : geom.type === 'LineString'
              ? lineColor
              : polyColor;

          features.push({
            type: 'Feature',
            id: idx,
            geometry: geom,
            properties: {
              __fid: `${fileName}-${idx}`,
              name,
              description,
              folder: folderName,
              geomType: geom.type,
              color,
              lineColor,
              lineWidth,
              polyColor,
              polyOpacity,
              extendedData: extData,
            },
          });
        });
      }
    }
  }

  const root = xml.getElementsByTagName('kml')[0] || xml.documentElement;
  walkNode(root, 'Root');

  return {
    fileName,
    documentName,
    featureCollection: {
      type: 'FeatureCollection',
      features,
    },
    stats: {
      total: features.length,
      points: stats.points,
      lines: stats.lines,
      polygons: stats.polygons,
      folders: Array.from(stats.folders),
    },
  };
}

export const SAMPLE_SLOPE_KML = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>Survey Grid &amp; Monitoring Zones</name>
    <Style id="bluePin">
      <IconStyle><color>fff37d4f</color></IconStyle>
    </Style>
    <Style id="surveyPath">
      <LineStyle><color>ffe4660b</color><width>4</width></LineStyle>
    </Style>
    <Style id="outerZone">
      <LineStyle><color>ff008a00</color><width>3</width></LineStyle>
      <PolyStyle><color>4d22c55e</color></PolyStyle>
    </Style>
    <Style id="innerZone">
      <LineStyle><color>ff0a2ea8</color><width>3</width></LineStyle>
      <PolyStyle><color>661248b4</color></PolyStyle>
    </Style>
    <Folder>
      <name>Site Boundaries</name>
      <Placemark>
        <name>Outer Survey Boundary</name>
        <description>Primary geotechnical site perimeter</description>
        <styleUrl>#outerZone</styleUrl>
        <Polygon>
          <outerBoundaryIs>
            <LinearRing>
              <coordinates>
                88.4040,22.5760,0 88.4060,22.5760,0 88.4060,22.5778,0 88.4040,22.5778,0 88.4040,22.5760,0
              </coordinates>
            </LinearRing>
          </outerBoundaryIs>
        </Polygon>
      </Placemark>
      <Placemark>
        <name>Priority Target Sub-Zone</name>
        <description>High-sensitivity monitoring sub-sector</description>
        <styleUrl>#innerZone</styleUrl>
        <Polygon>
          <outerBoundaryIs>
            <LinearRing>
              <coordinates>
                88.4053,22.5769,0 88.4057,22.5769,0 88.4057,22.5773,0 88.4053,22.5773,0 88.4053,22.5769,0
              </coordinates>
            </LinearRing>
          </outerBoundaryIs>
        </Polygon>
      </Placemark>
    </Folder>
    <Folder>
      <name>Sweep Path &amp; Waypoints</name>
      <Placemark>
        <name>Survey Transect Path</name>
        <description>Automated scan grid along slope face</description>
        <styleUrl>#surveyPath</styleUrl>
        <LineString>
          <coordinates>
            88.4042,22.5762,0 88.4042,22.5776,0 88.4046,22.5776,0 88.4046,22.5762,0 88.4050,22.5762,0 88.4050,22.5776,0 88.4054,22.5776,0 88.4054,22.5762,0
          </coordinates>
        </LineString>
      </Placemark>
      <Placemark>
        <name>Start Waypoint (WP-01)</name>
        <description>South-west origin node</description>
        <styleUrl>#bluePin</styleUrl>
        <ExtendedData>
          <Data name="Device"><value>TL-001</value></Data>
          <Data name="Status"><value>ONLINE</value></Data>
        </ExtendedData>
        <Point><coordinates>88.4042,22.5762,0</coordinates></Point>
      </Placemark>
      <Placemark>
        <name>North Anchor (WP-02)</name>
        <description>Northern ridge reference point</description>
        <styleUrl>#bluePin</styleUrl>
        <ExtendedData>
          <Data name="Device"><value>PZ-001</value></Data>
          <Data name="Elevation_m"><value>18.4</value></Data>
        </ExtendedData>
        <Point><coordinates>88.4050,22.5778,0</coordinates></Point>
      </Placemark>
      <Placemark>
        <name>Target Zone Pin (WP-03)</name>
        <description>Sub-zone inspection anchor</description>
        <styleUrl>#bluePin</styleUrl>
        <ExtendedData>
          <Data name="Device"><value>ARG-003</value></Data>
          <Data name="Zone"><value>Priority</value></Data>
        </ExtendedData>
        <Point><coordinates>88.4055,22.5771,0</coordinates></Point>
      </Placemark>
    </Folder>
  </Document>
</kml>`;

export const SUPPORTED_GIS_EXTENSIONS = '.kml,.xml,.geojson,.json,.gpx,.csv,.tle,.txt';

function buildNormalizedFeature(idx, fileName, geometry, props = {}) {
  const geomType = geometry.type;
  const color = props.color || (geomType === 'Point' ? '#4f7df3' : geomType === 'LineString' ? '#0b66e4' : '#22c55e');
  const lineColor = props.lineColor || (geomType === 'Polygon' ? '#15803d' : color);
  const polyColor = props.polyColor || color;

  return {
    type: 'Feature',
    id: idx,
    geometry,
    properties: {
      __fid: `${fileName}-${idx}`,
      name: props.name || `Feature ${idx}`,
      description: props.description || '',
      folder: props.folder || fileName,
      geomType,
      color,
      lineColor,
      lineWidth: props.lineWidth || (geomType === 'LineString' ? 4 : 3),
      polyColor,
      polyOpacity: props.polyOpacity ?? 0.28,
      extendedData: props.extendedData || {},
    },
  };
}

export function parseGeoJsonFile(text, fileName = 'imported.geojson') {
  const raw = JSON.parse(text);
  const rawFeatures =
    raw.type === 'FeatureCollection'
      ? raw.features || []
      : raw.type === 'Feature'
      ? [raw]
      : raw.type && raw.coordinates
      ? [{ type: 'Feature', geometry: raw, properties: {} }]
      : [];

  const features = [];
  const stats = { points: 0, lines: 0, polygons: 0, folders: [] };
  let idx = 0;

  const pushGeom = (geom, rawProps) => {
    if (!geom) return;
    const p = rawProps || {};
    const name = p.name || p.title || p.Name || p.id || `Feature ${idx + 1}`;
    const desc = p.description || p.desc || p.notes || '';
    const extra = { ...p };
    delete extra.name;
    delete extra.description;

    if (geom.type === 'MultiPoint' && Array.isArray(geom.coordinates)) {
      geom.coordinates.forEach(c => pushGeom({ type: 'Point', coordinates: c }, p));
      return;
    }
    if (geom.type === 'MultiLineString' && Array.isArray(geom.coordinates)) {
      geom.coordinates.forEach(c => pushGeom({ type: 'LineString', coordinates: c }, p));
      return;
    }
    if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      geom.coordinates.forEach(c => pushGeom({ type: 'Polygon', coordinates: c }, p));
      return;
    }

    idx += 1;
    if (geom.type === 'Point') stats.points += 1;
    else if (geom.type === 'LineString') stats.lines += 1;
    else if (geom.type === 'Polygon') stats.polygons += 1;
    else return;

    features.push(
      buildNormalizedFeature(idx, fileName, geom, {
        name,
        description: desc,
        folder: p.folder || 'GeoJSON',
        color: p.color || p['marker-color'],
        lineColor: p.stroke || p.lineColor,
        polyColor: p.fill || p.polyColor,
        polyOpacity: p['fill-opacity'] !== undefined ? Number(p['fill-opacity']) : 0.28,
        lineWidth: p['stroke-width'] !== undefined ? Number(p['stroke-width']) : undefined,
        extendedData: extra,
      })
    );
  };

  rawFeatures.forEach(f => pushGeom(f.geometry, f.properties));

  return {
    fileName,
    format: 'GeoJSON',
    documentName: raw.name || fileName,
    featureCollection: { type: 'FeatureCollection', features },
    stats: { total: features.length, ...stats },
  };
}

export function parseGpxFile(text, fileName = 'track.gpx') {
  const parser = new DOMParser();
  const xml = parser.parseFromString(text, 'text/xml');
  if (xml.getElementsByTagName('parsererror')[0]) {
    throw new Error('Invalid GPX XML file.');
  }

  const features = [];
  const stats = { points: 0, lines: 0, polygons: 0, folders: [] };
  let idx = 0;

  // Waypoints -> Points
  const wpts = xml.getElementsByTagName('wpt');
  for (let i = 0; i < wpts.length; i++) {
    const lat = parseFloat(wpts[i].getAttribute('lat'));
    const lon = parseFloat(wpts[i].getAttribute('lon'));
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;
    const ele = wpts[i].getElementsByTagName('ele')[0]?.textContent?.trim();
    const name = wpts[i].getElementsByTagName('name')[0]?.textContent?.trim() || `Waypoint ${i + 1}`;
    const desc = wpts[i].getElementsByTagName('desc')[0]?.textContent?.trim() || '';
    idx += 1;
    stats.points += 1;
    features.push(
      buildNormalizedFeature(
        idx,
        fileName,
        { type: 'Point', coordinates: ele ? [lon, lat, parseFloat(ele)] : [lon, lat] },
        { name, description: desc, folder: 'GPX Waypoints', color: '#4f7df3', extendedData: ele ? { Elevation_m: ele } : {} }
      )
    );
  }

  // Tracks -> LineStrings
  const trks = xml.getElementsByTagName('trk');
  for (let i = 0; i < trks.length; i++) {
    const name = trks[i].getElementsByTagName('name')[0]?.textContent?.trim() || `Track ${i + 1}`;
    const segs = trks[i].getElementsByTagName('trkseg');
    for (let s = 0; s < segs.length; s++) {
      const pts = segs[s].getElementsByTagName('trkpt');
      const coords = [];
      for (let p = 0; p < pts.length; p++) {
        const lat = parseFloat(pts[p].getAttribute('lat'));
        const lon = parseFloat(pts[p].getAttribute('lon'));
        if (!Number.isNaN(lat) && !Number.isNaN(lon)) coords.push([lon, lat]);
      }
      if (coords.length >= 2) {
        idx += 1;
        stats.lines += 1;
        features.push(
          buildNormalizedFeature(
            idx,
            fileName,
            { type: 'LineString', coordinates: coords },
            { name, folder: 'GPX Tracks', lineColor: '#0b66e4', lineWidth: 4 }
          )
        );
      }
    }
  }

  // Routes -> LineStrings
  const rtes = xml.getElementsByTagName('rte');
  for (let i = 0; i < rtes.length; i++) {
    const name = rtes[i].getElementsByTagName('name')[0]?.textContent?.trim() || `Route ${i + 1}`;
    const pts = rtes[i].getElementsByTagName('rtept');
    const coords = [];
    for (let p = 0; p < pts.length; p++) {
      const lat = parseFloat(pts[p].getAttribute('lat'));
      const lon = parseFloat(pts[p].getAttribute('lon'));
      if (!Number.isNaN(lat) && !Number.isNaN(lon)) coords.push([lon, lat]);
    }
    if (coords.length >= 2) {
      idx += 1;
      stats.lines += 1;
      features.push(
        buildNormalizedFeature(
          idx,
          fileName,
          { type: 'LineString', coordinates: coords },
          { name, folder: 'GPX Routes', lineColor: '#f59e0b', lineWidth: 4 }
        )
      );
    }
  }

  return {
    fileName,
    format: 'GPX',
    documentName: xml.getElementsByTagName('metadata')[0]?.getElementsByTagName('name')[0]?.textContent?.trim() || fileName,
    featureCollection: { type: 'FeatureCollection', features },
    stats: { total: features.length, ...stats },
  };
}

function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseCsvFile(text, fileName = 'points.csv') {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one coordinate row.');
  }

  const headers = splitCsvLine(lines[0]);
  const lower = headers.map(h => h.toLowerCase());
  const latIdx = lower.findIndex(h => ['lat', 'latitude', 'y'].includes(h));
  const lngIdx = lower.findIndex(h => ['lng', 'lon', 'long', 'longitude', 'x'].includes(h));
  if (latIdx === -1 || lngIdx === -1) {
    throw new Error('CSV must have latitude (lat/latitude) and longitude (lng/lon/longitude) columns.');
  }

  const nameIdx = lower.findIndex(h => ['name', 'title', 'id', 'label', 'station', 'device'].includes(h));
  const descIdx = lower.findIndex(h => ['description', 'desc', 'notes', 'remarks'].includes(h));
  const colorIdx = lower.findIndex(h => h === 'color');

  const features = [];
  let idx = 0;

  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvLine(lines[r]);
    const lat = parseFloat(cols[latIdx]);
    const lng = parseFloat(cols[lngIdx]);
    if (Number.isNaN(lat) || Number.isNaN(lng)) continue;

    idx += 1;
    const extra = {};
    headers.forEach((h, cIdx) => {
      if (cIdx !== latIdx && cIdx !== lngIdx && cols[cIdx] !== undefined && cols[cIdx] !== '') {
        extra[h] = cols[cIdx];
      }
    });

    features.push(
      buildNormalizedFeature(
        idx,
        fileName,
        { type: 'Point', coordinates: [lng, lat] },
        {
          name: (nameIdx !== -1 && cols[nameIdx]) || `Point ${idx}`,
          description: (descIdx !== -1 && cols[descIdx]) || '',
          folder: 'CSV Points',
          color: (colorIdx !== -1 && cols[colorIdx]) || '#4f7df3',
          extendedData: extra,
        }
      )
    );
  }

  return {
    fileName,
    format: 'CSV',
    documentName: fileName,
    featureCollection: { type: 'FeatureCollection', features },
    stats: { total: features.length, points: features.length, lines: 0, polygons: 0, folders: [] },
  };
}

function propagateTleAtTime(tle, targetDate) {
  const MU = 398600.4418;
  const RE = 6378.137;
  const J2 = 0.00108263;
  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;

  const dtSec = (targetDate.getTime() - tle.epochMs) / 1000;
  const n = (tle.meanMotion * 2 * Math.PI) / 86400; // rad/s
  const a = Math.cbrt(MU / (n * n)); // km
  const e = tle.eccentricity;
  const inc = tle.inclination * DEG2RAD;

  // J2 secular precession rates
  const factor = -1.5 * n * J2 * Math.pow(RE / a, 2) / Math.pow(1 - e * e, 2);
  const raanDot = factor * Math.cos(inc);
  const argpDot = -0.5 * factor * (5 * Math.cos(inc) * Math.cos(inc) - 1);

  const raan = tle.raan * DEG2RAD + raanDot * dtSec;
  const argp = tle.argPerigee * DEG2RAD + argpDot * dtSec;
  const M = (tle.meanAnomaly * DEG2RAD + n * dtSec) % (2 * Math.PI);

  // Solve Kepler's equation M = E - e*sin(E)
  let E = M;
  for (let k = 0; k < 6; k++) {
    E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }

  const sinE2 = Math.sin(E / 2);
  const cosE2 = Math.cos(E / 2);
  const nu = 2 * Math.atan2(Math.sqrt(1 + e) * sinE2, Math.sqrt(1 - e) * cosE2);
  const u = argp + nu;

  const xEci = Math.cos(raan) * Math.cos(u) - Math.sin(raan) * Math.sin(u) * Math.cos(inc);
  const yEci = Math.sin(raan) * Math.cos(u) + Math.cos(raan) * Math.sin(u) * Math.cos(inc);
  const zEci = Math.sin(u) * Math.sin(inc);

  const jd = targetDate.getTime() / 86400000 + 2440587.5;
  const tUt1 = (jd - 2451545.0) / 36525.0;
  const gmstDeg =
    (280.46061837 +
      360.98564736629 * (jd - 2451545.0) +
      0.000387933 * tUt1 * tUt1) %
    360;

  const lat = Math.asin(Math.max(-1, Math.min(1, zEci))) * RAD2DEG;
  let lon = (Math.atan2(yEci, xEci) * RAD2DEG - gmstDeg) % 360;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;

  const altKm = a - 6371.0;
  const velKmS = Math.sqrt(MU / a);
  const periodMin = 1440 / tle.meanMotion;

  return { lng: lon, lat, altKm, velKmS, periodMin };
}

export function parseTleFile(text, fileName = 'satellites.tle') {
  const lines = text
    .split(/\r?\n/)
    .map(l => l.trimEnd())
    .filter(l => l.trim().length > 0);

  const entries = [];
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i].trim();
    if (cur.startsWith('1 ') && i + 1 < lines.length && lines[i + 1].trim().startsWith('2 ')) {
      const prevName =
        i > 0 && !lines[i - 1].trim().startsWith('1 ') && !lines[i - 1].trim().startsWith('2 ')
          ? lines[i - 1].trim()
          : `NORAD ${cur.slice(2, 7).trim()}`;
      entries.push({ name: prevName, line1: cur, line2: lines[i + 1].trim() });
      i += 1;
    }
  }

  if (entries.length === 0) {
    throw new Error('No valid Two-Line Element (TLE) blocks found.');
  }

  const now = new Date();
  const features = [];
  const stats = { points: 0, lines: 0, polygons: 0, folders: ['TLE Orbits'] };
  let idx = 0;

  const palette = ['#2563eb', '#f59e0b', '#10b981', '#8b5cf6', '#ef4444', '#06b6d4'];

  entries.forEach((entry, sIdx) => {
    const yr2 = parseInt(entry.line1.slice(18, 20), 10);
    const epochYear = yr2 >= 57 ? 1900 + yr2 : 2000 + yr2;
    const epochDay = parseFloat(entry.line1.slice(20, 32));
    const epochMs = Date.UTC(epochYear, 0, 1) + (epochDay - 1) * 86400000;

    const tle = {
      name: entry.name,
      noradId: entry.line1.slice(2, 7).trim(),
      inclination: parseFloat(entry.line2.slice(8, 16)),
      raan: parseFloat(entry.line2.slice(17, 25)),
      eccentricity: parseFloat('0.' + entry.line2.slice(26, 33).trim()),
      argPerigee: parseFloat(entry.line2.slice(34, 42)),
      meanAnomaly: parseFloat(entry.line2.slice(43, 51)),
      meanMotion: parseFloat(entry.line2.slice(52, 63)),
      epochMs,
    };

    if ([tle.inclination, tle.raan, tle.meanAnomaly, tle.meanMotion].some(Number.isNaN)) {
      return;
    }

    const color = palette[sIdx % palette.length];
    const currentPos = propagateTleAtTime(tle, now);

    // Build ground track (-45 min to +45 min, split at antimeridian)
    const segments = [[]];
    for (let m = -45; m <= 45; m += 2) {
      const pt = propagateTleAtTime(tle, new Date(now.getTime() + m * 60000));
      const curSeg = segments[segments.length - 1];
      if (curSeg.length > 0) {
        const prevLng = curSeg[curSeg.length - 1][0];
        if (Math.abs(pt.lng - prevLng) > 180) {
          segments.push([]);
        }
      }
      segments[segments.length - 1].push([pt.lng, pt.lat]);
    }

    segments.forEach((seg, segIdx) => {
      if (seg.length < 2) return;
      idx += 1;
      stats.lines += 1;
      features.push(
        buildNormalizedFeature(
          idx,
          fileName,
          { type: 'LineString', coordinates: seg },
          {
            name: `${tle.name} Ground Track${segments.length > 1 ? ` (${segIdx + 1})` : ''}`,
            description: `NORAD ${tle.noradId} · Inclination ${tle.inclination.toFixed(2)}°`,
            folder: 'TLE Orbits',
            lineColor: color,
            lineWidth: 3,
            extendedData: {
              NORAD_ID: tle.noradId,
              Altitude_km: currentPos.altKm.toFixed(1),
              Period_min: currentPos.periodMin.toFixed(1),
            },
          }
        )
      );
    });

    idx += 1;
    stats.points += 1;
    features.push(
      buildNormalizedFeature(
        idx,
        fileName,
        { type: 'Point', coordinates: [currentPos.lng, currentPos.lat] },
        {
          name: tle.name,
          description: `Live sub-satellite position (NORAD ${tle.noradId})`,
          folder: 'TLE Satellites',
          color,
          extendedData: {
            NORAD_ID: tle.noradId,
            Altitude_km: currentPos.altKm.toFixed(1),
            Velocity_kms: currentPos.velKmS.toFixed(2),
            Inclination_deg: tle.inclination.toFixed(2),
            Period_min: currentPos.periodMin.toFixed(1),
            Epoch_UTC: new Date(tle.epochMs).toISOString().slice(0, 19) + 'Z',
          },
        }
      )
    );
  });

  return {
    fileName,
    format: 'TLE',
    documentName: fileName,
    featureCollection: { type: 'FeatureCollection', features },
    stats: { total: features.length, ...stats },
  };
}

export function parseSpatialFile(text, fileName = 'map-data.kml') {
  const lower = String(fileName).toLowerCase();
  if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
    return parseGeoJsonFile(text, fileName);
  }
  if (lower.endsWith('.gpx')) {
    return parseGpxFile(text, fileName);
  }
  if (lower.endsWith('.csv')) {
    return parseCsvFile(text, fileName);
  }
  if (lower.endsWith('.tle') || (lower.endsWith('.txt') && /^\s*1\s+\d{4,5}/m.test(text))) {
    return parseTleFile(text, fileName);
  }
  const res = parseKmlToGeoJson(text, fileName);
  return { format: 'KML', ...res };
}

export function getBoundsCoordsFromFeatures(features = []) {
  const coords = [];
  const push = (c) => {
    if (Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number') {
      coords.push([c[0], c[1]]);
    }
  };
  features.forEach(f => {
    const g = f.geometry;
    if (!g) return;
    if (g.type === 'Point') push(g.coordinates);
    else if (g.type === 'LineString') g.coordinates.forEach(push);
    else if (g.type === 'Polygon') g.coordinates.forEach(ring => ring.forEach(push));
  });
  return coords;
}
