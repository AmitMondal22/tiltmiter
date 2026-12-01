import React, { useRef, useState } from 'react';
import {
    ChevronUp, ChevronDown, X, GripVertical, MousePointer2, Ruler, Square,
    Pentagon, Search, Crosshair, Plus, Minus, Undo2, Maximize, Layers,
    Radio, Box, Waves, Globe, Image as ImageIcon, Activity,
    Upload, Eye, EyeOff, Trash2, FileCode2, Sparkles
} from 'lucide-react';
import { parseSpatialFile, SAMPLE_SLOPE_KML, SUPPORTED_GIS_EXTENSIONS } from '../utils/kmlParser';

const ICONS = { Layers, Radio, Box, Waves, Globe, Image: ImageIcon, Activity };

const TOOLS = [
    { id: 'select', icon: MousePointer2, title: 'Select' },
    { id: 'measure', icon: Ruler, title: 'Measure distance' },
    { id: 'rect', icon: Square, title: 'Draw rectangle' },
    { id: 'polygon', icon: Pentagon, title: 'Draw polygon' },
    { id: 'search', icon: Search, title: 'Search' },
    { id: 'locate', icon: Crosshair, title: 'Locate' },
    { id: 'zoomIn', icon: Plus, title: 'Zoom in', action: true },
    { id: 'zoomOut', icon: Minus, title: 'Zoom out', action: true },
    { id: 'reset', icon: Undo2, title: 'Reset view', action: true },
    { id: 'fit', icon: Maximize, title: 'Fit to data', action: true },
];

const panelCls =
    'rounded-lg border border-slate-200 bg-white/95 backdrop-blur-sm shadow-lg text-slate-800';

/* ---------------- Tools panel ---------------- */
function ToolsPanel({ activeTool, onToolChange, onAction }) {
    const [open, setOpen] = useState(true);

    return (
        <div className={`${panelCls} w-[132px]`}>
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
                        const active = !action && activeTool === id;
                        return (
                            <button
                                key={id}
                                type="button"
                                title={title}
                                onClick={() => (action ? onAction?.(id) : onToolChange?.(id))}
                                className={`h-10 rounded-md border flex items-center justify-center transition-colors cursor-pointer
                  ${active
                                        ? 'bg-blue-600 border-blue-600 text-white'
                                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'}`}
                            >
                                <Icon className="w-4 h-4" />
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
                                    className="w-3.5 h-3.5 accent-red-500"
                                />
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

/* ---------------- GIS Upload & Plot Panel (KML, GeoJSON, GPX, CSV) ---------------- */
function GisUploadPanel({
    uploadedLayers = [],
    onAddLayer,
    onToggleLayer,
    onRemoveLayer,
    onZoomLayer,
    onClose,
}) {
    const fileInputRef = useRef(null);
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

    const handleFiles = (files) => {
        Array.from(files || []).forEach(file => {
            const reader = new FileReader();
            reader.onload = (ev) => {
                if (typeof ev.target?.result === 'string') {
                    handleParseText(ev.target.result, file.name);
                }
            };
            reader.readAsText(file);
        });
    };

    return (
        <div className={`${panelCls} w-[256px]`}>
            <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100">
                <FileCode2 className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="text-xs font-bold flex-1">Plot Map Files</span>
                <button type="button" onClick={onClose} className="text-slate-500 hover:text-slate-800 cursor-pointer">
                    <X className="w-4 h-4" />
                </button>
            </div>

            <div className="p-2.5 space-y-2">
                {/* Format Pills */}
                <div className="flex flex-wrap gap-1 text-[9px] font-bold">
                    {['.KML', '.GeoJSON', '.GPX', '.CSV', '.TLE'].map(fmt => (
                        <span key={fmt} className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                            {fmt}
                        </span>
                    ))}
                </div>

                {/* Dropzone */}
                <div
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                        e.preventDefault();
                        setDragOver(false);
                        handleFiles(e.dataTransfer.files);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-lg p-2.5 text-center cursor-pointer transition-colors ${
                        dragOver ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:border-blue-400 hover:bg-slate-50'
                    }`}
                >
                    <Upload className="w-4 h-4 text-blue-600 mx-auto mb-1" />
                    <div className="text-[11px] font-semibold text-slate-700">
                        Upload KML, GeoJSON, GPX, CSV or TLE
                    </div>
                    <div className="text-[9px] text-slate-400">Drop file or click to browse</div>
                </div>

                <input
                    ref={fileInputRef}
                    type="file"
                    accept={SUPPORTED_GIS_EXTENSIONS}
                    multiple
                    className="hidden"
                    onChange={(e) => {
                        handleFiles(e.target.files);
                        e.target.value = '';
                    }}
                />

                <button
                    type="button"
                    onClick={() => handleParseText(SAMPLE_SLOPE_KML, 'sample_slope.kml')}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    Load Sample KML Plot
                </button>

                {uploadErr && (
                    <div className="text-[10px] text-red-600 bg-red-50 border border-red-200 rounded-md px-2 py-1">
                        {uploadErr}
                    </div>
                )}

                {/* Plotted Layers List */}
                {uploadedLayers.length > 0 && (
                    <div className="border-t border-slate-100 pt-2 space-y-1.5 max-h-40 overflow-y-auto">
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
                                    <button
                                        type="button"
                                        onClick={() => onToggleLayer?.(layer.id)}
                                        title={layer.visible ? 'Hide layer' : 'Show layer'}
                                        className="p-1 rounded hover:bg-white cursor-pointer"
                                    >
                                        {layer.visible ? <Eye className="w-3.5 h-3.5 text-blue-600" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onZoomLayer?.(layer)}
                                        title="Zoom to plot"
                                        className="p-1 rounded hover:bg-white text-slate-600 cursor-pointer"
                                    >
                                        <Crosshair className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onRemoveLayer?.(layer.id)}
                                        title="Remove plot"
                                        className="p-1 rounded hover:bg-red-50 text-red-500 cursor-pointer"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

/* ---------------- Combined sidebar ---------------- */
export default function MapSidebar({
    layers, isOn, onToggle,
    activeTool, onToolChange, onAction,
    uploadedLayers = [],
    onAddUploadedLayer,
    onToggleUploadedLayer,
    onRemoveUploadedLayer,
    onZoomUploadedLayer,
}) {
    const [layersOpen, setLayersOpen] = useState(false);
    const [uploadOpen, setUploadOpen] = useState(false);

    return (
        <div className="absolute top-[56px] left-3 z-20 flex flex-col gap-2.5 items-start pointer-events-none">
            <div className="pointer-events-auto">
                <ToolsPanel activeTool={activeTool} onToolChange={onToolChange} onAction={onAction} />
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
                        uploadedLayers={uploadedLayers}
                        onAddLayer={onAddUploadedLayer}
                        onToggleLayer={onToggleUploadedLayer}
                        onRemoveLayer={onRemoveUploadedLayer}
                        onZoomLayer={onZoomUploadedLayer}
                        onClose={() => setUploadOpen(false)}
                    />
                ) : (
                    <button
                        type="button"
                        onClick={() => { setUploadOpen(true); setLayersOpen(false); }}
                        className={`${panelCls} p-2.5 cursor-pointer hover:bg-slate-100 relative`}
                        title="Upload & Plot KML / GeoJSON / GPX / CSV / TLE"
                    >
                        <Upload className="w-5 h-5 text-blue-600" />
                        {uploadedLayers.length > 0 && (
                            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center">
                                {uploadedLayers.length}
                            </span>
                        )}
                    </button>
                )}
            </div>
        </div>
    );
}
