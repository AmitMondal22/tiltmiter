import { useState, useEffect, useMemo } from 'react';
import {
  getDevices, getDeviceTelemetry, getSites, getStructures, getOrganizations, getProjects
} from '../api/apiClient';
import LocationMapView from '../components/LocationMapView';
import MapSidebar from '../components/MapSidebar';
import { MapSkeleton } from '../components/SkeletonLoader';
import { getBoundsCoordsFromFeatures } from '../utils/kmlParser';
import { INSAR_COLOR_BANDS, synthesizeSiteInsarPoints } from '../utils/insarParser';

export default function DashboardPage({ devices = [] }) {
  const [fetchedDevices, setFetchedDevices] = useState([]);
  const [structuresList, setStructuresList] = useState([]);
  const [sitesList, setSitesList] = useState([]);
  const [orgsList, setOrgsList] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [loading, setLoading] = useState(true);

  const deviceList = devices && devices.length > 0 ? devices : fetchedDevices;

  // Map sidebar (Tools + Layers visibility + Uploaded GIS Plots + Atlas InSAR)
  const [mapInstance, setMapInstance] = useState(null);
  const [activeTool, setActiveTool] = useState('select');
  const [showVectorArrows, setShowVectorArrows] = useState(false);
  const [showMergedDrawer, setShowMergedDrawer] = useState(false);
  const [showInsar, setShowInsar] = useState(false);
  const [showInsarExample, setShowInsarExample] = useState(false);
  const [insarMetric, setInsarMetric] = useState('velocity'); // 'velocity' | 'displacement'
  const [insarTelemetryByDevice, setInsarTelemetryByDevice] = useState({});
  const [insarFeedBand, setInsarFeedBand] = useState(null);
  const [insarFeedBrush, setInsarFeedBrush] = useState('cluster');
  const [fedInsarPoints, setFedInsarPoints] = useState([]);
  const [uploadedInsarLayers, setUploadedInsarLayers] = useState(() => {
    try {
      const saved = localStorage.getItem('inclinox_uploaded_insar_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      return [];
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.removeItem('inclinox_fed_insar_points_v1');
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('inclinox_uploaded_insar_v1', JSON.stringify(uploadedInsarLayers));
    } catch {
      // ignore quota errors
    }
  }, [uploadedInsarLayers]);
  const [uploadedGisLayers, setUploadedGisLayers] = useState(() => {
    try {
      const saved = localStorage.getItem('inclinox_dashboard_gis_layers_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      return [];
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('inclinox_dashboard_gis_layers_v1', JSON.stringify(uploadedGisLayers));
    } catch {
      // ignore localStorage quota errors
    }
  }, [uploadedGisLayers]);

  // Fetch fallback devices only when prop list is empty
  useEffect(() => {
    if (devices && devices.length > 0) return;
    let mounted = true;
    getDevices()
      .then(res => {
        if (mounted) setFetchedDevices(Array.isArray(res?.devices) ? res.devices : []);
      })
      .catch(() => {
        if (mounted) setFetchedDevices([]);
      });
    return () => { mounted = false; };
  }, [devices]);

  // Load sites, structures, organizations, and projects for Dashboard Map
  useEffect(() => {
    let mounted = true;
    Promise.allSettled([getSites(), getStructures(), getOrganizations(), getProjects()])
      .then(([sitesRes, structRes, orgsRes, projRes]) => {
        if (!mounted) return;
        if (sitesRes.status === 'fulfilled') {
          const sData = sitesRes.value?.sites || sitesRes.value || [];
          setSitesList(Array.isArray(sData) ? sData : []);
        }
        if (structRes.status === 'fulfilled') {
          const stData = structRes.value?.structures || structRes.value || [];
          setStructuresList(Array.isArray(stData) ? stData : []);
        }
        if (orgsRes.status === 'fulfilled') {
          const oData = orgsRes.value?.organizations || orgsRes.value || [];
          setOrgsList(Array.isArray(oData) ? oData : []);
        }
        if (projRes.status === 'fulfilled') {
          const pData = projRes.value?.projects || projRes.value || [];
          setProjectsList(Array.isArray(pData) ? pData : []);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => { mounted = false; };
  }, []);

  const zoomToUploadedLayer = (layer) => {
    const coords = getBoundsCoordsFromFeatures(layer?.featureCollection?.features || []);
    if (!coords.length || !mapInstance) return;
    const lngs = coords.map(c => c[0]);
    const lats = coords.map(c => c[1]);
    mapInstance.fitBounds(
      [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
      { padding: 80, maxZoom: 17.5, duration: 800 }
    );
  };

  const handleAddUploadedLayer = (layer) => {
    setUploadedGisLayers(prev => [layer, ...prev]);
    zoomToUploadedLayer(layer);
  };

  const handleToggleUploadedLayer = (layerId) => {
    setUploadedGisLayers(prev => prev.map(l => (l.id === layerId ? { ...l, visible: !l.visible } : l)));
  };

  const handleRemoveUploadedLayer = (layerId) => {
    setUploadedGisLayers(prev => prev.filter(l => l.id !== layerId));
  };

  // Layer visibility defaults (anything omitted defaults to ON)
  const [layerVisible, setLayerVisible] = useState({
    overlays: false,
    isolines: false,
    background: true,
    'wm:satellite': true,
    'wm:terrain': false,
  });

  const isOn = (id) => {
    if (id === 'insar') return showInsar;
    return layerVisible[id] ?? true;
  };

  const handleToggleLayer = (id, value) => {
    if (id === 'insar') {
      setShowInsar(Boolean(value));
      return;
    }
    setLayerVisible(prev => {
      if (id === 'wm:satellite' && value) {
        return { ...prev, 'wm:satellite': true, 'wm:terrain': false };
      }
      if (id === 'wm:terrain' && value) {
        return { ...prev, 'wm:satellite': false, 'wm:terrain': true };
      }
      return { ...prev, [id]: value };
    });
  };

  const sidebarLayers = useMemo(() => [
    { id: 'overlays', label: 'Overlays', icon: 'Layers' },
    { id: 'insar', label: 'Atlas InSAR', icon: 'Satellite' },
    {
      id: 'sensors', label: 'Sensors', icon: 'Radio',
      children: deviceList.map(dv => ({ id: `dev:${dv.id}`, label: dv.name || dv.id, device: dv })),
    },
    {
      id: 'assets', label: 'Assets', icon: 'Box',
      children: structuresList.map(st => ({ id: `st:${st.id}`, label: st.name })),
    },
    { id: 'isolines', label: 'Isolines', icon: 'Waves' },
    {
      id: 'webmaps', label: 'Web maps', icon: 'Globe',
      children: [
        { id: 'wm:satellite', label: 'Satellite' },
        { id: 'wm:terrain', label: 'Terrain' },
      ],
    },
    { id: 'background', label: 'Background', icon: 'Image' },
  ], [deviceList, structuresList]);

  const visibleDevices = useMemo(
    () => deviceList.filter(dv => layerVisible[`dev:${dv.id}`] ?? true),
    [deviceList, layerVisible]
  );

  const visibleStructures = useMemo(
    () => structuresList.filter(st => layerVisible[`st:${st.id}`] ?? true),
    [structuresList, layerVisible]
  );

  const handleMapAction = (id) => {
    if (id === 'arrows') {
      setShowVectorArrows(v => !v);
      return;
    }
    if (id === 'tableDrawer') {
      setShowMergedDrawer(v => !v);
      return;
    }
    if (id === 'insar') {
      setShowInsar(v => !v);
      return;
    }
    if (!mapInstance) return;
    if (id === 'zoomIn') mapInstance.zoomIn({ duration: 250 });
    if (id === 'zoomOut') mapInstance.zoomOut({ duration: 250 });
    if (id === 'reset') {
      mapInstance.flyTo({ center: [88.3639, 22.5726], zoom: 5, pitch: 0, bearing: 0, duration: 700 });
    }
    if (id === 'fit') {
      const pts = visibleDevices
        .map(dv => [parseFloat(dv.longitude), parseFloat(dv.latitude)])
        .filter(([lng, lat]) => !isNaN(lng) && !isNaN(lat));
      if (pts.length > 0) {
        const lngs = pts.map(p => p[0]);
        const lats = pts.map(p => p[1]);
        mapInstance.fitBounds(
          [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
          { padding: 70, maxZoom: 15.5, duration: 700 }
        );
      }
    }
  };

  // Fetch 24h telemetry for visible devices when InSAR / Deformation Velocity mode turns on
  useEffect(() => {
    if (!showInsar) return;
    const missing = visibleDevices
      .map(d => String(d.id))
      .filter(id => id && insarTelemetryByDevice[id] === undefined)
      .slice(0, 20);
    if (missing.length === 0) return;

    let cancelled = false;
    const loadInsarRates = async () => {
      for (let i = 0; i < missing.length; i += 5) {
        if (cancelled) return;
        const batch = missing.slice(i, i + 5);
        const entries = await Promise.all(
          batch.map(async (id) => {
            try {
              const res = await getDeviceTelemetry(id, null, null, '24h');
              const rows = res?.telemetry || res?.data || res?.history || (Array.isArray(res) ? res : []);
              return [id, Array.isArray(rows) ? rows : []];
            } catch {
              return [id, []];
            }
          })
        );
        if (cancelled) return;
        setInsarTelemetryByDevice(prev => ({ ...prev, ...Object.fromEntries(entries) }));
      }
    };
    loadInsarRates();
    return () => { cancelled = true; };
  }, [showInsar, visibleDevices, insarTelemetryByDevice]);

  const zoomToUploadedInsarLayer = (layer) => {
    const pts = layer?.points || [];
    if (!pts.length || !mapInstance) return;
    const lngs = pts.map(p => p.lng);
    const lats = pts.map(p => p.lat);
    mapInstance.fitBounds(
      [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
      { padding: 80, maxZoom: 17, duration: 800 }
    );
  };

  const handleAddUploadedInsarLayer = (layer) => {
    setUploadedInsarLayers(prev => [layer, ...prev]);
    setShowInsar(true);
    zoomToUploadedInsarLayer(layer);
  };

  const handleToggleUploadedInsarLayer = (layerId) => {
    setUploadedInsarLayers(prev => prev.map(l => (l.id === layerId ? { ...l, visible: !l.visible } : l)));
  };

  const handleRemoveUploadedInsarLayer = (layerId) => {
    setUploadedInsarLayers(prev => prev.filter(l => l.id !== layerId));
  };

  const handleFeedInsarAtPoint = (lng, lat) => {
    if (!insarFeedBand) return;
    const band = INSAR_COLOR_BANDS.find(b => b.id === insarFeedBand);
    if (!band) return;
    const batchId = `batch-${Date.now()}`;
    const nowIso = new Date().toISOString();

    if (insarFeedBrush === 'single') {
      const pt = {
        id: `FED_${Date.now().toString().slice(-5)}`,
        batchId,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        losDisp: band.losDisp,
        velocity: band.velocity,
        velocityDaily: Number((band.velocity / 365.25).toFixed(4)),
        coherence: 0.96,
        elevation: 680,
        siteName: band.label,
        track: 'Manual Feed',
        timestamp: nowIso,
        source: `Manual InSAR Feed (${band.label})`,
      };
      setFedInsarPoints(prev => [...prev, pt]);
      return;
    }

    const nextBatch = [];
    const rings = [
      { count: 1, r: 0 },
      { count: 6, r: 0.00032 },
      { count: 9, r: 0.00068 },
      { count: 8, r: 0.00105 },
    ];
    let n = 1;
    rings.forEach((ring, rIdx) => {
      for (let i = 0; i < ring.count; i++) {
        const angle = (i / ring.count) * Math.PI * 2 + rIdx * 0.45;
        const jitter = ((n * 37) % 10 - 5) * 0.00003;
        nextBatch.push({
          id: `FED_${Date.now().toString().slice(-4)}_${n}`,
          batchId,
          lat: Number((lat + Math.sin(angle) * ring.r + jitter).toFixed(6)),
          lng: Number((lng + Math.cos(angle) * ring.r - jitter).toFixed(6)),
          losDisp: band.losDisp,
          velocity: band.velocity,
          velocityDaily: Number((band.velocity / 365.25).toFixed(4)),
          coherence: 0.95,
          elevation: 680,
          siteName: band.label,
          track: 'Manual Zone Feed',
          timestamp: nowIso,
          source: `Manual InSAR Feed (${band.label})`,
        });
        n++;
      }
    });
    setFedInsarPoints(prev => [...prev, ...nextBatch]);
  };

  const handleUndoFedInsar = () => {
    setFedInsarPoints(prev => {
      if (prev.length === 0) return prev;
      const lastBatch = prev[prev.length - 1]?.batchId;
      if (!lastBatch) return prev.slice(0, -1);
      return prev.filter(p => p.batchId !== lastBatch);
    });
  };

  const insarPoints = useMemo(() => {
    if (!showInsar) return [];
    const uploadedPts = uploadedInsarLayers
      .filter(l => l && l.visible !== false)
      .flatMap(l => l.points || []);
    const sitePts = showInsarExample
      ? synthesizeSiteInsarPoints(visibleDevices, sitesList, insarTelemetryByDevice, visibleStructures)
      : [];
    return [...sitePts, ...uploadedPts, ...fedInsarPoints];
  }, [showInsar, showInsarExample, uploadedInsarLayers, visibleDevices, sitesList, insarTelemetryByDevice, visibleStructures, fedInsarPoints]);

  return (
    <div className="space-y-4 font-sans text-slate-800">
      <div className="relative">
        <MapSidebar
          layers={sidebarLayers}
          isOn={isOn}
          onToggle={handleToggleLayer}
          activeTool={activeTool}
          onToolChange={setActiveTool}
          onAction={handleMapAction}
          showVectorArrows={showVectorArrows}
          showMergedDrawer={showMergedDrawer}
          showInsar={showInsar}
          showInsarExample={showInsarExample}
          onToggleInsarExample={() => setShowInsarExample(v => !v)}
          insarMetric={insarMetric}
          onInsarMetricChange={setInsarMetric}
          insarFeedBand={insarFeedBand}
          onInsarFeedBandChange={setInsarFeedBand}
          insarFeedBrush={insarFeedBrush}
          onInsarFeedBrushChange={setInsarFeedBrush}
          fedInsarCount={fedInsarPoints.length}
          onUndoFedInsar={handleUndoFedInsar}
          onClearFedInsar={() => setFedInsarPoints([])}
          uploadedInsarLayers={uploadedInsarLayers}
          onAddUploadedInsarLayer={handleAddUploadedInsarLayer}
          onToggleUploadedInsarLayer={handleToggleUploadedInsarLayer}
          onRemoveUploadedInsarLayer={handleRemoveUploadedInsarLayer}
          onZoomUploadedInsarLayer={zoomToUploadedInsarLayer}
          uploadedLayers={uploadedGisLayers}
          onAddUploadedLayer={handleAddUploadedLayer}
          onToggleUploadedLayer={handleToggleUploadedLayer}
          onRemoveUploadedLayer={handleRemoveUploadedLayer}
          onZoomUploadedLayer={zoomToUploadedLayer}
        />

        {loading && sitesList.length === 0 && deviceList.length === 0 ? (
          <MapSkeleton />
        ) : (
          <LocationMapView
            sites={sitesList}
            devices={visibleDevices}
            structures={visibleStructures}
            projects={projectsList}
            organizations={orgsList}
            alarms={[]}
            initialSelectedSiteId="ALL"
            onSelectSite={() => { }}
            pointOnlyMarkers={true}
            controlsInsideMap={true}
            hideLeftZoomStack={true}
            fullHeight={true}
            onMapReady={setMapInstance}
            activeTool={activeTool}
            onActiveToolChange={setActiveTool}
            uploadedLayers={uploadedGisLayers}
            showVectorArrows={showVectorArrows}
            showMergedDrawer={showMergedDrawer}
            onCloseMergedDrawer={() => setShowMergedDrawer(false)}
            showInsar={showInsar}
            insarMetric={insarMetric}
            insarPoints={insarPoints}
            insarTelemetryByDevice={insarTelemetryByDevice}
            insarFeedBand={insarFeedBand}
            onFeedInsarPoint={handleFeedInsarAtPoint}
            layerVisibility={{
              overlays: isOn('overlays'),
              isolines: isOn('isolines'),
              background: isOn('background'),
              webmap: isOn('wm:terrain') ? 'topo' : 'satellite',
            }}
          />
        )}
      </div>
    </div>
  );
}
