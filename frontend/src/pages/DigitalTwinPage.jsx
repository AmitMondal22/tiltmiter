import React, { useEffect, useRef, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  Box, Upload, RotateCcw, Play, Pause, Grid3x3, Eye, MapPin, Crosshair,
  Trash2, ExternalLink, Activity, Cpu, RefreshCw, Layers, Compass
} from 'lucide-react';
import { getDevices, getInstruments } from '../api/apiClient';
import telemetryService from '../services/telemetryManager';
import { formatSigned } from '../utils/telemetryHelper';
import { formatFullDateTime } from '../utils/dateHelper';

const PINS_STORAGE_KEY = 'inclinox_digital_twin_pins_v1';

function getPinColor(status) {
  const s = String(status || 'ONLINE').toUpperCase();
  if (s === 'ALARM' || s === 'CRITICAL') return 0xdc2626; // red-600
  if (s === 'WARNING' || s === 'CAUTION') return 0xd97706; // amber-600
  if (s === 'OFFLINE' || s === 'DISABLED') return 0x64748b; // slate-500
  return 0x16a34a; // emerald-600
}

function getStatusBadge(status) {
  const s = String(status || 'ONLINE').toUpperCase();
  if (s === 'ALARM' || s === 'CRITICAL') return 'bg-red-50 text-red-700 border-red-200';
  if (s === 'WARNING' || s === 'CAUTION') return 'bg-amber-50 text-amber-700 border-amber-200';
  if (s === 'OFFLINE' || s === 'DISABLED') return 'bg-slate-100 text-slate-600 border-slate-200';
  return 'bg-emerald-50 text-emerald-700 border-emerald-200';
}

function buildDefaultSlopeTwin() {
  const group = new THREE.Group();
  group.name = 'DefaultSlopeTwin';

  const size = 24;
  const segs = 96;
  const baseDepth = -1.8;

  const getElevation = (x, z) => {
    const baseSlope = Math.max(0, (-z + 8) * 0.42);
    const bench = Math.abs(z + 0.6) < 1.9 ? -0.45 : 0;
    const ridge = Math.sin(x * 0.35) * 0.55 + Math.cos(z * 0.4) * 0.35;
    return Math.max(0.15, baseSlope + bench + ridge);
  };

  // Procedural geotechnical slope with smooth elevation color blending
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];

  const cValley = new THREE.Color('#2f5e1e');
  const cMeadow = new THREE.Color('#558216');
  const cSoil = new THREE.Color('#78716c');
  const cRock = new THREE.Color('#64748b');
  const cRidge = new THREE.Color('#94a3b8');
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getElevation(x, z);
    pos.setY(i, y);

    if (y < 1.4) {
      c.lerpColors(cValley, cMeadow, Math.min(1, y / 1.4));
    } else if (y < 2.8) {
      c.lerpColors(cMeadow, cSoil, (y - 1.4) / 1.4);
    } else if (y < 4.8) {
      c.lerpColors(cSoil, cRock, (y - 2.8) / 2.0);
    } else {
      c.lerpColors(cRock, cRidge, Math.min(1, (y - 4.8) / 2.5));
    }
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
  });
  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  terrainMesh.name = 'TerrainSlope';
  group.add(terrainMesh);

  // Solid geological cross-section side skirts so the terrain is a solid block
  const half = size / 2;
  const skirtMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const cTopStrata = new THREE.Color('#78716c');
  const cDeepStrata = new THREE.Color('#334155');

  const buildSkirt = (points) => {
    const verts = [];
    const sColors = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [x1, z1] = points[i];
      const [x2, z2] = points[i + 1];
      const y1 = getElevation(x1, z1);
      const y2 = getElevation(x2, z2);

      verts.push(
        x1, y1, z1,
        x2, y2, z2,
        x1, baseDepth, z1,
        x2, y2, z2,
        x2, baseDepth, z2,
        x1, baseDepth, z1
      );
      sColors.push(
        cTopStrata.r, cTopStrata.g, cTopStrata.b,
        cTopStrata.r, cTopStrata.g, cTopStrata.b,
        cDeepStrata.r, cDeepStrata.g, cDeepStrata.b,
        cTopStrata.r, cTopStrata.g, cTopStrata.b,
        cDeepStrata.r, cDeepStrata.g, cDeepStrata.b,
        cDeepStrata.r, cDeepStrata.g, cDeepStrata.b
      );
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    sGeo.setAttribute('color', new THREE.Float32BufferAttribute(sColors, 3));
    sGeo.computeVertexNormals();
    const mesh = new THREE.Mesh(sGeo, skirtMat);
    mesh.receiveShadow = true;
    return mesh;
  };

  const steps = segs;
  const northEdge = [];
  const southEdge = [];
  const westEdge = [];
  const eastEdge = [];
  for (let i = 0; i <= steps; i++) {
    const t = -half + (i / steps) * size;
    northEdge.push([t, -half]);
    southEdge.push([t, half]);
    westEdge.push([-half, t]);
    eastEdge.push([half, t]);
  }
  group.add(buildSkirt(northEdge));
  group.add(buildSkirt(southEdge));
  group.add(buildSkirt(westEdge));
  group.add(buildSkirt(eastEdge));

  // Elevated concrete bridge / viaduct deck spanning mid-slope bench
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.5, 2.8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.08 })
  );
  deck.position.set(0, 4.6, 1.2);
  deck.castShadow = true;
  deck.receiveShadow = true;
  deck.name = 'BridgeDeck';
  group.add(deck);

  // Bridge parapet / guardrails
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 });
  [-1.3, 1.3].forEach((zOff) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(20.1, 0.38, 0.14), railMat);
    rail.position.set(0, 5.02, 1.2 + zOff);
    rail.castShadow = true;
    group.add(rail);
  });

  // Bridge piers anchored into the slope
  for (let x = -7.5; x <= 7.5; x += 3.75) {
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 3.4, 1.5),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6 })
    );
    pier.position.set(x, 2.85, 1.2);
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);
  }

  return group;
}

function createPinLabelSprite(text, colorHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  // Pill background
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.beginPath();
  ctx.roundRect(8, 10, 240, 44, 22);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Status dot
  ctx.fillStyle = `#${colorHex.toString(16).padStart(6, '0')}`;
  ctx.beginPath();
  ctx.arc(32, 32, 8, 0, Math.PI * 2);
  ctx.fill();

  // Label text
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 21px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const truncated = text.length > 14 ? `${text.slice(0, 13)}…` : text;
  ctx.fillText(truncated, 48, 33);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: texture, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.8, 0.7, 1);
  return sprite;
}

export default function DigitalTwinPage() {
  const navigate = useNavigate();
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const modelGroupRef = useRef(null);
  const pinsGroupRef = useRef(null);
  const gridRef = useRef(null);
  const flyAnimRef = useRef(null);

  const [devices, setDevices] = useState([]);
  const [instruments, setInstruments] = useState([]);
  const [liveMap, setLiveMap] = useState({});
  const [loading, setLoading] = useState(false);

  const [modelName, setModelName] = useState('Default Geotechnical Slope Twin');
  const [customModelUrl, setCustomModelUrl] = useState('');
  const [modelError, setModelError] = useState('');

  const [mode, setMode] = useState('orbit'); // 'orbit' | 'pin'
  const [pinTargetType, setPinTargetType] = useState('device'); // 'device' | 'instrument'
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [selectedPinId, setSelectedPinId] = useState('');

  const [autoRotate, setAutoRotate] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showPins, setShowPins] = useState(true);

  const [pins, setPins] = useState(() => {
    try {
      const saved = localStorage.getItem(PINS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PINS_STORAGE_KEY, JSON.stringify(pins));
    } catch {}
  }, [pins]);

  const loadEntities = async () => {
    setLoading(true);
    try {
      const [devRes, instRes] = await Promise.all([
        getDevices().catch(() => ({ devices: [] })),
        getInstruments().catch(() => ({ instruments: [] })),
      ]);
      const devs = Array.isArray(devRes?.devices) ? devRes.devices : [];
      const insts = Array.isArray(instRes?.instruments) ? instRes.instruments : [];
      setDevices(devs);
      setInstruments(insts);
      if (!selectedTargetId) {
        if (devs.length > 0) setSelectedTargetId(devs[0].id);
        else if (insts.length > 0) {
          setPinTargetType('instrument');
          setSelectedTargetId(insts[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEntities();
    const unsub = telemetryService.subscribe((pkt) => {
      const id = pkt?.deviceId || pkt?.id;
      if (!id) return;
      setLiveMap(prev => ({ ...prev, [id]: pkt }));
    });
    return () => unsub();
  }, []);

  // Smooth camera fly-to helper
  const flyTo = (targetPos, targetLookAt) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    if (flyAnimRef.current) cancelAnimationFrame(flyAnimRef.current);

    const startPos = camera.position.clone();
    const startTarget = controls.target.clone();
    const endPos = new THREE.Vector3(...targetPos);
    const endTarget = new THREE.Vector3(...targetLookAt);
    const startTime = performance.now();
    const duration = 550;

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(startPos, endPos, ease);
      controls.target.lerpVectors(startTarget, endTarget, ease);
      controls.update();
      if (t < 1) {
        flyAnimRef.current = requestAnimationFrame(step);
      }
    };
    flyAnimRef.current = requestAnimationFrame(step);
  };

  // Initialize Three.js scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef2f7);
    scene.fog = new THREE.Fog(0xeef2f7, 42, 95);
    sceneRef.current = scene;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 560;
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 200);
    camera.position.set(17, 13.5, 19);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.screenSpacePanning = true;
    controls.minDistance = 3;
    controls.maxDistance = 65;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controlsRef.current = controls;

    // Studio & daylight lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0x94a3b8, 0.9);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.3);
    dirLight.position.set(18, 26, 14);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.left = -18;
    dirLight.shadow.camera.right = 18;
    dirLight.shadow.camera.top = 18;
    dirLight.shadow.camera.bottom = -18;
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 65;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.45);
    fillLight.position.set(-14, 10, -14);
    scene.add(fillLight);

    const grid = new THREE.GridHelper(36, 36, 0x94a3b8, 0xcbd5e1);
    grid.position.y = -1.82;
    scene.add(grid);
    gridRef.current = grid;

    const modelGroup = new THREE.Group();
    modelGroup.add(buildDefaultSlopeTwin());
    scene.add(modelGroup);
    modelGroupRef.current = modelGroup;

    const pinsGroup = new THREE.Group();
    scene.add(pinsGroup);
    pinsGroupRef.current = pinsGroup;

    let animId;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      if (flyAnimRef.current) cancelAnimationFrame(flyAnimRef.current);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Load custom GLB/GLTF when uploaded
  useEffect(() => {
    const modelGroup = modelGroupRef.current;
    if (!modelGroup) return;

    while (modelGroup.children.length > 0) {
      modelGroup.remove(modelGroup.children[0]);
    }

    if (!customModelUrl) {
      modelGroup.add(buildDefaultSlopeTwin());
      flyTo([16, 13, 18], [0, 2, 0]);
      return;
    }

    setModelError('');
    const loader = new GLTFLoader();
    loader.load(
      customModelUrl,
      (gltf) => {
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 16 / maxDim;
        root.scale.setScalar(scale);
        root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        root.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        modelGroup.add(root);
        flyTo([16, 12, 16], [0, (size.y * scale) / 2, 0]);
      },
      undefined,
      (err) => {
        console.error('GLB load error:', err);
        setModelError('Could not parse this 3D file. Please upload a valid .glb or .gltf model.');
        modelGroup.add(buildDefaultSlopeTwin());
      }
    );
  }, [customModelUrl]);

  // Sync toggles (autoRotate, wireframe, grid, showPins)
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
      controlsRef.current.autoRotateSpeed = 0.9;
    }
  }, [autoRotate]);

  useEffect(() => {
    if (gridRef.current) gridRef.current.visible = showGrid;
  }, [showGrid]);

  useEffect(() => {
    if (pinsGroupRef.current) pinsGroupRef.current.visible = showPins;
  }, [showPins]);

  useEffect(() => {
    if (!modelGroupRef.current) return;
    modelGroupRef.current.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => { m.wireframe = wireframe; });
      }
    });
  }, [wireframe, customModelUrl]);

  // Render 3D sensor pins
  useEffect(() => {
    const pinsGroup = pinsGroupRef.current;
    if (!pinsGroup) return;

    while (pinsGroup.children.length > 0) {
      pinsGroup.remove(pinsGroup.children[0]);
    }

    pins.forEach((pin) => {
      const dev = devices.find(d => d.id === pin.targetId);
      const live = liveMap[pin.targetId];
      const status = live?.alarmActive ? 'ALARM' : (dev?.status || 'ONLINE');
      const colorHex = getPinColor(status);
      const isSelected = selectedPinId === pin.id;

      const markerGroup = new THREE.Group();
      markerGroup.position.set(pin.x, pin.y, pin.z);
      markerGroup.userData = { pinId: pin.id };

      // Base ring on terrain surface
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.1, 0.18, 24),
        new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      ring.userData = { pinId: pin.id };
      markerGroup.add(ring);

      // Vertical stem
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.52, 12),
        new THREE.MeshStandardMaterial({ color: 0x1e293b })
      );
      stem.position.y = 0.26;
      stem.userData = { pinId: pin.id };
      markerGroup.add(stem);

      // Sphere head
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(isSelected ? 0.19 : 0.14, 20, 20),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: isSelected ? colorHex : 0x000000,
          emissiveIntensity: isSelected ? 0.45 : 0,
          roughness: 0.25,
        })
      );
      head.position.y = 0.58;
      head.userData = { pinId: pin.id };
      markerGroup.add(head);

      // Floating ID label
      const labelSprite = createPinLabelSprite(pin.targetId, colorHex);
      labelSprite.scale.set(1.65, 0.41, 1);
      labelSprite.position.y = 0.98;
      labelSprite.userData = { pinId: pin.id };
      markerGroup.add(labelSprite);

      pinsGroup.add(markerGroup);
    });
  }, [pins, devices, liveMap, selectedPinId]);

  // Handle canvas click (Place Pin or Inspect Pin)
  const handleCanvasClick = (e) => {
    const container = mountRef.current;
    const camera = cameraRef.current;
    const modelGroup = modelGroupRef.current;
    const pinsGroup = pinsGroupRef.current;
    if (!container || !camera || !modelGroup) return;

    const rect = container.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, camera);

    if (mode === 'pin') {
      if (!selectedTargetId) return;
      const hits = raycaster.intersectObjects(modelGroup.children, true);
      if (hits.length > 0) {
        const pt = hits[0].point;
        const newPin = {
          id: `${pinTargetType}:${selectedTargetId}:${Date.now()}`,
          targetType: pinTargetType,
          targetId: selectedTargetId,
          x: Number(pt.x.toFixed(3)),
          y: Number(pt.y.toFixed(3)),
          z: Number(pt.z.toFixed(3)),
        };
        const updatedPins = [...pins.filter(p => p.targetId !== selectedTargetId), newPin];
        setPins(updatedPins);
        setSelectedPinId(newPin.id);
        // Auto-select next unpinned sensor so multiple pins can be placed quickly
        const pool = pinTargetType === 'device' ? devices : instruments;
        const nextUnpinned = pool.find(item => !updatedPins.some(p => p.targetId === item.id));
        if (nextUnpinned) setSelectedTargetId(nextUnpinned.id);
        setMode('orbit');
      }
      return;
    }

    // Orbit mode: check if user clicked a sensor pin
    if (pinsGroup) {
      const pinHits = raycaster.intersectObjects(pinsGroup.children, true);
      if (pinHits.length > 0) {
        const pinId = pinHits[0].object.userData?.pinId;
        const found = pins.find(p => p.id === pinId);
        if (found) {
          setSelectedPinId(found.id);
          flyTo([found.x + 5, found.y + 4.5, found.z + 5], [found.x, found.y + 0.6, found.z]);
        }
      }
    }
  };

  const handleModelUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (file.size > 25 * 1024 * 1024) {
      setModelError('Model exceeds 25 MB limit.');
      return;
    }
    if (customModelUrl) URL.revokeObjectURL(customModelUrl);
    setCustomModelUrl(URL.createObjectURL(file));
    setModelName(file.name);
  };

  const selectedPin = pins.find(p => p.id === selectedPinId) || null;
  const selectedEntity = useMemo(() => {
    if (!selectedPin) return null;
    if (selectedPin.targetType === 'device') {
      const dev = devices.find(d => d.id === selectedPin.targetId);
      const live = liveMap[selectedPin.targetId];
      return { kind: 'device', data: { ...dev, ...live }, id: selectedPin.targetId };
    }
    const inst = instruments.find(i => i.id === selectedPin.targetId);
    return { kind: 'instrument', data: inst, id: selectedPin.targetId };
  }, [selectedPin, devices, instruments, liveMap]);

  const targetOptions = pinTargetType === 'device'
    ? devices.map(d => ({ id: d.id, label: `${d.id} (${d.deviceModel || 'InclinoX'})` }))
    : instruments.map(i => ({ id: i.id, label: `${i.id} (${i.type})` }));

  return (
    <div className="space-y-4 font-sans text-slate-900">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Box className="w-5 h-5 text-blue-600" />
            <span>3D Digital Twin</span>
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Link live devices and instruments to 3D terrain and structural components.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => flyTo([17, 13.5, 19], [0, 2, 0])}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-medium text-slate-700 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => flyTo([0, 26, 0.1], [0, 0, 0])}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-medium text-slate-700 cursor-pointer"
          >
            Top
          </button>
          <button
            type="button"
            onClick={() => flyTo([0, 6, 22], [0, 2, 0])}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-medium text-slate-700 cursor-pointer"
          >
            Front
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate(p => !p)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border font-medium cursor-pointer ${
              autoRotate ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>Auto-Rotate</span>
          </button>
          <button
            type="button"
            onClick={loadEntities}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-medium text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* 3D Viewport (Left 8 cols) */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-700">
              <Compass className="w-4 h-4 text-blue-600" />
              <span className="truncate max-w-[260px]">{modelName}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMode('orbit')}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  mode === 'orbit' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                Orbit / Inspect
              </button>
              <button
                type="button"
                onClick={() => setMode('pin')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  mode === 'pin' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Place Sensor Pin</span>
              </button>
            </div>
          </div>

          {mode === 'pin' && (
            <div className="px-4 py-2 bg-blue-50 border-b border-blue-200 text-xs text-blue-800 font-medium">
              Click anywhere on the 3D terrain or model to place pin for <strong>{selectedTargetId || 'selected sensor'}</strong>.
            </div>
          )}

          {modelError && (
            <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700 font-medium">
              {modelError}
            </div>
          )}

          <div className="relative">
            <div
              ref={mountRef}
              onClick={handleCanvasClick}
              className={`w-full h-[calc(100vh-205px)] min-h-[540px] max-h-[760px] bg-slate-100 ${mode === 'pin' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
            />
            <div className="pointer-events-none absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[10px] font-medium backdrop-blur-xs">
              Drag: Orbit · Scroll: Zoom · Right-Drag: Pan
            </div>
          </div>
        </div>

        {/* Inspector & Controls (Right 4 cols) */}
        <div className="lg:col-span-4 space-y-4 text-xs">
          {/* 3D Model Upload */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
              3D Model Source
            </div>
            <label className="flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl border border-dashed border-blue-300 bg-blue-50/40 hover:bg-blue-50/80 text-blue-700 cursor-pointer transition-colors">
              <Upload className="w-5 h-5" />
              <span className="font-semibold">Load Local .glb / .gltf Model</span>
              <span className="text-[10px] text-slate-500">Max 25 MB · Rendered locally via Three.js</span>
              <input type="file" accept=".glb,.gltf" className="hidden" onChange={handleModelUpload} />
            </label>
            {customModelUrl && (
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(customModelUrl);
                  setCustomModelUrl('');
                  setModelName('Default Geotechnical Slope Twin');
                }}
                className="w-full py-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
              >
                Restore Default Slope Twin
              </button>
            )}
          </div>

          {/* Link Sensor Pin */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
              Link Sensor to 3D Model
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setPinTargetType('device');
                  setSelectedTargetId(devices[0]?.id || '');
                }}
                className={`py-1.5 rounded-xl font-semibold border cursor-pointer ${
                  pinTargetType === 'device' ? 'bg-blue-50 text-blue-700 border-blue-300' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                Devices ({devices.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinTargetType('instrument');
                  setSelectedTargetId(instruments[0]?.id || '');
                }}
                className={`py-1.5 rounded-xl font-semibold border cursor-pointer ${
                  pinTargetType === 'instrument' ? 'bg-blue-50 text-blue-700 border-blue-300' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                Instruments ({instruments.length})
              </button>
            </div>

            <select
              value={selectedTargetId}
              onChange={e => setSelectedTargetId(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {targetOptions.length === 0 ? (
                <option value="">No items available</option>
              ) : (
                targetOptions.map(o => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))
              )}
            </select>

            <button
              type="button"
              disabled={!selectedTargetId}
              onClick={() => setMode('pin')}
              className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              {mode === 'pin' ? 'Click on 3D Model...' : 'Click to Place Pin on Model'}
            </button>
          </div>

          {/* Display Layers */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>Viewport Layers</span>
            </div>
            <label className="flex items-center justify-between py-1 cursor-pointer">
              <span className="font-medium text-slate-700 flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-slate-500" /> Sensor Pins ({pins.length})</span>
              <input type="checkbox" checked={showPins} onChange={e => setShowPins(e.target.checked)} className="accent-blue-600" />
            </label>
            <label className="flex items-center justify-between py-1 cursor-pointer">
              <span className="font-medium text-slate-700 flex items-center gap-1.5"><Grid3x3 className="w-3.5 h-3.5 text-slate-500" /> Reference Grid</span>
              <input type="checkbox" checked={showGrid} onChange={e => setShowGrid(e.target.checked)} className="accent-blue-600" />
            </label>
            <label className="flex items-center justify-between py-1 cursor-pointer">
              <span className="font-medium text-slate-700 flex items-center gap-1.5"><Eye className="w-3.5 h-3.5 text-slate-500" /> Wireframe Mesh</span>
              <input type="checkbox" checked={wireframe} onChange={e => setWireframe(e.target.checked)} className="accent-blue-600" />
            </label>
          </div>

          {/* Selected Pin Live Telemetry */}
          {selectedEntity && (
            <div className="rounded-2xl border border-blue-200 bg-white p-4 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-blue-600" />
                  {selectedEntity.id}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadge(selectedEntity.data?.status)}`}>
                  {selectedEntity.data?.status || 'ONLINE'}
                </span>
              </div>

              {selectedEntity.kind === 'device' ? (
                <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <div><span className="text-slate-500">Tilt X:</span> <strong>{formatSigned(selectedEntity.data?.xTilt, 2)}</strong></div>
                  <div><span className="text-slate-500">Tilt Y:</span> <strong>{formatSigned(selectedEntity.data?.yTilt, 2)}</strong></div>
                  <div><span className="text-slate-500">Battery:</span> <strong>{selectedEntity.data?.battery || '--'}</strong></div>
                  <div><span className="text-slate-500">Temp:</span> <strong>{selectedEntity.data?.temperature ?? '--'} °C</strong></div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  Type: <strong>{selectedEntity.data?.type || 'Instrument'}</strong>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                {selectedEntity.kind === 'device' && (
                  <button
                    type="button"
                    onClick={() => navigate(`/devices/${selectedEntity.id}`)}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Dashboard</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPins(prev => prev.filter(p => p.id !== selectedPin.id));
                    setSelectedPinId('');
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-semibold cursor-pointer"
                  title="Remove Pin"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Pinned Sensors List */}
          {pins.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Pinned Sensors</span>
                <button
                  type="button"
                  onClick={() => { setPins([]); setSelectedPinId(''); }}
                  className="text-[10px] text-red-600 hover:underline font-semibold cursor-pointer"
                >
                  Clear all
                </button>
              </div>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {pins.map(p => (
                  <div
                    key={p.id}
                    onClick={() => {
                      setSelectedPinId(p.id);
                      flyTo([p.x + 5, p.y + 4.5, p.z + 5], [p.x, p.y + 0.6, p.z]);
                    }}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer ${
                      selectedPinId === p.id ? 'bg-blue-50 text-blue-800 font-semibold' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Activity className="w-3 h-3 text-blue-600" />
                      {p.targetId}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      ({p.x}, {p.y}, {p.z})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

