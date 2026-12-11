// // import { useCallback, useEffect, useMemo, useState } from 'react';
// // import { useLocation, useNavigate } from 'react-router-dom';
// // import { Box, Plus, Eye, Edit, Trash2, CheckCircle2, AlertTriangle, FileBox, Search } from 'lucide-react';
// // import { getDigitalTwins, deleteDigitalTwin, getOrganizations, getProjects, getSites, getDevices, getInstruments } from '../api/apiClient';
// // import { mergeDevicesAndInstruments, normalizeLegacyInstrumentId } from '../utils/twinSensorHelper';
// // import { useAuth } from '../context/AuthContext';

// // function formatBytes(bytes) {
// //   if (!bytes || !Number.isFinite(Number(bytes))) return '--';
// //   const n = Number(bytes);
// //   if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
// //   if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
// //   return `${n} B`;
// // }

// // export default function DigitalTwinPage() {
// //   const navigate = useNavigate();
// //   const location = useLocation();
// //   const { user: currentUser } = useAuth();
// //   const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
// //   const isOrgAdmin = currentUser?.role === 'ORG_ADMIN';

// //   const canManage = isSuperAdmin || isOrgAdmin || !currentUser?.role;

// //   const [twins, setTwins] = useState([]);
// //   const [orgsList, setOrgsList] = useState([]);
// //   const [projectsList, setProjectsList] = useState([]);
// //   const [sitesList, setSitesList] = useState([]);
// //   const [devicesList, setDevicesList] = useState([]);
// //   const [instrumentsList, setInstrumentsList] = useState([]);

// //   const [loading, setLoading] = useState(true);
// //   const [searchQuery, setSearchQuery] = useState('');
// //   const [msg, setMsg] = useState(() =>
// //     location.state?.flash?.text
// //       ? { type: location.state.flash.type || 'success', text: location.state.flash.text }
// //       : { type: '', text: '' }
// //   );

// //   const flashMsg = useCallback((type, text) => {
// //     setMsg({ type, text });
// //     setTimeout(() => setMsg({ type: '', text: '' }), 4500);
// //   }, []);

// //   useEffect(() => {
// //     if (!location.state?.flash?.text) return undefined;
// //     navigate(location.pathname, { replace: true, state: {} });
// //     const timer = setTimeout(() => setMsg({ type: '', text: '' }), 4500);
// //     return () => clearTimeout(timer);
// //   }, [location.state, location.pathname, navigate]);

// //   useEffect(() => {
// //     let mounted = true;
// //     Promise.all([
// //       getDigitalTwins().catch(() => ({ digitalTwins: [] })),
// //       getOrganizations().catch(() => ({ organizations: [] })),
// //       getProjects().catch(() => ({ projects: [] })),
// //       getSites().catch(() => ({ sites: [] })),
// //       getDevices().catch(() => ({ devices: [] })),
// //       getInstruments().catch(() => ({ instruments: [] })),
// //     ])
// //       .then(([twinsRes, orgsRes, projRes, sitesRes, devRes, instRes]) => {
// //         if (!mounted) return;
// //         setTwins(Array.isArray(twinsRes?.digitalTwins) ? twinsRes.digitalTwins : []);
// //         setOrgsList(Array.isArray(orgsRes?.organizations) ? orgsRes.organizations : []);
// //         setProjectsList(Array.isArray(projRes?.projects) ? projRes.projects : []);
// //         setSitesList(Array.isArray(sitesRes?.sites) ? sitesRes.sites : []);
// //         setDevicesList(Array.isArray(devRes?.devices) ? devRes.devices : []);
// //         setInstrumentsList(Array.isArray(instRes?.instruments) ? instRes.instruments : []);
// //       })
// //       .finally(() => {
// //         if (mounted) setLoading(false);
// //       });
// //     return () => { mounted = false; };
// //   }, []);

// //   const handleDelete = async (twin) => {
// //     if (!window.confirm(`Delete Digital Twin "${twin.name}" and its stored GLB file?`)) return;
// //     try {
// //       await deleteDigitalTwin(twin.id);
// //       setTwins(prev => prev.filter(t => t.id !== twin.id));
// //       flashMsg('success', `Deleted Digital Twin "${twin.name}".`);
// //     } catch (err) {
// //       flashMsg('error', err?.message || 'Failed to delete Digital Twin.');
// //     }
// //   };

// //   const filteredTwins = useMemo(() => {
// //     const q = searchQuery.trim().toLowerCase();
// //     if (!q) return twins;
// //     return twins.filter(t =>
// //       [
// //         t.name,
// //         t.location,
// //         t.glbFileName,
// //         t.Organization?.name,
// //         t.Project?.name,
// //         t.Site?.name,
// //       ]
// //         .filter(Boolean)
// //         .some(v => String(v).toLowerCase().includes(q))
// //     );
// //   }, [twins, searchQuery]);

// //   const combinedSensorsList = useMemo(
// //     () => mergeDevicesAndInstruments(devicesList, instrumentsList),
// //     [devicesList, instrumentsList]
// //   );

// //   return (
// //     <div className="twin-modern-ui space-y-4 text-slate-800">
// //       {/* Page Header + Top-Right Add Digital Twin Button */}
// //       <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 shadow-xs">
// //         <div className="flex items-center gap-3">
// //           <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-black flex items-center justify-center shrink-0">
// //             <Box className="w-5 h-5" />
// //           </div>
// //           <div>
// //             <h1 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">
// //               Digital Twin
// //             </h1>
// //             <p className="text-xs text-slate-500">
// //               Manage 3D GLB terrain &amp; structural models mapped to sites and sensors
// //             </p>
// //           </div>
// //         </div>

// //         <div className="flex items-center gap-2.5">
// //           <div className="relative hidden sm:block">
// //             <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
// //             <input
// //               type="text"
// //               value={searchQuery}
// //               onChange={e => setSearchQuery(e.target.value)}
// //               placeholder="Search digital twins..."
// //               className="h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs focus:outline-none focus:border-blue-500 w-52"
// //             />
// //           </div>

// //           {canManage && (
// //             <button
// //               type="button"
// //               onClick={() => navigate('/digital-twin/new')}
// //               className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-xs transition-colors cursor-pointer"
// //             >
// //               <Plus className="w-4 h-4" />
// //               Add Digital Twin
// //             </button>
// //           )}
// //         </div>
// //       </div>

// //       {/* Feedback Banner */}
// //       {msg.text && (
// //         <div
// //           className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-medium shadow-xs ${msg.type === 'error'
// //             ? 'bg-red-50 border-red-200 text-red-800'
// //             : 'bg-emerald-50 border-emerald-200 text-emerald-800'
// //             }`}
// //         >
// //           {msg.type === 'error' ? (
// //             <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
// //           ) : (
// //             <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
// //           )}
// //           <span>{msg.text}</span>
// //         </div>
// //       )}

// //       {/* Digital Twins List Table */}
// //       <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
// //         <div className="overflow-x-auto">
// //           <table className="w-full text-left border-collapse text-xs">
// //             <thead>
// //               <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
// //                 <th className="py-3 px-4">Digital Twin / GLB File</th>
// //                 <th className="py-3 px-4">Organization</th>
// //                 <th className="py-3 px-4">Project</th>
// //                 <th className="py-3 px-4">Project Site / Location</th>
// //                 <th className="py-3 px-4">Devices &amp; Sensors</th>
// //                 <th className="py-3 px-4">Model Status</th>
// //                 <th className="py-3 px-4 text-right">Actions</th>
// //               </tr>
// //             </thead>
// //             <tbody className="divide-y divide-slate-100">
// //               {loading ? (
// //                 <tr>
// //                   <td colSpan={7} className="py-10 text-center text-slate-400">
// //                     Loading Digital Twins...
// //                   </td>
// //                 </tr>
// //               ) : filteredTwins.length === 0 ? (
// //                 <tr>
// //                   <td colSpan={7} className="py-12 text-center">
// //                     <div className="flex flex-col items-center gap-2 text-slate-400">
// //                       <FileBox className="w-8 h-8 text-slate-300" />
// //                       <div className="text-sm font-semibold text-slate-600">No Digital Twins Found</div>
// //                       <p className="text-xs max-w-sm">
// //                         Click &ldquo;Add Digital Twin&rdquo; at the top right to upload a 3D `.glb` file and attach sensors.
// //                       </p>
// //                     </div>
// //                   </td>
// //                 </tr>
// //               ) : (
// //                 filteredTwins.map(twin => {
// //                   const orgName =
// //                     twin.Organization?.name ||
// //                     orgsList.find(o => Number(o.id) === Number(twin.organizationId))?.name ||
// //                     `Org #${twin.organizationId || '-'}`;
// //                   const projName =
// //                     twin.Project?.name ||
// //                     projectsList.find(p => Number(p.id) === Number(twin.projectId))?.name ||
// //                     `Project #${twin.projectId || '-'}`;
// //                   const siteObj = twin.Site || sitesList.find(s => String(s.id) === String(twin.siteId));
// //                   const siteLabel = siteObj?.name || twin.siteId || '--';
// //                   const mapped = Array.isArray(twin.devices) ? twin.devices : [];
// //                   const pinnedCount = mapped.filter(d => d.x !== null && d.y !== null && d.z !== null).length;
// //                   const classifiedMapped = mapped.map(d => {
// //                     const cleanId = normalizeLegacyInstrumentId(d.deviceId);
// //                     const matched = combinedSensorsList.find(
// //                       item =>
// //                         String(item.id).toUpperCase() === cleanId.toUpperCase() ||
// //                         String(item.deviceId).toUpperCase() === cleanId.toUpperCase()
// //                     );
// //                     const isSensor = matched
// //                       ? Boolean(matched.isInstrument)
// //                       : Boolean(d.isInstrument) || String(d.deviceId || '').toUpperCase().startsWith('INST');
// //                     return { ...d, cleanId, isSensor };
// //                   });
// //                   const deviceCount = classifiedMapped.filter(d => !d.isSensor).length;
// //                   const sensorCount = classifiedMapped.filter(d => d.isSensor).length;

// //                   return (
// //                     <tr key={twin.id} className="hover:bg-slate-50/80 transition-colors">
// //                       <td className="py-3 px-4">
// //                         <div className="font-semibold text-slate-900">{twin.name}</div>
// //                         <div className="text-[11px] font-mono text-slate-500 mt-0.5">
// //                           {twin.glbFileName || (twin.glbUrl ? 'model.glb' : 'No GLB file')}
// //                           {twin.glbFileSize ? ` • ${formatBytes(twin.glbFileSize)}` : ''}
// //                         </div>
// //                       </td>
// //                       <td className="py-3 px-4 text-slate-700 font-medium">{orgName}</td>
// //                       <td className="py-3 px-4 text-slate-700 font-medium">{projName}</td>
// //                       <td className="py-3 px-4">
// //                         <div className="font-medium text-slate-800">{siteLabel}</div>
// //                         {twin.location && twin.location !== siteLabel && (
// //                           <div className="text-[11px] text-slate-500">{twin.location}</div>
// //                         )}
// //                       </td>
// //                       <td className="py-3 px-4">
// //                         <div className="flex flex-wrap items-center gap-1">
// //                           {deviceCount > 0 && (
// //                             <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-medium text-[10px]">
// //                               {deviceCount} Device{deviceCount === 1 ? '' : 's'}
// //                             </span>
// //                           )}
// //                           {sensorCount > 0 && (
// //                             <span className="px-2 py-0.5 rounded-full bg-violet-50 border border-violet-200 text-violet-700 font-medium text-[10px]">
// //                               {sensorCount} Sensor{sensorCount === 1 ? '' : 's'}
// //                             </span>
// //                           )}
// //                           {deviceCount === 0 && sensorCount === 0 && (
// //                             <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 font-medium text-[10px]">
// //                               0 Devices
// //                             </span>
// //                           )}
// //                           {mapped.length > 0 && (
// //                             <span className="text-[10px] text-slate-500">
// //                               ({pinnedCount} pinned)
// //                             </span>
// //                           )}
// //                         </div>
// //                         {classifiedMapped.length > 0 && (
// //                           <div className="text-[10px] font-mono text-slate-500 truncate max-w-[230px] mt-0.5">
// //                             {classifiedMapped.slice(0, 3).map(d => d.cleanId).join(', ')}
// //                             {classifiedMapped.length > 3 ? ` +${classifiedMapped.length - 3}` : ''}
// //                           </div>
// //                         )}
// //                       </td>
// //                       <td className="py-3 px-4">
// //                         {twin.glbUrl ? (
// //                           <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-medium text-[10px]">
// //                             GLB Ready
// //                           </span>
// //                         ) : (
// //                           <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 font-medium text-[10px]">
// //                             No GLB
// //                           </span>
// //                         )}
// //                       </td>
// //                       <td className="py-3 px-4 text-right">
// //                         <div className="inline-flex items-center gap-1.5">
// //                           <button
// //                             type="button"
// //                             onClick={() => navigate(`/digital-twin/${twin.id}`, { state: { twin } })}
// //                             className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-[11px] cursor-pointer transition-colors"
// //                             title="Open 3D GLB Structure & Devices"
// //                           >
// //                             <Eye className="w-3.5 h-3.5" />
// //                             View GLB
// //                           </button>
// //                           {canManage && (
// //                             <>
// //                               <button
// //                                 type="button"
// //                                 onClick={() => navigate(`/digital-twin/${twin.id}/edit`, { state: { twin } })}
// //                                 className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
// //                                 title="Edit Digital Twin"
// //                               >
// //                                 <Edit className="w-3.5 h-3.5" />
// //                               </button>
// //                               <button
// //                                 type="button"
// //                                 onClick={() => handleDelete(twin)}
// //                                 className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 text-red-600 cursor-pointer"
// //                                 title="Delete Digital Twin"
// //                               >
// //                                 <Trash2 className="w-3.5 h-3.5" />
// //                               </button>
// //                             </>
// //                           )}
// //                         </div>
// //                       </td>
// //                     </tr>
// //                   );
// //                 })
// //               )}
// //             </tbody>
// //           </table>
// //         </div>
// //       </div>
// //     </div>
// //   );
// // }




// import { useCallback, useEffect, useMemo, useState } from 'react';
// import { useLocation, useNavigate } from 'react-router-dom';
// import { Box, Plus, Eye, Edit, Trash2, CheckCircle2, AlertTriangle, FileBox, Search } from 'lucide-react';
// import { getDigitalTwins, deleteDigitalTwin, getOrganizations, getProjects, getSites, getDevices, getInstruments } from '../api/apiClient';
// import { mergeDevicesAndInstruments, normalizeLegacyInstrumentId } from '../utils/twinSensorHelper';
// import { useAuth } from '../context/AuthContext';

// function formatBytes(bytes) {
//   if (!bytes || !Number.isFinite(Number(bytes))) return '--';
//   const n = Number(bytes);
//   if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
//   if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
//   return `${n} B`;
// }

// export default function DigitalTwinPage() {
//   const navigate = useNavigate();
//   const location = useLocation();
//   const { user: currentUser } = useAuth();
//   const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
//   const isOrgAdmin = currentUser?.role === 'ORG_ADMIN';

//   const canManage = isSuperAdmin || isOrgAdmin || !currentUser?.role;

//   const [twins, setTwins] = useState([]);
//   const [orgsList, setOrgsList] = useState([]);
//   const [projectsList, setProjectsList] = useState([]);
//   const [sitesList, setSitesList] = useState([]);
//   const [devicesList, setDevicesList] = useState([]);
//   const [instrumentsList, setInstrumentsList] = useState([]);

//   const [loading, setLoading] = useState(true);
//   const [searchQuery, setSearchQuery] = useState('');
//   const [msg, setMsg] = useState(() =>
//     location.state?.flash?.text
//       ? { type: location.state.flash.type || 'success', text: location.state.flash.text }
//       : { type: '', text: '' }
//   );

//   const flashMsg = useCallback((type, text) => {
//     setMsg({ type, text });
//     setTimeout(() => setMsg({ type: '', text: '' }), 4500);
//   }, []);

//   useEffect(() => {
//     if (!location.state?.flash?.text) return undefined;
//     navigate(location.pathname, { replace: true, state: {} });
//     const timer = setTimeout(() => setMsg({ type: '', text: '' }), 4500);
//     return () => clearTimeout(timer);
//   }, [location.state, location.pathname, navigate]);

//   useEffect(() => {
//     let mounted = true;
//     Promise.all([
//       getDigitalTwins().catch(() => ({ digitalTwins: [] })),
//       getOrganizations().catch(() => ({ organizations: [] })),
//       getProjects().catch(() => ({ projects: [] })),
//       getSites().catch(() => ({ sites: [] })),
//       getDevices().catch(() => ({ devices: [] })),
//       getInstruments().catch(() => ({ instruments: [] })),
//     ])
//       .then(([twinsRes, orgsRes, projRes, sitesRes, devRes, instRes]) => {
//         if (!mounted) return;
//         setTwins(Array.isArray(twinsRes?.digitalTwins) ? twinsRes.digitalTwins : []);
//         setOrgsList(Array.isArray(orgsRes?.organizations) ? orgsRes.organizations : []);
//         setProjectsList(Array.isArray(projRes?.projects) ? projRes.projects : []);
//         setSitesList(Array.isArray(sitesRes?.sites) ? sitesRes.sites : []);
//         setDevicesList(Array.isArray(devRes?.devices) ? devRes.devices : []);
//         setInstrumentsList(Array.isArray(instRes?.instruments) ? instRes.instruments : []);
//       })
//       .finally(() => {
//         if (mounted) setLoading(false);
//       });
//     return () => { mounted = false; };
//   }, []);

//   const handleDelete = async (twin) => {
//     if (!window.confirm(`Delete Digital Twin "${twin.name}" and its stored GLB file?`)) return;
//     try {
//       await deleteDigitalTwin(twin.id);
//       setTwins(prev => prev.filter(t => t.id !== twin.id));
//       flashMsg('success', `Deleted Digital Twin "${twin.name}".`);
//     } catch (err) {
//       flashMsg('error', err?.message || 'Failed to delete Digital Twin.');
//     }
//   };

//   const filteredTwins = useMemo(() => {
//     const q = searchQuery.trim().toLowerCase();
//     if (!q) return twins;
//     return twins.filter(t =>
//       [
//         t.name,
//         t.location,
//         t.glbFileName,
//         t.Organization?.name,
//         t.Project?.name,
//         t.Site?.name,
//       ]
//         .filter(Boolean)
//         .some(v => String(v).toLowerCase().includes(q))
//     );
//   }, [twins, searchQuery]);

//   const combinedSensorsList = useMemo(
//     () => mergeDevicesAndInstruments(devicesList, instrumentsList),
//     [devicesList, instrumentsList]
//   );

//   return (
//     <div className="twin-modern-ui space-y-4 text-slate-800">
//       {/* Page Header + Top-Right Add Digital Twin Button */}
//       <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 shadow-xs">
//         <div className="flex items-center gap-3">
//           <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-black flex items-center justify-center shrink-0">
//             <Box className="w-5 h-5" />
//           </div>
//           <div>
//             <h1 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">
//               Digital Twin
//             </h1>
//             <p className="text-xs text-slate-500">
//               Manage 3D GLB terrain &amp; structural models mapped to sites and sensors
//             </p>
//           </div>
//         </div>

//         <div className="flex items-center gap-2.5">
//           <div className="relative hidden sm:block">
//             <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
//             <input
//               type="text"
//               value={searchQuery}
//               onChange={e => setSearchQuery(e.target.value)}
//               placeholder="Search digital twins..."
//               className="h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs focus:outline-none focus:border-blue-500 w-52"
//             />
//           </div>

//           {canManage && (
//             <button
//               type="button"
//               onClick={() => navigate('/digital-twin/new')}
//               className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shadow-xs transition-colors cursor-pointer"
//             >
//               <Plus className="w-4 h-4" />
//               Add Digital Twin
//             </button>
//           )}
//         </div>
//       </div>

//       {/* Feedback Banner */}
//       {msg.text && (
//         <div
//           className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-medium shadow-xs ${msg.type === 'error'
//             ? 'bg-red-50 border-red-200 text-red-800'
//             : 'bg-emerald-50 border-emerald-200 text-emerald-800'
//             }`}
//         >
//           {msg.type === 'error' ? (
//             <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
//           ) : (
//             <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
//           )}
//           <span>{msg.text}</span>
//         </div>
//       )}

//       {/* Digital Twins List Table */}
//       <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
//         <div className="overflow-x-auto">
//           <table className="w-full text-left border-collapse text-xs">
//             <thead>
//               <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
//                 <th className="py-3 px-4 w-12">#</th>
//                 <th className="py-3 px-4">Digital Twin / GLB File</th>
//                 <th className="py-3 px-4">Organization</th>
//                 <th className="py-3 px-4">Project</th>
//                 <th className="py-3 px-4">Project Site / Location</th>
//                 <th className="py-3 px-4">Devices &amp; Sensors</th>
//                 <th className="py-3 px-4">Model Status</th>
//                 <th className="py-3 px-4 text-right">Actions</th>
//               </tr>
//             </thead>
//             <tbody className="divide-y divide-slate-100">
//               {loading ? (
//                 <tr>
//                   <td colSpan={8} className="py-10 text-center text-slate-400">
//                     Loading Digital Twins...
//                   </td>
//                 </tr>
//               ) : filteredTwins.length === 0 ? (
//                 <tr>
//                   <td colSpan={8} className="py-12 text-center">
//                     <div className="flex flex-col items-center gap-2 text-slate-400">
//                       <FileBox className="w-8 h-8 text-slate-300" />
//                       <div className="text-sm font-semibold text-slate-600">No Digital Twins Found</div>
//                       <p className="text-xs max-w-sm">
//                         Click &ldquo;Add Digital Twin&rdquo; at the top right to upload a 3D `.glb` file and attach sensors.
//                       </p>
//                     </div>
//                   </td>
//                 </tr>
//               ) : (
//                 filteredTwins.map((twin, index) => {
//                   const orgName =
//                     twin.Organization?.name ||
//                     orgsList.find(o => Number(o.id) === Number(twin.organizationId))?.name ||
//                     `Org #${twin.organizationId || '-'}`;
//                   const projName =
//                     twin.Project?.name ||
//                     projectsList.find(p => Number(p.id) === Number(twin.projectId))?.name ||
//                     `Project #${twin.projectId || '-'}`;
//                   const siteObj = twin.Site || sitesList.find(s => String(s.id) === String(twin.siteId));
//                   const siteLabel = siteObj?.name || twin.siteId || '--';
//                   const mapped = Array.isArray(twin.devices) ? twin.devices : [];
//                   const pinnedCount = mapped.filter(d => d.x !== null && d.y !== null && d.z !== null).length;
//                   const classifiedMapped = mapped.map(d => {
//                     const cleanId = normalizeLegacyInstrumentId(d.deviceId);
//                     const matched = combinedSensorsList.find(
//                       item =>
//                         String(item.id).toUpperCase() === cleanId.toUpperCase() ||
//                         String(item.deviceId).toUpperCase() === cleanId.toUpperCase()
//                     );
//                     const isSensor = matched
//                       ? Boolean(matched.isInstrument)
//                       : Boolean(d.isInstrument) || String(d.deviceId || '').toUpperCase().startsWith('INST');
//                     return { ...d, cleanId, isSensor };
//                   });
//                   const deviceCount = classifiedMapped.filter(d => !d.isSensor).length;
//                   const sensorCount = classifiedMapped.filter(d => d.isSensor).length;

//                   return (
//                     <tr key={twin.id} className="hover:bg-slate-50/80 transition-colors">
//                       <td className="py-3 px-4 text-slate-500 font-medium">{index + 1}</td>
//                       <td className="py-3 px-4">
//                         <div className="font-semibold text-slate-900">{twin.name}</div>
//                         <div className="text-[11px] font-mono text-slate-500 mt-0.5">
//                           {twin.glbFileName || (twin.glbUrl ? 'model.glb' : 'No GLB file')}
//                           {twin.glbFileSize ? ` • ${formatBytes(twin.glbFileSize)}` : ''}
//                         </div>
//                       </td>
//                       <td className="py-3 px-4 text-slate-700 font-medium">{orgName}</td>
//                       <td className="py-3 px-4 text-slate-700 font-medium">{projName}</td>
//                       <td className="py-3 px-4">
//                         <div className="font-medium text-slate-800">{siteLabel}</div>
//                         {twin.location && twin.location !== siteLabel && (
//                           <div className="text-[11px] text-slate-500">{twin.location}</div>
//                         )}
//                       </td>
//                       <td className="py-3 px-4">
//                         <div className="flex flex-wrap items-center gap-1">
//                           {deviceCount > 0 && (
//                             <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-medium text-[10px]">
//                               {deviceCount} Device{deviceCount === 1 ? '' : 's'}
//                             </span>
//                           )}
//                           {sensorCount > 0 && (
//                             <span className="px-2 py-0.5 rounded-full bg-violet-50 border border-violet-200 text-violet-700 font-medium text-[10px]">
//                               {sensorCount} Sensor{sensorCount === 1 ? '' : 's'}
//                             </span>
//                           )}
//                           {deviceCount === 0 && sensorCount === 0 && (
//                             <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 font-medium text-[10px]">
//                               0 Devices
//                             </span>
//                           )}
//                           {mapped.length > 0 && (
//                             <span className="text-[10px] text-slate-500">
//                               ({pinnedCount} pinned)
//                             </span>
//                           )}
//                         </div>
//                         {classifiedMapped.length > 0 && (
//                           <div className="text-[10px] font-mono text-slate-500 truncate max-w-[230px] mt-0.5">
//                             {classifiedMapped.slice(0, 3).map(d => d.cleanId).join(', ')}
//                             {classifiedMapped.length > 3 ? ` +${classifiedMapped.length - 3}` : ''}
//                           </div>
//                         )}
//                       </td>
//                       <td className="py-3 px-4">
//                         {twin.glbUrl ? (
//                           <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-medium text-[10px]">
//                             GLB Ready
//                           </span>
//                         ) : (
//                           <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 font-medium text-[10px]">
//                             No GLB
//                           </span>
//                         )}
//                       </td>
//                       <td className="py-3 px-4 text-right">
//                         <div className="inline-flex items-center gap-1.5">
//                           <button
//                             type="button"
//                             onClick={() => navigate(`/digital-twin/${twin.id}`, { state: { twin } })}
//                             className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-transparent border border-violet-500 text-violet-600 hover:bg-violet-50 font-medium text-[11px] cursor-pointer transition-colors"
//                             title="Open 3D GLB Structure & Devices"
//                           >
//                             <Eye className="w-3.5 h-3.5" />
//                             View GLB
//                           </button>
//                           {canManage && (
//                             <>
//                               <button
//                                 type="button"
//                                 onClick={() => navigate(`/digital-twin/${twin.id}/edit`, { state: { twin } })}
//                                 className="p-1.5 rounded-lg bg-transparent border-0 text-slate-600 hover:text-slate-900 cursor-pointer transition-colors"
//                                 title="Edit Digital Twin"
//                               >
//                                 <Edit className="w-3.5 h-3.5" />
//                               </button>
//                               <button
//                                 type="button"
//                                 onClick={() => handleDelete(twin)}
//                                 className="p-1.5 rounded-lg bg-transparent border-0 text-red-600 hover:text-red-700 cursor-pointer transition-colors"
//                                 title="Delete Digital Twin"
//                               >
//                                 <Trash2 className="w-3.5 h-3.5" />
//                               </button>
//                             </>
//                           )}
//                         </div>
//                       </td>
//                     </tr>
//                   );
//                 })
//               )}
//             </tbody>
//           </table>
//         </div>
//       </div>
//     </div>
//   );
// }




import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Box, Plus, Edit, Trash2, CheckCircle2, AlertTriangle, FileBox, Search } from 'lucide-react';
import { getDigitalTwins, deleteDigitalTwin, getOrganizations, getProjects, getSites, getDevices, getInstruments } from '../api/apiClient';
import { mergeDevicesAndInstruments, normalizeLegacyInstrumentId } from '../utils/twinSensorHelper';
import { useAuth } from '../context/AuthContext';

export default function DigitalTwinPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const isOrgAdmin = currentUser?.role === 'ORG_ADMIN';

  const canManage = isSuperAdmin || isOrgAdmin || !currentUser?.role;

  const [twins, setTwins] = useState([]);
  const [orgsList, setOrgsList] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [sitesList, setSitesList] = useState([]);
  const [devicesList, setDevicesList] = useState([]);
  const [instrumentsList, setInstrumentsList] = useState([]);

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [msg, setMsg] = useState(() =>
    location.state?.flash?.text
      ? { type: location.state.flash.type || 'success', text: location.state.flash.text }
      : { type: '', text: '' }
  );

  const flashMsg = useCallback((type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: '', text: '' }), 4500);
  }, []);

  useEffect(() => {
    if (!location.state?.flash?.text) return undefined;
    navigate(location.pathname, { replace: true, state: {} });
    const timer = setTimeout(() => setMsg({ type: '', text: '' }), 4500);
    return () => clearTimeout(timer);
  }, [location.state, location.pathname, navigate]);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      getDigitalTwins().catch(() => ({ digitalTwins: [] })),
      getOrganizations().catch(() => ({ organizations: [] })),
      getProjects().catch(() => ({ projects: [] })),
      getSites().catch(() => ({ sites: [] })),
      getDevices().catch(() => ({ devices: [] })),
      getInstruments().catch(() => ({ instruments: [] })),
    ])
      .then(([twinsRes, orgsRes, projRes, sitesRes, devRes, instRes]) => {
        if (!mounted) return;
        setTwins(Array.isArray(twinsRes?.digitalTwins) ? twinsRes.digitalTwins : []);
        setOrgsList(Array.isArray(orgsRes?.organizations) ? orgsRes.organizations : []);
        setProjectsList(Array.isArray(projRes?.projects) ? projRes.projects : []);
        setSitesList(Array.isArray(sitesRes?.sites) ? sitesRes.sites : []);
        setDevicesList(Array.isArray(devRes?.devices) ? devRes.devices : []);
        setInstrumentsList(Array.isArray(instRes?.instruments) ? instRes.instruments : []);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, []);

  const handleDelete = async (twin) => {
    if (!window.confirm(`Delete Digital Twin "${twin.name}" and its stored GLB file?`)) return;
    try {
      await deleteDigitalTwin(twin.id);
      setTwins(prev => prev.filter(t => t.id !== twin.id));
      flashMsg('success', `Deleted Digital Twin "${twin.name}".`);
    } catch (err) {
      flashMsg('error', err?.message || 'Failed to delete Digital Twin.');
    }
  };

  const filteredTwins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return twins;
    return twins.filter(t =>
      [
        t.name,
        t.location,
        t.glbFileName,
        t.Organization?.name,
        t.Project?.name,
        t.Site?.name,
      ]
        .filter(Boolean)
        .some(v => String(v).toLowerCase().includes(q))
    );
  }, [twins, searchQuery]);

  const combinedSensorsList = useMemo(
    () => mergeDevicesAndInstruments(devicesList, instrumentsList),
    [devicesList, instrumentsList]
  );

  return (
    <div className="twin-modern-ui space-y-4 text-slate-800">
      {/* Page Header + Top-Right Add Digital Twin Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
            <Box className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              Digital Twin
            </h1>
            <p className="text-xs font-medium text-slate-500">
              Manage 3D GLB terrain &amp; structural models mapped to sites and sensors
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative hidden sm:block">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search digital twins..."
              className="h-9 pl-8 pr-3 rounded-full border border-slate-200 bg-white text-xs font-medium focus:outline-none focus:border-blue-500 w-56"
            />
          </div>

          {canManage && (
            <button
              type="button"
              onClick={() => navigate('/digital-twin/new')}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Digital Twin
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {msg.text && (
        <div
          className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-medium shadow-xs ${msg.type === 'error'
            ? 'bg-red-50 border-red-200 text-red-800'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
        >
          {msg.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Digital Twins List Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-center border-collapse text-xs">
            <thead>
              <tr className="bg-blue-50/60 border-b border-blue-100 text-[12px] font-semibold text-blue-700">
                <th className="py-3.5 px-4 w-12">#</th>
                <th className="py-3.5 px-4">Digital Twin</th>
                <th className="py-3.5 px-4">Organization</th>
                <th className="py-3.5 px-4">Project</th>
                <th className="py-3.5 px-4">Project Site / Location</th>
                <th className="py-3.5 px-4">Devices &amp; Sensors</th>
                <th className="py-3.5 px-4">Model Status</th>
                <th className="py-3.5 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center font-medium text-slate-400">
                    Loading Digital Twins...
                  </td>
                </tr>
              ) : filteredTwins.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      <FileBox className="w-8 h-8 text-slate-300" />
                      <div className="text-sm font-bold text-slate-600">No Digital Twins Found</div>
                      <p className="text-xs max-w-sm">
                        Click &ldquo;Add Digital Twin&rdquo; at the top right to upload a 3D `.glb` file and attach sensors.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredTwins.map((twin, idx) => {
                  const orgName =
                    twin.Organization?.name ||
                    orgsList.find(o => Number(o.id) === Number(twin.organizationId))?.name ||
                    `Org #${twin.organizationId || '-'}`;
                  const projName =
                    twin.Project?.name ||
                    projectsList.find(p => Number(p.id) === Number(twin.projectId))?.name ||
                    `Project #${twin.projectId || '-'}`;
                  const siteObj = twin.Site || sitesList.find(s => String(s.id) === String(twin.siteId));
                  const siteLabel = siteObj?.name || twin.siteId || '--';
                  const mapped = Array.isArray(twin.devices) ? twin.devices : [];
                  const classifiedMapped = mapped.map(d => {
                    const cleanId = normalizeLegacyInstrumentId(d.deviceId);
                    const matched = combinedSensorsList.find(
                      item =>
                        String(item.id).toUpperCase() === cleanId.toUpperCase() ||
                        String(item.deviceId).toUpperCase() === cleanId.toUpperCase()
                    );
                    const isSensor = matched
                      ? Boolean(matched.isInstrument)
                      : Boolean(d.isInstrument) || String(d.deviceId || '').toUpperCase().startsWith('INST');
                    return { ...d, cleanId, isSensor };
                  });
                  const deviceCount = classifiedMapped.filter(d => !d.isSensor).length;
                  const sensorCount = classifiedMapped.filter(d => d.isSensor).length;

                  return (
                    <tr key={twin.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-3.5 px-4 text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="text-[13px] font-bold text-slate-900">{twin.name}</div>
                      </td>
                      <td className="py-3.5 px-4 text-[12px] text-slate-700 font-semibold whitespace-nowrap">{orgName}</td>
                      <td className="py-3.5 px-4 text-[12px] text-slate-700 font-semibold whitespace-nowrap">{projName}</td>
                      <td className="py-3.5 px-4">
                        <div className="text-[12px] font-semibold text-slate-800">{siteLabel}</div>
                        {twin.location && twin.location !== siteLabel && (
                          <div className="text-[11px] font-medium text-slate-500">{twin.location}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                          {deviceCount > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-semibold text-[10.5px]">
                              {deviceCount} Device{deviceCount === 1 ? '' : 's'}
                            </span>
                          )}
                          {sensorCount > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 font-semibold text-[10.5px]">
                              {sensorCount} Sensor{sensorCount === 1 ? '' : 's'}
                            </span>
                          )}
                          {deviceCount === 0 && sensorCount === 0 && (
                            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 font-semibold text-[10.5px]">
                              0 Devices
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {twin.glbUrl ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-[10.5px]">
                            GLB Ready
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 font-semibold text-[10.5px]">
                            No GLB
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/digital-twin/${twin.id}`, { state: { twin } })}
                            className="inline-flex items-center px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 hover:border-blue-300 text-blue-700 font-semibold text-[11px] cursor-pointer transition-colors"
                            title="Open 3D GLB Structure & Devices"
                          >
                            View GLB
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => navigate(`/digital-twin/${twin.id}/edit`, { state: { twin } })}
                                className="p-1.5 rounded-lg border border-blue-200 bg-blue-50/70 hover:bg-blue-100 hover:border-blue-300 text-blue-600 hover:text-blue-700 cursor-pointer transition-colors"
                                title="Edit Digital Twin"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(twin)}
                                className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 hover:border-red-300 text-red-600 hover:text-red-700 cursor-pointer transition-colors"
                                title="Delete Digital Twin"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}