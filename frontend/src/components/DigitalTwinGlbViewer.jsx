import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeft, ChevronDown, ChevronRight, Compass, Crosshair, Cpu, Eye, EyeOff, Plus, RotateCcw,
  CheckCircle2, Layers, LineChart, MapPin, Move, Search, Share2, SlidersHorizontal, Trash2, User, X, Zap, ZoomIn, ZoomOut
} from 'lucide-react';
import { formatAssetUrl, getAlertRules, updateDigitalTwinDevices } from '../api/apiClient';
import { formatBatteryPercentage, formatCSQPercentage } from '../utils/telemetryHelper';
import { getInstrumentTypeMeta, isSensorInTwinScope, normalizeLegacyInstrumentId } from '../utils/twinSensorHelper';
import {
  DEFORMATION_SCALE_BANDS,
  getDeviceDataLedProfile,
  PARAMETERS,
  extractMetricDisplay,
  createTiltmeterLabelTexture,
  createSensorIconTopTexture,
  buildTiltmeterDeviceGroup,
  buildInstrumentSensorGroup,
} from '../utils/twin3dModels';
import { InstrumentIcon } from './InstrumentationShared';
import MergedSensorDataDrawer from './MergedSensorDataDrawer';
import DigitalTwinSensorPopup from './DigitalTwinSensorPopup';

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
  const selectedPopupRef = useRef(null);
  const selectedPopupTailRef = useRef(null);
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
  const [showLabels, setShowLabels] = useState(false);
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
  const [savingPins, setSavingPins] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null);
  const [expandedDeviceIds, setExpandedDeviceIds] = useState({});
  const [connectionsByDevice, setConnectionsByDevice] = useState({});
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [alertRules, setAlertRules] = useState([]);
  const sizeCommitTimerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    getAlertRules()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res) ? res : res?.rules || res?.data || [];
        setAlertRules(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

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

  const { filteredDeviceTree, filteredStandaloneSensors } = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) {
      return {
        filteredDeviceTree: projectDeviceTree,
        filteredStandaloneSensors: standaloneSensors,
      };
    }

    const nextTree = [];
    projectDeviceTree.forEach(({ device, sensors }) => {
      const devId = String(device.id ?? device.deviceId ?? '').toLowerCase();
      const devName = String(device.name || '').toLowerCase();
      const devModel = String(device.deviceModel || '').toLowerCase();
      const deviceMatches = devId.includes(q) || devName.includes(q) || devModel.includes(q);

      const matchedSensors = sensors.filter(s => {
        const sId = String(s.id || '').toLowerCase();
        const sName = String(s.name || '').toLowerCase();
        const sType = String(s.type || '').toLowerCase();
        return sId.includes(q) || sName.includes(q) || sType.includes(q);
      });

      if (deviceMatches) {
        nextTree.push({ device, sensors, autoExpandForSearch: false });
      } else if (matchedSensors.length > 0) {
        nextTree.push({ device, sensors: matchedSensors, autoExpandForSearch: true });
      }
    });

    const nextStandalone = standaloneSensors.filter(s => {
      const sId = String(s.id || '').toLowerCase();
      const sName = String(s.name || '').toLowerCase();
      const sType = String(s.type || '').toLowerCase();
      return sId.includes(q) || sName.includes(q) || sType.includes(q);
    });

    return {
      filteredDeviceTree: nextTree,
      filteredStandaloneSensors: nextStandalone,
    };
  }, [projectDeviceTree, standaloneSensors, sidebarSearch]);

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
  const isActiveInstrument = Boolean(activeLiveRecord?.isInstrument || activePinnedDevice?.isInstrument);
  const activeDeviceScale =
    activePinnedDevice && Number.isFinite(Number(activePinnedDevice.scale)) && Number(activePinnedDevice.scale) > 0
      ? Math.min(4, Math.max(0.01, Number(activePinnedDevice.scale)))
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
    let pointerStartedOnCanvas = false;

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
      pointerStartedOnCanvas = false;
      threeRef.current.isDraggingPin = false;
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
      pointerStartedOnCanvas = true;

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
          threeRef.current.isDraggingPin = true;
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
          }
        }
        return;
      }

      if (!isPinning && findDeviceGroupHit()) {
        renderer.domElement.style.cursor = allowEdit ? 'grab' : 'pointer';
      } else {
        renderer.domElement.style.cursor = '';
      }
    };

    const onPointerUp = (e) => {
      if (!pointerStartedOnCanvas && !dragState && !threeRef.current.fps.isLooking) return;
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
      pointerStartedOnCanvas = false;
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
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', releaseActiveDrag);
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
      const selIdStr = interactionStateRef.current.selectedDeviceId
        ? String(interactionStateRef.current.selectedDeviceId)
        : '';
      const popupEl = selectedPopupRef.current;
      const tailEl = selectedPopupTailRef.current;

      for (const devId of Object.keys(badgeRefs.current)) {
        const el = badgeRefs.current[devId];
        const pos = positions[devId];
        if (!el) continue;
        if (!pos || (popupEl && selIdStr && devId === selIdStr)) {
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
      if (popupEl) {
        if (threeRef.current.isDraggingPin) {
          popupEl.style.pointerEvents = 'none';
          popupEl.style.opacity = '0.25';
        } else {
          popupEl.style.pointerEvents = 'auto';
          popupEl.style.opacity = '1';
        }
        const selPos = selIdStr ? positions[selIdStr] : null;
        if (selPos) {
          tempVec.set(selPos.x, selPos.y, selPos.z).project(camera);
          if (tempVec.z <= 1 && tempVec.z >= -1) {
            const sx = (tempVec.x * 0.5 + 0.5) * cw;
            const sy = (-tempVec.y * 0.5 + 0.5) * ch;
            const pw = popupEl.offsetWidth || 214;
            const ph = popupEl.offsetHeight || 220;
            const hasRoomAbove = sy - ph - 18 >= 48;
            let left;
            let top;
            if (hasRoomAbove) {
              left = Math.max(10, Math.min(Math.max(10, cw - pw - 10), sx - pw * 0.5));
              top = sy - ph - 18;
            } else {
              // If user zoomed close so sensor top is near viewport top, park popup beside the sensor instead of covering it
              const gap = 46;
              const fitsRight = sx + gap + pw <= cw - 10;
              left = fitsRight
                ? sx + gap
                : Math.max(10, sx - pw - gap);
              top = Math.max(48, Math.min(Math.max(48, ch - ph - 12), sy - 8));
            }
            popupEl.style.left = `${left}px`;
            popupEl.style.top = `${top}px`;
            popupEl.style.right = 'auto';
            popupEl.style.bottom = 'auto';
            if (tailEl) {
              tailEl.style.display = hasRoomAbove ? 'block' : 'none';
              tailEl.style.left = `${Math.max(20, Math.min(pw - 20, sx - left))}px`;
            }
          } else {
            popupEl.style.left = 'auto';
            popupEl.style.top = 'auto';
            popupEl.style.right = '12px';
            popupEl.style.bottom = '12px';
            if (tailEl) tailEl.style.display = 'none';
          }
        } else {
          popupEl.style.left = 'auto';
          popupEl.style.top = 'auto';
          popupEl.style.right = '12px';
          popupEl.style.bottom = '12px';
          if (tailEl) tailEl.style.display = 'none';
        }
      }
    };
    animate();

    return () => {
      if (animId) cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', releaseActiveDrag);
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
          ? Math.min(4, Math.max(0.01, Number(dev.scale)))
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
      const effectiveScale = isInstrumentNode
        ? deviceScale * 0.62
        : deviceScale;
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
    const dotRadius = Math.max(0.075, baseScale * 0.042);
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
        const dotCount = Math.min(24, Math.max(12, Math.round(dist / Math.max(dotRadius * 14, 1))));
        const dots = [];
        for (let i = 0; i <= dotCount; i++) {
          const t = 0.09 + (i / dotCount) * 0.82;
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
      const rawScale = baseScale * sizeFactor;
      const nodeScale = isInstrumentNode ? rawScale * 0.62 : rawScale;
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
      const dist = Math.max(0.5, nodeScale * (closeUp ? 2.8 : isInstrumentNode ? 7.4 : 5.2));
      const targetY =
        isInstrumentNode && !closeUp
          ? pos.y + Math.max(0.15, (pos.y - fy) * 1.1)
          : fy;
      controls.target.set(pos.x, targetY, pos.z);
      camera.position.set(pos.x + dist * 0.62, targetY + dist * 0.42, pos.z + dist * 0.76);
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
    const clamped = Number(Math.min(4, Math.max(0.01, Number(rawScale) || 1)).toFixed(2));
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
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold text-[11px] ${saveFeedback.type === 'error'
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
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border text-[11.5px] font-semibold cursor-pointer transition-colors ${showDataDrawer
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
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border text-[11.5px] font-semibold cursor-pointer transition-colors ${showInspector
              ? 'bg-slate-900 border-slate-900 text-white'
              : 'bg-white border-slate-200 text-slate-800 hover:bg-blue-50 hover:border-blue-200'
              }`}
            title="Toggle Project Devices & Sensors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Devices ({projectDeviceTree.length})</span>
            {unplacedProjectCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${showInspector ? 'bg-blue-500 text-white' : 'bg-blue-50 text-blue-700 border border-blue-200'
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
        <aside className="twin-sidebar-panel w-full lg:w-[320px] shrink-0 bg-white border border-slate-200/80 rounded-2xl shadow-sm flex flex-col overflow-hidden">
          {/* Drawer Header */}
          <div className="px-4 py-3 border-b border-slate-100 flex items-start justify-between gap-2 bg-white">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-[14px] font-extrabold text-slate-950 tracking-tight">
                  Site Devices &amp; Sensors
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[11px] font-bold text-slate-800 tabular-nums">
                  {projectDeviceTree.length}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[11.5px] font-semibold text-slate-600 truncate">
                <MapPin className="w-3 h-3 shrink-0 text-blue-600" />
                <span className="truncate">{twin?.Site?.name || twin?.location || 'No site location'}</span>
              </div>
              <p className="mt-1 text-[11px] font-medium text-slate-500 leading-snug">
                Tap any device or sensor below to zoom right to it in 3D.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowInspector(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
              title="Close side panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search Bar for Project-Assigned Devices & Sensors */}
          <div className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/50 flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={sidebarSearch}
                onChange={e => setSidebarSearch(e.target.value)}
                placeholder={`Search project devices (${projectDeviceTree.length})...`}
                className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-200/90 bg-white text-[12px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-200 transition-colors"
              />
              {sidebarSearch && (
                <button
                  type="button"
                  onClick={() => setSidebarSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {canEdit && selectedDeviceId && (
              <button
                type="button"
                onClick={() => setPinMode(p => !p)}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                  pinMode
                    ? 'bg-orange-500 text-white hover:bg-orange-600'
                    : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
                title="Click anywhere on the GLB model to move this item there"
              >
                <Crosshair className="w-3 h-3" />
                <span>{pinMode ? 'Cancel' : 'Move on 3D'}</span>
              </button>
            )}
          </div>

          {/* Scrollable Project Devices with Collapsible Connected Sensors */}
          <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50/30">
            {projectDeviceTree.length === 0 && standaloneSensors.length === 0 ? (
              <div className="p-5 text-[12px] text-slate-500 text-center leading-relaxed">
                No devices or sensors are linked to this site yet.
              </div>
            ) : filteredDeviceTree.length === 0 && filteredStandaloneSensors.length === 0 ? (
              <div className="p-5 text-[12px] text-slate-500 text-center leading-relaxed">
                No project devices or sensors match &ldquo;{sidebarSearch.trim()}&rdquo;.
              </div>
            ) : (
              <div className="p-3 space-y-2.5">
                {filteredDeviceTree.map(({ device, sensors, autoExpandForSearch }) => {
                  const devId = String(device.id ?? device.deviceId);
                  const placedDev = mappedEntryById[devId];
                  const isDevPinned = Boolean(
                    placedDev && placedDev.x !== null && placedDev.y !== null && placedDev.z !== null
                  );
                  const isDevSelected = Boolean(placedDev && String(selectedDeviceId) === String(placedDev.deviceId));
                  const isExpanded = Boolean(expandedDeviceIds[devId] || autoExpandForSearch);

                  return (
                    <div
                      key={devId}
                      className={`rounded-xl border overflow-hidden transition-all bg-white ${
                        isDevSelected
                          ? 'border-blue-200/75 ring-1 ring-blue-100/60 shadow-2xs'
                          : 'border-slate-200/85 hover:border-slate-300 shadow-2xs'
                      }`}
                    >
                      {/* Device Header Row */}
                      <div
                        onClick={() => {
                          if (placedDev) {
                            handleFocusDevice(placedDev);
                          } else {
                            setExpandedDeviceIds(prev => ({ ...prev, [devId]: !prev[devId] }));
                          }
                        }}
                        className="group px-3.5 py-3 cursor-pointer hover:bg-slate-50/60 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-800 shrink-0">
                              <Cpu className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[13px] font-bold text-slate-950 leading-snug truncate">
                                {device.name || devId}
                              </div>
                            </div>
                          </div>

                          {!placedDev ? (
                            canEdit && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddSensorToTwin(devId);
                                }}
                                className="inline-flex items-center gap-1 h-6.5 px-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[10.5px] font-bold shrink-0 cursor-pointer"
                                title="Add this device onto the GLB model"
                              >
                                <Plus className="w-3 h-3" />
                                Add to GLB
                              </button>
                            )
                          ) : (
                            canEdit && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedDeviceId(String(placedDev.deviceId));
                                    setPinMode(true);
                                  }}
                                  className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition-colors"
                                  title={isDevPinned ? 'Move device to a different spot on 3D' : 'Place device on 3D'}
                                >
                                  <Move className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveSensorFromTwin(String(placedDev.deviceId));
                                  }}
                                  className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
                                  title="Remove this device from the 3D view"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )
                          )}
                        </div>
                      </div>

                      {/* Connected Sensors Arrow & Small Show Lines Button */}
                      {sensors.length > 0 && (
                        <div className="border-t border-slate-100 px-3 py-1.5 flex items-center justify-between gap-2 bg-slate-50/40">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDeviceIds(prev => ({
                                ...prev,
                                [devId]: !prev[devId],
                              }))
                            }
                            className="inline-flex items-center justify-center w-6 h-6 rounded-md text-slate-600 hover:text-slate-950 hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
                            title="Show or hide connected sensors"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConnectionsByDevice(prev => ({
                                ...prev,
                                [devId]: !prev[devId],
                              }));
                            }}
                            className={`inline-flex items-center gap-1 h-5.5 px-2 rounded-md text-[10.5px] font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                              connectionsByDevice[devId]
                                ? 'bg-sky-100 text-sky-800 border border-sky-200'
                                : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/60'
                            }`}
                            title="Show or hide lines between this device and its sensors"
                          >
                            <Share2 className="w-3 h-3 shrink-0" />
                            <span>{connectionsByDevice[devId] ? 'Lines On' : 'Show Lines'}</span>
                          </button>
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
                                    ? 'bg-blue-50/35 border-l-2 border-l-blue-200'
                                    : 'hover:bg-slate-50/80'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <InstrumentIcon type={sensor.type} size="sm" />
                                  <div className="min-w-0">
                                    <div className="text-[12.5px] font-bold text-slate-950 truncate">
                                      {sId}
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
                                      className="inline-flex items-center gap-1 h-6.5 px-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[10.5px] font-bold shrink-0 cursor-pointer"
                                      title="Add this sensor onto the GLB model"
                                    >
                                      <Plus className="w-3 h-3" />
                                      Add to GLB
                                    </button>
                                  )
                                ) : (
                                  canEdit && (
                                    <div className="flex items-center gap-0.5 opacity-70 group-hover/item:opacity-100 shrink-0">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedDeviceId(placedId);
                                          setPinMode(true);
                                        }}
                                        className="p-1 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                                        title={isSensorPinned ? 'Move sensor to a different spot on 3D' : 'Place sensor on 3D'}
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
                                        title="Remove this sensor from the 3D view"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {filteredStandaloneSensors.length > 0 && filteredStandaloneSensors.map(sensor => {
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
                      className="px-3 py-2.5 rounded-xl border border-slate-200/90 bg-white flex items-center justify-between gap-2 cursor-pointer hover:border-blue-200/75"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <InstrumentIcon type={sensor.type} size="sm" />
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-bold text-slate-950 truncate">
                            {sId}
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
                            className="inline-flex items-center gap-1 h-6.5 px-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[10.5px] font-bold shrink-0 cursor-pointer"
                            title="Add this sensor onto the GLB model"
                          >
                            <Plus className="w-3 h-3" />
                            Add to GLB
                          </button>
                        )
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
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
                                title={isSensorPinned ? 'Move sensor on 3D' : 'Place sensor on 3D'}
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
        </aside>
        )}

        {/* Main 3D GLB Viewport */}
        <div
          className={`flex-1 relative rounded-2xl overflow-hidden border border-slate-200 shadow-inner min-h-[420px] ${bgTheme === 'dark' ? 'bg-[#090d16]' : 'bg-white'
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
                  style={{ display: 'none', position: 'absolute', top: 0, left: 0, pointerEvents: pinMode ? 'none' : 'auto' }}
                  className={`z-10 relative flex-col items-start px-2.5 py-1.5 rounded-xl border border-white/85 backdrop-blur-md shadow-xl transition-colors cursor-pointer whitespace-nowrap ${isSel
                    ? 'bg-orange-600/92 text-white'
                    : ledProfile.isAlert
                      ? 'bg-rose-950/90 text-white hover:bg-rose-900'
                      : !isPinned
                        ? 'bg-slate-900/86 border-amber-300/85 text-amber-100 hover:bg-slate-900'
                        : 'bg-slate-900/84 text-white hover:bg-slate-900/95'
                    }`}
                >
                  <div className="flex items-center gap-1.5">
                    {badgeIconType ? (
                      <InstrumentIcon type={badgeIconType} size="xs" variant="badge" />
                    ) : (
                      <span className="w-4 h-4 rounded-md inline-flex items-center justify-center bg-sky-500/20 border border-sky-400/40 text-sky-300 shrink-0">
                        <Cpu className="w-2.5 h-2.5" />
                      </span>
                    )}
                    <span className="text-[11px] font-bold tracking-tight leading-none">{compactLabel}</span>
                  </div>
                  <div
                    className={`mt-0.5 pl-0.5 font-mono text-[10px] font-semibold leading-tight ${isSel ? 'text-orange-100' : ledProfile.isAlert ? 'text-rose-200' : 'text-emerald-300'
                      }`}
                  >
                    &Delta;: {metricStr}
                  </div>
                  <svg
                    width="12"
                    height="7"
                    viewBox="0 0 12 7"
                    className="pointer-events-none absolute left-1/2 -bottom-[6.5px] -translate-x-1/2 overflow-visible"
                  >
                    <polygon
                      points="0,0 12,0 6,6"
                      fill={isSel ? 'rgba(234, 88, 12, 0.94)' : ledProfile.isAlert ? 'rgba(76, 5, 25, 0.92)' : 'rgba(15, 23, 42, 0.88)'}
                    />
                    <polyline
                      points="0.5,0 6,6 11.5,0"
                      fill="none"
                      stroke="rgba(255, 255, 255, 0.85)"
                      strokeWidth="1.2"
                      strokeLinejoin="round"
                    />
                  </svg>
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
                className={`absolute top-3 left-3 z-20 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 backdrop-blur-md border text-white shadow-xl ${viewMode === 'fps' ? 'border-sky-400/50' : 'border-orange-400/60'
                  }`}
              >
                <span
                  className={`w-2 h-2 rounded-full animate-pulse ${viewMode === 'fps' ? 'bg-sky-400' : 'bg-orange-400'
                    }`}
                />
                <span
                  className={`text-[11px] font-extrabold tracking-wide uppercase ${viewMode === 'fps' ? 'text-sky-300' : 'text-orange-300'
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
                className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${viewMode === 'orbit' ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                title="Standard Orbit Overview Camera"
              >
                Orbit
              </button>
              <button
                type="button"
                onClick={() => setViewMode(m => (m === 'fps' ? 'orbit' : 'fps'))}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${viewMode === 'fps' ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                title="First-Person View (FPS)"
              >
                <Compass className={`w-3 h-3 ${viewMode === 'fps' ? 'text-white' : 'text-sky-600'}`} />
                FPS
              </button>
              <button
                type="button"
                onClick={() => setViewMode(m => (m === 'tps' ? 'orbit' : 'tps'))}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${viewMode === 'tps' ? 'bg-orange-500 text-white' : 'text-slate-700 hover:bg-slate-100'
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
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold shadow-md cursor-pointer transition-colors ${bgTheme === 'dark'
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
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold shadow-md cursor-pointer ${blinkEnabled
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
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold shadow-md cursor-pointer transition-colors ${Object.values(connectionsByDevice).some(Boolean)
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
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold shadow-md cursor-pointer ${wireframe ? 'bg-blue-600 text-white border-blue-600' : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
                }`}
              title="Toggle 3D mesh wireframe"
            >
              <Layers className="w-3.5 h-3.5" />
              Mesh
            </button>
            <button
              type="button"
              onClick={() => setShowLegend(v => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold shadow-md cursor-pointer ${showLegend ? 'bg-slate-800 text-white border-slate-800' : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200'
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
                  className={`py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${legendMode === 'velocity' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-white'
                    }`}
                >
                  Velocity
                </button>
                <button
                  type="button"
                  onClick={() => setLegendMode('displacement')}
                  className={`py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${legendMode === 'displacement' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-white'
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

          {/* Sensors show Map-Anchored Compact Graph Popup (hidden during pinMode so 3D terrain clicks stay unobstructed) */}
          {activePinnedDevice && !pinMode && isActiveInstrument ? (
            <DigitalTwinSensorPopup
              key={activePinnedDevice.deviceId}
              popupRef={selectedPopupRef}
              tailRef={selectedPopupTailRef}
              pinnedDevice={activePinnedDevice}
              liveRecord={activeLiveRecord}
              alertRules={alertRules}
              canEdit={canEdit}
              deviceScale={activeDeviceScale}
              onScaleChange={handleDeviceScaleChange}
              onNudge={handleNudgeDevice}
              onZoomIn={() => handleFocusDevice(activePinnedDevice, { closeUp: true })}
              onRelocate={() => setPinMode(true)}
              onClose={() => setSelectedDeviceId('')}
            />
          ) : activePinnedDevice ? (
            <div className="absolute bottom-3 right-3 z-20 w-[290px] rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-xl p-3.5 text-xs space-y-2.5">
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200/70 flex items-center justify-center text-slate-700 shrink-0">
                    <Cpu className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-[12.5px] text-slate-900 leading-tight truncate">
                      {activePinnedDevice.name || activePinnedDevice.deviceId}
                    </div>
                    <div className="text-[10.5px] text-slate-400 truncate">
                      {activeLiveRecord?.deviceModel || activePinnedDevice.deviceId}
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
                      min="0.01"
                      max="3.0"
                      step="0.01"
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
          ) : null}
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
