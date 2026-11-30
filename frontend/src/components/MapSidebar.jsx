import React, { useState } from 'react';
import {
    ChevronUp, ChevronDown, X, GripVertical, MousePointer2, Ruler, Square,
    Pentagon, Search, Crosshair, Plus, Minus, Undo2, Maximize, Layers,
    Radio, Box, Waves, Globe, Image as ImageIcon, Activity,
} from 'lucide-react';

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

/* ---------------- Combined sidebar ---------------- */
export default function MapSidebar({
    layers, isOn, onToggle,
    activeTool, onToolChange, onAction,
}) {
    const [layersOpen, setLayersOpen] = useState(false);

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
                        onClick={() => setLayersOpen(true)}
                        className={`${panelCls} p-2.5 cursor-pointer hover:bg-slate-100`}
                        title="Show layers"
                    >
                        <Layers className="w-5 h-5 text-slate-700" />
                    </button>
                )}
            </div>
        </div>
    );
}