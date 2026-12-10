import { useRef, useState } from 'react';
import {
    ChevronUp, ChevronDown, X, GripVertical, MousePointer2, Ruler, Square,
    Pentagon, Search, Crosshair, Plus, Minus, Undo2, Maximize, Layers,
    Radio, Box, Waves, Globe, Image as ImageIcon, Activity,
    Upload, Eye, EyeOff, Trash2, FileCode2, ArrowUpRight, Table2, Satellite
} from 'lucide-react';
import { parseSpatialFile, SAMPLE_SLOPE_KML, SUPPORTED_GIS_EXTENSIONS } from '../utils/kmlParser';
import {
    INSAR_COLOR_BANDS,
    SAMPLE_INSAR_CSV,
    SUPPORTED_INSAR_EXTENSIONS,
    parseInsarFile,
} from '../utils/insarParser';
import Device2dIcon from './Device2dIcon';

const ICONS = { Layers, Radio, Box, Waves, Globe, Image: ImageIcon, Activity, Satellite };

const TOOLS = [
    { id: 'select', icon: MousePointer2, title: 'Select' },
    { id: 'measure', icon: Ruler, title: 'Measure distance' },
    { id: 'rect', icon: Square, title: 'Draw rectangle' },
    { id: 'polygon', icon: Pentagon, title: 'Draw polygon' },
    { id: 'arrows', icon: ArrowUpRight, title: 'Displacement Arrows & Isolines (mm)', action: true },
    { id: 'tableDrawer', icon: Table2, title: 'Merged Graph & Data Table', action: true },
    { id: 'insar', icon: Satellite, title: 'Atlas InSAR Data & Format View', action: true },
    { id: 'search', icon: Search, title: 'Search' },
    { id: 'locate', icon: Crosshair, title: 'Locate' },
    { id: 'zoomIn', icon: Plus, title: 'Zoom in', action: true },
    { id: 'zoomOut', icon: Minus, title: 'Zoom out', action: true },
    { id: 'reset', icon: Undo2, title: 'Reset view', action: true },
    { id: 'fit', icon: Maximize, title: 'Fit to data', action: true },
];

const panelCls =
    'gis-panel rounded border border-slate-300 bg-white/98 shadow-md text-slate-800';

/* ---------------- Tools panel ---------------- */
function ToolsPanel({ activeTool, onToolChange, onAction, showVectorArrows, showMergedDrawer, showInsar }) {
    const [open, setOpen] = useState(true);

    return (
        <div className={`${panelCls} w-[100px]`}>
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold cursor-pointer"
            >
                Tools
                {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {open && (
                <div className="grid grid-cols-2 gap-1.5 p-2 pt-0">
                    {TOOLS.map(({ id, icon: Icon, title, action }) => {
                        const active =
                            (!action && activeTool === id) ||
                            (id === 'arrows' && showVectorArrows) ||
                            (id === 'tableDrawer' && showMergedDrawer) ||
                            (id === 'insar' && showInsar);
                        return (
                            <button
                                key={id}
                                type="button"
                                title={title}
                                onClick={() => (action ? onAction?.(id) : onToolChange?.(id))}
                                className={`h-10 rounded-md border bg-white flex items-center justify-center transition-colors cursor-pointer hover:bg-slate-50
                  ${active
                                        ? 'border-slate-300 text-orange-500'
                                        : 'border-slate-200 text-blue-900 active:text-orange-500'}`}
                            >
                                <Icon className="w-4 h-4" strokeWidth={2.1} />
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

/* ---------------- Layers visibility panel ---------------- */
function LayersPanel({ layers, isOn, onToggle, onClose }) {
    const [openGroups, setOpenGroups] = useState({});

    const toggleGroupOpen = id => setOpenGroups(p => ({ ...p, [id]: !p[id] }));

    const renderRow = (layer) => {
        const Icon = ICONS[layer.icon] || Layers;
        const hasChildren = layer.children?.length > 0;
        const childStates = hasChildren ? layer.children.map(c => isOn(c.id)) : [];
        const checked = hasChildren ? childStates.every(Boolean) && childStates.length > 0 : isOn(layer.id);
        const partial = hasChildren && !checked && childStates.some(Boolean);

        return (
            <div key={layer.id}>
                <div className="flex items-center gap-2 px-1 py-1.5 hover:bg-slate-50 rounded">
                    <input
                        type="checkbox"
                        checked={checked}
                        ref={el => { if (el) el.indeterminate = partial; }}
                        onChange={e =>
                            hasChildren
                                ? layer.children.forEach(c => onToggle(c.id, e.target.checked))
                                : onToggle(layer.id, e.target.checked)
                        }
                        className="w-4 h-4 accent-red-500 cursor-pointer"
                    />
                    <Icon className="w-4 h-4 text-slate-500 shrink-0" />
                    <span className="text-xs font-medium flex-1 truncate">{layer.label}</span>
                    {hasChildren && (
                        <button
                            type="button"
                            onClick={() => toggleGroupOpen(layer.id)}
                            className="text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                            {openGroups[layer.id] ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                    )}
                </div>

                {hasChildren && openGroups[layer.id] && (
                    <div className="ml-6 border-l border-slate-200 pl-2 max-h-40 overflow-y-auto">
                        {layer.children.map(c => (
                            <label key={c.id} className="flex items-center gap-2 px-1 py-1 text-[11px] hover:bg-slate-50 rounded cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={isOn(c.id)}
                                    onChange={e => onToggle(c.id, e.target.checked)}
                                    className="w-3.5 h-3.5 accent-red-500 shrink-0"
                                />
                                {c.device && (
                                    <Device2dIcon
                                        device={c.device}
                                        size={16}
                                        statusColor={
                                            c.device.alarmActive || c.device.status === 'ALARM' || c.device.status === 'CRITICAL'
                                                ? '#ef4444'
                                                : c.device.status === 'OFFLINE'
                                                ? '#f59e0b'
                                                : '#10b981'
                                        }
                                    />
                                )}
                                <span className="truncate">{c.label}</span>
                            </label>
                        ))}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className={`${panelCls} w-[230px]`}>
            <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100">
                <GripVertical className="w-4 h-4 text-slate-400" />
                <span className="text-xs font-bold flex-1">Layers visibility</span>
                <button type="button" onClick={onClose} className="text-slate-500 hover:text-slate-800 cursor-pointer">
                    <X className="w-4 h-4" />
                </button>
            </div>
            <div className="p-2 max-h-[40vh] overflow-y-auto">{layers.map(renderRow)}</div>
        </div>
    );
}

/* ---------------- GIS & InSAR Upload Panel ---------------- */
function GisUploadPanel({
    initialTab = 'gis',
    uploadedLayers = [],
    onAddLayer,
    onToggleLayer,
    onRemoveLayer,
    onZoomLayer,
    uploadedInsarLayers = [],
    onAddInsarLayer,
    onToggleInsarLayer,
    onRemoveInsarLayer,
    onZoomInsarLayer,
    onClose,
}) {
    const [tab, setTab] = useState(initialTab); // 'gis' | 'insar'
    const fileInputRef = useRef(null);
    const insarInputRef = useRef(null);
    const [dragOver, setDragOver] = useState(false);
    const [uploadErr, setUploadErr] = useState('');

    const handleParseText = (text, fileName) => {
        setUploadErr('');
        try {
            const parsed = parseSpatialFile(text, fileName);
            if (!parsed.stats?.total) {
                setUploadErr(`No plottable coordinates found in "${fileName}".`);
                return;
            }
            const layer = {
                id: `gis-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                visible: true,
                ...parsed,
            };
            onAddLayer?.(layer);
        } catch (err) {
            setUploadErr(err?.message || 'Unsupported or invalid map file.');
        }
    };

    const handleParseInsarText = (text, fileName) => {
        setUploadErr('');
        try {
            const pts = parseInsarFile(text, fileName);
            if (!pts.length) {
                setUploadErr(`No InSAR lat/lng points found in "${fileName}".`);
                return;
            }
            const insarLayer = {
                id: `insar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                fileName,
                visible: true,
                points: pts,
            };
            onAddInsarLayer?.(insarLayer);
        } catch (err) {
            setUploadErr(err?.message || 'Unsupported or invalid InSAR file.');
        }
    };

    const handleFiles = (files, mode = tab) => {
        Array.from(files || []).forEach(file => {
            const reader = new FileReader();
            reader.onload = (ev) => {
                if (typeof ev.target?.result === 'string') {
                    if (mode === 'insar') handleParseInsarText(ev.target.result, file.name);
                    else handleParseText(ev.target.result, file.name);
                }
            };
            reader.readAsText(file);
        });
    };

    return (
        <div className={`${panelCls} w-[268px] overflow-hidden`}>
            <div className="flex items-center gap-2 px-2.5 py-1.5 border-b border-slate-200 bg-slate-50">
                <FileCode2 className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-800 flex-1">
                    Data Import
                </span>
                <button type="button" onClick={onClose} className="text-slate-500 hover:text-slate-900 cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                </button>
            </div>

            {/* Clean Underline Mode Tabs */}
            <div className="grid grid-cols-2 border-b border-slate-200 bg-white text-[11px] font-semibold">
                <button
                    type="button"
                    onClick={() => { setTab('gis'); setUploadErr(''); }}
                    className={`py-1.5 px-2 cursor-pointer border-b-2 transition-colors ${tab === 'gis'
                        ? 'border-slate-900 text-slate-900 bg-white'
                        : 'border-transparent text-slate-500 hover:text-slate-800 bg-slate-50/50'
                        }`}
                >
                    GIS / KML Plot
                </button>
                <button
                    type="button"
                    onClick={() => { setTab('insar'); setUploadErr(''); }}
                    className={`py-1.5 px-2 cursor-pointer border-b-2 transition-colors flex items-center justify-center gap-1.5 ${tab === 'insar'
                        ? 'border-slate-900 text-slate-900 bg-white'
                        : 'border-transparent text-slate-500 hover:text-slate-800 bg-slate-50/50'
                        }`}
                >
                    <Satellite className="w-3 h-3" />
                    InSAR Structure
                </button>
            </div>

            {tab === 'gis' ? (
                <div className="p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-slate-500 border-b border-slate-100 pb-1">
                        <span className="font-semibold uppercase tracking-wider">Formats</span>
                        <span className="font-mono text-slate-700">KML · GeoJSON · GPX · CSV · TLE</span>
                    </div>

                    <div
                        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={(e) => {
                            e.preventDefault();
                            setDragOver(false);
                            handleFiles(e.dataTransfer.files, 'gis');
                        }}
                        onClick={() => fileInputRef.current?.click()}
                        className={`border border-dashed rounded px-2.5 py-2 flex items-center gap-2.5 cursor-pointer transition-colors ${dragOver ? 'border-slate-700 bg-slate-100' : 'border-slate-300 bg-slate-50/60 hover:border-slate-500 hover:bg-slate-50'
                            }`}
                    >
                        <Upload className="w-4 h-4 text-slate-700 shrink-0" />
                        <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-slate-800 leading-tight">
                                Browse or Drop Vector File
                            </div>
                            <div className="text-[10px] text-slate-500 leading-tight">Select local spatial dataset</div>
                        </div>
                    </div>

                    <input
                        ref={fileInputRef}
                        type="file"
                        accept={SUPPORTED_GIS_EXTENSIONS}
                        multiple
                        className="hidden"
                        onChange={(e) => {
                            handleFiles(e.target.files, 'gis');
                            e.target.value = '';
                        }}
                    />

                    <button
                        type="button"
                        onClick={() => handleParseText(SAMPLE_SLOPE_KML, 'sample_slope.kml')}
                        className="w-full flex items-center justify-center gap-1.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-800 cursor-pointer"
                    >
                        <Layers className="w-3.5 h-3.5 text-slate-600" />
                        Load Sample KML Dataset
                    </button>

                    {uploadErr && (
                        <div className="text-[10px] text-red-600 bg-red-50 border border-red-200 rounded-md px-2 py-1">
                            {uploadErr}
                        </div>
                    )}

                    {uploadedLayers.length > 0 && (
                        <div className="border-t border-slate-100 pt-1.5 space-y-1 max-h-28 overflow-y-auto">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Plotted Layers ({uploadedLayers.length})
                            </div>
                            {uploadedLayers.map(layer => (
                                <div
                                    key={layer.id}
                                    className="flex items-center justify-between gap-1.5 p-1.5 rounded-md border border-slate-200 bg-slate-50/80"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1">
                                            <span className="px-1 py-0.2 rounded bg-slate-200 text-slate-700 text-[8px] font-bold uppercase shrink-0">
                                                {layer.format || 'KML'}
                                            </span>
                                            <span className="text-[11px] font-semibold text-slate-800 truncate" title={layer.documentName || layer.fileName}>
                                                {layer.documentName || layer.fileName}
                                            </span>
                                        </div>
                                        <div className="text-[9px] text-slate-500 mt-0.5">
                                            {layer.stats?.points || 0} pts &bull; {layer.stats?.lines || 0} lines &bull; {layer.stats?.polygons || 0} poly
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-0.5 shrink-0">
                                        <button type="button" onClick={() => onToggleLayer?.(layer.id)} title={layer.visible ? 'Hide layer' : 'Show layer'} className="p-1 rounded hover:bg-white cursor-pointer">
                                            {layer.visible ? <Eye className="w-3.5 h-3.5 text-blue-600" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                                        </button>
                                        <button type="button" onClick={() => onZoomLayer?.(layer)} title="Zoom to plot" className="p-1 rounded hover:bg-white text-slate-600 cursor-pointer">
                                            <Crosshair className="w-3.5 h-3.5" />
                                        </button>
                                        <button type="button" onClick={() => onRemoveLayer?.(layer.id)} title="Remove plot" className="p-1 rounded hover:bg-red-50 text-red-500 cursor-pointer">
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            ) : (
                <div className="p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-slate-500 border-b border-slate-100 pb-1">
                        <span className="font-semibold uppercase tracking-wider">Formats</span>
                        <span className="font-mono text-slate-700">CSV · GeoJSON · JSON</span>
                    </div>

                    {/* <div className="text-[9.5px] text-slate-700 bg-slate-50 border border-slate-200 rounded px-2 py-1 font-mono leading-tight">
                        lat, lng, velocity_mm_yr, los_disp, coherence, elevation, id
                    </div> */}



                    {/* <div className="text-[10px] text-slate-600 px-1 py-1">
                        Latitude · Longitude · Velocity · LOS Displacement · Coherence · Elevation · ID
                    </div> */}


                    <div className="text-[10px] font-semibold text-slate-600 px-2 py-1">
                        Lat, Lng / Velocity (mm/yr) / LOS Disp. / Coherence / Elevation / ID
                    </div>


                    <div
                        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={(e) => {
                            e.preventDefault();
                            setDragOver(false);
                            handleFiles(e.dataTransfer.files, 'insar');
                        }}
                        onClick={() => insarInputRef.current?.click()}
                        className={`border border-dashed rounded px-2.5 py-2 flex items-center gap-2.5 cursor-pointer transition-colors ${dragOver ? 'border-slate-700 bg-slate-100' : 'border-slate-300 bg-slate-50/60 hover:border-slate-500 hover:bg-slate-50'
                            }`}
                    >
                        <Satellite className="w-4 h-4 text-slate-700 shrink-0" />
                        <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-slate-800 leading-tight">
                                Browse or Drop InSAR File
                            </div>
                            <div className="text-[10px] text-slate-500 leading-tight">PS-InSAR scatterers or polygons</div>
                        </div>
                    </div>

                    <input
                        ref={insarInputRef}
                        type="file"
                        accept={SUPPORTED_INSAR_EXTENSIONS}
                        multiple
                        className="hidden"
                        onChange={(e) => {
                            handleFiles(e.target.files, 'insar');
                            e.target.value = '';
                        }}
                    />

                    <button
                        type="button"
                        onClick={() => handleParseInsarText(SAMPLE_INSAR_CSV, 'sample_atlas_insar.csv')}
                        className="w-full flex items-center justify-center gap-1.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-800 cursor-pointer"
                    >
                        <Satellite className="w-3.5 h-3.5 text-slate-600" />
                        Load Sample InSAR Dataset
                    </button>

                    {uploadErr && (
                        <div className="text-[10px] text-red-600 bg-red-50 border border-red-200 rounded-md px-2 py-1">
                            {uploadErr}
                        </div>
                    )}

                    {uploadedInsarLayers.length > 0 && (
                        <div className="border-t border-slate-100 pt-1.5 space-y-1 max-h-28 overflow-y-auto">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Uploaded InSAR Files ({uploadedInsarLayers.length})
                            </div>
                            {uploadedInsarLayers.map(layer => (
                                <div
                                    key={layer.id}
                                    className="flex items-center justify-between gap-1.5 p-1.5 rounded-md border border-slate-200 bg-slate-50/80"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1">
                                            <span className="px-1 py-0.2 rounded bg-orange-100 text-orange-700 text-[8px] font-bold uppercase shrink-0">
                                                InSAR
                                            </span>
                                            <span className="text-[11px] font-semibold text-slate-800 truncate" title={layer.fileName}>
                                                {layer.fileName}
                                            </span>
                                        </div>
                                        <div className="text-[9px] text-slate-500 mt-0.5">
                                            {layer.points?.length || 0} scatterers
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-0.5 shrink-0">
                                        <button type="button" onClick={() => onToggleInsarLayer?.(layer.id)} title={layer.visible ? 'Hide dataset' : 'Show dataset'} className="p-1 rounded hover:bg-white cursor-pointer">
                                            {layer.visible ? <Eye className="w-3.5 h-3.5 text-orange-500" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                                        </button>
                                        <button type="button" onClick={() => onZoomInsarLayer?.(layer)} title="Zoom to InSAR points" className="p-1 rounded hover:bg-white text-slate-600 cursor-pointer">
                                            <Crosshair className="w-3.5 h-3.5" />
                                        </button>
                                        <button type="button" onClick={() => onRemoveInsarLayer?.(layer.id)} title="Remove InSAR file" className="p-1 rounded hover:bg-red-50 text-red-500 cursor-pointer">
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

/* ---------------- Combined sidebar ---------------- */
export default function MapSidebar({
    layers, isOn, onToggle,
    activeTool, onToolChange, onAction,
    showVectorArrows = false,
    showMergedDrawer = false,
    showInsar = false,
    showInsarExample = false,
    onToggleInsarExample,
    insarMetric = 'velocity',
    onInsarMetricChange,
    insarFeedBand = null,
    onInsarFeedBandChange,
    insarFeedBrush = 'cluster',
    onInsarFeedBrushChange,
    fedInsarCount = 0,
    onUndoFedInsar,
    onClearFedInsar,
    uploadedInsarLayers = [],
    onAddUploadedInsarLayer,
    onToggleUploadedInsarLayer,
    onRemoveUploadedInsarLayer,
    onZoomUploadedInsarLayer,
    uploadedLayers = [],
    onAddUploadedLayer,
    onToggleUploadedLayer,
    onRemoveUploadedLayer,
    onZoomUploadedLayer,
}) {
    const [layersOpen, setLayersOpen] = useState(false);
    const [uploadOpen, setUploadOpen] = useState(false);
    const [uploadTab, setUploadTab] = useState('gis');
    const [feedDrawerOpen, setFeedDrawerOpen] = useState(false);

    return (
        <div className="absolute top-[56px] left-3 z-20 flex flex-col gap-2.5 items-start pointer-events-none">
            <div className="flex items-start gap-2.5 pointer-events-auto">
                <ToolsPanel
                    activeTool={activeTool}
                    onToolChange={onToolChange}
                    onAction={onAction}
                    showVectorArrows={showVectorArrows}
                    showMergedDrawer={showMergedDrawer}
                    showInsar={showInsar}
                />
                {(showVectorArrows || showInsar) && (
                    <div className={`${panelCls} w-[174px] p-2.5 space-y-2`}>
                        <div className="flex items-start justify-between gap-1 border-b border-slate-200 pb-1.5">
                            <div>
                                <div className="text-[10px] font-semibold text-slate-900 uppercase tracking-wider leading-tight">
                                    {showInsar ? 'InSAR / Isolines' : 'Isolines (mm)'}
                                </div>
                                {showInsar && (
                                    <div className="text-[9px] font-mono font-medium text-slate-500 uppercase mt-0.5">
                                        {insarMetric === 'velocity' ? 'Deformation Velocity' : 'Displacement (mm)'}
                                    </div>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => onAction?.(showInsar ? 'insar' : 'arrows')}
                                className="text-slate-400 hover:text-slate-800 cursor-pointer shrink-0"
                                title="Hide panel"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>

                        {showInsar && (
                            <div className="grid grid-cols-2 border border-slate-300 rounded overflow-hidden text-[10px] font-semibold">
                                <button
                                    type="button"
                                    onClick={() => onInsarMetricChange?.('velocity')}
                                    className={`py-1 px-1 cursor-pointer transition-colors ${insarMetric === 'velocity' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                                        }`}
                                >
                                    Velocity
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onInsarMetricChange?.('displacement')}
                                    className={`py-1 px-1 border-l border-slate-300 cursor-pointer transition-colors ${insarMetric === 'displacement' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                                        }`}
                                >
                                    Disp (mm)
                                </button>
                            </div>
                        )}

                        <div className="space-y-1 font-mono tabular-nums">
                            {INSAR_COLOR_BANDS.map(item => {
                                const unitSuffix = showInsar ? (insarMetric === 'velocity' ? ' mm/yr' : ' mm') : '';
                                const displayLabel = item.label === 'Stability' ? 'Stability' : `${item.label}${unitSuffix}`;
                                return (
                                    <div key={item.id} className="flex items-center gap-2 text-[10px] text-slate-700 font-medium">
                                        <span className="w-2.5 h-2.5 rounded-xs border border-black/15 shrink-0" style={{ backgroundColor: item.color }} />
                                        <span className="truncate">{displayLabel}</span>
                                    </div>
                                );
                            })}
                        </div>

                        {showInsar && (
                            <div className="pt-2 mt-1 border-t border-slate-200 space-y-1.5">
                                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-medium">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setFeedDrawerOpen(v => {
                                                const next = !v;
                                                if (!next) onInsarFeedBandChange?.(null);
                                                return next;
                                            });
                                        }}
                                        className={`py-1 px-1.5 rounded border cursor-pointer transition-colors ${feedDrawerOpen || insarFeedBand
                                            ? 'bg-slate-900 border-slate-900 text-white'
                                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                                            }`}
                                    >
                                        Feed Points
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setUploadTab('insar');
                                            setUploadOpen(true);
                                            setLayersOpen(false);
                                        }}
                                        className="py-1 px-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer flex items-center justify-center gap-1"
                                    >
                                        <Upload className="w-3 h-3" />
                                        Upload
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => onToggleInsarExample?.()}
                                    className={`w-full py-1 px-1.5 rounded border text-[10px] font-medium cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${showInsarExample
                                        ? 'bg-slate-800 border-slate-800 text-white'
                                        : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                                        }`}
                                >
                                    {showInsarExample ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                    {showInsarExample ? 'Hide Example Points' : 'Show Example Points'}
                                </button>

                                {(feedDrawerOpen || insarFeedBand) && (
                                    <div className="p-1.5 rounded-md bg-slate-50 border border-slate-200 space-y-1.5">
                                        <div className="flex items-center gap-1 justify-between">
                                            {INSAR_COLOR_BANDS.map(band => {
                                                const activeBand = insarFeedBand === band.id;
                                                return (
                                                    <button
                                                        key={`swatch-${band.id}`}
                                                        type="button"
                                                        onClick={() => onInsarFeedBandChange?.(activeBand ? null : band.id)}
                                                        title={`Click map to place ${band.label} points`}
                                                        className={`w-4 h-4 rounded-full border cursor-pointer transition-transform ${activeBand ? 'scale-125 ring-2 ring-slate-900 border-white' : 'border-black/20 hover:scale-110'
                                                            }`}
                                                        style={{ backgroundColor: band.color }}
                                                    />
                                                );
                                            })}
                                        </div>
                                        {insarFeedBand && (
                                            <div className="grid grid-cols-2 gap-1 text-[9px] font-bold">
                                                <button
                                                    type="button"
                                                    onClick={() => onInsarFeedBrushChange?.('cluster')}
                                                    className={`py-0.5 rounded border cursor-pointer ${insarFeedBrush === 'cluster' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
                                                        }`}
                                                >
                                                    Zone
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => onInsarFeedBrushChange?.('single')}
                                                    className={`py-0.5 rounded border cursor-pointer ${insarFeedBrush === 'single' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
                                                        }`}
                                                >
                                                    Point
                                                </button>
                                            </div>
                                        )}
                                        {fedInsarCount > 0 && (
                                            <div className="flex items-center justify-between text-[9px]">
                                                <span className="text-slate-600 font-semibold">{fedInsarCount} fed</span>
                                                <div className="flex items-center gap-1.5">
                                                    <button type="button" onClick={onUndoFedInsar} className="text-blue-600 hover:underline cursor-pointer">Undo</button>
                                                    <button type="button" onClick={onClearFedInsar} className="text-red-600 hover:underline cursor-pointer">Clear</button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
            <div className="pointer-events-auto">
                {layersOpen ? (
                    <LayersPanel layers={layers} isOn={isOn} onToggle={onToggle} onClose={() => setLayersOpen(false)} />
                ) : (
                    <button
                        type="button"
                        onClick={() => { setLayersOpen(true); setUploadOpen(false); }}
                        className={`${panelCls} p-2.5 cursor-pointer hover:bg-slate-100`}
                        title="Show layers"
                    >
                        <Layers className="w-5 h-5 text-slate-700" />
                    </button>
                )}
            </div>
            <div className="pointer-events-auto">
                {uploadOpen ? (
                    <GisUploadPanel
                        key={uploadTab}
                        initialTab={uploadTab}
                        uploadedLayers={uploadedLayers}
                        onAddLayer={onAddUploadedLayer}
                        onToggleLayer={onToggleUploadedLayer}
                        onRemoveLayer={onRemoveUploadedLayer}
                        onZoomLayer={onZoomUploadedLayer}
                        uploadedInsarLayers={uploadedInsarLayers}
                        onAddInsarLayer={onAddUploadedInsarLayer}
                        onToggleInsarLayer={onToggleUploadedInsarLayer}
                        onRemoveInsarLayer={onRemoveUploadedInsarLayer}
                        onZoomInsarLayer={onZoomUploadedInsarLayer}
                        onClose={() => setUploadOpen(false)}
                    />
                ) : (
                    <button
                        type="button"
                        onClick={() => { setUploadTab('gis'); setUploadOpen(true); setLayersOpen(false); }}
                        className={`${panelCls} p-2.5 cursor-pointer hover:bg-slate-100 relative`}
                        title="Upload Map Files (KML / GeoJSON / GPX / CSV / TLE) & InSAR"
                    >
                        <Upload className="w-5 h-5 text-blue-600" />
                        {(uploadedLayers.length + uploadedInsarLayers.length) > 0 && (
                            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center">
                                {uploadedLayers.length + uploadedInsarLayers.length}
                            </span>
                        )}
                    </button>
                )}
            </div>
        </div>
    );
}
