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
