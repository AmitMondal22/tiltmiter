import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ArrowLeft, Crosshair, Cpu, Eye, EyeOff, RotateCcw,
  CheckCircle2, Layers, Trash2, X
} from 'lucide-react';
import { formatAssetUrl, updateDigitalTwinDevices } from '../api/apiClient';
import { parseTelemetry, formatBatteryPercentage, formatCSQPercentage } from '../utils/telemetryHelper';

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

export default function DigitalTwinGlbViewer({
  twin,
  allDevices = [],
  onBack,
  onTwinUpdated,
  canEdit = true,
}) {
  const containerRef = useRef(null);
  const badgeRefs = useRef({});
  const hoverReadoutRef = useRef(null);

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
  });

  const [mappedDevices, setMappedDevices] = useState(() =>
    Array.isArray(twin?.devices) ? twin.devices : []
  );
  const [selectedParam, setSelectedParam] = useState('resultantTilt');
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [pinMode, setPinMode] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [wireframe, setWireframe] = useState(false);

  const [loadState, setLoadState] = useState(() =>
    twin?.glbUrl
      ? { status: 'loading', progress: 0, error: '' }
      : { status: 'error', progress: 0, error: 'No .glb file uploaded for this Digital Twin yet.' }
  );
  const [pickInfo, setPickInfo] = useState(null);
  const [savingPins, setSavingPins] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState('');
  const [addSensorId, setAddSensorId] = useState('');

  // Keep refs of interaction state so canvas pointer handlers read latest values without rebuilding WebGL
  const interactionStateRef = useRef({ pinMode, selectedDeviceId, mappedDevices, canEdit });
  useEffect(() => {
    interactionStateRef.current = { pinMode, selectedDeviceId, mappedDevices, canEdit };
  }, [pinMode, selectedDeviceId, mappedDevices, canEdit]);

  // Map all platform devices by ID for fast telemetry lookup
  const liveDeviceById = useMemo(() => {
    const map = {};
    allDevices.forEach(d => {
      if (d?.id) map[String(d.id)] = d;
    });
    return map;
  }, [allDevices]);

  // Available devices from same site / project (or all devices) that aren't mapped yet
  const unmappedCandidates = useMemo(() => {
    const mappedSet = new Set(mappedDevices.map(m => String(m.deviceId)));
    const twinSiteId = twin?.siteId;
    const twinProjectId = twin?.projectId;
    return allDevices.filter(d => {
      if (mappedSet.has(String(d.id))) return false;
      if (twinSiteId && d.siteId && String(d.siteId) !== String(twinSiteId)) {
        return false;
      }
      if (!twinSiteId && twinProjectId && d.projectId && Number(d.projectId) !== Number(twinProjectId)) {
        return false;
      }
      return true;
    });
  }, [allDevices, mappedDevices, twin]);

  const activePinnedDevice = useMemo(
    () => mappedDevices.find(m => String(m.deviceId) === String(selectedDeviceId)) || null,
    [mappedDevices, selectedDeviceId]
  );

  const activeLiveRecord = activePinnedDevice ? liveDeviceById[String(activePinnedDevice.deviceId)] : null;

  const persistDevicesJsonb = async (nextDevices, noticeText = 'Device positions saved to PostgreSQL') => {
    if (!twin?.id) return;
    setSavingPins(true);
    setSaveFeedback('');
    try {
      const res = await updateDigitalTwinDevices(twin.id, nextDevices);
      const updated = res?.digitalTwin;
      if (updated) {
        onTwinUpdated?.(updated);
      }
      setSaveFeedback(noticeText);
      setTimeout(() => setSaveFeedback(''), 2500);
    } catch (err) {
      setSaveFeedback(err?.message || 'Failed to save positions');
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
    scene.background = new THREE.Color(0x0b1220);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 20000);
    camera.position.set(120, 120, 120);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.495;

    // Studio & Sunlight Rig
    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.7);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.35);
    sun.position.set(200, 350, 180);
    scene.add(sun);
    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    fillLight.position.set(-180, 140, -160);
    scene.add(fillLight);

    const markersGroup = new THREE.Group();
    scene.add(markersGroup);

    threeRef.current.scene = scene;
    threeRef.current.camera = camera;
    threeRef.current.renderer = renderer;
    threeRef.current.controls = controls;
    threeRef.current.markersGroup = markersGroup;
    threeRef.current.meshes = [];

    const glbAssetUrl = formatAssetUrl(twin?.glbUrl);
    if (glbAssetUrl) {
      const loader = new GLTFLoader();
      loader.load(
        glbAssetUrl,
        (gltf) => {
          const root = gltf.scene;
          threeRef.current.modelRoot = root;

          const meshList = [];
          root.traverse((obj) => {
            if (obj.isMesh) {
              meshList.push(obj);
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          threeRef.current.meshes = meshList;
          scene.add(root);

          // Frame camera neatly around the GLB bounding box without altering world coords
          const box = new THREE.Box3().setFromObject(root);
          const center = new THREE.Vector3();
          const size = new THREE.Vector3();
          box.getCenter(center);
          box.getSize(size);
          const maxDim = Math.max(size.x, size.y, size.z, 10);

          threeRef.current.center.copy(center);
          threeRef.current.maxDim = maxDim;

          camera.near = Math.max(0.05, maxDim * 0.001);
          camera.far = Math.max(15000, maxDim * 25);
          camera.updateProjectionMatrix();

          controls.target.copy(center);
          camera.position.set(
            center.x + maxDim * 0.85,
            center.y + maxDim * 0.72,
            center.z + maxDim * 0.95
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

    // Pointer handling for hover raycast + click-to-pin/inspect
    const pointerDownPos = { x: 0, y: 0 };
    const ndc = new THREE.Vector2();

    const getCanvasNdc = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      return ndc;
    };

    const onPointerDown = (e) => {
      pointerDownPos.x = e.clientX;
      pointerDownPos.y = e.clientY;
    };

    const onPointerMove = (e) => {
      if (threeRef.current.meshes.length === 0) return;
      getCanvasNdc(e.clientX, e.clientY);
      threeRef.current.raycaster.setFromCamera(ndc, camera);
      const hits = threeRef.current.raycaster.intersectObjects(threeRef.current.meshes, false);
      if (hits.length > 0 && hoverReadoutRef.current) {
        const h = hits[0];
        const meshLabel = h.object?.name || 'TerrainNode';
        hoverReadoutRef.current.textContent = `Pick: mesh=${meshLabel} | x=${h.point.x.toFixed(3)} y=${h.point.y.toFixed(3)} z=${h.point.z.toFixed(3)}`;
      }
    };

    const onPointerUp = (e) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // Ignore orbit drags

      getCanvasNdc(e.clientX, e.clientY);
      threeRef.current.raycaster.setFromCamera(ndc, camera);

      const { pinMode: isPinning, selectedDeviceId: targetDevId, mappedDevices: curDevices, canEdit: allowEdit } = interactionStateRef.current;

      // 1. Check if clicking a 3D device marker pin first (unless actively placing a pin)
      if (!isPinning && markersGroup.children.length > 0) {
        const pinHits = threeRef.current.raycaster.intersectObjects(markersGroup.children, true);
        if (pinHits.length > 0) {
          let obj = pinHits[0].object;
          while (obj && !obj.userData?.deviceId && obj.parent) obj = obj.parent;
          if (obj?.userData?.deviceId) {
            setSelectedDeviceId(String(obj.userData.deviceId));
            return;
          }
        }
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

      // 3. If Pin Mode is active & a device is chosen, pin it to these 3D coordinates and save JSONB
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

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Animation loop + smooth HUD badge projection
    let animId = null;
    const tempVec = new THREE.Vector3();
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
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
        el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -125%)`;
      }
    };
    animate();

    return () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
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

  // Rebuild 3D sensor pins whenever mappedDevices / live telemetry / selection / model bounds update
  useEffect(() => {
    const group = threeRef.current.markersGroup;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children.pop();
      child.traverse(o => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
    }

    const { center, maxDim } = threeRef.current;
    const pinScale = Math.max(0.25, maxDim * 0.014);
    const stemHeight = pinScale * 2.8;
    const nextPositions = {};

    mappedDevices.forEach((dev, idx) => {
      const id = String(dev.deviceId);
      const hasCoords = dev.x !== null && dev.x !== undefined && dev.y !== null && dev.y !== undefined && dev.z !== null && dev.z !== undefined;

      // Place pinned sensors at exact GLB coordinates; unpinned sensors in an orderly halo near model center
      let px, py, pz;
      if (hasCoords) {
        px = Number(dev.x);
        py = Number(dev.y);
        pz = Number(dev.z);
      } else {
        const angle = (idx / Math.max(1, mappedDevices.length)) * Math.PI * 2;
        const radius = maxDim * 0.14;
        px = center.x + Math.cos(angle) * radius;
        py = center.y + maxDim * 0.08;
        pz = center.z + Math.sin(angle) * radius;
      }

      const live = liveDeviceById[id];
      const isAlert = live?.status === 'ALERT' || live?.status === 'CRITICAL' || live?.status === 'WARNING';
      const isSelected = String(selectedDeviceId) === id;
      const pinColor = isSelected ? 0xf97316 : isAlert ? 0xef4444 : hasCoords ? 0x10b981 : 0xf59e0b;

      const pinGroup = new THREE.Group();
      pinGroup.position.set(px, py, pz);
      pinGroup.userData = { deviceId: id };

      // Base ring
      const ringGeo = new THREE.RingGeometry(pinScale * 0.75, pinScale * 1.2, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({ color: pinColor, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = pinScale * 0.12;
      ring.userData = { deviceId: id };
      pinGroup.add(ring);

      // Vertical mast
      const stemGeo = new THREE.CylinderGeometry(pinScale * 0.18, pinScale * 0.18, stemHeight, 10);
      const stemMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.3, roughness: 0.4 });
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = stemHeight / 2;
      stem.userData = { deviceId: id };
      pinGroup.add(stem);

      // Glowing sensor head sphere
      const headGeo = new THREE.SphereGeometry(pinScale * 0.9, 20, 20);
      const headMat = new THREE.MeshStandardMaterial({
        color: pinColor,
        emissive: pinColor,
        emissiveIntensity: isSelected ? 0.65 : 0.35,
        roughness: 0.25,
      });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.y = stemHeight;
      head.userData = { deviceId: id };
      pinGroup.add(head);

      group.add(pinGroup);
      nextPositions[id] = { x: px, y: py + stemHeight, z: pz };
    });

    threeRef.current.pinPositions = nextPositions;
  }, [mappedDevices, liveDeviceById, selectedDeviceId, loadState.status]);

  const handleResetView = () => {
    const { controls, camera, center, maxDim } = threeRef.current;
    if (!controls || !camera) return;
    controls.target.copy(center);
    camera.position.set(center.x + maxDim * 0.85, center.y + maxDim * 0.72, center.z + maxDim * 0.95);
    controls.update();
  };

  const handleFocusDevice = (dev) => {
    const id = String(dev.deviceId);
    setSelectedDeviceId(id);
    const pos = threeRef.current.pinPositions[id];
    const { controls, camera, maxDim } = threeRef.current;
    if (pos && controls && camera) {
      const dist = Math.max(8, maxDim * 0.28);
      controls.target.set(pos.x, pos.y, pos.z);
      camera.position.set(pos.x + dist * 0.7, pos.y + dist * 0.6, pos.z + dist * 0.8);
      controls.update();
    }
  };

  const handleAddSensorToTwin = async () => {
    if (!addSensorId) return;
    const found = allDevices.find(d => String(d.id) === String(addSensorId));
    if (!found) return;
    const nextList = [
      ...mappedDevices,
      {
        deviceId: String(found.id),
        name: found.name || String(found.id),
        siteId: found.siteId || null,
        meshName: null,
        x: null,
        y: null,
        z: null,
      },
    ];
    setMappedDevices(nextList);
    setSelectedDeviceId(String(found.id));
    setPinMode(true);
    setAddSensorId('');
    await persistDevicesJsonb(nextList, `Added ${found.id} — click on the 3D model to pin its spot`);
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
    <div className="flex flex-col h-[calc(100vh-5.5rem)] min-h-[560px] gap-3 font-sans">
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
          {saveFeedback && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {saveFeedback}
            </span>
          )}
          {savingPins && (
            <span className="text-[11px] text-blue-600 font-semibold">Saving to PostgreSQL...</span>
          )}
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold text-[11px]">
            {mappedDevices.length} Device{mappedDevices.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {/* Main Split Workspace: Left Panel + 3D GLB Canvas */}
      <div className="flex-1 flex flex-col lg:flex-row gap-3 min-h-0">
        {/* Left Sidebar (matching reference screenshot structure) */}
        <aside className="w-full lg:w-[290px] shrink-0 flex flex-col gap-3 overflow-y-auto pr-0.5">
          {/* Site / Logger / Parameter Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs space-y-2.5">
            <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
              Site / Device / Parameter
            </h3>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Site / Location</label>
              <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 truncate">
                {twin?.Site?.name || twin?.location || '--'}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Device (Logger)</label>
              <select
                value={selectedDeviceId}
                onChange={e => {
                  const id = e.target.value;
                  setSelectedDeviceId(id);
                  const found = mappedDevices.find(m => String(m.deviceId) === String(id));
                  if (found) handleFocusDevice(found);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
              >
                <option value="">-- All Mapped Devices ({mappedDevices.length}) --</option>
                {mappedDevices.map(m => (
                  <option key={m.deviceId} value={m.deviceId}>
                    {m.name || m.deviceId} ({m.deviceId})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Parameter</label>
              <select
                value={selectedParam}
                onChange={e => setSelectedParam(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
              >
                {PARAMETERS.map(p => (
                  <option key={p.key} value={p.key}>{p.label}</option>
                ))}
              </select>
            </div>

            {canEdit && (
              <div className="pt-1 space-y-2 border-t border-slate-100">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!selectedDeviceId}
                    onClick={() => setPinMode(p => !p)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      pinMode
                        ? 'bg-orange-500 text-white shadow-xs hover:bg-orange-600'
                        : 'bg-blue-600 text-white hover:bg-blue-700'
                    }`}
                    title={selectedDeviceId ? 'Click on the 3D GLB model to place the chosen device' : 'Select a device above first'}
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    {pinMode ? 'Click 3D Model to Pin...' : 'Pin Device on 3D'}
                  </button>
                </div>

                {unmappedCandidates.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={addSensorId}
                      onChange={e => setAddSensorId(e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-700 focus:outline-none"
                    >
                      <option value="">+ Add site device...</option>
                      {unmappedCandidates.map(d => (
                        <option key={d.id} value={d.id}>{d.name || d.id} ({d.id})</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!addSensorId}
                      onClick={handleAddSensorToTwin}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Devices inside GLB List */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                Devices in Structure
              </h3>
              <span className="text-[10px] font-semibold text-slate-400">JSONB</span>
            </div>
            {mappedDevices.length === 0 ? (
              <p className="text-[11px] text-slate-400 py-2">
                No devices attached yet. Edit this Digital Twin or add a device above.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
                {mappedDevices.map(dev => {
                  const id = String(dev.deviceId);
                  const isSel = String(selectedDeviceId) === id;
                  const isPinned = dev.x !== null && dev.y !== null && dev.z !== null;
                  const live = liveDeviceById[id];
                  const metricStr = extractMetricDisplay(live, selectedParam);
                  return (
                    <div
                      key={id}
                      onClick={() => handleFocusDevice(dev)}
                      className={`p-2 rounded-xl border cursor-pointer transition-colors ${
                        isSel ? 'bg-orange-50/70 border-orange-300' : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${isPinned ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                          <span className="text-xs font-bold text-slate-900 truncate">{dev.name || id}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-mono text-[10px] font-bold text-blue-700">{metricStr}</span>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveSensorFromTwin(id);
                              }}
                              className="p-0.5 text-slate-400 hover:text-red-600 cursor-pointer"
                              title="Remove from 3D Twin"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
                        {isPinned
                          ? `${dev.meshName || 'Mesh'} • (${dev.x}, ${dev.y}, ${dev.z})`
                          : 'Unpinned — click "Pin Device on 3D"'}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Status & Raycast Pick Card (matching screenshot) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs space-y-1.5">
            <h3 className="text-xs font-extrabold text-slate-900">Status</h3>
            {loadState.status === 'loading' ? (
              <div className="text-xs font-semibold text-blue-600">
                Loading GLB model... {loadState.progress > 0 ? `${loadState.progress}%` : ''}
              </div>
            ) : loadState.status === 'error' ? (
              <div className="text-[11px] font-semibold text-red-600">{loadState.error}</div>
            ) : (
              <div className="text-xs font-bold text-emerald-700">Loaded &#10003;</div>
            )}
            <div
              ref={hoverReadoutRef}
              className="text-[11px] font-mono text-slate-600 break-words leading-snug"
            >
              {pickInfo
                ? `Pick: mesh=${pickInfo.meshName} | x=${pickInfo.x} y=${pickInfo.y} z=${pickInfo.z}`
                : 'Hover or click on 3D GLB mesh to inspect coordinates'}
            </div>
          </div>
        </aside>

        {/* Main 3D GLB Viewport */}
        <div className="flex-1 relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 shadow-inner min-h-[420px]">
          <div
            ref={containerRef}
            className={`w-full h-full ${pinMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
          />

          {/* Floating 3D Sensor HUD Badges */}
          {showLabels &&
            mappedDevices.map(dev => {
              const id = String(dev.deviceId);
              const live = liveDeviceById[id];
              const isSel = String(selectedDeviceId) === id;
              const isPinned = dev.x !== null && dev.y !== null && dev.z !== null;
              const metricStr = extractMetricDisplay(live, selectedParam);
              return (
                <button
                  key={id}
                  type="button"
                  ref={el => {
                    if (el) badgeRefs.current[id] = el;
                    else delete badgeRefs.current[id];
                  }}
                  onClick={() => handleFocusDevice(dev)}
                  style={{ display: 'none', position: 'absolute', top: 0, left: 0 }}
                  className={`z-10 items-center gap-1.5 px-2 py-1 rounded-lg border text-[10px] font-bold shadow-lg backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap ${
                    isSel
                      ? 'bg-orange-500/95 border-orange-300 text-white'
                      : isPinned
                      ? 'bg-slate-900/88 border-emerald-400/60 text-white hover:bg-slate-800'
                      : 'bg-slate-900/88 border-amber-400/70 text-amber-200 hover:bg-slate-800'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isPinned ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                  <span>{dev.name || id}</span>
                  <span className="font-mono text-sky-200">{metricStr}</span>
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

          {/* Top-Right 3D Viewport Controls */}
          <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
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
              onClick={handleResetView}
              className="p-1.5 rounded-xl bg-white/95 hover:bg-white text-slate-800 border border-slate-200 shadow-md cursor-pointer"
              title="Reset 3D camera view"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Selected Device Live Telemetry Overlay Card */}
          {activePinnedDevice && (
            <div className="absolute bottom-3 right-3 z-20 w-72 rounded-2xl bg-white/96 backdrop-blur-md border border-slate-200 shadow-2xl p-3 text-xs space-y-2">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                <div className="min-w-0">
                  <div className="font-extrabold text-slate-900 truncate flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                    {activePinnedDevice.name || activePinnedDevice.deviceId}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    ID: {activePinnedDevice.deviceId}
                    {activePinnedDevice.x !== null && ` • (${activePinnedDevice.x}, ${activePinnedDevice.y}, ${activePinnedDevice.z})`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDeviceId('')}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {activeLiveRecord ? (
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-500">Displacement</div>
                    <div className="font-mono font-bold text-slate-900">
                      {extractMetricDisplay(activeLiveRecord, 'totalDisplacement')}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-500">Resultant Tilt</div>
                    <div className="font-mono font-bold text-slate-900">
                      {extractMetricDisplay(activeLiveRecord, 'resultantTilt')}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-500">Tilt X / Y</div>
                    <div className="font-mono font-bold text-slate-900">
                      {extractMetricDisplay(activeLiveRecord, 'xTilt')} / {extractMetricDisplay(activeLiveRecord, 'yTilt')}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-500">Battery / Signal</div>
                    <div className="font-mono font-bold text-slate-900">
                      {formatBatteryPercentage(activeLiveRecord.batteryVoltage ?? activeLiveRecord.battery)} /{' '}
                      {formatCSQPercentage(activeLiveRecord.csq ?? activeLiveRecord.signalStrength)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-500 py-1">
                  Live telemetry record unavailable for this device ID.
                </div>
              )}

              {canEdit && (
                <button
                  type="button"
                  onClick={() => setPinMode(true)}
                  className="w-full py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  Reposition on 3D GLB Mesh
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
