import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Upload, FileCode2, MapPin, Eye, EyeOff, Trash2, Crosshair,
  Search, Download, Layers, Sparkles, X, ChevronLeft, ChevronRight
} from 'lucide-react';
import { parseKmlToGeoJson, SAMPLE_SLOPE_KML } from '../utils/kmlParser';

const STORAGE_KEY = 'inclinox_kml_layers_v1';

const BASE_STYLES = {
  googleStreet: {
    name: 'Google Maps',
    tiles: [
      'https://mt0.google.com/vt/lyrs=m&hl=en&x={x}&y={y}&z={z}',
      'https://mt1.google.com/vt/lyrs=m&hl=en&x={x}&y={y}&z={z}',
    ],
    maxzoom: 20,
  },
  googleHybrid: {
    name: 'Google Satellite',
    tiles: [
      'https://mt0.google.com/vt/lyrs=y&hl=en&x={x}&y={y}&z={z}',
      'https://mt1.google.com/vt/lyrs=y&hl=en&x={x}&y={y}&z={z}',
    ],
    maxzoom: 20,
  },
  street: {
    name: 'OSM Street',
    tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
    maxzoom: 19,
  },
  topo: {
    name: 'Terrain',
    tiles: ['https://tile.opentopomap.org/{z}/{x}/{y}.png'],
    maxzoom: 17,
  },
};

function buildMapStyle(styleKey) {
  const cfg = BASE_STYLES[styleKey] || BASE_STYLES.googleStreet;
  return {
    version: 8,
    sources: {
      base: {
        type: 'raster',
        tiles: cfg.tiles,
        tileSize: 256,
        maxzoom: cfg.maxzoom,
      },
    },
    layers: [
      { id: 'base-layer', type: 'raster', source: 'base', minzoom: 0, maxzoom: 22 },
    ],
  };
}

function getBoundsFromFeatures(features) {
  const b = new maplibregl.LngLatBounds();
  let hasAny = false;

  const extendCoord = (c) => {
    if (Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number') {
      b.extend([c[0], c[1]]);
      hasAny = true;
    }
  };

  features.forEach((f) => {
    const g = f.geometry;
    if (!g) return;
    if (g.type === 'Point') extendCoord(g.coordinates);
    else if (g.type === 'LineString') g.coordinates.forEach(extendCoord);
    else if (g.type === 'Polygon') g.coordinates.forEach(ring => ring.forEach(extendCoord));
  });

  return hasAny ? b : null;
}

function createTeardropPinEl(color = '#4f7df3', title = '') {
  const el = document.createElement('div');
  el.className = 'kml-teardrop-pin cursor-pointer select-none';
  el.style.zIndex = '5';
  el.title = title;
  el.innerHTML = `
    <svg width="28" height="38" viewBox="0 0 28 38" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 2px 3px rgba(0,0,0,0.45)); display: block;">
      <path d="M14 1.5C7.1 1.5 1.5 7.1 1.5 14C1.5 23.1 14 36.5 14 36.5C14 36.5 26.5 23.1 26.5 14C26.5 7.1 20.9 1.5 14 1.5Z" fill="${color}" stroke="#1e293b" stroke-width="1.8" stroke-linejoin="round"/>
      <circle cx="14" cy="13.5" r="3.6" fill="#0f172a"/>
    </svg>
  `;
  return el;
}

export default function KmlMappingPage() {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const pinMarkersRef = useRef([]);
  const fileInputRef = useRef(null);

  const [kmlLayers, setKmlLayers] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return [];
  });
  const [mapStyleKey, setMapStyleKey] = useState('googleStreet');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFeature, setSelectedFeature] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [projectedShapes, setProjectedShapes] = useState({ polygons: [], lines: [] });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(kmlLayers));
    } catch (_) {}
  }, [kmlLayers]);

  // Combined visible GeoJSON for MapLibre & SVG rendering
  const visibleFeatures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return kmlLayers
      .filter(layer => layer.visible)
      .flatMap(layer =>
        (layer.featureCollection?.features || []).map(f => ({
          ...f,
          properties: {
            ...f.properties,
            layerId: layer.id,
            layerName: layer.documentName || layer.fileName,
          },
        }))
      )
      .filter(f => {
        if (!q) return true;
        return (
          f.properties?.name?.toLowerCase().includes(q) ||
          f.properties?.folder?.toLowerCase().includes(q) ||
          f.properties?.description?.toLowerCase().includes(q)
        );
      });
  }, [kmlLayers, searchQuery]);

  const visibleFeaturesRef = useRef(visibleFeatures);
  visibleFeaturesRef.current = visibleFeatures;

  // Project KML Polygons & LineStrings to SVG overlay so they always render crisply over any base map
  const syncSvgShapes = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;

    const features = visibleFeaturesRef.current || [];
    const polygons = [];
    const lines = [];

    features.forEach((feat) => {
      const g = feat.geometry;
      if (!g) return;

      if (g.type === 'Polygon' && Array.isArray(g.coordinates?.[0])) {
        const ring = g.coordinates[0];
        const pts = ring
          .map(c => {
            const p = map.project([c[0], c[1]]);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        polygons.push({
          id: feat.properties?.__fid || Math.random(),
          pointsStr: pts,
          fill: feat.properties?.polyColor || '#22c55e',
          fillOpacity: feat.properties?.polyOpacity ?? 0.28,
          stroke: feat.properties?.lineColor || '#15803d',
          strokeWidth: feat.properties?.lineWidth || 3,
          feature: feat,
        });
      } else if (g.type === 'LineString' && Array.isArray(g.coordinates)) {
        const pts = g.coordinates
          .map(c => {
            const p = map.project([c[0], c[1]]);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        lines.push({
          id: feat.properties?.__fid || Math.random(),
          pointsStr: pts,
          stroke: feat.properties?.lineColor || '#0b66e4',
          strokeWidth: feat.properties?.lineWidth || 4,
          feature: feat,
        });
      }
    });

    setProjectedShapes({ polygons, lines });
  }, []);

  // Render teardrop pins (or WebGL circle layer fallback for >500 points)
  const syncPoints = useCallback((map, features) => {
    if (!map) return;
    const pointFeatures = features.filter(f => f.geometry?.type === 'Point');
    const useHtmlPins = pointFeatures.length <= 500;

    pinMarkersRef.current.forEach(m => m.remove());
    pinMarkersRef.current = [];

    if (useHtmlPins) {
      pointFeatures.forEach((feat) => {
        const [lng, lat] = feat.geometry.coordinates;
        if (typeof lng !== 'number' || typeof lat !== 'number') return;
        const el = createTeardropPinEl(feat.properties?.color || '#4f7df3', feat.properties?.name || '');
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          setSelectedFeature(feat);
        });
        const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
          .setLngLat([lng, lat])
          .addTo(map);
        pinMarkersRef.current.push(marker);
      });
    }

    // Large-dataset fallback WebGL layer
    try {
      const pointCollection = {
        type: 'FeatureCollection',
        features: useHtmlPins ? [] : pointFeatures,
      };
      if (!map.getSource('kml-points-source')) {
        map.addSource('kml-points-source', { type: 'geojson', data: pointCollection });
      } else {
        map.getSource('kml-points-source').setData(pointCollection);
      }
      if (!map.getLayer('kml-points-circle')) {
        map.addLayer({
          id: 'kml-points-circle',
          type: 'circle',
          source: 'kml-points-source',
          paint: {
            'circle-radius': 7,
            'circle-color': '#4f7df3',
            'circle-stroke-width': 2,
            'circle-stroke-color': '#1e293b',
          },
        });
      }
    } catch (_) {}
  }, []);

  // Initialize MapLibre
  useEffect(() => {
    if (!mapContainerRef.current) return;
    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: buildMapStyle(mapStyleKey),
      center: [88.405, 22.577],
      zoom: 16,
      maxZoom: 20,
    });
    mapRef.current = map;

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

    map.on('load', () => {
      syncPoints(map, visibleFeaturesRef.current);
      syncSvgShapes();
      const b = getBoundsFromFeatures(visibleFeaturesRef.current);
      if (b) map.fitBounds(b, { padding: 70, maxZoom: 18 });
    });

    map.on('move', syncSvgShapes);
    map.on('zoom', syncSvgShapes);
    map.on('resize', syncSvgShapes);

    map.on('click', 'kml-points-circle', (e) => {
      const feat = e.features?.[0];
      if (!feat) return;
      let ext = feat.properties?.extendedData;
      if (typeof ext === 'string') {
        try { ext = JSON.parse(ext); } catch (_) { ext = {}; }
      }
      setSelectedFeature({
        ...feat,
        properties: { ...feat.properties, extendedData: ext || {} },
      });
    });

    return () => {
      pinMarkersRef.current.forEach(m => m.remove());
      pinMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [syncPoints, syncSvgShapes]);

  // Update style on switch
  const isFirstStyle = useRef(true);
  useEffect(() => {
    if (isFirstStyle.current) {
      isFirstStyle.current = false;
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(buildMapStyle(mapStyleKey));
    map.once('style.load', () => {
      syncPoints(map, visibleFeaturesRef.current);
      syncSvgShapes();
    });
  }, [mapStyleKey, syncPoints, syncSvgShapes]);

  // Sync SVG shapes & pins whenever visibleFeatures changes
  useEffect(() => {
    syncPoints(mapRef.current, visibleFeatures);
    syncSvgShapes();
  }, [visibleFeatures, syncPoints, syncSvgShapes]);

  const handleImportText = (text, fileName) => {
    setErrorMsg('');
    try {
      const parsed = parseKmlToGeoJson(text, fileName);
      if (parsed.stats.total === 0) {
        setErrorMsg(`No Point, LineString, or Polygon geometries found in "${fileName}".`);
        return;
      }
      const newLayer = {
        id: `kml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        visible: true,
        ...parsed,
      };
      setKmlLayers(prev => [newLayer, ...prev]);

      const b = getBoundsFromFeatures(parsed.featureCollection.features);
      if (b && mapRef.current) {
        mapRef.current.fitBounds(b, { padding: 80, maxZoom: 18, duration: 900 });
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to parse KML file.');
    }
  };

  const handleFilesSelected = (files) => {
    Array.from(files || []).forEach(file => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (typeof ev.target?.result === 'string') {
          handleImportText(ev.target.result, file.name);
        }
      };
      reader.readAsText(file);
    });
  };

  const handleLoadSample = () => {
    handleImportText(SAMPLE_SLOPE_KML, 'survey_grid_sample.kml');
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_SLOPE_KML], { type: 'application/vnd.google-earth.kml+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'survey_grid_sample.kml';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportGeoJson = (layer) => {
    const blob = new Blob([JSON.stringify(layer.featureCollection, null, 2)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${layer.fileName.replace(/\.kml$/i, '')}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const focusFeature = (feat) => {
    setSelectedFeature(feat);
    const map = mapRef.current;
    if (!map) return;
    if (feat.geometry?.type === 'Point') {
      const [lng, lat] = feat.geometry.coordinates;
      map.flyTo({ center: [lng, lat], zoom: 18, duration: 800 });
    } else {
      const b = getBoundsFromFeatures([feat]);
      if (b) map.fitBounds(b, { padding: 80, maxZoom: 18, duration: 800 });
    }
  };

  const zoomToLayer = (layer) => {
    const b = getBoundsFromFeatures(layer.featureCollection?.features || []);
    if (b && mapRef.current) {
      mapRef.current.fitBounds(b, { padding: 70, maxZoom: 18, duration: 800 });
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-48px)] min-h-[620px] gap-3 font-sans">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-2xs">
        <div>
          <h1 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <FileCode2 className="w-5 h-5 text-blue-600" />
            KML Mapping &amp; GIS Import
          </h1>
          <p className="text-xs text-slate-500">
            Upload <code className="text-slate-700 font-semibold">.kml</code> files to view polygons, sweep paths, and Google-style map pins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Base Style Switcher */}
          <div className="flex items-center bg-slate-100 rounded-xl p-0.5 border border-slate-200">
            {Object.entries(BASE_STYLES).map(([key, cfg]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMapStyleKey(key)}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                  mapStyleKey === key ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cfg.name}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Load Sample KML
          </button>

          <button
            type="button"
            onClick={handleDownloadSample}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
            title="Download sample .kml file"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            Sample .kml
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer shadow-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            Import KML
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".kml,.xml"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Main Split View: Left KML Layers Panel + MapLibre Map */}
      <div className="flex-1 flex gap-3 min-h-0 relative">
        {sidebarOpen ? (
          <div className="w-80 shrink-0 flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <Layers className="w-4 h-4 text-blue-600" />
                <span>Imported Layers ({kmlLayers.length})</span>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1 rounded hover:bg-slate-200/70 text-slate-500 cursor-pointer"
                title="Collapse panel"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Drag & Drop Upload Box */}
            <div className="p-3 border-b border-slate-100">
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleFilesSelected(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-3 text-center cursor-pointer transition-colors ${
                  dragOver ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:border-blue-400 hover:bg-slate-50'
                }`}
              >
                <Upload className="w-5 h-5 text-blue-600 mx-auto mb-1" />
                <div className="text-xs font-semibold text-slate-700">Drop .kml file here or click to browse</div>
                <div className="text-[10px] text-slate-400 mt-0.5">Supports Points, LineStrings, Polygons &amp; ExtendedData</div>
              </div>
            </div>

            {/* Uploaded KML Layers */}
            {kmlLayers.length > 0 && (
              <div className="p-2.5 border-b border-slate-100 space-y-1.5 max-h-44 overflow-y-auto">
                {kmlLayers.map(layer => (
                  <div key={layer.id} className="p-2 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-slate-800 truncate" title={layer.documentName}>
                        {layer.documentName || layer.fileName}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setKmlLayers(prev => prev.map(l => l.id === layer.id ? { ...l, visible: !l.visible } : l))}
                          title={layer.visible ? 'Hide layer' : 'Show layer'}
                          className="p-1 rounded hover:bg-white text-slate-600 cursor-pointer"
                        >
                          {layer.visible ? <Eye className="w-3.5 h-3.5 text-blue-600" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => zoomToLayer(layer)}
                          title="Zoom to layer"
                          className="p-1 rounded hover:bg-white text-slate-600 cursor-pointer"
                        >
                          <Crosshair className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportGeoJson(layer)}
                          title="Export as GeoJSON"
                          className="p-1 rounded hover:bg-white text-slate-600 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setKmlLayers(prev => prev.filter(l => l.id !== layer.id))}
                          title="Remove layer"
                          className="p-1 rounded hover:bg-red-50 text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-500">
                      <span>{layer.stats.points} pts</span>
                      <span>&bull;</span>
                      <span>{layer.stats.lines} lines</span>
                      <span>&bull;</span>
                      <span>{layer.stats.polygons} polygons</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Search & Feature List */}
            <div className="p-2.5 border-b border-slate-100">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search KML placemarks..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {visibleFeatures.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400 px-3">
                  No KML data points loaded yet. Click <strong>Import KML</strong> or <strong>Load Sample KML</strong> above.
                </div>
              ) : (
                visibleFeatures.map(f => {
                  const isSel = selectedFeature?.properties?.__fid === f.properties?.__fid;
                  return (
                    <button
                      key={f.properties.__fid}
                      type="button"
                      onClick={() => focusFeature(f)}
                      className={`w-full text-left p-2 rounded-xl border transition-colors cursor-pointer ${
                        isSel ? 'bg-blue-50 border-blue-300' : 'bg-white border-slate-100 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 truncate">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: f.properties.lineColor || f.properties.color }} />
                          <span className="truncate">{f.properties.name}</span>
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold shrink-0">
                          {f.geometry.type}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">
                        {f.properties.folder} {f.properties.description ? `· ${f.properties.description}` : ''}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="absolute top-3 left-3 z-20 p-2 rounded-xl bg-white border border-slate-200 shadow-md hover:bg-slate-50 cursor-pointer"
            title="Show KML panel"
          >
            <ChevronRight className="w-4 h-4 text-slate-700" />
          </button>
        )}

        {/* Map Canvas + Guaranteed Projected SVG Overlay for Polygons & Sweep Paths */}
        <div className="flex-1 relative rounded-2xl border border-slate-200 overflow-hidden bg-slate-100 shadow-2xs">
          <div ref={mapContainerRef} className="w-full h-full" />

          {(projectedShapes.polygons.length > 0 || projectedShapes.lines.length > 0) && (
            <svg className="absolute inset-0 w-full h-full pointer-events-none z-[2]">
              {projectedShapes.polygons.map(poly => (
                <polygon
                  key={`poly-${poly.id}`}
                  points={poly.pointsStr}
                  fill={poly.fill}
                  fillOpacity={poly.fillOpacity}
                  stroke={poly.stroke}
                  strokeWidth={poly.strokeWidth}
                  strokeLinejoin="round"
                  className="pointer-events-auto cursor-pointer"
                  onClick={() => setSelectedFeature(poly.feature)}
                />
              ))}
              {projectedShapes.lines.map(line => (
                <polyline
                  key={`line-${line.id}`}
                  points={line.pointsStr}
                  fill="none"
                  stroke={line.stroke}
                  strokeWidth={line.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="pointer-events-auto cursor-pointer"
                  onClick={() => setSelectedFeature(line.feature)}
                />
              ))}
            </svg>
          )}

          {/* Selected Feature Inspector Card */}
          {selectedFeature && (
            <div className="absolute bottom-4 right-4 z-20 w-80 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-2xl p-3.5 text-xs space-y-2">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{selectedFeature.properties?.name}</div>
                    <div className="text-[10px] text-slate-500">{selectedFeature.properties?.folder} &bull; {selectedFeature.geometry?.type}</div>
                  </div>
                </div>
                <button type="button" onClick={() => setSelectedFeature(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {selectedFeature.properties?.description && (
                <p className="text-[11px] text-slate-600 leading-relaxed">{selectedFeature.properties.description}</p>
              )}

              {selectedFeature.geometry?.type === 'Point' && (
                <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-700">
                  Lat: {Number(selectedFeature.geometry.coordinates[1]).toFixed(6)}, Lng: {Number(selectedFeature.geometry.coordinates[0]).toFixed(6)}
                </div>
              )}

              {selectedFeature.properties?.extendedData && Object.keys(selectedFeature.properties.extendedData).length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-[11px]">
                    <tbody className="divide-y divide-slate-100">
                      {Object.entries(selectedFeature.properties.extendedData).map(([k, v]) => (
                        <tr key={k}>
                          <td className="px-2 py-1 bg-slate-50 font-semibold text-slate-600">{k}</td>
                          <td className="px-2 py-1 text-slate-800 font-mono">{String(v)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
