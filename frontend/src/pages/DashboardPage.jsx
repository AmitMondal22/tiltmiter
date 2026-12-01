// import React, { useState, useEffect, useMemo, useRef } from 'react';
// import { useNavigate, Link } from 'react-router-dom';
// import L from 'leaflet';
// import 'leaflet/dist/leaflet.css';
// import {
//   Shield, Battery, Signal, Sliders, Calendar,
//   Download, RefreshCw, Layers, ShieldCheck, Activity,
//   CheckCircle2, AlertTriangle, AlertCircle, Radio, Clock, MapPin,
//   Compass, Zap, Thermometer, Search, ExternalLink, Sun, Target,
//   Bed, Crosshair, Database, Settings, Move, Copy, Check, Eye, Code,
//   Flame, Wind, Hand, Mountain, HardHat, Gauge, HelpCircle, Plus, X,
//   Camera, Upload, Trash2, Maximize2, Globe
// } from 'lucide-react';
// import {
//   getDevice, getDevices, getDeviceTelemetry, configureDeviceTelemetry,
//   setDeviceReference, resetDeviceReference, getWsUrl, createDevice, getSites, getStructures,
//   getOrganizations, getProjects, getAlarms, uploadDeviceImage, deleteDeviceImage, formatAssetUrl
// } from '../api/apiClient';
// import {
//   parseTelemetry, hasTelemetryData, formatSigned, formatPresent,
//   formatBatteryPercentage, formatCSQPercentage
// } from '../utils/telemetryHelper';
// import {
//   formatISTDatetimeLocal, istDatetimeToUTC, formatFullDateTime,
//   formatTimeString, formatHHMM
// } from '../utils/dateHelper';
// import TiltmeterChartsRow from '../components/TiltmeterChartsRow';
// import AlarmSummaryWidget from '../components/AlarmSummaryWidget';
// import RecentEventsWidget from '../components/RecentEventsWidget';
// import LocationMapView from '../components/LocationMapView';
// import { MapSkeleton } from '../components/SkeletonLoader';

// // Helper to format device uptime from milliseconds into a human-readable duration
// function formatUptime(ms) {
//   if (ms === undefined || ms === null || isNaN(ms)) return '--';
//   const totalSeconds = Math.floor(ms / 1000);
//   const days = Math.floor(totalSeconds / 86400);
//   const hours = Math.floor((totalSeconds % 86400) / 3600);
//   const minutes = Math.floor((totalSeconds % 3600) / 60);
//   const seconds = totalSeconds % 60;
//   if (days > 0) return `${days}d ${hours}h ${minutes}m ${seconds}s`;
//   if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
//   if (minutes > 0) return `${minutes}m ${seconds}s`;
//   return `${seconds}s (${ms.toLocaleString()} ms)`;
// }


// // 1. Interactive OpenStreetMap Component for Device Location (Small size)
// function DeviceLocationMap({ device, deviceId, d }) {
//   const mapRef = useRef(null);
//   const mapInstanceRef = useRef(null);

//   const lat = parseFloat(device?.latitude ?? d?.latitude ?? 22.5726);
//   const lng = parseFloat(device?.longitude ?? d?.longitude ?? 88.3639);
//   const hasCustomCoords = Boolean(device?.latitude && device?.longitude);

//   useEffect(() => {
//     if (!mapRef.current) return;
//     if (mapInstanceRef.current) {
//       mapInstanceRef.current.remove();
//       mapInstanceRef.current = null;
//     }

//     const map = L.map(mapRef.current, {
//       center: [lat, lng],
//       zoom: 14,
//       zoomControl: true,
//       attributionControl: false,
//     });
//     mapInstanceRef.current = map;

//     L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
//       maxZoom: 19,
//     }).addTo(map);

//     const customIcon = L.divIcon({
//       className: 'custom-map-marker',
//       html: `
//         <div style="background-color: #2563eb; width: 22px; height: 22px; border-radius: 50%; border: 3px solid white; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center;">
//           <div style="background-color: white; width: 6px; height: 6px; border-radius: 50%;"></div>
//         </div>
//       `,
//       iconSize: [22, 22],
//       iconAnchor: [11, 11],
//     });

//     const marker = L.marker([lat, lng], { icon: customIcon }).addTo(map);
//     marker.bindPopup(`<b>${device?.name || deviceId}</b><br/>Lat: ${lat.toFixed(4)}<br/>Lng: ${lng.toFixed(4)}`);

//     setTimeout(() => {
//       map.invalidateSize();
//     }, 250);



//   return () => {
//       if (mapInstanceRef.current) {
//         mapInstanceRef.current.remove();
//         mapInstanceRef.current = null;
//       }
//     };
//   }, [lat, lng, device?.name, deviceId]);



//   return (
//     <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs flex flex-col justify-between h-full">
//       <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
//         <div className="flex items-center gap-1.5 min-w-0">
//           <MapPin className="w-4 h-4 text-blue-600 flex-shrink-0" />
//           <h4 className="text-xs font-bold text-slate-900 truncate">
//             Device Location
//           </h4>
//         </div>
//         <span className="font-mono text-[10px] font-semibold text-slate-600 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 flex-shrink-0">
//           {lat.toFixed(4)}°, {lng.toFixed(4)}°
//         </span>
//       </div>

//       <div className="relative w-full h-[175px] rounded-lg overflow-hidden border border-slate-200 z-0">
//         <div ref={mapRef} className="w-full h-full" />
//         {!hasCustomCoords && (
//           <div className="absolute top-1.5 left-1.5 z-[400] bg-white/95 backdrop-blur-xs px-2 py-0.5 rounded border border-amber-200 text-[9px] font-semibold text-amber-800 shadow-xs">
//             Default Location
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }

// // 2. Hardware Photo Section – Full Action Support (Upload, Update, Delete, Lightbox)
// function DeviceImageSection({ device, deviceId, onUpload, onRemove, uploading, removing }) {
//   const [lightboxOpen, setLightboxOpen] = useState(false);
//   const fileInputRef = useRef(null);
//   const deviceImage = device?.imageUrl ? formatAssetUrl(device.imageUrl) : null;
//   const displayName = device?.name || (deviceId ? `Tiltmeter ${deviceId}` : 'Tiltmeter Node');

//   const handleTriggerUpload = () => {
//     fileInputRef.current?.click();
//   };

//   const handleTriggerDelete = (e) => {
//     e?.stopPropagation();
//     if (window.confirm(`Are you sure you want to permanently delete the installation photo for "${displayName}"?`)) {
//       if (onRemove) onRemove();
//     }
//   };

//   return (
//     <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs flex flex-col justify-between h-full">
//       {/* Hidden file input for direct upload/replace */}
//       <input
//         ref={fileInputRef}
//         type="file"
//         accept="image/*"
//         className="hidden"
//         onChange={onUpload}
//         disabled={uploading || removing}
//       />

//       {/* Header */}
//       <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
//         <div className="flex items-center gap-1.5 min-w-0">
//           <Camera className="w-4 h-4 text-purple-600 flex-shrink-0" />
//           <h4 className="text-xs font-bold text-slate-900 truncate">
//             Device Image
//           </h4>
//         </div>
//         <div className="flex items-center gap-1.5 flex-shrink-0">
//           {deviceImage ? (
//             <>
//               <button
//                 type="button"
//                 onClick={() => setLightboxOpen(true)}
//                 className="text-[10px] font-semibold text-purple-600 hover:text-purple-700 hover:bg-purple-50 px-1.5 py-0.5 rounded cursor-pointer flex items-center gap-0.5 transition-colors"
//                 title="View Full Preview"
//               >
//                 <Maximize2 className="w-3 h-3" />
//                 <span>View</span>
//               </button>
//               <button
//                 type="button"
//                 onClick={handleTriggerUpload}
//                 disabled={uploading || removing}
//                 className="text-[10px] font-semibold text-blue-600 hover:text-blue-700 hover:bg-blue-50 px-1.5 py-0.5 rounded cursor-pointer flex items-center gap-0.5 transition-colors disabled:opacity-50"
//                 title="Update / Replace Photo"
//               >
//                 <Upload className="w-3 h-3" />
//                 <span>Update</span>
//               </button>
//               <button
//                 type="button"
//                 onClick={handleTriggerDelete}
//                 disabled={uploading || removing}
//                 className="text-[10px] font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 px-1.5 py-0.5 rounded cursor-pointer flex items-center gap-0.5 transition-colors disabled:opacity-50"
//                 title="Delete Photo"
//               >
//                 <Trash2 className="w-3 h-3" />
//                 <span>Delete</span>
//               </button>
//             </>
//           ) : (
//             <button
//               type="button"
//               onClick={handleTriggerUpload}
//               disabled={uploading || removing}
//               className="text-[10px] font-semibold text-purple-600 hover:text-purple-700 hover:bg-purple-50 px-2 py-0.5 rounded cursor-pointer flex items-center gap-1 transition-colors disabled:opacity-50"
//               title="Upload Photo"
//             >
//               <Upload className="w-3 h-3" />
//               <span>Upload Photo</span>
//             </button>
//           )}
//         </div>
//       </div>

//       {/* Image Display */}
//       <div className="w-full h-[175px] rounded-lg overflow-hidden border border-slate-200 bg-slate-50 relative group">
//         {deviceImage ? (
//           <>
//             <img
//               src={deviceImage}
//               alt={displayName}
//               className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
//             />
//             {/* Bottom Gradient Overlay with quick action buttons */}
//             <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent flex items-end justify-between p-2.5">
//               <div className="min-w-0 pr-2">
//                 <div className="text-white text-xs font-bold leading-tight truncate">
//                   {displayName}
//                 </div>
//                 <div className="text-[10px] text-slate-300 font-mono truncate">
//                   Physical Installation Photo
//                 </div>
//               </div>
//               <div className="flex items-center gap-1 shrink-0">
//                 <button
//                   type="button"
//                   onClick={handleTriggerUpload}
//                   disabled={uploading || removing}
//                   className="p-1 rounded-md bg-black/60 hover:bg-blue-600 text-white transition-colors cursor-pointer shadow-sm"
//                   title="Update / Replace Photo"
//                 >
//                   <Upload className="w-3.5 h-3.5" />
//                 </button>
//                 <button
//                   type="button"
//                   onClick={handleTriggerDelete}
//                   disabled={uploading || removing}
//                   className="p-1 rounded-md bg-black/60 hover:bg-red-600 text-white transition-colors cursor-pointer shadow-sm"
//                   title="Delete Photo"
//                 >
//                   <Trash2 className="w-3.5 h-3.5" />
//                 </button>
//                 <button
//                   type="button"
//                   onClick={() => setLightboxOpen(true)}
//                   className="p-1 rounded-md bg-black/60 hover:bg-black/80 text-white transition-colors cursor-pointer shadow-sm"
//                   title="Expand Image"
//                 >
//                   <Maximize2 className="w-3.5 h-3.5" />
//                 </button>
//               </div>
//             </div>
//           </>
//         ) : (
//           <div
//             onClick={handleTriggerUpload}
//             className="w-full h-full flex flex-col items-center justify-center p-3 text-center cursor-pointer hover:bg-slate-100/70 transition-colors group"
//           >
//             <div className="w-10 h-10 rounded-xl bg-purple-50 group-hover:bg-purple-100 border border-purple-200/80 flex items-center justify-center mb-1.5 text-purple-600 shadow-2xs transition-colors">
//               <Camera className="w-5 h-5 text-purple-600" />
//             </div>
//             <span className="text-[11px] font-bold text-slate-700 group-hover:text-purple-700 transition-colors">
//               No Image Available
//             </span>
//             <p className="text-[10px] text-slate-400 max-w-[170px] mt-0.5 leading-tight mb-2">
//               Click here to upload physical hardware installation photo.
//             </p>
//             <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 text-white text-[10px] font-semibold shadow-2xs group-hover:bg-purple-700 transition-colors">
//               <Upload className="w-3 h-3" />
//               Upload Image
//             </span>
//           </div>
//         )}

//         {/* Uploading / Removing Spinner Overlay */}
//         {(uploading || removing) && (
//           <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-2xs flex flex-col items-center justify-center gap-2 z-20 text-white">
//             <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
//             <span className="text-xs font-semibold">
//               {uploading ? 'Uploading to server...' : 'Deleting image...'}
//             </span>
//           </div>
//         )}
//       </div>

//       {/* Lightbox / Fullscreen Modal */}
//       {lightboxOpen && deviceImage && (
//         <div
//           onClick={() => setLightboxOpen(false)}
//           className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 cursor-zoom-out"
//         >
//           <div className="relative max-w-4xl w-full max-h-[92vh] bg-slate-900 rounded-2xl overflow-hidden shadow-2xl p-3 flex flex-col items-center" onClick={e => e.stopPropagation()}>
//             <div className="w-full flex items-center justify-between pb-2 text-white border-b border-slate-800 mb-2">
//               <div className="flex items-center gap-2 min-w-0">
//                 <Camera className="w-4 h-4 text-purple-400" />
//                 <span className="text-xs font-bold truncate">
//                   {displayName} ({deviceId})
//                 </span>
//               </div>
//               <div className="flex items-center gap-2">
//                 <button
//                   type="button"
//                   onClick={() => {
//                     handleTriggerUpload();
//                     setLightboxOpen(false);
//                   }}
//                   disabled={uploading || removing}
//                   className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
//                 >
//                   <Upload className="w-3.5 h-3.5" />
//                   <span>Update Photo</span>
//                 </button>
//                 <button
//                   type="button"
//                   onClick={(e) => {
//                     handleTriggerDelete(e);
//                     setLightboxOpen(false);
//                   }}
//                   disabled={uploading || removing}
//                   className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
//                 >
//                   <Trash2 className="w-3.5 h-3.5" />
//                   <span>Delete Photo</span>
//                 </button>
//                 <button
//                   type="button"
//                   onClick={() => setLightboxOpen(false)}
//                   className="p-1 rounded-full bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 cursor-pointer transition-colors"
//                 >
//                   <X className="w-5 h-5" />
//                 </button>
//               </div>
//             </div>
//             <img src={deviceImage} alt={displayName} className="max-w-full max-h-[75vh] object-contain rounded-xl mx-auto shadow-inner" />
//             <div className="text-center text-slate-400 text-[11px] font-mono pt-2">
//               Hardware Installation Proof • Stored in <code className="text-slate-300">/uploads/device_image/</code>
//             </div>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }

// // 3. Device Sampling & Configuration Section
// function DeviceSamplingConfigSection({ device, d, embedded = false }) {
//   const sleepVal = device?.sleep_count ?? d?.sleep_count ?? device?.monitoringSettings?.uploadIntervalMinutes ?? 15;
//   const wakeVal = device?.wake_count ?? d?.wake_count ?? device?.monitoringSettings?.wakeCountSeconds ?? 30;

//   // Ambient Temperature
//   const tempVal = d?.temp ?? d?.temperature ?? device?.temperature;
//   const tempDisplay = (tempVal !== null && tempVal !== undefined && !isNaN(parseFloat(tempVal)))
//     ? `${Number(tempVal).toFixed(1)} °C`
//     : '34.4 °C';

//   const isOnline = (device?.status || 'ONLINE').toUpperCase() === 'ONLINE';

//   const cardBody = (
//     <>
//       {/* Top Header */}
//       <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-2">
//         <div className="flex items-center gap-2">
//           <Settings className="w-5 h-5 text-blue-600 flex-shrink-0" />
//           <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
//             Device Sampling &amp; Configuration
//           </h3>
//         </div>

//         <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-xs shadow-2xs">
//           <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
//           <span>{isOnline ? 'Active' : (device?.status || 'Active')}</span>
//         </div>
//       </div>

//       {/* Rows */}
//       <div className="divide-y divide-slate-100">
//         {/* Row 1: Sleep Interval */}
//         <div className="flex items-center justify-between py-3 px-1 sm:px-2 hover:bg-slate-50/60 rounded-xl transition-colors">
//           <div className="flex items-center gap-3">
//             <Layers className="w-5 h-5 text-slate-700 flex-shrink-0" />
//             <span className="text-xs sm:text-sm font-semibold text-slate-800">
//               Sleep Interval (Min 15M)
//             </span>
//           </div>
//           <div className="px-3.5 py-1 rounded-xl bg-slate-50 border border-slate-200/90 font-mono text-xs sm:text-sm font-bold text-slate-900 shadow-2xs">
//             {sleepVal} Minutes
//           </div>
//         </div>

//         {/* Row 2: Wake Sampling Duration */}
//         <div className="flex items-center justify-between py-3 px-1 sm:px-2 hover:bg-slate-50/60 rounded-xl transition-colors">
//           <div className="flex items-center gap-3">
//             <Layers className="w-5 h-5 text-slate-700 flex-shrink-0" />
//             <span className="text-xs sm:text-sm font-semibold text-slate-800">
//               Wake Sampling Duration
//             </span>
//           </div>
//           <div className="px-3.5 py-1 rounded-xl bg-slate-50 border border-slate-200/90 font-mono text-xs sm:text-sm font-bold text-slate-900 shadow-2xs">
//             {wakeVal} Seconds
//           </div>
//         </div>

//         {/* Row 3: Ambient Temperature */}
//         <div className="flex items-center justify-between py-3 px-1 sm:px-2 hover:bg-slate-50/60 rounded-xl transition-colors">
//           <div className="flex items-center gap-3">
//             <Thermometer className="w-5 h-5 text-slate-700 flex-shrink-0" />
//             <span className="text-xs sm:text-sm font-semibold text-slate-800">
//               Ambient Temperature
//             </span>
//           </div>
//           <div className="px-3.5 py-1 rounded-xl bg-slate-50 border border-slate-200/90 font-mono text-xs sm:text-sm font-bold text-slate-900 shadow-2xs">
//             {tempDisplay}
//           </div>
//         </div>
//       </div>
//     </>
//   );

//   if (embedded) {


//   return (
//       <div className="pt-4 border-t border-slate-100 font-sans">
//         {cardBody}
//       </div>
//     );
//   }



//   return (
//     <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs font-sans">
//       {cardBody}
//     </div>
//   );
// }

// export default function DashboardPage({ devices = [], currentDevice, onSelectDevice }) {
//   const navigate = useNavigate();
//   const cardCls = 'rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs text-slate-800';

//   const [deviceList, setDeviceList] = useState(devices);
//   const [selectedId, setSelectedId] = useState(() => {
//     return currentDevice?.id || (devices.length > 0 ? devices[0].id : '');
//   });
//   const [deviceMeta, setDeviceMeta] = useState(null);
//   const [liveData, setLiveData] = useState(null);
//   const [telemetryHistory, setTelemetryHistory] = useState([]);

//   // Filter presets: '1h', '6h', '24h', '7d', '30d', 'all', 'custom'
//   const [activeFilter, setActiveFilter] = useState('24h');

//   const now = new Date();
//   const initFrom = new Date(now.getTime() - 24 * 60 * 60 * 1000);
//   const [fromDateTime, setFromDateTime] = useState(formatISTDatetimeLocal(initFrom));
//   const [toDateTime, setToDateTime] = useState(formatISTDatetimeLocal(now));

//   const [configModalOpen, setConfigModalOpen] = useState(false);
//   const [addDeviceModalOpen, setAddDeviceModalOpen] = useState(false);
//   const [addDeviceLoading, setAddDeviceLoading] = useState(false);
//   const [structuresList, setStructuresList] = useState([]);
//   const [sitesList, setSitesList] = useState([]);
//   const [orgsList, setOrgsList] = useState([]);
//   const [projectsList, setProjectsList] = useState([]);
//   const [alarmsList, setAlarmsList] = useState([]);
//   const [addDeviceForm, setAddDeviceForm] = useState({
//     id: '',
//     name: '',
//     sensorType: 'Inclinometer',
//     organizationId: '',
//     projectId: '',
//     siteId: '',
//     structureId: '',
//     latitude: '',
//     longitude: '',
//     macAddress: '',
//     status: 'ONLINE',
//     gaugeLength_mm: 1000,
//     sleep_count: 15,
//     wake_count: 30,
//     calibrate: false,
//   });

//   const [configForm, setConfigForm] = useState({
//     sleep_count: 15,
//     wake_count: 30,
//     calibrate: false,
//     debug: true,
//     rockfall_on: 12.0,
//     rockfall_off: 3.0,
//     landslide_on: 15.0,
//     landslide_off: 5.0,
//     landslide_seconds: 5,
//     human_touch_on: 5.0,
//     human_touch_off: 1.5,
//     air_wind_on: 0.8,
//     air_wind_off: 0.25,
//     air_wind_seconds: 12,
//     normal_seconds: 10,
//     gaugeLength_mm: 1000,
//   });

//   const [loading, setLoading] = useState(false);
//   const [msg, setMsg] = useState({ type: '', text: '' });
//   const wsRef = useRef(null);

//   // Sync devices or fetch from server
//   useEffect(() => {
//     if (devices && devices.length > 0) {
//       setDeviceList(devices);
//       if (!selectedId || !devices.some(d => d.id?.toLowerCase() === selectedId?.toLowerCase())) {
//         setSelectedId(devices[0].id);
//       }
//     } else {
//       getDevices()
//         .then(res => {
//           if (res?.devices?.length) {
//             setDeviceList(res.devices);
//             if (!selectedId || !res.devices.some(d => d.id?.toLowerCase() === selectedId?.toLowerCase())) {
//               setSelectedId(res.devices[0].id);
//             }
//           } else {
//             setDeviceList([]);
//             setSelectedId('');
//           }
//         })
//         .catch(() => {
//           setDeviceList([]);
//           setSelectedId('');
//         });
//     }
//   }, [devices]);

//   // Refresh all devices, sites, structures, organizations, and projects for Dashboard Map
//   const loadDashboardMapData = async () => {
//     setLoading(true);
//     try {
//       const [devRes, sitesRes, structRes, orgsRes, projRes, alarmsRes] = await Promise.allSettled([
//         getDevices(),
//         getSites(),
//         getStructures(),
//         getOrganizations(),
//         getProjects(),
//         getAlarms(),
//       ]);
//       if (devRes.status === 'fulfilled' && Array.isArray(devRes.value?.devices)) {
//         setDeviceList(devRes.value.devices);
//       }
//       if (sitesRes.status === 'fulfilled') {
//         const sData = sitesRes.value?.sites || sitesRes.value || [];
//         setSitesList(Array.isArray(sData) ? sData : []);
//       }
//       if (structRes.status === 'fulfilled') {
//         const stData = structRes.value?.structures || structRes.value || [];
//         setStructuresList(Array.isArray(stData) ? stData : []);
//       }
//       if (orgsRes.status === 'fulfilled') {
//         const oData = orgsRes.value?.organizations || orgsRes.value || [];
//         setOrgsList(Array.isArray(oData) ? oData : []);
//       }
//       if (projRes.status === 'fulfilled') {
//         const pData = projRes.value?.projects || projRes.value || [];
//         setProjectsList(Array.isArray(pData) ? pData : []);
//       }
//       if (alarmsRes.status === 'fulfilled') {
//         const aData = alarmsRes.value?.alarms || [];
//         setAlarmsList(Array.isArray(aData) ? aData : []);
//       }
//     } finally {
//       setLoading(false);
//     }
//   };

//   // Load sites, structures, organizations, and projects for Add Device modal
//   useEffect(() => {
//     let mounted = true;
//     Promise.allSettled([getSites(), getStructures(), getOrganizations(), getProjects(), getAlarms()]).then(([sitesRes, structRes, orgsRes, projRes, alarmsRes]) => {
//       if (!mounted) return;
//       if (sitesRes.status === 'fulfilled') {
//         const sData = sitesRes.value?.sites || sitesRes.value || [];
//         setSitesList(Array.isArray(sData) ? sData : []);
//       }
//       if (structRes.status === 'fulfilled') {
//         const stData = structRes.value?.structures || structRes.value || [];
//         setStructuresList(Array.isArray(stData) ? stData : []);
//       }
//       if (orgsRes.status === 'fulfilled') {
//         const oData = orgsRes.value?.organizations || orgsRes.value || [];
//         setOrgsList(Array.isArray(oData) ? oData : []);
//       }
//       if (projRes.status === 'fulfilled') {
//         const pData = projRes.value?.projects || projRes.value || [];
//         setProjectsList(Array.isArray(pData) ? pData : []);
//       }
//       if (alarmsRes.status === 'fulfilled') {
//         const aData = alarmsRes.value?.alarms || [];
//         setAlarmsList(Array.isArray(aData) ? aData : []);
//       }
//     });


//   return () => { mounted = false; };
//   }, []);

//   // Sync currentDevice prop
//   useEffect(() => {
//     if (currentDevice?.id && currentDevice.id !== selectedId) {
//       setSelectedId(currentDevice.id);
//     }
//   }, [currentDevice?.id]);

//   // Active Selected Device Object
//   const activeDevice = useMemo(() => {
//     if (!selectedId) return null;
//     const found = deviceList.find(d => d.id?.toLowerCase() === selectedId?.toLowerCase());
//     const matchedCurrent = currentDevice?.id?.toLowerCase() === selectedId?.toLowerCase() ? currentDevice : null;

//     if (deviceMeta && deviceMeta.id?.toLowerCase() === selectedId?.toLowerCase()) {
//       return { ...(found || {}), ...deviceMeta };
//     }
//     return found || matchedCurrent || null;
//   }, [deviceList, selectedId, deviceMeta, currentDevice]);

//   // Map individual history point into structured format without altering numeric precision
//   const mapPointData = (pt) => {
//     if (!pt) return null;
//     const raw = pt.rawPayload || pt;
//     const ts = pt.timestamp || pt.time || raw.timestamp || new Date().toISOString();

//     const parseNum = (v) => {
//       if (v === null || v === undefined || v === '' || v === '--') return null;
//       const n = typeof v === 'number' ? v : parseFloat(v);
//       return !isNaN(n) ? n : null;
//     };

//     const angleDelta = raw.angleDelta || pt.angleDelta || {};
//     const tilt = raw.tilt || pt.tilt || {};
//     const angleCurrent = raw.angleCurrent || pt.angleCurrent || {};
//     const angleReference = raw.angleReference || pt.angleReference || {};
//     const disp = raw.displacement || pt.displacement || {};
//     const accelDelta = raw.accelerationDelta || pt.accelerationDelta || {};
//     const vib = raw.vibration || pt.vibration || {};
//     const env = raw.environment || pt.environment || {};
//     const pwr = raw.power || pt.power || {};
//     const net = raw.network || pt.network || {};
//     const rockfall = raw.rockfallAlarm || pt.rockfallAlarm || {};
//     const motion = raw.motionEvent || pt.motionEvent || {};
//     const settings = raw.monitoringSettings || pt.monitoringSettings || {};

//     const deltaX = parseNum(angleDelta.x ?? tilt.roll ?? pt.xTilt ?? pt.deltaX);
//     const deltaY = parseNum(angleDelta.y ?? tilt.pitch ?? pt.yTilt ?? pt.deltaY);
//     const deltaZ = parseNum(angleDelta.z ?? tilt.yaw ?? pt.zTilt ?? pt.deltaZ);
//     const tiltRes = parseNum(tilt.tilt ?? pt.resultantTilt ?? pt.resultant) ?? (deltaX !== null && deltaY !== null ? Math.sqrt(deltaX * deltaX + deltaY * deltaY) : null);

//     const xD = 0.0;
//     const yD = 0.0;
//     const zD = 0.0;
//     const totalD = 0.0;

//     const rockfallPeak = parseNum(accelDelta.peak ?? pt.rockfallDeltaPeak);
//     const vibPeak = parseNum(vib.vibrationPeak ?? pt.touchVibrationPeak ?? pt.vibPeak);
//     const vibRMS = parseNum(vib.vibrationRMS ?? pt.vibrationRMS ?? pt.vibRMS);
//     const temp = parseNum(env.temperature ?? pt.temperature ?? pt.temp);
//     const batteryV = parseNum(pwr.batteryVoltage ?? pt.batteryVoltage);
//     const csqVal = parseNum(net.csq ?? pt.csq);

//     const classification = motion.classification || pt.motionClassification || 'STABLE';
//     const eventType = motion.eventType || pt.eventType || pt.motionEventType || classification;
//     const alarmActive = Boolean(rockfall.active ?? pt.alarmActive ?? pt.rockfallActive ?? false);
//     const rockfallNewEvent = Boolean(rockfall.newEvent ?? pt.rockfallNewEvent ?? pt.newEvent ?? false);
//     const rockfallSequence = typeof rockfall.sequence === 'number' ? rockfall.sequence : (typeof pt.rockfallSequence === 'number' ? pt.rockfallSequence : (typeof pt.sequence === 'number' ? pt.sequence : null));
//     const eventPending = Boolean(motion.pending ?? pt.eventPending ?? pt.pending ?? false);

//     return {
//       time: formatHHMM(ts),
//       fullTime: formatFullDateTime(ts),
//       timestamp: ts,
//       deviceId: pt.deviceId || raw.device_id || selectedId,
//       schemaVersion: raw.schemaVersion ?? pt.schemaVersion ?? 2,
//       sampleUptimeMs: raw.sampleUptimeMs ?? pt.sampleUptimeMs ?? null,

//       // Angle readings
//       deltaX,
//       deltaY,
//       deltaZ,
//       xTilt: deltaX,
//       yTilt: deltaY,
//       zTilt: deltaZ,
//       roll: deltaX,
//       pitch: deltaY,
//       yaw: deltaZ,
//       resultantTilt: tiltRes,
//       tiltStatus: tilt.tiltStatus || 'NORMAL',

//       angleCurrent,
//       angleReference,
//       angleDelta,

//       // Displacement
//       xDisp: xD,
//       yDisp: yD,
//       zDisp: zD,
//       totalDisp: totalD,
//       xDisplacement: xD,
//       yDisplacement: yD,
//       zDisplacement: zD,
//       totalDisplacement: totalD,
//       displacement: disp,

//       // Dynamic motion & triggers
//       rockfallDeltaPeak: rockfallPeak,
//       touchVibrationPeak: vibPeak,
//       vibrationPeak: vibPeak,
//       vibrationRMS: vibRMS,
//       motionClassification: classification,
//       eventType,
//       motionEventType: eventType,
//       alarmActive,
//       rockfallActive: alarmActive,
//       rockfallNewEvent,
//       newEvent: rockfallNewEvent,
//       rockfallSequence,
//       sequence: rockfallSequence,
//       eventPending,
//       pending: eventPending,

//       acceleration: raw.acceleration || pt.acceleration || null,
//       accelerationCurrent: raw.accelerationCurrent || pt.accelerationCurrent || null,
//       accelerationReference: raw.accelerationReference || pt.accelerationReference || null,
//       accelerationDelta: accelDelta,
//       gyroscope: raw.gyroscope || pt.gyroscope || null,
//       vibration: vib,
//       rockfallAlarm: rockfall,
//       motionEvent: motion,
//       monitoringSettings: settings,
//       units: raw.units || pt.units || null,

//       temp,
//       temperature: temp,
//       batteryVoltage: batteryV,
//       battery: batteryV !== null ? `${batteryV.toFixed(2)} V` : '--',
//       csq: csqVal,
//       signalStrength: csqVal !== null ? `${csqVal} CSQ` : '--',

//       rawPayload: raw,
//     };
//   };

//   // Load telemetry history
//   const loadHistory = (id, fromDt = null, toDt = null, rangeKey = activeFilter, isCurrentCheck = null) => {
//     if (!id) return;
//     setLoading(true);

//     const isCustom = !rangeKey || rangeKey === 'custom';
//     const utcFrom = (isCustom && fromDt) ? istDatetimeToUTC(fromDt) : null;
//     const utcTo = (isCustom && toDt) ? istDatetimeToUTC(toDt) : null;
//     const effectiveRange = isCustom ? null : rangeKey;

//     getDeviceTelemetry(id, utcFrom, utcTo, effectiveRange)
//       .then(res => {
//         if (isCurrentCheck && !isCurrentCheck()) return;
//         if (res?.history?.length) {
//           const seen = new Set();
//           const mapped = [];
//           for (const pt of res.history) {
//             const ts = pt.timestamp || pt.time;
//             if (ts && seen.has(ts)) continue;
//             if (ts) seen.add(ts);
//             mapped.push(mapPointData(pt));
//           }
//           setTelemetryHistory(mapped);
//           const firstPoint = mapped[0];
//           const lastPoint = mapped[mapped.length - 1];
//           if (firstPoint?.timestamp && lastPoint?.timestamp && effectiveRange) {
//             setFromDateTime(formatISTDatetimeLocal(new Date(firstPoint.timestamp)));
//             setToDateTime(formatISTDatetimeLocal(new Date(lastPoint.timestamp)));
//           }
//           const latestPointCandidate = res?.latest ? mapPointData(res.latest) : lastPoint;
//           if (latestPointCandidate) {
//             setLiveData(parseTelemetry(latestPointCandidate));
//           }
//         } else if (res?.latest) {
//           const mappedLatest = mapPointData(res.latest);
//           setLiveData(parseTelemetry(mappedLatest));
//           setTelemetryHistory([mappedLatest]);
//         } else {
//           setTelemetryHistory([]);
//           setLiveData(null);
//         }
//       })
//       .catch(() => {
//         if (isCurrentCheck && !isCurrentCheck()) return;
//         setTelemetryHistory([]);
//         setLiveData(null);
//       })
//       .finally(() => {
//         if (isCurrentCheck && !isCurrentCheck()) return;
//         setLoading(false);
//       });
//   };

//   // Live WebSocket Subscription for real-time telemetry streaming
//   useEffect(() => {
//     const wsUrl = getWsUrl();
//     let socket;
//     try {
//       socket = new WebSocket(wsUrl);
//       wsRef.current = socket;

//       socket.onopen = () => {
//         console.log('📡 [WebSocket Connected] Live stream listening at:', wsUrl);
//       };

//       socket.onmessage = (event) => {
//         try {
//           const message = JSON.parse(event.data);
//           const packetData = message.data || message;
//           const packetDeviceId = packetData.deviceId || packetData.device_id || message.deviceId;

//           if (packetDeviceId && selectedId && packetDeviceId.toLowerCase() === selectedId.toLowerCase()) {
//             console.log('⚡ [Live Telemetry Packet Received via WS]:', packetData);
//             const mapped = mapPointData(packetData);
//             setLiveData(parseTelemetry(mapped));
//             setTelemetryHistory(prev => {
//               const updated = [...prev, mapped];
//               return updated.length > 500 ? updated.slice(updated.length - 500) : updated;
//             });
//           }
//         } catch (e) {
//           console.warn('WS message parse error:', e);
//         }
//       };

//       socket.onerror = () => {};
//     } catch (e) {}



//   return () => {
//       if (socket && socket.readyState === WebSocket.OPEN) {
//         socket.close();
//       }
//     };
//   }, [selectedId]);

//   // Fetch device metadata & historical telemetry for selectedId
//   useEffect(() => {
//     if (!selectedId) return;

//     setDeviceMeta(null);
//     setLiveData(null);
//     setTelemetryHistory([]);

//     let isCurrent = true;
//     const checkCurrent = () => isCurrent;

//     getDevice(selectedId)
//       .then(res => {
//         if (!isCurrent) return;
//         const dev = res?.device || res;
//         if (dev && (dev.id || dev.name)) {
//           setDeviceMeta(dev);
//           const s = dev.monitoringSettings || {};
//           setConfigForm({
//             sleep_count: dev.sleep_count !== undefined ? dev.sleep_count : (s.uploadIntervalMinutes || 15),
//             wake_count: dev.wake_count !== undefined ? dev.wake_count : 30,
//             calibrate: Boolean(dev.calibrate ?? dev.hasReferenceZero),
//             debug: s.debug !== undefined ? Boolean(s.debug) : true,
//             rockfall_on: s.rockfall_on ?? 12.0,
//             rockfall_off: s.rockfall_off ?? 3.0,
//             landslide_on: s.landslide_on ?? 15.0,
//             landslide_off: s.landslide_off ?? 5.0,
//             landslide_seconds: s.landslide_seconds ?? 5,
//             human_touch_on: s.human_touch_on ?? 5.0,
//             human_touch_off: s.human_touch_off ?? 1.5,
//             air_wind_on: s.air_wind_on ?? 0.8,
//             air_wind_off: s.air_wind_off ?? 0.25,
//             air_wind_seconds: s.air_wind_seconds ?? 12,
//             normal_seconds: s.normal_seconds ?? 10,
//             gaugeLength_mm: dev.gaugeLength_mm !== undefined ? dev.gaugeLength_mm : 1000,
//           });
//         }
//       })
//       .catch(() => {});

//     loadHistory(selectedId, null, null, activeFilter, checkCurrent);



//   return () => {
//       isCurrent = false;
//     };
//   }, [selectedId]);

//   // Periodic poll every 60s
//   useEffect(() => {
//     if (!selectedId) return;
//     const intervalId = setInterval(() => {
//       if (activeFilter === 'custom') {
//         loadHistory(selectedId, fromDateTime, toDateTime, 'custom');
//       } else {
//         loadHistory(selectedId, null, null, activeFilter);
//       }
//     }, 60000);


//   return () => clearInterval(intervalId);
//   }, [selectedId, activeFilter, fromDateTime, toDateTime]);

//   const handleDeviceSelect = (newId) => {
//     if (newId === selectedId) return;
//     setSelectedId(newId);
//     setDeviceMeta(null);
//     setLiveData(null);
//     setTelemetryHistory([]);
//     const found = deviceList.find(d => d.id === newId);
//     if (found && onSelectDevice) {
//       onSelectDevice(found);
//     }
//   };

//   const handleRangeSelect = (presetKey) => {
//     setActiveFilter(presetKey);
//     loadHistory(selectedId, null, null, presetKey);
//   };

//   const handleCustomDateSubmit = (e) => {
//     e.preventDefault();
//     setActiveFilter('custom');
//     loadHistory(selectedId, fromDateTime, toDateTime, null);
//   };

//   const handleSaveConfig = async (e) => {
//     e.preventDefault();
//     const sleepVal = Number(configForm.sleep_count);
//     const wakeVal = Number(configForm.wake_count);
//     const payload = {
//       sleep_count: sleepVal,
//       wake_count: wakeVal > 0 ? wakeVal : 30,
//       calibrate: Boolean(configForm.calibrate),
//       debug: Boolean(configForm.debug),
//       thresholds: {
//         rockfall_on: parseFloat(configForm.rockfall_on) || 12.0,
//         rockfall_off: parseFloat(configForm.rockfall_off) || 3.0,
//         landslide_on: parseFloat(configForm.landslide_on) || 15.0,
//         landslide_off: parseFloat(configForm.landslide_off) || 5.0,
//         landslide_seconds: parseInt(configForm.landslide_seconds, 10) || 5,
//         human_touch_on: parseFloat(configForm.human_touch_on) || 5.0,
//         human_touch_off: parseFloat(configForm.human_touch_off) || 1.5,
//         air_wind_on: parseFloat(configForm.air_wind_on) || 0.8,
//         air_wind_off: parseFloat(configForm.air_wind_off) || 0.25,
//         air_wind_seconds: parseInt(configForm.air_wind_seconds, 10) || 12,
//         normal_seconds: parseInt(configForm.normal_seconds, 10) || 10,
//       }
//     };
//     try {
//       await configureDeviceTelemetry(selectedId, payload);
//       setMsg({ type: 'success', text: `Configuration deployed to ${selectedId} successfully.` });
//       setConfigModalOpen(false);
//       loadHistory(selectedId, null, null, activeFilter);
//     } catch (err) {
//       setMsg({ type: 'error', text: err.message || 'Error deploying config' });
//     } finally {
//       setTimeout(() => setMsg({ type: '', text: '' }), 3500);
//     }
//   };

//   const handleCreateDevice = async (e) => {
//     e.preventDefault();
//     if (!addDeviceForm.id.trim() || !addDeviceForm.name.trim()) {
//       setMsg({ type: 'error', text: 'Device ID and Name are required.' });
//       return;
//     }

//     setAddDeviceLoading(true);
//     const sleepVal = addDeviceForm.sleep_count ? Math.max(15, Number(addDeviceForm.sleep_count)) : 15;
//     const wakeVal = addDeviceForm.wake_count ? Math.max(1, Number(addDeviceForm.wake_count)) : 30;
//     const gaugeVal = parseFloat(addDeviceForm.gaugeLength_mm) || 1000;

//     const payload = {
//       ...addDeviceForm,
//       id: addDeviceForm.id.trim().toUpperCase(),
//       name: addDeviceForm.name.trim(),
//       sleep_count: sleepVal,
//       wake_count: wakeVal,
//       gaugeLength_mm: gaugeVal,
//       status: addDeviceForm.status || 'ONLINE',
//       organizationId: addDeviceForm.organizationId ? Number(addDeviceForm.organizationId) : null,
//       projectId: addDeviceForm.projectId ? Number(addDeviceForm.projectId) : null,
//       structureId: addDeviceForm.structureId ? String(addDeviceForm.structureId).trim() : null,
//       siteId: addDeviceForm.siteId ? String(addDeviceForm.siteId).trim() : null,
//       latitude: addDeviceForm.latitude !== '' && !isNaN(parseFloat(addDeviceForm.latitude)) ? parseFloat(addDeviceForm.latitude) : null,
//       longitude: addDeviceForm.longitude !== '' && !isNaN(parseFloat(addDeviceForm.longitude)) ? parseFloat(addDeviceForm.longitude) : null,
//     };

//     try {
//       const res = await createDevice(payload);
//       const newDev = res?.device || { ...payload, battery: '100%', signal: '14' };
//       setDeviceList(prev => [...prev.filter(d => d.id !== newDev.id), newDev]);
//       setSelectedId(newDev.id);
//       onSelectDevice?.(newDev);
//       setAddDeviceModalOpen(false);
//       setAddDeviceForm({
//         id: '',
//         name: '',
//         sensorType: 'Inclinometer',
//         organizationId: '',
//         siteId: '',
//         structureId: '',
//         latitude: '',
//         longitude: '',
//         macAddress: '',
//         status: 'ONLINE',
//         gaugeLength_mm: 1000,
//         sleep_count: 15,
//         wake_count: 30,
//         calibrate: false,
//       });
//       setMsg({ type: 'success', text: `Device ${newDev.id} registered successfully!` });
//     } catch (err) {
//       setMsg({ type: 'error', text: err.message || 'Failed to create device.' });
//     } finally {
//       setAddDeviceLoading(false);
//       setTimeout(() => setMsg({ type: '', text: '' }), 4000);
//     }
//   };

//   const [uploadingImage, setUploadingImage] = useState(false);
//   const [removingImage, setRemovingImage] = useState(false);

//   const handleDashboardImageUpload = (e) => {
//     const file = e.target.files?.[0];
//     if (!file) return;
//     e.target.value = '';
//     if (!file.type.startsWith('image/')) {
//       setMsg({ type: 'error', text: 'Please select a valid image file (PNG, JPG, WebP).' });
//       return;
//     }
//     if (file.size > 5 * 1024 * 1024) {
//       setMsg({ type: 'error', text: 'Image file size must be less than 5 MB.' });
//       return;
//     }
//     const reader = new FileReader();
//     reader.onload = async () => {
//       const b64 = reader.result;
//       setUploadingImage(true);
//       try {
//         const targetId = activeDevice?.id || selectedId;
//         const res = await uploadDeviceImage(targetId, b64);
//         const permanentUrl = res?.imageUrl || res?.device?.imageUrl || b64;
//         setDeviceList(prev => prev.map(d => d.id === targetId ? { ...d, imageUrl: permanentUrl } : d));
//         setDeviceMeta(prev => (prev?.id === targetId ? { ...prev, imageUrl: permanentUrl } : prev));
//         setMsg({ type: 'success', text: 'Device installation image saved to server & database!' });
//         setTimeout(() => setMsg({ type: '', text: '' }), 3500);
//       } catch (err) {
//         setMsg({ type: 'error', text: err?.message || 'Failed to upload device image.' });
//         setTimeout(() => setMsg({ type: '', text: '' }), 4000);
//       } finally {
//         setUploadingImage(false);
//       }
//     };
//     reader.readAsDataURL(file);
//   };

//   const handleDashboardImageRemove = async () => {
//     setRemovingImage(true);
//     try {
//       const targetId = activeDevice?.id || selectedId;
//       await deleteDeviceImage(targetId);
//       setDeviceList(prev => prev.map(d => d.id === targetId ? { ...d, imageUrl: null } : d));
//       setDeviceMeta(prev => (prev?.id === targetId ? { ...prev, imageUrl: null } : prev));
//       setMsg({ type: 'success', text: 'Device image removed from server & database.' });
//       setTimeout(() => setMsg({ type: '', text: '' }), 3000);
//     } catch (err) {
//       setMsg({ type: 'error', text: err?.message || 'Failed to remove image.' });
//       setTimeout(() => setMsg({ type: '', text: '' }), 4000);
//     } finally {
//       setRemovingImage(false);
//     }
//   };


//   // Resolve latest device telemetry packet
//   const latestData = useMemo(() => {
//     if (telemetryHistory && telemetryHistory.length > 0) {
//       const lastPoint = telemetryHistory[telemetryHistory.length - 1];
//       if (liveData && hasTelemetryData(liveData)) {
//         if (!lastPoint?.timestamp || new Date(liveData.timestamp) >= new Date(lastPoint.timestamp)) {
//           return liveData;
//         }
//       }
//       return lastPoint;
//     }
//     if (liveData && hasTelemetryData(liveData)) {
//       return liveData;
//     }
//     if (activeDevice && (activeDevice.rawPayload || activeDevice.latestTelemetry || activeDevice.xTilt !== undefined)) {
//       return mapPointData(activeDevice.latestTelemetry || activeDevice.rawPayload || activeDevice);
//     }
//     return null;
//   }, [liveData, telemetryHistory, activeDevice]);

//   const hasData = Boolean(latestData);
//   const d = latestData || {};
//   const rawP = d.rawPayload || {};

//   // Settings in use (from device telemetry or meta)
//   const appliedSettings = d.monitoringSettings || rawP.monitoringSettings || deviceMeta?.monitoringSettings || {
//     uploadIntervalMinutes: 15,
//     samplingWindowSeconds: 1,
//     samplingRateHz: 400,
//     debug: true,
//     rockfall_on: 12.0,
//     rockfall_off: 3.0,
//     landslide_on: 15.0,
//     landslide_off: 5.0,
//     landslide_seconds: 5,
//     human_touch_on: 5.0,
//     human_touch_off: 1.5,
//     air_wind_on: 0.8,
//     air_wind_off: 0.25,
//     air_wind_seconds: 12,
//     normal_seconds: 10,
//   };

//   const parseNum = (v) => {
//     if (v === null || v === undefined || v === '' || v === '--') return null;
//     const n = typeof v === 'number' ? v : parseFloat(v);
//     return !isNaN(n) ? n : null;
//   };

//   // Status flags
//   const motionClass = d.motionClassification || rawP.motionEvent?.classification || (hasData ? 'STABLE' : '--');
//   const eventType = rawP.motionEvent?.eventType || d.eventType || d.motionEvent?.eventType || motionClass;
//   const isPending = Boolean(rawP.motionEvent?.pending ?? d.eventPending ?? d.pending);
//   const isAlarmActive = Boolean(rawP.rockfallAlarm?.active ?? d.alarmActive ?? d.rockfallActive);
//   const isNewEvent = Boolean(rawP.rockfallAlarm?.newEvent ?? d.rockfallNewEvent ?? d.newEvent);
//   const eventSequence = rawP.rockfallAlarm?.sequence ?? d.rockfallSequence ?? d.sequence ?? (hasData ? 0 : '--');

//   // Key Trigger Measurements
//   const rockfallPeak = parseNum(d.rockfallDeltaPeak ?? rawP.accelerationDelta?.peak);
//   const touchVibPeak = parseNum(d.vibrationPeak ?? rawP.vibration?.vibrationPeak);
//   const vibRMS = parseNum(d.vibrationRMS ?? rawP.vibration?.vibrationRMS);
//   const deltaX = parseNum(d.deltaX ?? rawP.angleDelta?.x ?? d.xTilt ?? rawP.tilt?.roll ?? rawP.tilt?.x);
//   const deltaY = parseNum(d.deltaY ?? rawP.angleDelta?.y ?? d.yTilt ?? rawP.tilt?.pitch ?? rawP.tilt?.y);
//   const deltaZ = parseNum(d.deltaZ ?? rawP.angleDelta?.z ?? d.zTilt ?? rawP.tilt?.yaw ?? rawP.tilt?.z);
//   const maxAngleDelta = (deltaX !== null && deltaY !== null) ? Math.max(Math.abs(deltaX), Math.abs(deltaY)) : (deltaX !== null ? Math.abs(deltaX) : (deltaY !== null ? Math.abs(deltaY) : null));

//   // Thresholds
//   const rockfallThresh = appliedSettings.rockfall_on || 12.0;
//   const landslideThresh = appliedSettings.landslide_on || 15.0;
//   const touchThresh = appliedSettings.human_touch_on || 5.0;
//   const windThresh = appliedSettings.air_wind_on || 0.8;

//   // Displacement (static 0.0)
//   const xDisp = 0.0;
//   const yDisp = 0.0;
//   const zDisp = 0.0;
//   const totalDisp = 0.0;
//   const temp = parseNum(d.temp ?? d.temperature ?? rawP.environment?.temperature ?? rawP.temperature);

//   // Accel, Gyro, Angle vectors
//   const accCurrent = rawP.accelerationCurrent || d.accelerationCurrent || rawP.acceleration || {};
//   const accRef = rawP.accelerationReference || d.accelerationReference || {};
//   const accDelta = rawP.accelerationDelta || d.accelerationDelta || {};
//   const gyro = rawP.gyroscope || d.gyroscope || {};
//   const angCurrent = rawP.angleCurrent || d.angleCurrent || {};
//   const angRef = rawP.angleReference || d.angleReference || {};
//   const angDelta = rawP.angleDelta || d.angleDelta || {};
//   const vibObj = rawP.vibration || d.vibration || {};

//   // Cascading filters for Add Device modal (all optional)
//   const filteredProjectsForAdd = addDeviceForm.organizationId
//     ? projectsList.filter(p => String(p.organizationId) === String(addDeviceForm.organizationId))
//     : projectsList;

//   const filteredSitesForAdd = sitesList.filter(s => {
//     if (addDeviceForm.projectId && String(s.projectId) !== String(addDeviceForm.projectId)) return false;
//     if (addDeviceForm.organizationId) {
//       if (s.organizationId && String(s.organizationId) === String(addDeviceForm.organizationId)) return true;
//       if (s.projectId) {
//         const prj = projectsList.find(p => String(p.id) === String(s.projectId));
//         if (prj && String(prj.organizationId) === String(addDeviceForm.organizationId)) return true;
//       }
//       return false;
//     }
//     return true;
//   });

//   const filteredStructuresForAdd = addDeviceForm.siteId
//     ? structuresList.filter(st => {
//         const targetSite = String(addDeviceForm.siteId).trim().toLowerCase();
//         if (st.siteId && String(st.siteId).trim().toLowerCase() === targetSite) return true;
//         if (st.site && (
//           String(st.site.id || '').trim().toLowerCase() === targetSite ||
//           String(st.site.siteId || '').trim().toLowerCase() === targetSite
//         )) return true;
//         return false;
//       })
//     : structuresList;

//   return (
//     <div className="space-y-4 font-sans text-slate-800">
//       {/* Toast Notification */}
//       {msg.text && (
//         <div className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold shadow-xs ${
//           msg.type === 'error' ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
//         }`}>
//           {msg.type === 'error' ? <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />}
//           <span>{msg.text}</span>
//         </div>
//       )}

//       {/* Full Interactive Map (All Sites, All Structures, All Devices, 2D/3D, All Map Types) */}
//       {loading && sitesList.length === 0 && deviceList.length === 0 ? (
//         <MapSkeleton />
//       ) : (
//         <LocationMapView
//           sites={sitesList}
//           devices={deviceList}
//           structures={structuresList}
//           projects={projectsList}
//           organizations={orgsList}
//           alarms={[]}
//           initialSelectedSiteId="ALL"
//           onSelectSite={() => {}}
//           pointOnlyMarkers={true}
//           controlsInsideMap={true}
//           fullHeight={true}
//         />
//       )}

//       {/* MODAL 2: CONFIGURE DEVICE SETTINGS */}
//       {configModalOpen && (
//         <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 font-sans">
//           <div className="w-full max-w-xl max-h-[90vh] rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl flex flex-col overflow-hidden">
//             <div className="flex items-center justify-between p-4 border-b border-slate-100">
//               <div>
//                 <h3 className="text-base font-bold text-slate-900">
//                   Configure Settings for {selectedId}
//                 </h3>
//                 <p className="text-xs text-slate-500 font-medium">Update timing intervals and firmware detection thresholds</p>
//               </div>
//               <button onClick={() => setConfigModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer">
//                 <X className="w-5 h-5 text-slate-500" />
//               </button>
//             </div>

//             <form onSubmit={handleSaveConfig} className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
//               {/* Timing */}
//               <div className="grid grid-cols-2 gap-3">
//                 <div>
//                   <label className="font-semibold text-slate-700 block mb-1">
//                     Upload Interval (Minutes)
//                   </label>
//                   <input
//                     type="number"
//                     required
//                     min="1"
//                     max="1440"
//                     value={configForm.sleep_count}
//                     onChange={e => setConfigForm({ ...configForm, sleep_count: e.target.value })}
//                     className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono font-medium focus:ring-1 focus:ring-blue-500"
//                   />
//                   <p className="text-[10px] text-slate-400 mt-1">Default: 15 min</p>
//                 </div>

//                 <div>
//                   <label className="font-semibold text-slate-700 block mb-1">
//                     Wake Sampling (Seconds)
//                   </label>
//                   <input
//                     type="number"
//                     required
//                     min="1"
//                     max="3600"
//                     value={configForm.wake_count}
//                     onChange={e => setConfigForm({ ...configForm, wake_count: e.target.value })}
//                     className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono font-medium focus:ring-1 focus:ring-blue-500"
//                   />
//                   <p className="text-[10px] text-slate-400 mt-1">Default: 30 s</p>
//                 </div>
//               </div>

//               {/* Rockfall Thresholds */}
//               <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
//                 <span className="font-bold text-slate-800 block text-xs">Rockfall Thresholds (m/s²)</span>
//                 <div className="grid grid-cols-2 gap-3">
//                   <div>
//                     <label className="text-[11px] text-slate-600">ON Threshold (Trigger)</label>
//                     <input
//                       type="number"
//                       step="0.1"
//                       value={configForm.rockfall_on}
//                       onChange={e => setConfigForm({ ...configForm, rockfall_on: e.target.value })}
//                       className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
//                     />
//                   </div>
//                   <div>
//                     <label className="text-[11px] text-slate-600">OFF Threshold (Recovery)</label>
//                     <input
//                       type="number"
//                       step="0.1"
//                       value={configForm.rockfall_off}
//                       onChange={e => setConfigForm({ ...configForm, rockfall_off: e.target.value })}
//                       className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
//                     />
//                   </div>
//                 </div>
//               </div>

//               {/* Landslide Thresholds */}
//               <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
//                 <span className="font-bold text-slate-800 block text-xs">Landslide Thresholds (deg)</span>
//                 <div className="grid grid-cols-3 gap-2">
//                   <div>
//                     <label className="text-[11px] text-slate-600">ON Angle (°)</label>
//                     <input
//                       type="number"
//                       step="0.5"
//                       value={configForm.landslide_on}
//                       onChange={e => setConfigForm({ ...configForm, landslide_on: e.target.value })}
//                       className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
//                     />
//                   </div>
//                   <div>
//                     <label className="text-[11px] text-slate-600">OFF Angle (°)</label>
//                     <input
//                       type="number"
//                       step="0.5"
//                       value={configForm.landslide_off}
//                       onChange={e => setConfigForm({ ...configForm, landslide_off: e.target.value })}
//                       className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
//                     />
//                   </div>
//                   <div>
//                     <label className="text-[11px] text-slate-600">Seconds</label>
//                     <input
//                       type="number"
//                       value={configForm.landslide_seconds}
//                       onChange={e => setConfigForm({ ...configForm, landslide_seconds: e.target.value })}
//                       className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
//                     />
//                   </div>
//                 </div>
//               </div>

//               {/* Human Touch Thresholds */}
//               <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
//                 <span className="font-bold text-slate-800 block text-xs">Human Touch Peak Thresholds (m/s²)</span>
//                 <div className="grid grid-cols-2 gap-3">
//                   <div>
//                     <label className="text-[11px] text-slate-600">ON Peak</label>
//                     <input
//                       type="number"
//                       step="0.1"
//                       value={configForm.human_touch_on}
//                       onChange={e => setConfigForm({ ...configForm, human_touch_on: e.target.value })}
//                       className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
//                     />
//                   </div>
//                   <div>
//                     <label className="text-[11px] text-slate-600">OFF Peak</label>
//                     <input
//                       type="number"
//                       step="0.1"
//                       value={configForm.human_touch_off}
//                       onChange={e => setConfigForm({ ...configForm, human_touch_off: e.target.value })}
//                       className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
//                     />
//                   </div>
//                 </div>
//               </div>

//               {/* Serial Debug Option */}
//               <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
//                 <div>
//                   <div className="font-semibold text-slate-900">Serial Debug Stream (*DBG)</div>
//                   <div className="text-[11px] text-slate-500">Enable 1-second compact UART sensor line</div>
//                 </div>
//                 <input
//                   type="checkbox"
//                   checked={Boolean(configForm.debug)}
//                   onChange={e => setConfigForm({ ...configForm, debug: e.target.checked })}
//                   className="w-4 h-4 text-blue-600 rounded"
//                 />
//               </div>

//               <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
//                 <button
//                   type="button"
//                   onClick={() => setConfigModalOpen(false)}
//                   className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-medium cursor-pointer"
//                 >
//                   Cancel
//                 </button>
//                 <button
//                   type="submit"
//                   className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs transition-colors cursor-pointer"
//                 >
//                   Deploy Settings to Device
//                 </button>
//               </div>
//             </form>
//           </div>
//         </div>
//       )}

//       {/* MODAL 3: ADD / REGISTER NEW DEVICE */}
//       {addDeviceModalOpen && (
//         <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 font-sans">
//           <div className="w-full max-w-xl sm:max-w-2xl rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-fadeIn">
//             {/* Fixed Modal Header */}
//             <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/80 shrink-0">
//               <div className="flex items-center gap-2.5">
//                 <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
//                   <Plus className="w-5 h-5" />
//                 </div>
//                 <div>
//                   <h3 className="text-base font-bold text-slate-900">
//                     Register New Inclinometer Node
//                   </h3>
//                   <p className="text-xs text-slate-500">
//                     Add hardware sensor node to live monitoring telemetry
//                   </p>
//                 </div>
//               </div>
//               <button
//                 onClick={() => setAddDeviceModalOpen(false)}
//                 className="text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 p-1.5 rounded-xl transition-colors cursor-pointer"
//               >
//                 <X className="w-5 h-5 text-slate-500" />
//               </button>
//             </div>

//             <form onSubmit={handleCreateDevice} className="flex flex-col flex-1 min-h-0 overflow-hidden">
//               {/* Scrollable Modal Body */}
//               <div className="p-5 overflow-y-auto space-y-3.5 text-xs flex-1">
//               <div className="grid grid-cols-2 gap-3">
//                 <div>
//                   <label className="block text-slate-700 font-semibold mb-1">
//                     Device ID / Hardware Serial *
//                   </label>
//                   <input
//                     type="text"
//                     required
//                     value={addDeviceForm.id}
//                     onChange={e => setAddDeviceForm({ ...addDeviceForm, id: e.target.value })}
//                     placeholder="e.g. INCL-001"
//                     className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
//                   />
//                 </div>

//                 <div>
//                   <label className="block text-slate-700 font-semibold mb-1">
//                     Device Name *
//                   </label>
//                   <input
//                     type="text"
//                     required
//                     value={addDeviceForm.name}
//                     onChange={e => setAddDeviceForm({ ...addDeviceForm, name: e.target.value })}
//                     placeholder="e.g. Slope Sensor West"
//                     className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
//                   />
//                 </div>
//               </div>

//               <div className="grid grid-cols-2 gap-3">
//                 <div>
//                   <label className="block text-slate-700 font-semibold mb-1">
//                     Sensor Type
//                   </label>
//                   <select
//                     value={addDeviceForm.sensorType}
//                     onChange={e => setAddDeviceForm({ ...addDeviceForm, sensorType: e.target.value })}
//                     className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
//                   >
//                     <option value="Inclinometer">Inclinometer</option>
//                     <option value="Tiltmeter">Tiltmeter</option>
//                     <option value="Accelerometer">Accelerometer</option>
//                   </select>
//                 </div>

//                 <div>
//                   <label className="block text-slate-700 font-semibold mb-1">
//                     Device Status
//                   </label>
//                   <select
//                     value={addDeviceForm.status}
//                     onChange={e => setAddDeviceForm({ ...addDeviceForm, status: e.target.value })}
//                     className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
//                   >
//                     <option value="ONLINE">ONLINE</option>
//                     <option value="OFFLINE">OFFLINE</option>
//                     <option value="MAINTENANCE">MAINTENANCE</option>
//                     <option value="WARNING">WARNING</option>
//                   </select>
//                 </div>
//               </div>

//               {/* 1. Select Organization (Optional) */}
//               <div>
//                 <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
//                   <span>1. Organization <span className="text-[10px] text-slate-500 font-normal">(Optional)</span></span>
//                   {orgsList.length > 0 && <span className="text-[10px] text-slate-500 font-normal">{orgsList.length} registered</span>}
//                 </label>
//                 <select
//                   value={addDeviceForm.organizationId || ''}
//                   onChange={e => {
//                     const newOrgId = e.target.value;
//                     setAddDeviceForm(prev => ({
//                       ...prev,
//                       organizationId: newOrgId,
//                     }));
//                   }}
//                   className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
//                 >
//                   <option value="">-- No Organization (Optional) --</option>
//                   {orgsList.map(o => (
//                     <option key={o.id} value={o.id}>{o.name}</option>
//                   ))}
//                 </select>
//               </div>

//               {/* 2. Select Parent Project (Optional) */}
//               <div>
//                 <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
//                   <span>2. Parent Project <span className="text-[10px] text-slate-500 font-normal">(Optional)</span></span>
//                   <span className="text-[10px] text-slate-500 font-normal">
//                     {filteredProjectsForAdd.length} available
//                   </span>
//                 </label>
//                 <select
//                   value={addDeviceForm.projectId || ''}
//                   onChange={e => {
//                     const newProjId = e.target.value;
//                     const matchedProj = projectsList.find(p => String(p.id) === String(newProjId));
//                     setAddDeviceForm(prev => ({
//                       ...prev,
//                       projectId: newProjId,
//                       organizationId: prev.organizationId || (matchedProj?.organizationId ? String(matchedProj.organizationId) : ''),
//                     }));
//                   }}
//                   className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
//                 >
//                   <option value="">-- No Project (Optional) --</option>
//                   {filteredProjectsForAdd.map(p => (
//                     <option key={p.id} value={p.id}>{p.name}</option>
//                   ))}
//                 </select>
//               </div>

//               {/* 3. Select Location Site (Optional) */}
//               <div>
//                 <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
//                   <span>3. Location Site <span className="text-[10px] text-slate-500 font-normal">(Optional)</span></span>
//                   <span className="text-[10px] text-slate-500 font-normal">
//                     {filteredSitesForAdd.length} available
//                   </span>
//                 </label>
//                 <select
//                   value={addDeviceForm.siteId || ''}
//                   onChange={e => {
//                     const newSiteId = e.target.value;
//                     const targetSite = sitesList.find(s => String(s.id) === String(newSiteId) || String(s.siteId) === String(newSiteId));
//                     const autoOrgId = addDeviceForm.organizationId || targetSite?.organizationId || (projectsList.find(p => String(p.id) === String(targetSite?.projectId))?.organizationId) || '';
//                     const autoProjId = addDeviceForm.projectId || targetSite?.projectId || '';

//                     setAddDeviceForm(prev => ({
//                       ...prev,
//                       siteId: newSiteId,
//                       organizationId: autoOrgId ? String(autoOrgId) : prev.organizationId,
//                       projectId: autoProjId ? String(autoProjId) : prev.projectId,
//                       // NOTE: Latitude and Longitude are strictly NOT auto-filled on site selection
//                     }));
//                   }}
//                   className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
//                 >
//                   <option value="">-- No Location Site (Optional) --</option>
//                   {filteredSitesForAdd.map(s => (
//                     <option key={s.id || s.siteId} value={s.id || s.siteId}>{s.name} ({s.id || s.siteId})</option>
//                   ))}
//                 </select>
//               </div>

//               {/* 4. Attach to Structural Asset (Optional) */}
//               <div>
//                 <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
//                   <span>4. Attach to Structural Asset <span className="text-[10px] text-slate-500 font-normal">(Optional)</span></span>
//                   <span className="text-[10px] text-slate-500 font-normal">
//                     {filteredStructuresForAdd.length} available
//                   </span>
//                 </label>
//                 <select
//                   value={addDeviceForm.structureId || ''}
//                   onChange={e => {
//                     const stId = e.target.value;
//                     const st = structuresList.find(s => String(s.id) === String(stId));
//                     setAddDeviceForm(prev => ({
//                       ...prev,
//                       structureId: stId,
//                       siteId: prev.siteId || (st?.siteId ? String(st.siteId) : ''),
//                       organizationId: prev.organizationId || (st?.organizationId ? String(st.organizationId) : ''),
//                       // NOTE: Latitude and Longitude are strictly NOT auto-filled on asset selection
//                     }));
//                   }}
//                   className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
//                 >
//                   <option value="">-- No Asset (Standalone Node) (Optional) --</option>
//                   {filteredStructuresForAdd.map(st => (
//                     <option key={st.id} value={st.id}>{st.name} ({st.type || 'Slope Asset'})</option>
//                   ))}
//                 </select>
//               </div>

//               <div className="grid grid-cols-3 gap-3">
//                 <div>
//                   <label className="block text-slate-700 font-semibold mb-1">
//                     Gauge Length (mm)
//                   </label>
//                   <input
//                     type="number"
//                     step="1"
//                     min="1"
//                     value={addDeviceForm.gaugeLength_mm}
//                     onChange={e => setAddDeviceForm({ ...addDeviceForm, gaugeLength_mm: e.target.value })}
//                     className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
//                   />
//                 </div>

//                 <div>
//                   <label className="block text-slate-700 font-semibold mb-1">
//                     Latitude
//                   </label>
//                   <input
//                     type="number"
//                     step="any"
//                     placeholder="e.g. 27.1751"
//                     value={addDeviceForm.latitude}
//                     onChange={e => setAddDeviceForm({ ...addDeviceForm, latitude: e.target.value })}
//                     className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
//                   />
//                 </div>

//                 <div>
//                   <label className="block text-slate-700 font-semibold mb-1">
//                     Longitude
//                   </label>
//                   <input
//                     type="number"
//                     step="any"
//                     placeholder="e.g. 78.0421"
//                     value={addDeviceForm.longitude}
//                     onChange={e => setAddDeviceForm({ ...addDeviceForm, longitude: e.target.value })}
//                     className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
//                   />
//                 </div>
//               </div>
//               </div>

//               {/* Fixed Modal Footer */}
//               <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5 shrink-0">
//                 <button
//                   type="button"
//                   onClick={() => setAddDeviceModalOpen(false)}
//                   className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer transition-colors"
//                 >
//                   Cancel
//                 </button>
//                 <button
//                   type="submit"
//                   disabled={addDeviceLoading}
//                   className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-medium shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
//                 >
//                   {addDeviceLoading ? 'Registering...' : 'Register Device'}
//                 </button>
//               </div>
//             </form>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }





import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Shield, Battery, Signal, Sliders, Calendar,
  Download, RefreshCw, Layers, ShieldCheck, Activity,
  CheckCircle2, AlertTriangle, AlertCircle, Radio, Clock, MapPin,
  Compass, Zap, Thermometer, Search, ExternalLink, Sun, Target,
  Bed, Crosshair, Database, Settings, Move, Copy, Check, Eye, Code,
  Flame, Wind, Hand, Mountain, HardHat, Gauge, HelpCircle, Plus, X,
  Camera, Upload, Trash2, Maximize2, Globe
} from 'lucide-react';
import {
  getDevice, getDevices, getDeviceTelemetry, configureDeviceTelemetry,
  setDeviceReference, resetDeviceReference, getWsUrl, createDevice, getSites, getStructures,
  getOrganizations, getProjects, getAlarms, uploadDeviceImage, deleteDeviceImage, formatAssetUrl
} from '../api/apiClient';
import {
  parseTelemetry, hasTelemetryData, formatSigned, formatPresent,
  formatBatteryPercentage, formatCSQPercentage
} from '../utils/telemetryHelper';
import {
  formatISTDatetimeLocal, istDatetimeToUTC, formatFullDateTime,
  formatTimeString, formatHHMM
} from '../utils/dateHelper';
import TiltmeterChartsRow from '../components/TiltmeterChartsRow';
import AlarmSummaryWidget from '../components/AlarmSummaryWidget';
import RecentEventsWidget from '../components/RecentEventsWidget';
import LocationMapView from '../components/LocationMapView';
import MapSidebar from '../components/MapSidebar';
import { MapSkeleton } from '../components/SkeletonLoader';
import { getBoundsCoordsFromFeatures } from '../utils/kmlParser';

// Helper to format device uptime from milliseconds into a human-readable duration
function formatUptime(ms) {
  if (ms === undefined || ms === null || isNaN(ms)) return '--';
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m ${seconds}s`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s (${ms.toLocaleString()} ms)`;
}


// 1. Interactive OpenStreetMap Component for Device Location (Small size)
function DeviceLocationMap({ device, deviceId, d }) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);

  const lat = parseFloat(device?.latitude ?? d?.latitude ?? 22.5726);
  const lng = parseFloat(device?.longitude ?? d?.longitude ?? 88.3639);
  const hasCustomCoords = Boolean(device?.latitude && device?.longitude);

  useEffect(() => {
    if (!mapRef.current) return;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapRef.current, {
      center: [lat, lng],
      zoom: 14,
      zoomControl: true,
      attributionControl: false,
    });
    mapInstanceRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    const customIcon = L.divIcon({
      className: 'custom-map-marker',
      html: `
        <div style="background-color: #2563eb; width: 22px; height: 22px; border-radius: 50%; border: 3px solid white; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center;">
          <div style="background-color: white; width: 6px; height: 6px; border-radius: 50%;"></div>
        </div>
      `,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });

    const marker = L.marker([lat, lng], { icon: customIcon }).addTo(map);
    marker.bindPopup(`<b>${device?.name || deviceId}</b><br/>Lat: ${lat.toFixed(4)}<br/>Lng: ${lng.toFixed(4)}`);

    setTimeout(() => {
      map.invalidateSize();
    }, 250);



    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [lat, lng, device?.name, deviceId]);



  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs flex flex-col justify-between h-full">
      <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <MapPin className="w-4 h-4 text-blue-600 flex-shrink-0" />
          <h4 className="text-xs font-bold text-slate-900 truncate">
            Device Location
          </h4>
        </div>
        <span className="font-mono text-[10px] font-semibold text-slate-600 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 flex-shrink-0">
          {lat.toFixed(4)}°, {lng.toFixed(4)}°
        </span>
      </div>

      <div className="relative w-full h-[175px] rounded-lg overflow-hidden border border-slate-200 z-0">
        <div ref={mapRef} className="w-full h-full" />
        {!hasCustomCoords && (
          <div className="absolute top-1.5 left-1.5 z-[400] bg-white/95 backdrop-blur-xs px-2 py-0.5 rounded border border-amber-200 text-[9px] font-semibold text-amber-800 shadow-xs">
            Default Location
          </div>
        )}
      </div>
    </div>
  );
}

// 2. Hardware Photo Section – Full Action Support (Upload, Update, Delete, Lightbox)
function DeviceImageSection({ device, deviceId, onUpload, onRemove, uploading, removing }) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const fileInputRef = useRef(null);
  const deviceImage = device?.imageUrl ? formatAssetUrl(device.imageUrl) : null;
  const displayName = device?.name || (deviceId ? `Tiltmeter ${deviceId}` : 'Tiltmeter Node');

  const handleTriggerUpload = () => {
    fileInputRef.current?.click();
  };

  const handleTriggerDelete = (e) => {
    e?.stopPropagation();
    if (window.confirm(`Are you sure you want to permanently delete the installation photo for "${displayName}"?`)) {
      if (onRemove) onRemove();
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs flex flex-col justify-between h-full">
      {/* Hidden file input for direct upload/replace */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onUpload}
        disabled={uploading || removing}
      />

      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Camera className="w-4 h-4 text-purple-600 flex-shrink-0" />
          <h4 className="text-xs font-bold text-slate-900 truncate">
            Device Image
          </h4>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {deviceImage ? (
            <>
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="text-[10px] font-semibold text-purple-600 hover:text-purple-700 hover:bg-purple-50 px-1.5 py-0.5 rounded cursor-pointer flex items-center gap-0.5 transition-colors"
                title="View Full Preview"
              >
                <Maximize2 className="w-3 h-3" />
                <span>View</span>
              </button>
              <button
                type="button"
                onClick={handleTriggerUpload}
                disabled={uploading || removing}
                className="text-[10px] font-semibold text-blue-600 hover:text-blue-700 hover:bg-blue-50 px-1.5 py-0.5 rounded cursor-pointer flex items-center gap-0.5 transition-colors disabled:opacity-50"
                title="Update / Replace Photo"
              >
                <Upload className="w-3 h-3" />
                <span>Update</span>
              </button>
              <button
                type="button"
                onClick={handleTriggerDelete}
                disabled={uploading || removing}
                className="text-[10px] font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 px-1.5 py-0.5 rounded cursor-pointer flex items-center gap-0.5 transition-colors disabled:opacity-50"
                title="Delete Photo"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleTriggerUpload}
              disabled={uploading || removing}
              className="text-[10px] font-semibold text-purple-600 hover:text-purple-700 hover:bg-purple-50 px-2 py-0.5 rounded cursor-pointer flex items-center gap-1 transition-colors disabled:opacity-50"
              title="Upload Photo"
            >
              <Upload className="w-3 h-3" />
              <span>Upload Photo</span>
            </button>
          )}
        </div>
      </div>

      {/* Image Display */}
      <div className="w-full h-[175px] rounded-lg overflow-hidden border border-slate-200 bg-slate-50 relative group">
        {deviceImage ? (
          <>
            <img
              src={deviceImage}
              alt={displayName}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            {/* Bottom Gradient Overlay with quick action buttons */}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent flex items-end justify-between p-2.5">
              <div className="min-w-0 pr-2">
                <div className="text-white text-xs font-bold leading-tight truncate">
                  {displayName}
                </div>
                <div className="text-[10px] text-slate-300 font-mono truncate">
                  Physical Installation Photo
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleTriggerUpload}
                  disabled={uploading || removing}
                  className="p-1 rounded-md bg-black/60 hover:bg-blue-600 text-white transition-colors cursor-pointer shadow-sm"
                  title="Update / Replace Photo"
                >
                  <Upload className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleTriggerDelete}
                  disabled={uploading || removing}
                  className="p-1 rounded-md bg-black/60 hover:bg-red-600 text-white transition-colors cursor-pointer shadow-sm"
                  title="Delete Photo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="p-1 rounded-md bg-black/60 hover:bg-black/80 text-white transition-colors cursor-pointer shadow-sm"
                  title="Expand Image"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div
            onClick={handleTriggerUpload}
            className="w-full h-full flex flex-col items-center justify-center p-3 text-center cursor-pointer hover:bg-slate-100/70 transition-colors group"
          >
            <div className="w-10 h-10 rounded-xl bg-purple-50 group-hover:bg-purple-100 border border-purple-200/80 flex items-center justify-center mb-1.5 text-purple-600 shadow-2xs transition-colors">
              <Camera className="w-5 h-5 text-purple-600" />
            </div>
            <span className="text-[11px] font-bold text-slate-700 group-hover:text-purple-700 transition-colors">
              No Image Available
            </span>
            <p className="text-[10px] text-slate-400 max-w-[170px] mt-0.5 leading-tight mb-2">
              Click here to upload physical hardware installation photo.
            </p>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 text-white text-[10px] font-semibold shadow-2xs group-hover:bg-purple-700 transition-colors">
              <Upload className="w-3 h-3" />
              Upload Image
            </span>
          </div>
        )}

        {/* Uploading / Removing Spinner Overlay */}
        {(uploading || removing) && (
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-2xs flex flex-col items-center justify-center gap-2 z-20 text-white">
            <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-semibold">
              {uploading ? 'Uploading to server...' : 'Deleting image...'}
            </span>
          </div>
        )}
      </div>

      {/* Lightbox / Fullscreen Modal */}
      {lightboxOpen && deviceImage && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 cursor-zoom-out"
        >
          <div className="relative max-w-4xl w-full max-h-[92vh] bg-slate-900 rounded-2xl overflow-hidden shadow-2xl p-3 flex flex-col items-center" onClick={e => e.stopPropagation()}>
            <div className="w-full flex items-center justify-between pb-2 text-white border-b border-slate-800 mb-2">
              <div className="flex items-center gap-2 min-w-0">
                <Camera className="w-4 h-4 text-purple-400" />
                <span className="text-xs font-bold truncate">
                  {displayName} ({deviceId})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleTriggerUpload();
                    setLightboxOpen(false);
                  }}
                  disabled={uploading || removing}
                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Update Photo</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    handleTriggerDelete(e);
                    setLightboxOpen(false);
                  }}
                  disabled={uploading || removing}
                  className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  className="p-1 rounded-full bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <img src={deviceImage} alt={displayName} className="max-w-full max-h-[75vh] object-contain rounded-xl mx-auto shadow-inner" />
            <div className="text-center text-slate-400 text-[11px] font-mono pt-2">
              Hardware Installation Proof • Stored in <code className="text-slate-300">/uploads/device_image/</code>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 3. Device Sampling & Configuration Section
function DeviceSamplingConfigSection({ device, d, embedded = false }) {
  const sleepVal = device?.sleep_count ?? d?.sleep_count ?? device?.monitoringSettings?.uploadIntervalMinutes ?? 15;
  const wakeVal = device?.wake_count ?? d?.wake_count ?? device?.monitoringSettings?.wakeCountSeconds ?? 30;

  // Ambient Temperature
  const tempVal = d?.temp ?? d?.temperature ?? device?.temperature;
  const tempDisplay = (tempVal !== null && tempVal !== undefined && !isNaN(parseFloat(tempVal)))
    ? `${Number(tempVal).toFixed(1)} °C`
    : '34.4 °C';

  const isOnline = (device?.status || 'ONLINE').toUpperCase() === 'ONLINE';

  const cardBody = (
    <>
      {/* Top Header */}
      <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-2">
        <div className="flex items-center gap-2">
          <Settings className="w-5 h-5 text-blue-600 flex-shrink-0" />
          <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
            Device Sampling &amp; Configuration
          </h3>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-xs shadow-2xs">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>{isOnline ? 'Active' : (device?.status || 'Active')}</span>
        </div>
      </div>

      {/* Rows */}
      <div className="divide-y divide-slate-100">
        {/* Row 1: Sleep Interval */}
        <div className="flex items-center justify-between py-3 px-1 sm:px-2 hover:bg-slate-50/60 rounded-xl transition-colors">
          <div className="flex items-center gap-3">
            <Layers className="w-5 h-5 text-slate-700 flex-shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-slate-800">
              Sleep Interval (Min 15M)
            </span>
          </div>
          <div className="px-3.5 py-1 rounded-xl bg-slate-50 border border-slate-200/90 font-mono text-xs sm:text-sm font-bold text-slate-900 shadow-2xs">
            {sleepVal} Minutes
          </div>
        </div>

        {/* Row 2: Wake Sampling Duration */}
        <div className="flex items-center justify-between py-3 px-1 sm:px-2 hover:bg-slate-50/60 rounded-xl transition-colors">
          <div className="flex items-center gap-3">
            <Layers className="w-5 h-5 text-slate-700 flex-shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-slate-800">
              Wake Sampling Duration
            </span>
          </div>
          <div className="px-3.5 py-1 rounded-xl bg-slate-50 border border-slate-200/90 font-mono text-xs sm:text-sm font-bold text-slate-900 shadow-2xs">
            {wakeVal} Seconds
          </div>
        </div>

        {/* Row 3: Ambient Temperature */}
        <div className="flex items-center justify-between py-3 px-1 sm:px-2 hover:bg-slate-50/60 rounded-xl transition-colors">
          <div className="flex items-center gap-3">
            <Thermometer className="w-5 h-5 text-slate-700 flex-shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-slate-800">
              Ambient Temperature
            </span>
          </div>
          <div className="px-3.5 py-1 rounded-xl bg-slate-50 border border-slate-200/90 font-mono text-xs sm:text-sm font-bold text-slate-900 shadow-2xs">
            {tempDisplay}
          </div>
        </div>
      </div>
    </>
  );

  if (embedded) {


    return (
      <div className="pt-4 border-t border-slate-100 font-sans">
        {cardBody}
      </div>
    );
  }



  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs font-sans">
      {cardBody}
    </div>
  );
}

export default function DashboardPage({ devices = [], currentDevice, onSelectDevice }) {
  const navigate = useNavigate();
  const cardCls = 'rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs text-slate-800';

  const [deviceList, setDeviceList] = useState(devices);
  const [selectedId, setSelectedId] = useState(() => {
    return currentDevice?.id || (devices.length > 0 ? devices[0].id : '');
  });
  const [deviceMeta, setDeviceMeta] = useState(null);
  const [liveData, setLiveData] = useState(null);
  const [telemetryHistory, setTelemetryHistory] = useState([]);

  // Filter presets: '1h', '6h', '24h', '7d', '30d', 'all', 'custom'
  const [activeFilter, setActiveFilter] = useState('24h');

  const now = new Date();
  const initFrom = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [fromDateTime, setFromDateTime] = useState(formatISTDatetimeLocal(initFrom));
  const [toDateTime, setToDateTime] = useState(formatISTDatetimeLocal(now));

  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [addDeviceModalOpen, setAddDeviceModalOpen] = useState(false);
  const [addDeviceLoading, setAddDeviceLoading] = useState(false);
  const [structuresList, setStructuresList] = useState([]);
  const [sitesList, setSitesList] = useState([]);
  const [orgsList, setOrgsList] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [alarmsList, setAlarmsList] = useState([]);

  // ---------- Map sidebar (Tools + Layers visibility + Uploaded GIS Plots) ----------
  const [mapInstance, setMapInstance] = useState(null);
  const [activeTool, setActiveTool] = useState('select');
  const [uploadedGisLayers, setUploadedGisLayers] = useState(() => {
    try {
      const saved = localStorage.getItem('inclinox_dashboard_gis_layers_v1');
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('inclinox_dashboard_gis_layers_v1', JSON.stringify(uploadedGisLayers));
    } catch (_) {}
  }, [uploadedGisLayers]);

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

  // Anything not listed here defaults to ON
  const [layerVisible, setLayerVisible] = useState({
    overlays: false,
    isolines: false,
    background: true,
    'wm:satellite': true,
    'wm:terrain': false,
  });
  const isOn = (id) => layerVisible[id] ?? true;
  const handleToggleLayer = (id, value) => {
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
    {
      id: 'sensors', label: 'Sensors', icon: 'Radio',
      children: deviceList.map(dv => ({ id: `dev:${dv.id}`, label: dv.name || dv.id })),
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

  // Filter what actually goes to the map
  const visibleDevices = useMemo(
    () => deviceList.filter(dv => layerVisible[`dev:${dv.id}`] ?? true),
    [deviceList, layerVisible]
  );
  const visibleStructures = useMemo(
    () => structuresList.filter(st => layerVisible[`st:${st.id}`] ?? true),
    [structuresList, layerVisible]
  );

  const handleMapAction = (id) => {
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
  // -------------------------------------------------------------

  const [addDeviceForm, setAddDeviceForm] = useState({
    id: '',
    name: '',
    sensorType: 'Inclinometer',
    organizationId: '',
    projectId: '',
    siteId: '',
    structureId: '',
    latitude: '',
    longitude: '',
    macAddress: '',
    status: 'ONLINE',
    gaugeLength_mm: 1000,
    sleep_count: 15,
    wake_count: 30,
    calibrate: false,
  });

  const [configForm, setConfigForm] = useState({
    sleep_count: 15,
    wake_count: 30,
    calibrate: false,
    debug: true,
    rockfall_on: 12.0,
    rockfall_off: 3.0,
    landslide_on: 15.0,
    landslide_off: 5.0,
    landslide_seconds: 5,
    human_touch_on: 5.0,
    human_touch_off: 1.5,
    air_wind_on: 0.8,
    air_wind_off: 0.25,
    air_wind_seconds: 12,
    normal_seconds: 10,
    gaugeLength_mm: 1000,
  });

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const wsRef = useRef(null);

  // Sync devices or fetch from server
  useEffect(() => {
    if (devices && devices.length > 0) {
      setDeviceList(devices);
      if (!selectedId || !devices.some(d => d.id?.toLowerCase() === selectedId?.toLowerCase())) {
        setSelectedId(devices[0].id);
      }
    } else {
      getDevices()
        .then(res => {
          if (res?.devices?.length) {
            setDeviceList(res.devices);
            if (!selectedId || !res.devices.some(d => d.id?.toLowerCase() === selectedId?.toLowerCase())) {
              setSelectedId(res.devices[0].id);
            }
          } else {
            setDeviceList([]);
            setSelectedId('');
          }
        })
        .catch(() => {
          setDeviceList([]);
          setSelectedId('');
        });
    }
  }, [devices]);

  // Refresh all devices, sites, structures, organizations, and projects for Dashboard Map
  const loadDashboardMapData = async () => {
    setLoading(true);
    try {
      const [devRes, sitesRes, structRes, orgsRes, projRes, alarmsRes] = await Promise.allSettled([
        getDevices(),
        getSites(),
        getStructures(),
        getOrganizations(),
        getProjects(),
        getAlarms(),
      ]);
      if (devRes.status === 'fulfilled' && Array.isArray(devRes.value?.devices)) {
        setDeviceList(devRes.value.devices);
      }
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
      if (alarmsRes.status === 'fulfilled') {
        const aData = alarmsRes.value?.alarms || [];
        setAlarmsList(Array.isArray(aData) ? aData : []);
      }
    } finally {
      setLoading(false);
    }
  };

  // Load sites, structures, organizations, and projects for Add Device modal
  useEffect(() => {
    let mounted = true;
    Promise.allSettled([getSites(), getStructures(), getOrganizations(), getProjects(), getAlarms()]).then(([sitesRes, structRes, orgsRes, projRes, alarmsRes]) => {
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
      if (alarmsRes.status === 'fulfilled') {
        const aData = alarmsRes.value?.alarms || [];
        setAlarmsList(Array.isArray(aData) ? aData : []);
      }
    });


    return () => { mounted = false; };
  }, []);

  // Sync currentDevice prop
  useEffect(() => {
    if (currentDevice?.id && currentDevice.id !== selectedId) {
      setSelectedId(currentDevice.id);
    }
  }, [currentDevice?.id]);

  // Active Selected Device Object
  const activeDevice = useMemo(() => {
    if (!selectedId) return null;
    const found = deviceList.find(d => d.id?.toLowerCase() === selectedId?.toLowerCase());
    const matchedCurrent = currentDevice?.id?.toLowerCase() === selectedId?.toLowerCase() ? currentDevice : null;

    if (deviceMeta && deviceMeta.id?.toLowerCase() === selectedId?.toLowerCase()) {
      return { ...(found || {}), ...deviceMeta };
    }
    return found || matchedCurrent || null;
  }, [deviceList, selectedId, deviceMeta, currentDevice]);

  // Map individual history point into structured format without altering numeric precision
  const mapPointData = (pt) => {
    if (!pt) return null;
    const raw = pt.rawPayload || pt;
    const ts = pt.timestamp || pt.time || raw.timestamp || new Date().toISOString();

    const parseNum = (v) => {
      if (v === null || v === undefined || v === '' || v === '--') return null;
      const n = typeof v === 'number' ? v : parseFloat(v);
      return !isNaN(n) ? n : null;
    };

    const angleDelta = raw.angleDelta || pt.angleDelta || {};
    const tilt = raw.tilt || pt.tilt || {};
    const angleCurrent = raw.angleCurrent || pt.angleCurrent || {};
    const angleReference = raw.angleReference || pt.angleReference || {};
    const disp = raw.displacement || pt.displacement || {};
    const accelDelta = raw.accelerationDelta || pt.accelerationDelta || {};
    const vib = raw.vibration || pt.vibration || {};
    const env = raw.environment || pt.environment || {};
    const pwr = raw.power || pt.power || {};
    const net = raw.network || pt.network || {};
    const rockfall = raw.rockfallAlarm || pt.rockfallAlarm || {};
    const motion = raw.motionEvent || pt.motionEvent || {};
    const settings = raw.monitoringSettings || pt.monitoringSettings || {};

    const deltaX = parseNum(angleDelta.x ?? tilt.roll ?? pt.xTilt ?? pt.deltaX);
    const deltaY = parseNum(angleDelta.y ?? tilt.pitch ?? pt.yTilt ?? pt.deltaY);
    const deltaZ = parseNum(angleDelta.z ?? tilt.yaw ?? pt.zTilt ?? pt.deltaZ);
    const tiltRes = parseNum(tilt.tilt ?? pt.resultantTilt ?? pt.resultant) ?? (deltaX !== null && deltaY !== null ? Math.sqrt(deltaX * deltaX + deltaY * deltaY) : null);

    const xD = 0.0;
    const yD = 0.0;
    const zD = 0.0;
    const totalD = 0.0;

    const rockfallPeak = parseNum(accelDelta.peak ?? pt.rockfallDeltaPeak);
    const vibPeak = parseNum(vib.vibrationPeak ?? pt.touchVibrationPeak ?? pt.vibPeak);
    const vibRMS = parseNum(vib.vibrationRMS ?? pt.vibrationRMS ?? pt.vibRMS);
    const temp = parseNum(env.temperature ?? pt.temperature ?? pt.temp);
    const batteryV = parseNum(pwr.batteryVoltage ?? pt.batteryVoltage);
    const csqVal = parseNum(net.csq ?? pt.csq);

    const classification = motion.classification || pt.motionClassification || 'STABLE';
    const eventType = motion.eventType || pt.eventType || pt.motionEventType || classification;
    const alarmActive = Boolean(rockfall.active ?? pt.alarmActive ?? pt.rockfallActive ?? false);
    const rockfallNewEvent = Boolean(rockfall.newEvent ?? pt.rockfallNewEvent ?? pt.newEvent ?? false);
    const rockfallSequence = typeof rockfall.sequence === 'number' ? rockfall.sequence : (typeof pt.rockfallSequence === 'number' ? pt.rockfallSequence : (typeof pt.sequence === 'number' ? pt.sequence : null));
    const eventPending = Boolean(motion.pending ?? pt.eventPending ?? pt.pending ?? false);

    return {
      time: formatHHMM(ts),
      fullTime: formatFullDateTime(ts),
      timestamp: ts,
      deviceId: pt.deviceId || raw.device_id || selectedId,
      schemaVersion: raw.schemaVersion ?? pt.schemaVersion ?? 2,
      sampleUptimeMs: raw.sampleUptimeMs ?? pt.sampleUptimeMs ?? null,

      // Angle readings
      deltaX,
      deltaY,
      deltaZ,
      xTilt: deltaX,
      yTilt: deltaY,
      zTilt: deltaZ,
      roll: deltaX,
      pitch: deltaY,
      yaw: deltaZ,
      resultantTilt: tiltRes,
      tiltStatus: tilt.tiltStatus || 'NORMAL',

      angleCurrent,
      angleReference,
      angleDelta,

      // Displacement
      xDisp: xD,
      yDisp: yD,
      zDisp: zD,
      totalDisp: totalD,
      xDisplacement: xD,
      yDisplacement: yD,
      zDisplacement: zD,
      totalDisplacement: totalD,
      displacement: disp,

      // Dynamic motion & triggers
      rockfallDeltaPeak: rockfallPeak,
      touchVibrationPeak: vibPeak,
      vibrationPeak: vibPeak,
      vibrationRMS: vibRMS,
      motionClassification: classification,
      eventType,
      motionEventType: eventType,
      alarmActive,
      rockfallActive: alarmActive,
      rockfallNewEvent,
      newEvent: rockfallNewEvent,
      rockfallSequence,
      sequence: rockfallSequence,
      eventPending,
      pending: eventPending,

      acceleration: raw.acceleration || pt.acceleration || null,
      accelerationCurrent: raw.accelerationCurrent || pt.accelerationCurrent || null,
      accelerationReference: raw.accelerationReference || pt.accelerationReference || null,
      accelerationDelta: accelDelta,
      gyroscope: raw.gyroscope || pt.gyroscope || null,
      vibration: vib,
      rockfallAlarm: rockfall,
      motionEvent: motion,
      monitoringSettings: settings,
      units: raw.units || pt.units || null,

      temp,
      temperature: temp,
      batteryVoltage: batteryV,
      battery: batteryV !== null ? `${batteryV.toFixed(2)} V` : '--',
      csq: csqVal,
      signalStrength: csqVal !== null ? `${csqVal} CSQ` : '--',

      rawPayload: raw,
    };
  };

  // Load telemetry history
  const loadHistory = (id, fromDt = null, toDt = null, rangeKey = activeFilter, isCurrentCheck = null) => {
    if (!id) return;
    setLoading(true);

    const isCustom = !rangeKey || rangeKey === 'custom';
    const utcFrom = (isCustom && fromDt) ? istDatetimeToUTC(fromDt) : null;
    const utcTo = (isCustom && toDt) ? istDatetimeToUTC(toDt) : null;
    const effectiveRange = isCustom ? null : rangeKey;

    getDeviceTelemetry(id, utcFrom, utcTo, effectiveRange)
      .then(res => {
        if (isCurrentCheck && !isCurrentCheck()) return;
        if (res?.history?.length) {
          const seen = new Set();
          const mapped = [];
          for (const pt of res.history) {
            const ts = pt.timestamp || pt.time;
            if (ts && seen.has(ts)) continue;
            if (ts) seen.add(ts);
            mapped.push(mapPointData(pt));
          }
          setTelemetryHistory(mapped);
          const firstPoint = mapped[0];
          const lastPoint = mapped[mapped.length - 1];
          if (firstPoint?.timestamp && lastPoint?.timestamp && effectiveRange) {
            setFromDateTime(formatISTDatetimeLocal(new Date(firstPoint.timestamp)));
            setToDateTime(formatISTDatetimeLocal(new Date(lastPoint.timestamp)));
          }
          const latestPointCandidate = res?.latest ? mapPointData(res.latest) : lastPoint;
          if (latestPointCandidate) {
            setLiveData(parseTelemetry(latestPointCandidate));
          }
        } else if (res?.latest) {
          const mappedLatest = mapPointData(res.latest);
          setLiveData(parseTelemetry(mappedLatest));
          setTelemetryHistory([mappedLatest]);
        } else {
          setTelemetryHistory([]);
          setLiveData(null);
        }
      })
      .catch(() => {
        if (isCurrentCheck && !isCurrentCheck()) return;
        setTelemetryHistory([]);
        setLiveData(null);
      })
      .finally(() => {
        if (isCurrentCheck && !isCurrentCheck()) return;
        setLoading(false);
      });
  };

  // Live WebSocket Subscription for real-time telemetry streaming
  useEffect(() => {
    const wsUrl = getWsUrl();
    let socket;
    try {
      socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        console.log('📡 [WebSocket Connected] Live stream listening at:', wsUrl);
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          const packetData = message.data || message;
          const packetDeviceId = packetData.deviceId || packetData.device_id || message.deviceId;

          if (packetDeviceId && selectedId && packetDeviceId.toLowerCase() === selectedId.toLowerCase()) {
            console.log('⚡ [Live Telemetry Packet Received via WS]:', packetData);
            const mapped = mapPointData(packetData);
            setLiveData(parseTelemetry(mapped));
            setTelemetryHistory(prev => {
              const updated = [...prev, mapped];
              return updated.length > 500 ? updated.slice(updated.length - 500) : updated;
            });
          }
        } catch (e) {
          console.warn('WS message parse error:', e);
        }
      };

      socket.onerror = () => { };
    } catch (e) { }



    return () => {
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.close();
      }
    };
  }, [selectedId]);

  // Fetch device metadata & historical telemetry for selectedId
  useEffect(() => {
    if (!selectedId) return;

    setDeviceMeta(null);
    setLiveData(null);
    setTelemetryHistory([]);

    let isCurrent = true;
    const checkCurrent = () => isCurrent;

    getDevice(selectedId)
      .then(res => {
        if (!isCurrent) return;
        const dev = res?.device || res;
        if (dev && (dev.id || dev.name)) {
          setDeviceMeta(dev);
          const s = dev.monitoringSettings || {};
          setConfigForm({
            sleep_count: dev.sleep_count !== undefined ? dev.sleep_count : (s.uploadIntervalMinutes || 15),
            wake_count: dev.wake_count !== undefined ? dev.wake_count : 30,
            calibrate: Boolean(dev.calibrate ?? dev.hasReferenceZero),
            debug: s.debug !== undefined ? Boolean(s.debug) : true,
            rockfall_on: s.rockfall_on ?? 12.0,
            rockfall_off: s.rockfall_off ?? 3.0,
            landslide_on: s.landslide_on ?? 15.0,
            landslide_off: s.landslide_off ?? 5.0,
            landslide_seconds: s.landslide_seconds ?? 5,
            human_touch_on: s.human_touch_on ?? 5.0,
            human_touch_off: s.human_touch_off ?? 1.5,
            air_wind_on: s.air_wind_on ?? 0.8,
            air_wind_off: s.air_wind_off ?? 0.25,
            air_wind_seconds: s.air_wind_seconds ?? 12,
            normal_seconds: s.normal_seconds ?? 10,
            gaugeLength_mm: dev.gaugeLength_mm !== undefined ? dev.gaugeLength_mm : 1000,
          });
        }
      })
      .catch(() => { });

    loadHistory(selectedId, null, null, activeFilter, checkCurrent);



    return () => {
      isCurrent = false;
    };
  }, [selectedId]);

  // Periodic poll every 60s
  useEffect(() => {
    if (!selectedId) return;
    const intervalId = setInterval(() => {
      if (activeFilter === 'custom') {
        loadHistory(selectedId, fromDateTime, toDateTime, 'custom');
      } else {
        loadHistory(selectedId, null, null, activeFilter);
      }
    }, 60000);


    return () => clearInterval(intervalId);
  }, [selectedId, activeFilter, fromDateTime, toDateTime]);

  const handleDeviceSelect = (newId) => {
    if (newId === selectedId) return;
    setSelectedId(newId);
    setDeviceMeta(null);
    setLiveData(null);
    setTelemetryHistory([]);
    const found = deviceList.find(d => d.id === newId);
    if (found && onSelectDevice) {
      onSelectDevice(found);
    }
  };

  const handleRangeSelect = (presetKey) => {
    setActiveFilter(presetKey);
    loadHistory(selectedId, null, null, presetKey);
  };

  const handleCustomDateSubmit = (e) => {
    e.preventDefault();
    setActiveFilter('custom');
    loadHistory(selectedId, fromDateTime, toDateTime, null);
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    const sleepVal = Number(configForm.sleep_count);
    const wakeVal = Number(configForm.wake_count);
    const payload = {
      sleep_count: sleepVal,
      wake_count: wakeVal > 0 ? wakeVal : 30,
      calibrate: Boolean(configForm.calibrate),
      debug: Boolean(configForm.debug),
      thresholds: {
        rockfall_on: parseFloat(configForm.rockfall_on) || 12.0,
        rockfall_off: parseFloat(configForm.rockfall_off) || 3.0,
        landslide_on: parseFloat(configForm.landslide_on) || 15.0,
        landslide_off: parseFloat(configForm.landslide_off) || 5.0,
        landslide_seconds: parseInt(configForm.landslide_seconds, 10) || 5,
        human_touch_on: parseFloat(configForm.human_touch_on) || 5.0,
        human_touch_off: parseFloat(configForm.human_touch_off) || 1.5,
        air_wind_on: parseFloat(configForm.air_wind_on) || 0.8,
        air_wind_off: parseFloat(configForm.air_wind_off) || 0.25,
        air_wind_seconds: parseInt(configForm.air_wind_seconds, 10) || 12,
        normal_seconds: parseInt(configForm.normal_seconds, 10) || 10,
      }
    };
    try {
      await configureDeviceTelemetry(selectedId, payload);
      setMsg({ type: 'success', text: `Configuration deployed to ${selectedId} successfully.` });
      setConfigModalOpen(false);
      loadHistory(selectedId, null, null, activeFilter);
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error deploying config' });
    } finally {
      setTimeout(() => setMsg({ type: '', text: '' }), 3500);
    }
  };

  const handleCreateDevice = async (e) => {
    e.preventDefault();
    if (!addDeviceForm.id.trim() || !addDeviceForm.name.trim()) {
      setMsg({ type: 'error', text: 'Device ID and Name are required.' });
      return;
    }

    setAddDeviceLoading(true);
    const sleepVal = addDeviceForm.sleep_count ? Math.max(15, Number(addDeviceForm.sleep_count)) : 15;
    const wakeVal = addDeviceForm.wake_count ? Math.max(1, Number(addDeviceForm.wake_count)) : 30;
    const gaugeVal = parseFloat(addDeviceForm.gaugeLength_mm) || 1000;

    const payload = {
      ...addDeviceForm,
      id: addDeviceForm.id.trim().toUpperCase(),
      name: addDeviceForm.name.trim(),
      sleep_count: sleepVal,
      wake_count: wakeVal,
      gaugeLength_mm: gaugeVal,
      status: addDeviceForm.status || 'ONLINE',
      organizationId: addDeviceForm.organizationId ? Number(addDeviceForm.organizationId) : null,
      projectId: addDeviceForm.projectId ? Number(addDeviceForm.projectId) : null,
      structureId: addDeviceForm.structureId ? String(addDeviceForm.structureId).trim() : null,
      siteId: addDeviceForm.siteId ? String(addDeviceForm.siteId).trim() : null,
      latitude: addDeviceForm.latitude !== '' && !isNaN(parseFloat(addDeviceForm.latitude)) ? parseFloat(addDeviceForm.latitude) : null,
      longitude: addDeviceForm.longitude !== '' && !isNaN(parseFloat(addDeviceForm.longitude)) ? parseFloat(addDeviceForm.longitude) : null,
    };

    try {
      const res = await createDevice(payload);
      const newDev = res?.device || { ...payload, battery: '100%', signal: '14' };
      setDeviceList(prev => [...prev.filter(d => d.id !== newDev.id), newDev]);
      setSelectedId(newDev.id);
      onSelectDevice?.(newDev);
      setAddDeviceModalOpen(false);
      setAddDeviceForm({
        id: '',
        name: '',
        sensorType: 'Inclinometer',
        organizationId: '',
        siteId: '',
        structureId: '',
        latitude: '',
        longitude: '',
        macAddress: '',
        status: 'ONLINE',
        gaugeLength_mm: 1000,
        sleep_count: 15,
        wake_count: 30,
        calibrate: false,
      });
      setMsg({ type: 'success', text: `Device ${newDev.id} registered successfully!` });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Failed to create device.' });
    } finally {
      setAddDeviceLoading(false);
      setTimeout(() => setMsg({ type: '', text: '' }), 4000);
    }
  };

  const [uploadingImage, setUploadingImage] = useState(false);
  const [removingImage, setRemovingImage] = useState(false);

  const handleDashboardImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (!file.type.startsWith('image/')) {
      setMsg({ type: 'error', text: 'Please select a valid image file (PNG, JPG, WebP).' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMsg({ type: 'error', text: 'Image file size must be less than 5 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const b64 = reader.result;
      setUploadingImage(true);
      try {
        const targetId = activeDevice?.id || selectedId;
        const res = await uploadDeviceImage(targetId, b64);
        const permanentUrl = res?.imageUrl || res?.device?.imageUrl || b64;
        setDeviceList(prev => prev.map(d => d.id === targetId ? { ...d, imageUrl: permanentUrl } : d));
        setDeviceMeta(prev => (prev?.id === targetId ? { ...prev, imageUrl: permanentUrl } : prev));
        setMsg({ type: 'success', text: 'Device installation image saved to server & database!' });
        setTimeout(() => setMsg({ type: '', text: '' }), 3500);
      } catch (err) {
        setMsg({ type: 'error', text: err?.message || 'Failed to upload device image.' });
        setTimeout(() => setMsg({ type: '', text: '' }), 4000);
      } finally {
        setUploadingImage(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDashboardImageRemove = async () => {
    setRemovingImage(true);
    try {
      const targetId = activeDevice?.id || selectedId;
      await deleteDeviceImage(targetId);
      setDeviceList(prev => prev.map(d => d.id === targetId ? { ...d, imageUrl: null } : d));
      setDeviceMeta(prev => (prev?.id === targetId ? { ...prev, imageUrl: null } : prev));
      setMsg({ type: 'success', text: 'Device image removed from server & database.' });
      setTimeout(() => setMsg({ type: '', text: '' }), 3000);
    } catch (err) {
      setMsg({ type: 'error', text: err?.message || 'Failed to remove image.' });
      setTimeout(() => setMsg({ type: '', text: '' }), 4000);
    } finally {
      setRemovingImage(false);
    }
  };


  // Resolve latest device telemetry packet
  const latestData = useMemo(() => {
    if (telemetryHistory && telemetryHistory.length > 0) {
      const lastPoint = telemetryHistory[telemetryHistory.length - 1];
      if (liveData && hasTelemetryData(liveData)) {
        if (!lastPoint?.timestamp || new Date(liveData.timestamp) >= new Date(lastPoint.timestamp)) {
          return liveData;
        }
      }
      return lastPoint;
    }
    if (liveData && hasTelemetryData(liveData)) {
      return liveData;
    }
    if (activeDevice && (activeDevice.rawPayload || activeDevice.latestTelemetry || activeDevice.xTilt !== undefined)) {
      return mapPointData(activeDevice.latestTelemetry || activeDevice.rawPayload || activeDevice);
    }
    return null;
  }, [liveData, telemetryHistory, activeDevice]);

  const hasData = Boolean(latestData);
  const d = latestData || {};
  const rawP = d.rawPayload || {};

  // Settings in use (from device telemetry or meta)
  const appliedSettings = d.monitoringSettings || rawP.monitoringSettings || deviceMeta?.monitoringSettings || {
    uploadIntervalMinutes: 15,
    samplingWindowSeconds: 1,
    samplingRateHz: 400,
    debug: true,
    rockfall_on: 12.0,
    rockfall_off: 3.0,
    landslide_on: 15.0,
    landslide_off: 5.0,
    landslide_seconds: 5,
    human_touch_on: 5.0,
    human_touch_off: 1.5,
    air_wind_on: 0.8,
    air_wind_off: 0.25,
    air_wind_seconds: 12,
    normal_seconds: 10,
  };

  const parseNum = (v) => {
    if (v === null || v === undefined || v === '' || v === '--') return null;
    const n = typeof v === 'number' ? v : parseFloat(v);
    return !isNaN(n) ? n : null;
  };

  // Status flags
  const motionClass = d.motionClassification || rawP.motionEvent?.classification || (hasData ? 'STABLE' : '--');
  const eventType = rawP.motionEvent?.eventType || d.eventType || d.motionEvent?.eventType || motionClass;
  const isPending = Boolean(rawP.motionEvent?.pending ?? d.eventPending ?? d.pending);
  const isAlarmActive = Boolean(rawP.rockfallAlarm?.active ?? d.alarmActive ?? d.rockfallActive);
  const isNewEvent = Boolean(rawP.rockfallAlarm?.newEvent ?? d.rockfallNewEvent ?? d.newEvent);
  const eventSequence = rawP.rockfallAlarm?.sequence ?? d.rockfallSequence ?? d.sequence ?? (hasData ? 0 : '--');

  // Key Trigger Measurements
  const rockfallPeak = parseNum(d.rockfallDeltaPeak ?? rawP.accelerationDelta?.peak);
  const touchVibPeak = parseNum(d.vibrationPeak ?? rawP.vibration?.vibrationPeak);
  const vibRMS = parseNum(d.vibrationRMS ?? rawP.vibration?.vibrationRMS);
  const deltaX = parseNum(d.deltaX ?? rawP.angleDelta?.x ?? d.xTilt ?? rawP.tilt?.roll ?? rawP.tilt?.x);
  const deltaY = parseNum(d.deltaY ?? rawP.angleDelta?.y ?? d.yTilt ?? rawP.tilt?.pitch ?? rawP.tilt?.y);
  const deltaZ = parseNum(d.deltaZ ?? rawP.angleDelta?.z ?? d.zTilt ?? rawP.tilt?.yaw ?? rawP.tilt?.z);
  const maxAngleDelta = (deltaX !== null && deltaY !== null) ? Math.max(Math.abs(deltaX), Math.abs(deltaY)) : (deltaX !== null ? Math.abs(deltaX) : (deltaY !== null ? Math.abs(deltaY) : null));

  // Thresholds
  const rockfallThresh = appliedSettings.rockfall_on || 12.0;
  const landslideThresh = appliedSettings.landslide_on || 15.0;
  const touchThresh = appliedSettings.human_touch_on || 5.0;
  const windThresh = appliedSettings.air_wind_on || 0.8;

  // Displacement (static 0.0)
  const xDisp = 0.0;
  const yDisp = 0.0;
  const zDisp = 0.0;
  const totalDisp = 0.0;
  const temp = parseNum(d.temp ?? d.temperature ?? rawP.environment?.temperature ?? rawP.temperature);

  // Accel, Gyro, Angle vectors
  const accCurrent = rawP.accelerationCurrent || d.accelerationCurrent || rawP.acceleration || {};
  const accRef = rawP.accelerationReference || d.accelerationReference || {};
  const accDelta = rawP.accelerationDelta || d.accelerationDelta || {};
  const gyro = rawP.gyroscope || d.gyroscope || {};
  const angCurrent = rawP.angleCurrent || d.angleCurrent || {};
  const angRef = rawP.angleReference || d.angleReference || {};
  const angDelta = rawP.angleDelta || d.angleDelta || {};
  const vibObj = rawP.vibration || d.vibration || {};

  // Cascading filters for Add Device modal (all optional)
  const filteredProjectsForAdd = addDeviceForm.organizationId
    ? projectsList.filter(p => String(p.organizationId) === String(addDeviceForm.organizationId))
    : projectsList;

  const filteredSitesForAdd = sitesList.filter(s => {
    if (addDeviceForm.projectId && String(s.projectId) !== String(addDeviceForm.projectId)) return false;
    if (addDeviceForm.organizationId) {
      if (s.organizationId && String(s.organizationId) === String(addDeviceForm.organizationId)) return true;
      if (s.projectId) {
        const prj = projectsList.find(p => String(p.id) === String(s.projectId));
        if (prj && String(prj.organizationId) === String(addDeviceForm.organizationId)) return true;
      }
      return false;
    }
    return true;
  });

  const filteredStructuresForAdd = addDeviceForm.siteId
    ? structuresList.filter(st => {
      const targetSite = String(addDeviceForm.siteId).trim().toLowerCase();
      if (st.siteId && String(st.siteId).trim().toLowerCase() === targetSite) return true;
      if (st.site && (
        String(st.site.id || '').trim().toLowerCase() === targetSite ||
        String(st.site.siteId || '').trim().toLowerCase() === targetSite
      )) return true;
      return false;
    })
    : structuresList;

  return (
    <div className="space-y-4 font-sans text-slate-800">
      {/* Toast Notification */}
      {msg.text && (
        <div className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold shadow-xs ${msg.type === 'error' ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}>
          {msg.type === 'error' ? <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Full Interactive Map with left sidebar (Tools + Layers visibility) */}
      <div className="relative">
        <MapSidebar
          layers={sidebarLayers}
          isOn={isOn}
          onToggle={handleToggleLayer}
          activeTool={activeTool}
          onToolChange={setActiveTool}
          onAction={handleMapAction}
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
            layerVisibility={{
              overlays: isOn('overlays'),
              isolines: isOn('isolines'),
              background: isOn('background'),
              webmap: isOn('wm:terrain') ? 'topo' : 'satellite',
            }}
          />
        )}
      </div>

      {/* MODAL 2: CONFIGURE DEVICE SETTINGS */}
      {configModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 font-sans">
          <div className="w-full max-w-xl max-h-[90vh] rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Configure Settings for {selectedId}
                </h3>
                <p className="text-xs text-slate-500 font-medium">Update timing intervals and firmware detection thresholds</p>
              </div>
              <button onClick={() => setConfigModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleSaveConfig} className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
              {/* Timing */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Upload Interval (Minutes)
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="1440"
                    value={configForm.sleep_count}
                    onChange={e => setConfigForm({ ...configForm, sleep_count: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono font-medium focus:ring-1 focus:ring-blue-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Default: 15 min</p>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Wake Sampling (Seconds)
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="3600"
                    value={configForm.wake_count}
                    onChange={e => setConfigForm({ ...configForm, wake_count: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono font-medium focus:ring-1 focus:ring-blue-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Default: 30 s</p>
                </div>
              </div>

              {/* Rockfall Thresholds */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <span className="font-bold text-slate-800 block text-xs">Rockfall Thresholds (m/s²)</span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-slate-600">ON Threshold (Trigger)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={configForm.rockfall_on}
                      onChange={e => setConfigForm({ ...configForm, rockfall_on: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-600">OFF Threshold (Recovery)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={configForm.rockfall_off}
                      onChange={e => setConfigForm({ ...configForm, rockfall_off: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Landslide Thresholds */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <span className="font-bold text-slate-800 block text-xs">Landslide Thresholds (deg)</span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-600">ON Angle (°)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={configForm.landslide_on}
                      onChange={e => setConfigForm({ ...configForm, landslide_on: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-600">OFF Angle (°)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={configForm.landslide_off}
                      onChange={e => setConfigForm({ ...configForm, landslide_off: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-600">Seconds</label>
                    <input
                      type="number"
                      value={configForm.landslide_seconds}
                      onChange={e => setConfigForm({ ...configForm, landslide_seconds: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Human Touch Thresholds */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <span className="font-bold text-slate-800 block text-xs">Human Touch Peak Thresholds (m/s²)</span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-slate-600">ON Peak</label>
                    <input
                      type="number"
                      step="0.1"
                      value={configForm.human_touch_on}
                      onChange={e => setConfigForm({ ...configForm, human_touch_on: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-600">OFF Peak</label>
                    <input
                      type="number"
                      step="0.1"
                      value={configForm.human_touch_off}
                      onChange={e => setConfigForm({ ...configForm, human_touch_off: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Serial Debug Option */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">Serial Debug Stream (*DBG)</div>
                  <div className="text-[11px] text-slate-500">Enable 1-second compact UART sensor line</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(configForm.debug)}
                  onChange={e => setConfigForm({ ...configForm, debug: e.target.checked })}
                  className="w-4 h-4 text-blue-600 rounded"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfigModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs transition-colors cursor-pointer"
                >
                  Deploy Settings to Device
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: ADD / REGISTER NEW DEVICE */}
      {addDeviceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 font-sans">
          <div className="w-full max-w-xl sm:max-w-2xl rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-fadeIn">
            {/* Fixed Modal Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/80 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Register New Inclinometer Node
                  </h3>
                  <p className="text-xs text-slate-500">
                    Add hardware sensor node to live monitoring telemetry
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAddDeviceModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleCreateDevice} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Scrollable Modal Body */}
              <div className="p-5 overflow-y-auto space-y-3.5 text-xs flex-1">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Device ID / Hardware Serial *
                    </label>
                    <input
                      type="text"
                      required
                      value={addDeviceForm.id}
                      onChange={e => setAddDeviceForm({ ...addDeviceForm, id: e.target.value })}
                      placeholder="e.g. INCL-001"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Device Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={addDeviceForm.name}
                      onChange={e => setAddDeviceForm({ ...addDeviceForm, name: e.target.value })}
                      placeholder="e.g. Slope Sensor West"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Sensor Type
                    </label>
                    <select
                      value={addDeviceForm.sensorType}
                      onChange={e => setAddDeviceForm({ ...addDeviceForm, sensorType: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="Inclinometer">Inclinometer</option>
                      <option value="Tiltmeter">Tiltmeter</option>
                      <option value="Accelerometer">Accelerometer</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Device Status
                    </label>
                    <select
                      value={addDeviceForm.status}
                      onChange={e => setAddDeviceForm({ ...addDeviceForm, status: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="ONLINE">ONLINE</option>
                      <option value="OFFLINE">OFFLINE</option>
                      <option value="MAINTENANCE">MAINTENANCE</option>
                      <option value="WARNING">WARNING</option>
                    </select>
                  </div>
                </div>

                {/* 1. Select Organization (Optional) */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
                    <span>1. Organization <span className="text-[10px] text-slate-500 font-normal">(Optional)</span></span>
                    {orgsList.length > 0 && <span className="text-[10px] text-slate-500 font-normal">{orgsList.length} registered</span>}
                  </label>
                  <select
                    value={addDeviceForm.organizationId || ''}
                    onChange={e => {
                      const newOrgId = e.target.value;
                      setAddDeviceForm(prev => ({
                        ...prev,
                        organizationId: newOrgId,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="">-- No Organization (Optional) --</option>
                    {orgsList.map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </div>

                {/* 2. Select Parent Project (Optional) */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
                    <span>2. Parent Project <span className="text-[10px] text-slate-500 font-normal">(Optional)</span></span>
                    <span className="text-[10px] text-slate-500 font-normal">
                      {filteredProjectsForAdd.length} available
                    </span>
                  </label>
                  <select
                    value={addDeviceForm.projectId || ''}
                    onChange={e => {
                      const newProjId = e.target.value;
                      const matchedProj = projectsList.find(p => String(p.id) === String(newProjId));
                      setAddDeviceForm(prev => ({
                        ...prev,
                        projectId: newProjId,
                        organizationId: prev.organizationId || (matchedProj?.organizationId ? String(matchedProj.organizationId) : ''),
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="">-- No Project (Optional) --</option>
                    {filteredProjectsForAdd.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>

                {/* 3. Select Location Site (Optional) */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
                    <span>3. Location Site <span className="text-[10px] text-slate-500 font-normal">(Optional)</span></span>
                    <span className="text-[10px] text-slate-500 font-normal">
                      {filteredSitesForAdd.length} available
                    </span>
                  </label>
                  <select
                    value={addDeviceForm.siteId || ''}
                    onChange={e => {
                      const newSiteId = e.target.value;
                      const targetSite = sitesList.find(s => String(s.id) === String(newSiteId) || String(s.siteId) === String(newSiteId));
                      const autoOrgId = addDeviceForm.organizationId || targetSite?.organizationId || (projectsList.find(p => String(p.id) === String(targetSite?.projectId))?.organizationId) || '';
                      const autoProjId = addDeviceForm.projectId || targetSite?.projectId || '';

                      setAddDeviceForm(prev => ({
                        ...prev,
                        siteId: newSiteId,
                        organizationId: autoOrgId ? String(autoOrgId) : prev.organizationId,
                        projectId: autoProjId ? String(autoProjId) : prev.projectId,
                        // NOTE: Latitude and Longitude are strictly NOT auto-filled on site selection
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="">-- No Location Site (Optional) --</option>
                    {filteredSitesForAdd.map(s => (
                      <option key={s.id || s.siteId} value={s.id || s.siteId}>{s.name} ({s.id || s.siteId})</option>
                    ))}
                  </select>
                </div>

                {/* 4. Attach to Structural Asset (Optional) */}
                <div>
                  <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
                    <span>4. Attach to Structural Asset <span className="text-[10px] text-slate-500 font-normal">(Optional)</span></span>
                    <span className="text-[10px] text-slate-500 font-normal">
                      {filteredStructuresForAdd.length} available
                    </span>
                  </label>
                  <select
                    value={addDeviceForm.structureId || ''}
                    onChange={e => {
                      const stId = e.target.value;
                      const st = structuresList.find(s => String(s.id) === String(stId));
                      setAddDeviceForm(prev => ({
                        ...prev,
                        structureId: stId,
                        siteId: prev.siteId || (st?.siteId ? String(st.siteId) : ''),
                        organizationId: prev.organizationId || (st?.organizationId ? String(st.organizationId) : ''),
                        // NOTE: Latitude and Longitude are strictly NOT auto-filled on asset selection
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="">-- No Asset (Standalone Node) (Optional) --</option>
                    {filteredStructuresForAdd.map(st => (
                      <option key={st.id} value={st.id}>{st.name} ({st.type || 'Slope Asset'})</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Gauge Length (mm)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={addDeviceForm.gaugeLength_mm}
                      onChange={e => setAddDeviceForm({ ...addDeviceForm, gaugeLength_mm: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Latitude
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="e.g. 27.1751"
                      value={addDeviceForm.latitude}
                      onChange={e => setAddDeviceForm({ ...addDeviceForm, latitude: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Longitude
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="e.g. 78.0421"
                      value={addDeviceForm.longitude}
                      onChange={e => setAddDeviceForm({ ...addDeviceForm, longitude: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Fixed Modal Footer */}
              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAddDeviceModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addDeviceLoading}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-medium shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  {addDeviceLoading ? 'Registering...' : 'Register Device'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}