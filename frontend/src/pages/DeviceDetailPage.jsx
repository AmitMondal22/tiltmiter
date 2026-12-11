import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import L from 'leaflet';
import {
  ArrowLeft, Battery, Signal, Sliders, Calendar,
  Download, RefreshCw, Layers, ShieldCheck, Activity,
  CheckCircle2, AlertTriangle, Radio, Clock, MapPin,
  Compass, Zap, Thermometer, Search, Bed, Crosshair, Database, Settings, Move, X,
  ShieldAlert, Camera, Image as ImageIcon, Upload, Trash2, ExternalLink, Edit, Maximize2, Minimize2, Target,
  Server, Network, ArrowUpRight
} from 'lucide-react';
import { getDevice, getDeviceTelemetry, configureDeviceTelemetry, setDeviceReference, resetDeviceReference, uploadDeviceImage, deleteDeviceImage, formatAssetUrl, getDataloggerChannels, getInstruments, getDevices } from '../api/apiClient';
import { parseTelemetry, hasTelemetryData, formatSigned, formatPresent, formatBatteryPercentage, formatCSQPercentage } from '../utils/telemetryHelper';
import { formatISTDatetimeLocal, istDatetimeToUTC, formatFullDateTime, formatTimeString, formatHHMM } from '../utils/dateHelper';
import { formatLatLngPair, getStoredCoordFormat, setStoredCoordFormat } from '../utils/coordinateHelper';
import UnifiedTelemetryChart from '../components/UnifiedTelemetryChart';
// 1. Interactive OpenStreetMap Component for Device Location (Small size with Full Screen Modal)
function DeviceLocationMap({ device, deviceId, d }) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const fullMapRef = useRef(null);
  const fullMapInstanceRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [coordFormat, setCoordFormat] = useState(getStoredCoordFormat);

  const lat = parseFloat(device?.latitude ?? d?.latitude ?? 22.5726);
  const lng = parseFloat(device?.longitude ?? d?.longitude ?? 88.3639);
  const hasCustomCoords = Boolean(device?.latitude && device?.longitude);

  // Small inline map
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

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);

    return () => {
      clearTimeout(timer);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [lat, lng, device?.name, deviceId]);

  // Fullscreen modal map
  useEffect(() => {
    if (!isFullscreen || !fullMapRef.current) return;

    if (fullMapInstanceRef.current) {
      fullMapInstanceRef.current.remove();
      fullMapInstanceRef.current = null;
    }

    const fullMap = L.map(fullMapRef.current, {
      center: [lat, lng],
      zoom: 16,
      zoomControl: true,
      attributionControl: true,
    });
    fullMapInstanceRef.current = fullMap;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors',
    }).addTo(fullMap);

    const fullCustomIcon = L.divIcon({
      className: 'custom-map-marker-lg',
      html: `
        <div style="background-color: #2563eb; width: 30px; height: 30px; border-radius: 50%; border: 3px solid white; box-shadow: 0 6px 12px -2px rgba(0,0,0,0.35); display: flex; align-items: center; justify-content: center;">
          <div style="background-color: white; width: 10px; height: 10px; border-radius: 50%;"></div>
        </div>
      `,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });

    const fullMarker = L.marker([lat, lng], { icon: fullCustomIcon }).addTo(fullMap);
    fullMarker.bindPopup(`
      <div style="padding: 4px; font-family: inherit;">
        <div style="font-weight: 700; font-size: 14px; color: #0f172a; margin-bottom: 4px;">${device?.name || deviceId || 'Tiltmeter Node'}</div>
        <div style="font-size: 12px; color: #475569; margin-bottom: 2px;"><b>Device ID:</b> ${deviceId || '-'}</div>
        <div style="font-size: 12px; color: #475569; margin-bottom: 2px;"><b>Latitude:</b> ${lat.toFixed(6)}°</div>
        <div style="font-size: 12px; color: #475569;"><b>Longitude:</b> ${lng.toFixed(6)}°</div>
      </div>
    `).openPopup();

    const timer = setTimeout(() => {
      fullMap.invalidateSize();
    }, 200);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
      if (fullMapInstanceRef.current) {
        fullMapInstanceRef.current.remove();
        fullMapInstanceRef.current = null;
      }
    };
  }, [isFullscreen, lat, lng, device?.name, deviceId]);

  return (
    <>
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs flex flex-col justify-between h-full">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <MapPin className="w-4 h-4 text-blue-600 flex-shrink-0" />
            <h4 className="text-xs font-bold text-slate-900 truncate">
              Device Location
            </h4>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0 flex-wrap">
            <div className="flex items-center bg-slate-100 border border-slate-200 rounded-md p-0.5 text-[9.5px] font-bold">
              <button
                type="button"
                onClick={() => {
                  setCoordFormat('DD');
                  setStoredCoordFormat('DD');
                }}
                className={`px-1.5 py-0.5 rounded cursor-pointer ${
                  coordFormat === 'DD' ? 'bg-blue-600 text-white' : 'text-slate-600'
                }`}
              >
                DD
              </button>
              <button
                type="button"
                onClick={() => {
                  setCoordFormat('DMS');
                  setStoredCoordFormat('DMS');
                }}
                className={`px-1.5 py-0.5 rounded cursor-pointer ${
                  coordFormat === 'DMS' ? 'bg-blue-600 text-white' : 'text-slate-600'
                }`}
              >
                DMS
              </button>
            </div>
            <span className="text-[10px] font-semibold text-slate-600 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
              {formatLatLngPair(lat, lng, coordFormat, 4)}
            </span>
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              title="Full Screen View"
              className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 rounded transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative w-full h-[175px] rounded-lg overflow-hidden border border-slate-200 z-0 group">
          <div ref={mapRef} className="w-full h-full" />
          
          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            className="absolute bottom-2 right-2 z-[400] bg-white/90 hover:bg-white text-slate-700 hover:text-blue-600 px-2 py-1 rounded-md text-[11px] font-medium shadow-md border border-slate-200 backdrop-blur-xs flex items-center gap-1 transition-all cursor-pointer"
            title="Expand to Full Screen"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Full Screen</span>
          </button>

          {!hasCustomCoords && (
            <div className="absolute top-1.5 left-1.5 z-[400] bg-white/95 backdrop-blur-xs px-2 py-0.5 rounded border border-amber-200 text-[9px] font-semibold text-amber-800 shadow-xs">
              Default Location
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Map Modal */}
      {isFullscreen && (
        <div className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-xs flex flex-col p-3 md:p-6 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl flex flex-col w-full h-full overflow-hidden border border-slate-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0 shadow-2xs">
                  <MapPin className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                      {device?.name || (deviceId ? `Device ${deviceId}` : 'Device Location Map')}
                    </h3>
                    {!hasCustomCoords ? (
                      <span className="text-[10px] bg-amber-100 text-amber-800 font-semibold px-2 py-0.5 rounded-full border border-amber-200 flex-shrink-0">
                        Default Coordinates
                      </span>
                    ) : (
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded-full border border-emerald-200 flex-shrink-0">
                        Configured Coordinates
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Lat: {lat.toFixed(6)}° &nbsp;|&nbsp; Lng: {lng.toFixed(6)}°
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <a
                  href={`https://www.google.com/maps?q=${lat},${lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 rounded-lg border border-slate-300 transition-colors shadow-2xs"
                  title="Open this location in Google Maps"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                  <span>Google Maps</span>
                </a>
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 rounded-lg shadow-sm transition-colors cursor-pointer"
                  title="Close Full Screen (Esc)"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">Close</span>
                </button>
              </div>
            </div>

            {/* Modal Body: Fullscreen Leaflet Map */}
            <div className="relative flex-1 w-full h-full bg-slate-100">
              <div ref={fullMapRef} className="w-full h-full" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// 2. Hardware Photo Section – Small size (Only show image, click to view full size)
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
                <div className="text-[10px] text-slate-300 truncate">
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
            <div className="text-center text-slate-400 text-[11px] pt-2">
              Hardware Installation Proof • Stored in <code className="text-slate-300">/uploads/device_image/</code>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 3. Device Sampling & Configuration Section (Exact design matching user mockup screenshot)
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

      {/* 4 Rows matching user screenshot */}
      <div className="divide-y divide-slate-100">
        {/* Row 1: Sleep Interval */}
        <div className="flex items-center justify-between py-3 px-1 sm:px-2 hover:bg-slate-50/60 rounded-xl transition-colors">
          <div className="flex items-center gap-3">
            <Layers className="w-5 h-5 text-slate-700 flex-shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-slate-800">
              Sleep Interval (Min 15M)
            </span>
          </div>
          <div className="px-3.5 py-1 rounded-xl bg-slate-50 border border-slate-200/90 text-xs sm:text-sm font-bold text-slate-900 shadow-2xs">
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
          <div className="px-3.5 py-1 rounded-xl bg-slate-50 border border-slate-200/90 text-xs sm:text-sm font-bold text-slate-900 shadow-2xs">
            {wakeVal} Seconds
          </div>
        </div>



        {/* Row 4: Ambient Temperature */}
        <div className="flex items-center justify-between py-3 px-1 sm:px-2 hover:bg-slate-50/60 rounded-xl transition-colors">
          <div className="flex items-center gap-3">
            <Thermometer className="w-5 h-5 text-slate-700 flex-shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-slate-800">
              Ambient Temperature
            </span>
          </div>
          <div className="px-3.5 py-1 rounded-xl bg-slate-50 border border-slate-200/90 text-xs sm:text-sm font-bold text-slate-900 shadow-2xs">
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
const resolveDeviceCategory = (dev) => {
  const cat = String(dev?.category || '').trim();
  const model = String(dev?.deviceModel || '').toLowerCase();
  if (cat === 'Gateway' || model.includes('gateway')) return 'Gateway';
  if (cat === 'Datalogger' || model.startsWith('gnx-')) return 'Datalogger';
  return 'Standalone device';
};

export default function DeviceDetailPage() {
  const { deviceId } = useParams();
  const navigate = useNavigate();
  const cardCls = 'rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs text-slate-800';

  const [device, setDevice] = useState(null);
  const [liveData, setLiveData] = useState(null);
  const [telemetryHistory, setTelemetryHistory] = useState([]);
  const [channelsList, setChannelsList] = useState([]);
  const [attachedInstruments, setAttachedInstruments] = useState([]);
  const [siteNodes, setSiteNodes] = useState([]);
  const [categoryLoading, setCategoryLoading] = useState(false);

  // Time presets: '1h', '6h', '24h', '7d', '30d', 'custom'
  const [activeFilter, setActiveFilter] = useState('24h');

  const now = new Date();
  const initFrom = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [fromDateTime, setFromDateTime] = useState(formatISTDatetimeLocal(initFrom));
  const [toDateTime, setToDateTime] = useState(formatISTDatetimeLocal(now));

  const [tableSearch, setTableSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 20;

  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [configForm, setConfigForm] = useState({
    sleep_count: 15,
    wake_count: 30,
    gaugeLength_mm: 1000,
    samplingWindowSeconds: 1,
    samplingRateHz: 400,
    calibrate: false,
    debug: true,
    status: 'ONLINE',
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
    samplingIntervalSeconds: 300,
    transmissionIntervalSeconds: 900,
    payloadDecoder: 'GNX GEO8 v1',
    networkRegion: 'IN865',
    activationMode: 'OTAA',
    powerSource: 'Solar + battery',
    channelProfile: '8 × VW inputs',
  });
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  // 1. Load individual device metadata using getDevice(deviceId) strictly for this device
  useEffect(() => {
    if (!deviceId) return;
    setDevice(null); // Clear previous device data immediately
    setLiveData(null);
    setTelemetryHistory([]);
    setChannelsList([]);
    setAttachedInstruments([]);
    setSiteNodes([]);

    let isCurrent = true;

    getDevice(deviceId)
      .then(res => {
        if (!isCurrent) return;
        const dev = res?.device || res;
        if (dev && (dev.id || dev.name)) {
          setDevice(dev);
          const s = dev.monitoringSettings || {};
          setConfigForm({
            sleep_count: dev.sleep_count !== undefined && dev.sleep_count !== null ? dev.sleep_count : (s.uploadIntervalMinutes || 15),
            wake_count: dev.wake_count !== undefined && dev.wake_count !== null ? dev.wake_count : (s.wakeCountSeconds || 30),
            gaugeLength_mm: dev.gaugeLength_mm !== undefined && dev.gaugeLength_mm !== null ? dev.gaugeLength_mm : (s.gaugeLength_mm || 1000),
            samplingWindowSeconds: s.samplingWindowSeconds ?? 1,
            samplingRateHz: s.samplingRateHz ?? 400,
            calibrate: Boolean(dev.calibrate ?? dev.hasReferenceZero),
            debug: s.debug !== undefined ? Boolean(s.debug) : true,
            status: dev.status || 'ONLINE',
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
            samplingIntervalSeconds: s.samplingIntervalSeconds ?? 300,
            transmissionIntervalSeconds: s.transmissionIntervalSeconds ?? 900,
            payloadDecoder: s.payloadDecoder || 'GNX GEO8 v1',
            networkRegion: s.networkRegion || 'IN865',
            activationMode: s.activationMode || 'OTAA',
            powerSource: s.powerSource || 'Solar + battery',
            channelProfile: s.channelProfile || '8 × VW inputs',
          });
        } else {
          setDevice({ id: deviceId, name: `Tiltmeter ${deviceId}`, status: 'ONLINE' });
        }
      })
      .catch(() => {
        if (!isCurrent) return;
        setDevice({ id: deviceId, name: `Tiltmeter ${deviceId}`, status: 'ONLINE' });
      });

    loadHistory(deviceId, null, null, activeFilter, () => isCurrent);

    return () => {
      isCurrent = false;
    };
  }, [deviceId]);

  const mapPointData = (pt) => {
    const ts = pt.timestamp || pt.time;
    const parseNum = (v) => {
      if (v === null || v === undefined || v === '' || v === '--') return null;
      const n = typeof v === 'number' ? v : parseFloat(v);
      return !isNaN(n) ? n : null;
    };

    // 1. Axis Mapping:
    // X-Axis: tilt.roll
    // Y-Axis: tilt.pitch
    // Z-Axis: tilt.yaw
    const currentRoll = pt.tilt?.roll ?? pt.roll ?? pt.presentX ?? pt.xTilt;
    const currentPitch = pt.tilt?.pitch ?? pt.pitch ?? pt.presentY ?? pt.yTilt;
    const currentYaw = pt.tilt?.yaw ?? pt.yaw ?? pt.presentZ ?? pt.zTilt;

    // 2. Present Values: actual device angle values without subtracting reference
    const presentX = parseNum(currentRoll);
    const presentY = parseNum(currentPitch);
    const presentZ = parseNum(currentYaw);
    const rawRes = pt.tilt?.tilt ?? pt.presentTilt ?? pt.resultantTilt ?? pt.resultant ?? pt.tilt;
    const presentRes = parseNum(rawRes) ?? (presentX !== null && presentY !== null ? Math.sqrt(presentX * presentX + presentY * presentY) : null);

    // 3. Stored Reference Angles: Initially 0.0°, or calibrated reference if configured
    const L = parseFloat(device?.gaugeLength_mm || 1000.0);
    const hasCalibratedRef = Boolean(device?.hasReferenceZero || device?.calibrate || pt.hasReferenceZero);
    const refX = hasCalibratedRef ? (parseFloat(device?.refThetaX ?? pt.refThetaX ?? 0.0) || 0.0) : 0.0;
    const refY = hasCalibratedRef ? (parseFloat(device?.refThetaY ?? pt.refThetaY ?? 0.0) || 0.0) : 0.0;
    const refZ = hasCalibratedRef ? (parseFloat(device?.refThetaZ ?? pt.refThetaZ ?? 0.0) || 0.0) : 0.0;

    // 4. Delta Values: Current − Reference (Calculated with original numeric full precision)
    const deltaX = parseNum(pt.deltaX) ?? (presentX !== null ? (presentX - refX) : null);
    const deltaY = parseNum(pt.deltaY) ?? (presentY !== null ? (presentY - refY) : null);
    const deltaZ = parseNum(pt.deltaZ) ?? (presentZ !== null ? (presentZ - refZ) : null);

    // Device-provided displacement data:
    const rawDisp = pt.displacement || pt.rawPayload?.displacement || {};
    const rawXDisp = rawDisp.xDisplacement_mm ?? pt.xDisplacement_mm ?? pt.xDisp ?? pt.xDisplacement;
    const rawYDisp = rawDisp.yDisplacement_mm ?? pt.yDisplacement_mm ?? pt.yDisp ?? pt.yDisplacement;
    const rawZDisp = rawDisp.zDisplacement_mm ?? pt.zDisplacement_mm ?? pt.zDisp ?? pt.zDisplacement;
    const rawTotalDisp = rawDisp.totalDisplacement_mm ?? pt.totalDisplacement_mm ?? pt.totalDisp ?? pt.totalDisplacement;

    const xD = parseNum(rawXDisp) ?? 0.0;
    const yD = parseNum(rawYDisp) ?? 0.0;
    const zD = parseNum(rawZDisp) ?? 0.0;
    const totD = parseNum(rawTotalDisp) ?? Math.sqrt(xD * xD + yD * yD);
    const deltaRes = (deltaX !== null && deltaY !== null) ? Math.sqrt(deltaX * deltaX + deltaY * deltaY) : null;

    // Sensor data - use actual values from DB, no dummy fallbacks
    const rawAxRaw = pt.axG ?? pt.ax ?? pt.acceleration?.ax ?? pt.acceleration?.x ?? null;
    const rawAyRaw = pt.ayG ?? pt.ay ?? pt.acceleration?.ay ?? pt.acceleration?.y ?? null;
    const rawAzRaw = pt.azG ?? pt.az ?? pt.acceleration?.az ?? pt.acceleration?.z ?? null;
    const rawAx = rawAxRaw !== null ? parseFloat(rawAxRaw) : null;
    const rawAy = rawAyRaw !== null ? parseFloat(rawAyRaw) : null;
    const rawAz = rawAzRaw !== null ? parseFloat(rawAzRaw) : null;
    const axG = rawAx !== null && !isNaN(rawAx) ? rawAx : null;
    const ayG = rawAy !== null && !isNaN(rawAy) ? rawAy : null;
    const azG = rawAz !== null && !isNaN(rawAz) ? rawAz : null;

    const accMRaw = pt.accMag ?? pt.acceleration?.accMag ?? null;
    const accM = accMRaw !== null ? parseFloat(accMRaw) : null;
    const vibRRaw = pt.vibRMS ?? pt.vibrationRMS ?? pt.vibration?.vibrationRMS ?? null;
    const vibR = vibRRaw !== null ? parseFloat(vibRRaw) : null;
    const vibPRaw = pt.vibPeak ?? pt.vibrationPeak ?? pt.vibration?.vibrationPeak ?? null;
    const vibP = vibPRaw !== null ? parseFloat(vibPRaw) : null;
    const tempRaw = pt.temp ?? pt.temperature ?? pt.environment?.temperature ?? null;
    const tempC = tempRaw !== null ? parseFloat(tempRaw) : null;

    // Stability classification
    const vibForStability = vibR ?? 0;
    let stability = 'Stable';
    let stabilityClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (deltaRes !== null && totD !== null) {
      if (Math.abs(deltaRes) >= 2.0 || Math.abs(totD) >= 10.0 || vibForStability >= 0.5) {
        stability = 'Critical';
        stabilityClass = 'bg-red-50 text-red-700 border-red-200';
      } else if (Math.abs(deltaRes) >= 1.0 || Math.abs(totD) >= 5.0 || vibForStability >= 0.2) {
        stability = 'Warning';
        stabilityClass = 'bg-amber-50 text-amber-700 border-amber-200';
      }
    }

    // Motion & Hazard Classification mapping
    const rawP = pt.rawPayload || {};
    const rfAlarm = pt.rockfallAlarm || rawP.rockfallAlarm || null;
    const mEvent = pt.motionEvent || rawP.motionEvent || null;
    const mClassification = pt.motionClassification || mEvent?.classification || rawP.motionEvent?.classification || pt.classification || 'STABLE';
    const evType = pt.eventType || mEvent?.eventType || rawP.motionEvent?.eventType || pt.motionEventType || (mClassification || 'NORMAL');
    const alActive = Boolean(pt.alarmActive ?? rfAlarm?.active ?? rawP.rockfallAlarm?.active ?? false);
    const nwEvent = Boolean(pt.newEvent ?? pt.rockfallNewEvent ?? rfAlarm?.newEvent ?? rawP.rockfallAlarm?.newEvent ?? false);
    const seq = rfAlarm?.sequence ?? rawP.rockfallAlarm?.sequence ?? pt.rockfallSequence ?? pt.sequence ?? 0;

    return {
      time: formatHHMM(ts),
      fullTime: formatFullDateTime(ts),
      timestamp: ts,

      // Motion & Rockfall Hazard Data
      motionClassification: mClassification,
      classification: mClassification,
      eventType: evType,
      rockfallAlarm: rfAlarm,
      alarmActive: alActive,
      newEvent: nwEvent,
      rockfallSequence: seq,
      sequence: seq,
      rawPayload: rawP,

      // Pure actual device values directly from device without logic modifications
      presentX: presentX !== null ? Number(presentX.toFixed(1)) : null,
      presentY: presentY !== null ? Number(presentY.toFixed(1)) : null,
      presentZ: presentZ !== null ? Number(presentZ.toFixed(1)) : null,
      roll: presentX !== null ? Number(presentX.toFixed(1)) : null,
      pitch: presentY !== null ? Number(presentY.toFixed(1)) : null,
      yaw: presentZ !== null ? Number(presentZ.toFixed(1)) : null,
      resultant: presentRes !== null ? Number(presentRes.toFixed(1)) : null,

      deltaX: deltaX !== null ? Number(deltaX.toFixed(1)) : null,
      deltaY: deltaY !== null ? Number(deltaY.toFixed(1)) : null,
      deltaZ: deltaZ !== null ? Number(deltaZ.toFixed(1)) : null,
      deltaThetaX: deltaX !== null ? Number(deltaX.toFixed(1)) : null,
      deltaThetaY: deltaY !== null ? Number(deltaY.toFixed(1)) : null,
      deltaThetaZ: deltaZ !== null ? Number(deltaZ.toFixed(1)) : null,
      deltaResultant: deltaRes !== null ? Number(deltaRes.toFixed(1)) : null,

      xTilt: presentX !== null ? Number(presentX.toFixed(1)) : null,
      yTilt: presentY !== null ? Number(presentY.toFixed(1)) : null,
      zTilt: presentZ !== null ? Number(presentZ.toFixed(1)) : null,

      totalDisp: Number(totD.toFixed(1)),
      xDisp: Number(xD.toFixed(1)),
      yDisp: Number(yD.toFixed(1)),
      zDisp: Number(zD.toFixed(1)),
      axG: axG !== null && !isNaN(axG) ? Number(axG.toFixed(2)) : null,
      ayG: ayG !== null && !isNaN(ayG) ? Number(ayG.toFixed(2)) : null,
      azG: azG !== null && !isNaN(azG) ? Number(azG.toFixed(2)) : null,
      accMag: accM !== null && !isNaN(accM) ? Number(accM.toFixed(2)) : null,
      vibRMS: vibR !== null && !isNaN(vibR) ? Number(vibR.toFixed(3)) : null,
      vibPeak: vibP !== null && !isNaN(vibP) ? Number(vibP.toFixed(3)) : null,
      temp: tempC !== null && !isNaN(tempC) ? Number(tempC.toFixed(1)) : null,
      battery: pt.battery ?? pt.batteryVoltage ?? pt.power?.batteryVoltage ?? null,
      batteryVoltage: pt.batteryVoltage ?? pt.power?.batteryVoltage ?? null,
      power: pt.power || null,
      signal: pt.signal ?? pt.signalStrength ?? pt.network?.csq ?? null,
      signalStrength: pt.signalStrength ?? pt.signal ?? null,
      stability,
      stabilityClass,
    };
  };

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
          setTelemetryHistory(prev => prev.length > 0 ? prev : [mappedLatest]);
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

  // 1-minute auto-refresh interval: fetch telemetry data and device status from API every 60s
  useEffect(() => {
    if (!deviceId) return;

    const intervalId = setInterval(() => {
      // Re-fetch historical telemetry and device status every 1 minute
      if (activeFilter === 'custom') {
        loadHistory(deviceId, fromDateTime, toDateTime, 'custom');
      } else {
        loadHistory(deviceId, null, null, activeFilter);
      }
      getDevice(deviceId)
        .then(res => {
          const dev = res?.device || res;
          if (dev) setDevice(dev);
        })
        .catch(() => { });
    }, 60000);

    return () => clearInterval(intervalId);
  }, [deviceId, activeFilter, fromDateTime, toDateTime]);

  // Handle Preset Selection: 1h, 6h, 24h, 7d, 30d relative to last available data
  const handleRangeSelect = (presetKey) => {
    setActiveFilter(presetKey);
    loadHistory(deviceId, null, null, presetKey);
  };

  const handleCustomDateSubmit = (e) => {
    e.preventDefault();
    setActiveFilter('custom');
    loadHistory(deviceId, fromDateTime, toDateTime, null);
  };

  const handleOpenConfigModal = () => {
    if (device) {
      const s = device.monitoringSettings || {};
      setConfigForm({
        sleep_count: device.sleep_count !== undefined && device.sleep_count !== null ? device.sleep_count : (s.uploadIntervalMinutes || 15),
        wake_count: device.wake_count !== undefined && device.wake_count !== null ? device.wake_count : (s.wakeCountSeconds || 30),
        gaugeLength_mm: device.gaugeLength_mm !== undefined && device.gaugeLength_mm !== null ? device.gaugeLength_mm : (s.gaugeLength_mm || 1000),
        samplingWindowSeconds: s.samplingWindowSeconds ?? 1,
        samplingRateHz: s.samplingRateHz ?? 400,
        calibrate: Boolean(device.calibrate ?? device.hasReferenceZero),
        debug: s.debug !== undefined ? Boolean(s.debug) : true,
        status: device.status || 'ONLINE',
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
        samplingIntervalSeconds: s.samplingIntervalSeconds ?? 300,
        transmissionIntervalSeconds: s.transmissionIntervalSeconds ?? 900,
        payloadDecoder: s.payloadDecoder || 'GNX GEO8 v1',
        networkRegion: s.networkRegion || 'IN865',
        activationMode: s.activationMode || 'OTAA',
        powerSource: s.powerSource || 'Solar + battery',
        channelProfile: s.channelProfile || '8 × VW inputs',
      });
    }
    setConfigModalOpen(true);
  };

  const handleResetDefaults = () => {
    setConfigForm(prev => ({
      ...prev,
      sleep_count: 15,
      wake_count: 30,
      gaugeLength_mm: 1000,
      samplingWindowSeconds: 1,
      samplingRateHz: 400,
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
    }));
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    const sleepVal = Math.max(1, Number(configForm.sleep_count) || 15);
    const wakeVal = Math.max(1, Number(configForm.wake_count) || 30);
    const gaugeVal = parseFloat(configForm.gaugeLength_mm) || 1000;
    const samplingWin = parseInt(configForm.samplingWindowSeconds, 10) || 1;
    const samplingHz = parseInt(configForm.samplingRateHz, 10) || 400;

    const monitoringSettings = {
      uploadIntervalMinutes: sleepVal,
      wakeCountSeconds: wakeVal,
      gaugeLength_mm: gaugeVal,
      samplingWindowSeconds: samplingWin,
      samplingRateHz: samplingHz,
      debug: Boolean(configForm.debug),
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
      samplingIntervalSeconds: parseInt(configForm.samplingIntervalSeconds, 10) || 300,
      transmissionIntervalSeconds: parseInt(configForm.transmissionIntervalSeconds, 10) || 900,
      payloadDecoder: configForm.payloadDecoder || 'GNX GEO8 v1',
      networkRegion: configForm.networkRegion || 'IN865',
      activationMode: configForm.activationMode || 'OTAA',
      powerSource: configForm.powerSource || 'Solar + battery',
      channelProfile: configForm.channelProfile || '8 × VW inputs',
    };

    const payload = {
      sleep_count: sleepVal,
      wake_count: wakeVal,
      gaugeLength_mm: gaugeVal,
      calibrate: Boolean(configForm.calibrate),
      hasReferenceZero: Boolean(configForm.calibrate),
      debug: Boolean(configForm.debug),
      status: configForm.status || 'ONLINE',
      monitoringSettings,
      thresholds: monitoringSettings,
    };
    try {
      const res = await configureDeviceTelemetry(deviceId, payload);
      const updatedDev = res?.device || { ...device, ...payload, monitoringSettings };
      setMsg({ type: 'success', text: `Configuration deployed to ${deviceId} successfully.` });
      setConfigModalOpen(false);
      setDevice(prev => ({ ...prev, ...updatedDev, calibrate: payload.calibrate, hasReferenceZero: payload.calibrate, monitoringSettings }));
      loadHistory(deviceId, null, null, activeFilter);
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error deploying config' });
    } finally {
      setTimeout(() => setMsg({ type: '', text: '' }), 3500);
    }
  };

  
  const [uploadingImage, setUploadingImage] = useState(false);
  const [removingImage, setRemovingImage] = useState(false);

  const handleModalImageUpload = (e) => {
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
        const targetId = device?.id || deviceId;
        const res = await uploadDeviceImage(targetId, b64);
        const permanentUrl = res?.imageUrl || res?.device?.imageUrl || b64;
        setDevice(prev => ({ ...(prev || {}), ...(res?.device || {}), imageUrl: permanentUrl }));
        setConfigForm(prev => ({ ...(prev || {}), imageUrl: permanentUrl }));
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

  const handleModalImageRemove = async () => {
    setRemovingImage(true);
    try {
      const targetId = device?.id || deviceId;
      await deleteDeviceImage(targetId);
      setDevice(prev => ({ ...(prev || {}), imageUrl: null }));
      setConfigForm(prev => ({ ...(prev || {}), imageUrl: null }));
      setMsg({ type: 'success', text: 'Device image removed from server & database.' });
      setTimeout(() => setMsg({ type: '', text: '' }), 3000);
    } catch (err) {
      setMsg({ type: 'error', text: err?.message || 'Failed to remove image.' });
      setTimeout(() => setMsg({ type: '', text: '' }), 4000);
    } finally {
      setRemovingImage(false);
    }
  };

  const handleSetReference = async () => {
    try {
      const lastHist = telemetryHistory.length > 0 ? telemetryHistory[telemetryHistory.length - 1] : null;
      const curX = liveData?.xTilt ?? liveData?.roll ?? lastHist?.xTilt ?? parseFloat(device?.xTilt ?? 0) ?? 0;
      const curY = liveData?.yTilt ?? liveData?.pitch ?? lastHist?.yTilt ?? parseFloat(device?.yTilt ?? 0) ?? 0;
      const curZ = liveData?.yaw ?? liveData?.zTilt ?? lastHist?.yaw ?? lastHist?.zTilt ?? parseFloat(device?.zTilt ?? 0) ?? 0;
      const L = parseFloat(configForm.gaugeLength_mm || device?.gaugeLength_mm || 1000);

      const res = await setDeviceReference(deviceId, {
        refThetaX: curX,
        refThetaY: curY,
        refThetaZ: curZ,
        gaugeLength_mm: L,
        refOperator: 'Commissioning Engineer',
      }).catch(() => null);

      const updatedDevice = res?.device || {
        ...device,
        refThetaX: curX,
        refThetaY: curY,
        refThetaZ: curZ,
        gaugeLength_mm: L,
        hasReferenceZero: true,
        calibrate: true,
        refTimestamp: new Date().toISOString(),
      };

      setDevice(updatedDevice);
      setLiveData(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          deltaThetaX: 0,
          deltaThetaY: 0,
          deltaThetaZ: 0,
          xDisplacement: 0,
          yDisplacement: 0,
          zDisplacement: 0,
          totalDisplacement: 0,
          hasReferenceZero: true,
          refThetaX: curX,
          refThetaY: curY,
          refThetaZ: curZ,
          gaugeLength_mm: L,
        };
      });

      loadHistory(deviceId, null, null, activeFilter);
      setMsg({
        type: 'success',
        text: `Zero reference baseline saved: θX₀=${curX.toFixed(1)}°, θY₀=${curY.toFixed(1)}° (L=${L}mm). At instant: ΔθX=ΔθY=0° and DX=DY=0.0mm.`,
      });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error saving zero reference' });
    } finally {
      setTimeout(() => setMsg({ type: '', text: '' }), 4500);
    }
  };

  const handleResetReference = async () => {
    try {
      const res = await resetDeviceReference(deviceId).catch(() => null);
      const updatedDevice = res?.device || {
        ...device,
        refThetaX: 0.0,
        refThetaY: 0.0,
        refThetaZ: 0.0,
        hasReferenceZero: false,
        calibrate: false,
        refTimestamp: null,
      };

      setDevice(updatedDevice);
      loadHistory(deviceId, null, null, activeFilter);
      setMsg({ type: 'success', text: 'Reference Zero reset to factory 0.000°. Tracking absolute tilt.' });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error resetting reference zero' });
    } finally {
      setTimeout(() => setMsg({ type: '', text: '' }), 4000);
    }
  };

  const deviceCategory = resolveDeviceCategory(device);
  const isDatalogger = deviceCategory === 'Datalogger';
  const isGateway = deviceCategory === 'Gateway';
  const isHealthView = isDatalogger || isGateway;

  // Load Datalogger channels/instruments or Gateway site nodes when device metadata resolves
  useEffect(() => {
    if (!deviceId || !device?.id) return;
    if (!isDatalogger && !isGateway) return;

    let isCurrent = true;
    setCategoryLoading(true);

    if (isDatalogger) {
      Promise.all([
        getDataloggerChannels(device.id).catch(() => ({ channels: [] })),
        getInstruments().catch(() => ({ instruments: [] })),
      ])
        .then(([chRes, instRes]) => {
          if (!isCurrent) return;
          const rawChannels = Array.isArray(chRes) ? chRes : (chRes?.channels || []);
          const allInsts = Array.isArray(instRes) ? instRes : (instRes?.instruments || []);
          const devKey = String(device.id).toUpperCase();
          const mappedInstIds = new Set(
            rawChannels.map(c => String(c.instrumentId || '').toUpperCase()).filter(Boolean)
          );
          const matchingInsts = allInsts.filter(
            inst =>
              String(inst.associatedDeviceId || '').toUpperCase() === devKey ||
              mappedInstIds.has(String(inst.id || '').toUpperCase())
          );
          setChannelsList(rawChannels);
          setAttachedInstruments(matchingInsts);
        })
        .finally(() => {
          if (isCurrent) setCategoryLoading(false);
        });
    } else if (isGateway) {
      getDevices()
        .then((res) => {
          if (!isCurrent) return;
          const list = Array.isArray(res) ? res : (res?.devices || []);
          const sameDeployment = list.filter((n) => {
            if (!n || String(n.id).toUpperCase() === String(device.id).toUpperCase()) return false;
            if (device.siteId && n.siteId) return String(n.siteId) === String(device.siteId);
            if (device.projectId && n.projectId) return String(n.projectId) === String(device.projectId);
            return false;
          });
          setSiteNodes(sameDeployment);
        })
        .catch(() => {
          if (isCurrent) setSiteNodes([]);
        })
        .finally(() => {
          if (isCurrent) setCategoryLoading(false);
        });
    }

    return () => {
      isCurrent = false;
    };
  }, [deviceId, device?.id, device?.siteId, device?.projectId, isDatalogger, isGateway]);

  // Export Table Data to CSV
  const handleExportCSV = () => {
    if (telemetryHistory.length === 0) {
      alert('No telemetry records available to export for the selected date range.');
      return;
    }
    const headers = isHealthView
      ? 'Timestamp_IST,Timestamp_UTC,Device_ID,Category,Battery,Signal,Temperature_C,Classification,Stability'
      : 'Timestamp_IST,Timestamp_UTC,Device_ID,Classification,Event_Type,Rockfall_Alarm_Active,Event_Sequence,Tilt_X_deg,Tilt_Y_deg,XDisp_mm,YDisp_mm,TotalDisp_mm,AccelMag_g,VibrationRMS_g,VibrationPeak_g,Temperature_C,Stability';
    const rows = telemetryHistory.map((r) => {
      if (isHealthView) {
        return `"${formatFullDateTime(r.timestamp || r.time)}",${r.timestamp || ''},${deviceId},"${deviceCategory}","${r.battery ?? r.batteryVoltage ?? ''}","${r.signalStrength ?? r.signal ?? ''}",${r.temp !== null && r.temp !== undefined ? Number(r.temp).toFixed(1) : ''},"${r.motionClassification || 'STABLE'}",${r.stability || ''}`;
      }
      return `"${formatFullDateTime(r.timestamp || r.time)}",${r.timestamp || ''},${deviceId},"${r.motionClassification || 'STABLE'}","${r.eventType || 'NORMAL'}",${Boolean(r.alarmActive || r.rockfallAlarm?.active)},${r.rockfallSequence ?? r.sequence ?? 0},${(r.xTilt ?? r.deltaX)?.toFixed(1) ?? ''},${(r.yTilt ?? r.deltaY)?.toFixed(1) ?? ''},${r.xDisp?.toFixed(1) ?? ''},${r.yDisp?.toFixed(1) ?? ''},${r.totalDisp?.toFixed(1) ?? ''},${r.accMag !== null && r.accMag !== undefined ? Number(r.accMag).toFixed(2) : ''},${r.vibRMS !== null && r.vibRMS !== undefined ? Number(r.vibRMS).toFixed(3) : ''},${r.vibPeak !== null && r.vibPeak !== undefined ? Number(r.vibPeak).toFixed(3) : ''},${r.temp !== null && r.temp !== undefined ? Number(r.temp).toFixed(1) : ''},${r.stability || ''}`;
    });
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `telemetry_${deviceId}_${activeFilter}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Resolve latest device telemetry packet:
  // 1. liveData (from real-time stream) ONLY if it has genuine telemetry
  // 2. OR latest historical record (last point in telemetryHistory)
  // 3. OR null if device has never sent any data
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
    if (device?.latestTelemetry && hasTelemetryData(device.latestTelemetry)) {
      return mapPointData(device.latestTelemetry);
    }
    return null;
  }, [liveData, telemetryHistory, device]);

  const hasData = Boolean(latestData && hasTelemetryData(latestData));

  const d = latestData || {};

  // 1. Axis Mapping:
  // X-Axis: tilt.roll
  // Y-Axis: tilt.pitch
  // Z-Axis: tilt.yaw
  // Do not use the combined tilt.tilt value as an individual X, Y, or Z axis value.
  const currentRoll = d.tilt?.roll ?? d.roll;
  const currentPitch = d.tilt?.pitch ?? d.pitch;
  const currentYaw = d.tilt?.yaw ?? d.yaw;

  // 2. Present Values: actual device angle values (Never subtract reference angle)
  const presentX = hasData && currentRoll !== undefined && currentRoll !== null && !isNaN(parseFloat(currentRoll)) ? parseFloat(currentRoll) : null;
  const presentY = hasData && currentPitch !== undefined && currentPitch !== null && !isNaN(parseFloat(currentPitch)) ? parseFloat(currentPitch) : null;
  const presentZ = hasData && currentYaw !== undefined && currentYaw !== null && !isNaN(parseFloat(currentYaw)) ? parseFloat(currentYaw) : null;

  const rawRes = typeof d.presentTilt === 'number' ? d.presentTilt : (typeof d.resultantTilt === 'number' ? d.resultantTilt : (typeof d.tilt === 'number' ? d.tilt : null));
  const presentResultant = hasData && presentX !== null && presentY !== null
    ? ((rawRes !== null && !isNaN(rawRes)) ? rawRes : Math.sqrt(presentX * presentX + presentY * presentY))
    : null;

  const L = parseFloat(device?.gaugeLength_mm || d.gaugeLength_mm || 1000.0);
  // Stored reference angles: initially 0.0° or calibrated reference if configured later
  const hasRef = Boolean(device?.hasReferenceZero || device?.calibrate || d.hasReferenceZero);
  const refX = hasRef ? (parseFloat(device?.refThetaX ?? d.refThetaX ?? 0.0) || 0.0) : 0.0;
  const refY = hasRef ? (parseFloat(device?.refThetaY ?? d.refThetaY ?? 0.0) || 0.0) : 0.0;
  const refZ = hasRef ? (parseFloat(device?.refThetaZ ?? d.refThetaZ ?? 0.0) || 0.0) : 0.0;

  // Pure actual device values directly from device without logic modifications
  const deltaX = hasData && presentX !== null ? presentX : null;
  const deltaY = hasData && presentY !== null ? presentY : null;
  const deltaZ = hasData && presentZ !== null ? presentZ : null;
  const deltaResultant = hasData && deltaX !== null && deltaY !== null ? Math.sqrt(deltaX * deltaX + deltaY * deltaY) : null;

  const roll = deltaX;
  const pitch = deltaY;
  const zTilt = deltaZ;
  const yaw = deltaZ;
  const resultant = deltaResultant;

  // Device-provided displacement data:
  const rawDisp = d.displacement || d.rawPayload?.displacement || {};
  const rawXDisp = rawDisp.xDisplacement_mm ?? d.xDisplacement_mm ?? d.xDisp ?? d.xDisplacement;
  const rawYDisp = rawDisp.yDisplacement_mm ?? d.yDisplacement_mm ?? d.yDisp ?? d.yDisplacement;
  const rawZDisp = rawDisp.zDisplacement_mm ?? d.zDisplacement_mm ?? d.zDisp ?? d.zDisplacement;
  const rawTotalDisp = rawDisp.totalDisplacement_mm ?? d.totalDisplacement_mm ?? d.totalDisp ?? d.totalDisplacement;

  const parsedXDisp = hasData && rawXDisp !== undefined && rawXDisp !== null && !isNaN(parseFloat(rawXDisp)) ? parseFloat(rawXDisp) : 0.0;
  const parsedYDisp = hasData && rawYDisp !== undefined && rawYDisp !== null && !isNaN(parseFloat(rawYDisp)) ? parseFloat(rawYDisp) : 0.0;
  const parsedZDisp = hasData && rawZDisp !== undefined && rawZDisp !== null && !isNaN(parseFloat(rawZDisp)) ? parseFloat(rawZDisp) : 0.0;
  const parsedTotalDisp = hasData && rawTotalDisp !== undefined && rawTotalDisp !== null && !isNaN(parseFloat(rawTotalDisp))
    ? parseFloat(rawTotalDisp)
    : Math.sqrt(parsedXDisp * parsedXDisp + parsedYDisp * parsedYDisp);
  const xDisp = parsedXDisp;
  const yDisp = parsedYDisp;
  const zDisp = parsedZDisp;
  const totalDisp = parsedTotalDisp;
  const calcTotalDisp = parsedTotalDisp;
  const currentTemp = d?.temp ?? d?.temperature ?? d?.rawPayload?.temp ?? d?.rawPayload?.temperature ?? d?.rawPayload?.environment?.temperature ?? device?.temperature ?? null;
  const tempVal = currentTemp !== null && currentTemp !== undefined && !isNaN(parseFloat(currentTemp)) ? parseFloat(currentTemp) : null;

  // Rockfall Hazard & Motion Event Classification resolution
  const rawP = d.rawPayload || device?.rawPayload || {};
  const rockfallAlarm = d.rockfallAlarm || rawP.rockfallAlarm || device?.rockfallAlarm || null;
  const motionEvent = d.motionEvent || rawP.motionEvent || device?.motionEvent || null;
  const motionClassification = d.motionClassification || d.classification || motionEvent?.classification || rawP.motionEvent?.classification || device?.motionClassification || (hasData ? 'STABLE' : '--');
  const eventType = d.eventType || motionEvent?.eventType || rawP.motionEvent?.eventType || device?.eventType || (hasData ? 'NORMAL' : '--');
  const isAlarmActive = false;
  const isNewEvent = false;
  const eventSequence = rockfallAlarm?.sequence ?? rawP.rockfallAlarm?.sequence ?? d.sequence ?? d.rockfallSequence ?? (hasData ? 0 : '--');

  // Filtered rows for the table: newest logs at the top
  const filteredRows = useMemo(() => {
    const list = [...telemetryHistory].reverse();
    if (!tableSearch) return list;
    const q = tableSearch.toLowerCase();
    return list.filter(r =>
      r.fullTime?.toLowerCase().includes(q) ||
      r.stability?.toLowerCase().includes(q) ||
      r.motionClassification?.toLowerCase().includes(q) ||
      r.eventType?.toLowerCase().includes(q) ||
      String(r.sequence).includes(q) ||
      String(r.resultant).includes(q) ||
      String(r.totalDisp).includes(q) ||
      String(r.temp ?? '').toLowerCase().includes(q) ||
      String(r.battery ?? r.batteryVoltage ?? '').toLowerCase().includes(q) ||
      String(r.signalStrength ?? r.signal ?? '').toLowerCase().includes(q)
    );
  }, [telemetryHistory, tableSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / rowsPerPage));
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredRows.slice(start, start + rowsPerPage);
  }, [filteredRows, currentPage]);

  return (
    <div className="space-y-4 font-sans text-slate-800">
      {/* Toast Notification */}
      {msg.text && (
        <div className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold shadow-2xs ${msg.type === 'error' ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}>
          {msg.type === 'error' ? <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Top Header & Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/devices')}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold text-slate-900 leading-tight">
                {device?.name || deviceId}
              </h1>
              <span className="text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
                {deviceId}
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 font-semibold text-[10px]">
                {deviceCategory}{device?.deviceModel ? ` · ${device.deviceModel}` : ''}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[10px]">
                {device?.status || 'ONLINE'}
              </span>
              <span className="flex items-center gap-1 text-[11px] text-slate-500 bg-slate-50 px-2.5 py-0.5 rounded-md border border-slate-200">
                <Clock className="w-3 h-3 text-slate-400" />
                <span>Last Updated: {hasData && d.timestamp ? formatFullDateTime(d.timestamp) : '--'}</span>
              </span>

            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              {isDatalogger
                ? 'Multi-Channel Datalogger Health & Connected Instrument Telemetry'
                : isGateway
                ? 'Gateway Connectivity, Relay Diagnostics & Site Node Status'
                : 'Live Inclinometer Diagnostics & Historical Data Logs'}
            </p>
          </div>
        </div>

        {/* Hardware Status & Configuration Button */}
        <div className="flex items-center gap-2 text-xs flex-wrap">
          <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-medium">
            <Battery className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              {formatBatteryPercentage(
                (d.battery && d.battery !== '--' ? d.battery : null) ??
                d.batteryVoltage ??
                (device?.battery && device?.battery !== '--' ? device.battery : null) ??
                device?.batteryVoltage ??
                '100%'
              )}
            </span>
          </div>

          <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-medium">
            <Signal className="w-3.5 h-3.5 text-blue-600" />
            <span>
              {formatCSQPercentage(
                (d.signal && d.signal !== '--' ? d.signal : null) ??
                (d.signalStrength && d.signalStrength !== '--' ? d.signalStrength : null) ??
                d.csq ??
                (device?.signalStrength && device?.signalStrength !== '--' ? device.signalStrength : null) ??
                (device?.signal && device?.signal !== '--' ? device.signal : null) ??
                '85%'
              )}
            </span>
          </div>

          <button
            onClick={handleOpenConfigModal}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Configure Device</span>
          </button>
        </div>
      </div>

      {/* Date-Time Range Quick Filters (1h, 6h, 24h, 7d, 30d) & Custom Range */}
      <div className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Preset Buttons */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Time Preset:</span>
            {[
              { id: '1h', label: '1h' },
              { id: '6h', label: '6h' },
              { id: '24h', label: '24h' },
              { id: '7d', label: '7d' },
              { id: '30d', label: '30d' },
            ].map(b => (
              <button
                key={b.id}
                onClick={() => handleRangeSelect(b.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${activeFilter === b.id
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          {/* Custom Date-Time Form (Converted to UTC for query) */}
          <form onSubmit={handleCustomDateSubmit} className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="datetime-local"
                required
                value={fromDateTime}
                onChange={e => setFromDateTime(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <span className="text-slate-400">to</span>
              <input
                type="datetime-local"
                required
                value={toDateTime}
                onChange={e => setToDateTime(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium rounded-lg border border-slate-200 transition-colors cursor-pointer"
            >
              {loading ? '...' : 'Apply'}
            </button>
          </form>
        </div>
      </div>

      {/* 2-Column Responsive Layout:
          LEFT SIDE: LIVE INCLINOMETER & DISPLACEMENT
          RIGHT SIDE: [In ONE Card: Device Location (small size), Device Image (small size), and under: Device Sampling & Configuration] */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* LEFT SIDE: Category-Aware Diagnostics & Sensor / Channel View */}
        {isDatalogger ? (
          (() => {
            const instById = new Map(
              attachedInstruments.map(inst => [String(inst.id || '').toUpperCase(), inst])
            );
            const assignedIds = new Set(
              channelsList.map(c => String(c.instrumentId || '').toUpperCase()).filter(Boolean)
            );
            const unslottedInstruments = attachedInstruments.filter(
              inst => !assignedIds.has(String(inst.id || '').toUpperCase())
            );
            const mappedCount = channelsList.filter(c => Boolean(c.instrumentId)).length + unslottedInstruments.length;

            return (
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <Server className="w-5 h-5 text-blue-600 flex-shrink-0" />
                    <div className="h-5 w-px bg-slate-200" />
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                      CONNECTED CHANNELS &amp; SENSORS
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/instrumentation/channel-mapping')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-semibold cursor-pointer transition-colors"
                  >
                    <span>Channel Mapping</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Datalogger Hardware Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Protocol</span>
                    <span className="text-xs font-bold text-slate-900">{device?.communicationType || '--'}</span>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Network ID</span>
                    <span className="text-xs font-mono font-bold text-slate-900 truncate block" title={device?.networkIdentity || ''}>
                      {device?.networkIdentity || '--'}
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Mapped Sensors</span>
                    <span className="text-xs font-bold text-blue-600">
                      {mappedCount} / {Math.max(channelsList.length, mappedCount)}
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Firmware</span>
                    <span className="text-xs font-bold text-slate-900">{device?.firmwareVersion || '--'}</span>
                  </div>
                </div>

                {/* Channel Slots Table */}
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-blue-50/60 border-b border-slate-200">
                      <tr className="text-[10px] uppercase tracking-wider text-slate-600 font-bold">
                        <th className="py-2 px-3">Channel</th>
                        <th className="py-2 px-3">Interface</th>
                        <th className="py-2 px-3">Sensor / Instrument</th>
                        <th className="py-2 px-3">Latest Reading</th>
                        <th className="py-2 px-3 text-center">State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {categoryLoading ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-400">Loading datalogger channels...</td>
                        </tr>
                      ) : channelsList.length === 0 && unslottedInstruments.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-400">
                            No instruments mapped to this datalogger yet.
                          </td>
                        </tr>
                      ) : (
                        <>
                          {channelsList.map((ch) => {
                            const inst = ch.instrumentId ? instById.get(String(ch.instrumentId).toUpperCase()) : null;
                            const hasVal = inst && inst.lastValue !== null && inst.lastValue !== undefined;
                            return (
                              <tr key={ch.channelCode || ch.id} className="hover:bg-blue-50/30 transition-colors">
                                <td className="py-2 px-3 font-bold text-slate-900">{ch.channelCode}</td>
                                <td className="py-2 px-3 text-slate-600">{ch.interfaceType || '--'}</td>
                                <td className="py-2 px-3">
                                  {inst ? (
                                    <div>
                                      <div className="font-semibold text-slate-900">{inst.id}</div>
                                      <div className="text-[10px] text-slate-500">{inst.instrumentType || 'Instrument'}</div>
                                    </div>
                                  ) : ch.instrumentId ? (
                                    <span className="font-semibold text-slate-800">{ch.instrumentId}</span>
                                  ) : (
                                    <span className="text-slate-400 italic">No sensor mapped</span>
                                  )}
                                </td>
                                <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                                  {hasVal
                                    ? `${Number(inst.lastValue).toFixed(2)}${inst.lastUnit ? ` ${inst.lastUnit}` : ''}`
                                    : '--'}
                                </td>
                                <td className="py-2 px-3 text-center">
                                  {inst ? (
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                      inst.alarmActive
                                        ? 'bg-red-50 text-red-700 border-red-200'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    }`}>
                                      {inst.alarmActive ? 'Alarm' : 'Active'}
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                                      Spare
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                          {unslottedInstruments.map((inst) => {
                            const hasVal = inst.lastValue !== null && inst.lastValue !== undefined;
                            return (
                              <tr key={`inst-${inst.id}`} className="hover:bg-blue-50/30 transition-colors">
                                <td className="py-2 px-3 text-slate-500 font-semibold">Unassigned</td>
                                <td className="py-2 px-3 text-slate-500">--</td>
                                <td className="py-2 px-3">
                                  <div className="font-semibold text-slate-900">{inst.id}</div>
                                  <div className="text-[10px] text-slate-500">{inst.instrumentType || 'Instrument'}</div>
                                </td>
                                <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                                  {hasVal
                                    ? `${Number(inst.lastValue).toFixed(2)}${inst.lastUnit ? ` ${inst.lastUnit}` : ''}`
                                    : '--'}
                                </td>
                                <td className="py-2 px-3 text-center">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                    inst.alarmActive
                                      ? 'bg-red-50 text-red-700 border-red-200'
                                      : 'bg-blue-50 text-blue-700 border-blue-200'
                                  }`}>
                                    {inst.alarmActive ? 'Alarm' : 'Linked'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Enclosure Temp Row */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Thermometer className="w-4 h-4 text-amber-500 flex-shrink-0" />
                    <span>Enclosure Temperature:</span>
                  </div>
                  <div className="px-4 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-sm font-bold text-amber-800">
                    {hasData && tempVal !== null && tempVal !== undefined
                      ? `${Number(tempVal).toFixed(1)} °C`
                      : '-- °C'}
                  </div>
                </div>
              </div>
            );
          })()
        ) : isGateway ? (
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <Radio className="w-5 h-5 text-blue-600 flex-shrink-0" />
                <div className="h-5 w-px bg-slate-200" />
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                  GATEWAY CONNECTIVITY &amp; RELAY DIAGNOSTICS
                </h3>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                (device?.status || 'ONLINE').toUpperCase() === 'ONLINE'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}>
                {device?.status || 'ONLINE'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-3">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Protocol / Backhaul</span>
                <span className="text-sm font-bold text-blue-700 mt-0.5 block">{device?.communicationType || '--'}</span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Gateway EUI / Network ID</span>
                <span className="text-xs font-mono font-bold text-slate-900 mt-1 block truncate" title={device?.networkIdentity || ''}>
                  {device?.networkIdentity || '--'}
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Health / Data Quality</span>
                <span className="text-sm font-bold text-slate-900 mt-0.5 block">
                  {device?.healthScore ?? 95}% · {device?.dataQualityScore ?? 98.7}%
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Firmware / Hardware</span>
                <span className="text-xs font-bold text-slate-900 mt-1 block">
                  {device?.firmwareVersion || '--'} · {device?.hardwareVersion || '--'}
                </span>
              </div>
            </div>

            {/* Co-located Site Nodes */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                  <Network className="w-4 h-4 text-blue-600" />
                  <span>Co-located Site Nodes ({siteNodes.length})</span>
                </span>
                <span className="text-[11px] text-slate-500">
                  {siteNodes.filter(n => (n.status || 'ONLINE').toUpperCase() === 'ONLINE').length} online
                </span>
              </div>
              <div className="overflow-x-auto max-h-56 overflow-y-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-blue-50/60 border-b border-slate-200">
                    <tr className="text-[10px] uppercase tracking-wider text-slate-600 font-bold">
                      <th className="py-2 px-3">Device</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3">Protocol</th>
                      <th className="py-2 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {categoryLoading ? (
                      <tr>
                        <td colSpan={4} className="py-5 text-center text-slate-400">Checking co-located nodes...</td>
                      </tr>
                    ) : siteNodes.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-5 text-center text-slate-400">
                          No other devices deployed on this gateway&apos;s site or project.
                        </td>
                      </tr>
                    ) : (
                      siteNodes.map(n => (
                        <tr
                          key={n.id}
                          onClick={() => navigate(`/devices/${n.id}`)}
                          className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                        >
                          <td className="py-2 px-3 font-semibold text-blue-600">{n.id}</td>
                          <td className="py-2 px-3 text-slate-700">{n.category || 'Standalone device'}</td>
                          <td className="py-2 px-3 text-slate-500">{n.communicationType || '--'}</td>
                          <td className="py-2 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              (n.status || 'ONLINE').toUpperCase() === 'ONLINE'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}>
                              {n.status || 'ONLINE'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Thermometer className="w-4 h-4 text-amber-500 flex-shrink-0" />
                <span>Enclosure Temperature:</span>
              </div>
              <div className="px-4 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-sm font-bold text-amber-800">
                {hasData && tempVal !== null && tempVal !== undefined
                  ? `${Number(tempVal).toFixed(1)} °C`
                  : '-- °C'}
              </div>
            </div>
          </div>
        ) : (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4">
          {/* Top Header */}
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="text-blue-600 flex-shrink-0">
                <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 20h18" />
                  <path d="M4 20L17 5" />
                  <path d="M15 8.5v5" />
                  <circle cx="15" cy="15.5" r="1.8" fill="currentColor" />
                </svg>
              </div>
              <div className="h-5 w-px bg-slate-200" />
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                LIVE INCLINOMETER &amp; DISPLACEMENT
              </h3>
            </div>
            {hasData ? (
              <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-blue-600 text-white font-semibold text-xs shadow-xs">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>LIVE STREAM</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-100 text-slate-500 font-semibold text-xs border border-slate-200">
                <Radio className="w-3.5 h-3.5" />
                <span>NO DATA</span>
              </div>
            )}
          </div>

          <div className="space-y-4">
            {/* TILT ANGLE */}
            <div>
              <div className="flex items-center gap-2 mb-2.5">
                <Layers className="w-4 h-4 text-slate-800" />
                <span className="text-xs font-bold text-slate-900 tracking-wide uppercase">TILT ANGLE</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-center">
                {/* Tilt X */}
                <div className="relative overflow-hidden p-3.5 sm:p-4 rounded-2xl bg-blue-50/40 border border-blue-100 flex flex-col items-center justify-center min-h-[95px]">
                  <span className="px-3 py-0.5 rounded-full bg-blue-100 text-blue-700 font-bold text-xs tracking-tight">
                    Tilt X
                  </span>
                  <div className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-blue-600 mt-2 tracking-tight">
                    {hasData ? formatSigned(roll, 1) : '--'}
                  </div>
                  <div className="absolute bottom-0 right-0 pointer-events-none opacity-45">
                    <svg className="w-20 h-10" viewBox="0 0 100 50" preserveAspectRatio="none">
                      <path d="M0,50 Q40,15 100,20 L100,50 Z" fill="#93c5fd" />
                    </svg>
                  </div>
                </div>

                {/* Tilt Y */}
                <div className="relative overflow-hidden p-3.5 sm:p-4 rounded-2xl bg-purple-50/40 border border-purple-100 flex flex-col items-center justify-center min-h-[95px]">
                  <span className="px-3 py-0.5 rounded-full bg-purple-100 text-purple-700 font-bold text-xs tracking-tight">
                    Tilt Y
                  </span>
                  <div className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-purple-700 mt-2 tracking-tight">
                    {hasData ? formatSigned(pitch, 1) : '--'}
                  </div>
                  <div className="absolute bottom-0 right-0 pointer-events-none opacity-45">
                    <svg className="w-20 h-10" viewBox="0 0 100 50" preserveAspectRatio="none">
                      <path d="M0,50 Q40,15 100,20 L100,50 Z" fill="#d8b4fe" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            {/* X / Y DISPLACEMENT (MM) */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <Move className="w-4 h-4 text-slate-800" />
                  <span className="text-xs font-bold text-slate-900 tracking-wide uppercase">X / Y DISPLACEMENT (MM)</span>
                </div>
                <span className="text-xs font-medium text-slate-500">
                  Total: <strong className="text-slate-800">{totalDisp.toFixed(1)} mm</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-center">
                {/* DX */}
                <div className="relative overflow-hidden p-3.5 rounded-2xl bg-blue-50/40 border border-blue-100 flex flex-col items-center justify-center min-h-[85px]">
                  <span className="px-3 py-0.5 rounded-full bg-blue-100 text-blue-700 font-bold text-xs">
                    DX
                  </span>
                  <div className="flex items-baseline mt-1">
                    <span className="text-xl sm:text-2xl font-extrabold text-blue-600 tracking-tight">
                      {xDisp.toFixed(1)}
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-slate-700 ml-1 font-sans">mm</span>
                  </div>
                </div>

                {/* DY */}
                <div className="relative overflow-hidden p-3.5 rounded-2xl bg-amber-50/40 border border-amber-100 flex flex-col items-center justify-center min-h-[85px]">
                  <span className="px-3 py-0.5 rounded-full bg-amber-100 text-amber-700 font-bold text-xs">
                    DY
                  </span>
                  <div className="flex items-baseline mt-1">
                    <span className="text-xl sm:text-2xl font-extrabold text-amber-600 tracking-tight">
                      {yDisp.toFixed(1)}
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-slate-700 ml-1 font-sans">mm</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Ambient Temperature Row */}
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900 font-sans">
                <Thermometer className="w-5 h-5 text-amber-500 flex-shrink-0" />
                <span>Ambient Temperature:</span>
              </div>
              <div className="px-5 py-2 rounded-2xl bg-[#fef9c3] border border-amber-200/90 text-sm sm:text-base font-bold text-amber-950 shadow-2xs">
                {hasData && tempVal !== null && tempVal !== undefined
                  ? `${Number(tempVal).toFixed(1)} °C`
                  : '-- °C'}
              </div>
            </div>

            {/* Event Type & Event Sequence */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-slate-100">
              {/* Event Type */}
              <div className="rounded-xl border border-indigo-100/90 bg-indigo-50/40 p-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-indigo-100 text-indigo-600 flex-shrink-0">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block">
                      Event Type
                    </span>
                    <span className="text-sm sm:text-base font-extrabold text-indigo-700">
                      {eventType || motionClassification || 'NORMAL'}
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-100 text-indigo-700 border border-indigo-200/60">
                  {hasData ? 'Active Flag' : '--'}
                </span>
              </div>

              {/* Event Sequence */}
              <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-white text-blue-600 border border-slate-200 flex-shrink-0 shadow-2xs">
                    <Radio className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block">
                      Event Sequence
                    </span>
                    <span className="text-sm sm:text-base font-extrabold text-slate-900">
                      {hasData ? `#${eventSequence}` : '--'}
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white text-slate-700 border border-slate-200 shadow-2xs">
                  Sequence Count
                </span>
              </div>
            </div>
          </div>
        </div>
        )}

        {/* RIGHT SIDE: IN ONE CARD (Location Map + Device Image + Sampling Config) */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-4">
          {/* Top row inside card: Location Map (small size) & Device Image (small size) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DeviceLocationMap device={device} deviceId={deviceId} d={d} />
            <DeviceImageSection
              device={device}
              deviceId={deviceId}
              onUpload={handleModalImageUpload}
              onRemove={handleModalImageRemove}
              uploading={uploadingImage}
              removing={removingImage}
            />
          </div>

          {/* Underneath in the same card: Device Sampling & Configuration */}
          <DeviceSamplingConfigSection device={device} d={d} embedded={true} />
        </div>
      </div>

      {/* Row 2: Unified Interactive Time-Series Chart (Line / Area / Bar + Metric Switcher) */}
      <UnifiedTelemetryChart
        telemetryHistory={telemetryHistory}
        loading={loading}
        deviceCategory={deviceCategory}
      />

      {/* Row 3: Dedicated Device Historical Telemetry Data Table */}
      <div className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
              HISTORICAL TELEMETRY LOGS • <span className="text-blue-600">{deviceId}</span> ({filteredRows.length} Records)
            </span>
            <div className="flex items-center gap-1 text-[10px] text-blue-600 font-semibold">
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              {/* <span>AUTO SYNC (1m)</span> */}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                placeholder="Filter logs..."
                value={tableSearch}
                onChange={e => {
                  setTableSearch(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-8 pr-3 py-1 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 w-40 sm:w-56"
              />
            </div>
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs rounded-xl border border-slate-200 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-600" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
              {isHealthView ? (
                <tr className="uppercase text-[10px] tracking-wider text-slate-600 font-bold">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3 text-emerald-700">Battery</th>
                  <th className="py-2.5 px-3 text-blue-700">Signal (CSQ)</th>
                  <th className="py-2.5 px-3 text-amber-700">Enclosure Temp (°C)</th>
                  <th className="py-2.5 px-3 text-indigo-700">State</th>
                  <th className="py-2.5 px-3 text-center">Health</th>
                </tr>
              ) : (
                <tr className="uppercase text-[10px] tracking-wider text-slate-600 font-bold">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3 text-indigo-700">Classification</th>
                  <th className="py-2.5 px-3 text-indigo-600">Event Type</th>
                  <th className="py-2.5 px-3 text-red-700">Rockfall Alarm / Seq</th>
                  <th className="py-2.5 px-3 text-blue-700">Tilt X (°)</th>
                  <th className="py-2.5 px-3 text-purple-700">Tilt Y (°)</th>
                  <th className="py-2.5 px-3 text-cyan-700">X Disp (mm)</th>
                  <th className="py-2.5 px-3 text-amber-700">Y Disp (mm)</th>
                  <th className="py-2.5 px-3 text-pink-700">Total Disp (mm)</th>
                  <th className="py-2.5 px-3 text-amber-800">Vib Peak (g)</th>
                  <th className="py-2.5 px-3 text-orange-700">Temp (°C)</th>
                  <th className="py-2.5 px-3 text-center">Stability</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={isHealthView ? 6 : 12} className="py-8 text-center text-slate-400 text-xs">
                    {loading ? 'Fetching telemetry logs for this device...' : 'No telemetry records found for this period.'}
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r, i) => (
                  isHealthView ? (
                    <tr key={i} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2 px-3 text-slate-600 font-medium font-sans">
                        {r.fullTime || r.time}
                      </td>
                      <td className="py-2 px-3 text-emerald-700 font-semibold">
                        {formatBatteryPercentage(r.battery ?? r.batteryVoltage)}
                      </td>
                      <td className="py-2 px-3 text-blue-700 font-semibold">
                        {formatCSQPercentage(r.signalStrength ?? r.signal)}
                      </td>
                      <td className="py-2 px-3 text-amber-700 font-semibold">
                        {r.temp !== null && r.temp !== undefined ? `${Number(r.temp).toFixed(1)} °C` : '--'}
                      </td>
                      <td className="py-2 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          {r.motionClassification || 'ONLINE'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-center font-sans">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${r.stabilityClass}`}>
                          {r.stability}
                        </span>
                      </td>
                    </tr>
                  ) : (
                  <tr key={i} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2 px-3 text-slate-600 font-medium font-sans">
                      {r.fullTime || r.time}
                    </td>
                    <td className="py-2 px-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        r.motionClassification === 'ROCKFALL'
                          ? 'bg-red-100 text-red-800'
                          : r.motionClassification === 'LANDSLIDE'
                          ? 'bg-amber-100 text-amber-800'
                          : r.motionClassification === 'HUMAN_TOUCH'
                          ? 'bg-blue-100 text-blue-800'
                          : r.motionClassification === 'AIR_WIND'
                          ? 'bg-teal-100 text-teal-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {r.motionClassification || 'STABLE'}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-800 font-semibold text-[11px]">
                      {r.eventType || r.motionClassification || 'NORMAL'}
                    </td>
                    <td className="py-2 px-3 text-slate-700 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${r.alarmActive || r.rockfallAlarm?.active ? 'bg-red-600 animate-pulse' : 'bg-emerald-500'}`} />
                        <span>{r.rockfallSequence !== null && r.rockfallSequence !== undefined ? `Seq #${r.rockfallSequence}` : (r.sequence !== null && r.sequence !== undefined ? `Seq #${r.sequence}` : 'Seq #0')}</span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-blue-700 font-bold">
                      {formatSigned(r.xTilt ?? r.deltaX, 1)}
                    </td>
                    <td className="py-2 px-3 text-purple-700 font-bold">
                      {formatSigned(r.yTilt ?? r.deltaY, 1)}
                    </td>
                    <td className="py-2 px-3 text-cyan-700 font-semibold">
                      {(r.xDisp ?? 0).toFixed(1)} mm
                    </td>
                    <td className="py-2 px-3 text-amber-700 font-semibold">
                      {(r.yDisp ?? 0).toFixed(1)} mm
                    </td>
                    <td className="py-2 px-3 text-pink-700 font-bold">
                      {(r.totalDisp ?? 0).toFixed(1)} mm
                    </td>
                    <td className="py-2 px-3 text-amber-800">
                      {r.vibPeak !== null && r.vibPeak !== undefined ? `${Number(r.vibPeak).toFixed(2)} g` : '--'}
                    </td>
                    <td className="py-2 px-3 text-orange-700">
                      {r.temp !== null && r.temp !== undefined ? `${Number(r.temp).toFixed(1)} °C` : '--'}
                    </td>
                    <td className="py-2 px-3 text-center font-sans">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${r.stabilityClass}`}>
                        {r.stability}
                      </span>
                    </td>
                  </tr>
                  )
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
            <span className="text-slate-500">
              Page {currentPage} of {totalPages} ({filteredRows.length} total entries)
            </span>
            <div className="flex items-center gap-1">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal: Complete Device Configuration & Applied Parameters */}
      {configModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 font-sans">
          <div className="w-full max-w-2xl max-h-[92vh] rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-blue-50/30">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-100/80 text-blue-700">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Configure Device {deviceId}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">Sampling intervals, physical dimensions &amp; multi-priority hazard thresholds</p>
                </div>
              </div>
              <button onClick={() => setConfigModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg cursor-pointer transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveConfig} className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-xs flex-1 bg-slate-50/40">
              {/* Card 0: Hardware Installation Photo */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Camera className="w-4 h-4 text-indigo-600" />
                    <h4 className="text-sm font-bold text-slate-800">Hardware Installation Photo</h4>
                  </div>
                  <span className="text-[11px] text-slate-400">Upload to server</span>
                </div>
                <div className="flex items-center gap-3.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                  {device?.imageUrl ? (
                    <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 bg-white shadow-2xs flex-shrink-0">
                      <img
                        src={formatAssetUrl(device.imageUrl)}
                        alt="Hardware Unit"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-20 h-20 rounded-xl border-2 border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400 shadow-2xs flex-shrink-0">
                      <Camera className="w-6 h-6 text-slate-300 mb-0.5" />
                      <span className="text-[9px] font-bold text-slate-400 uppercase">No Image</span>
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <label className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer ${uploadingImage ? 'opacity-60 pointer-events-none' : ''}`}>
                        {uploadingImage ? (
                          <>
                            <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            <span>Uploading to server...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-3.5 h-3.5" />
                            <span>{device?.imageUrl ? 'Replace Image' : 'Upload Image'}</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleModalImageUpload}
                          disabled={uploadingImage}
                        />
                      </label>
                      {device?.imageUrl && (
                        <button
                          type="button"
                          onClick={handleModalImageRemove}
                          disabled={removingImage}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{removingImage ? 'Removing...' : 'Remove Image'}</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Physical site installation photo. Stored in server <code className="text-slate-700 font-semibold">/uploads/device_image/</code> and saved in database.
                    </p>
                  </div>
                </div>
              </div>

              {/* Card 1: Timing & Physical Parameters */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs space-y-3">
                <h4 className="text-sm font-bold text-slate-800">Timing &amp; Physical Parameters</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Upload Interval (Min)</label>
                    <input
                      type="number"
                      required
                      min="1"
                      max="1440"
                      value={configForm.sleep_count}
                      onChange={e => setConfigForm({ ...configForm, sleep_count: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 15m</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Wake Sampling (Sec)</label>
                    <input
                      type="number"
                      required
                      min="1"
                      max="3600"
                      value={configForm.wake_count}
                      onChange={e => setConfigForm({ ...configForm, wake_count: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 30s</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Gauge Length (mm)</label>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={configForm.gaugeLength_mm}
                      onChange={e => setConfigForm({ ...configForm, gaugeLength_mm: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">L for ΔDisp (1000)</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Sampling Rate (Hz)</label>
                    <input
                      type="number"
                      step="10"
                      min="10"
                      max="1000"
                      value={configForm.samplingRateHz}
                      onChange={e => setConfigForm({ ...configForm, samplingRateHz: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">LSM6DSO: 400Hz</span>
                  </div>
                </div>
              </div>

              {/* Card 1B: Acquisition & Communication Profile */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs space-y-3">
                <h4 className="text-sm font-bold text-slate-800">Acquisition &amp; Communication Profile</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Sampling Interval (sec)</label>
                    <input
                      type="number"
                      min="1"
                      value={configForm.samplingIntervalSeconds}
                      onChange={e => setConfigForm({ ...configForm, samplingIntervalSeconds: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Transmission Interval (sec)</label>
                    <input
                      type="number"
                      min="1"
                      value={configForm.transmissionIntervalSeconds}
                      onChange={e => setConfigForm({ ...configForm, transmissionIntervalSeconds: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Payload Decoder</label>
                    <select
                      value={configForm.payloadDecoder}
                      onChange={e => setConfigForm({ ...configForm, payloadDecoder: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="GNX GEO8 v1">GNX GEO8 v1</option>
                      <option value="Custom decoder">Custom decoder</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Network Region</label>
                    <select
                      value={configForm.networkRegion}
                      onChange={e => setConfigForm({ ...configForm, networkRegion: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="IN865">IN865</option>
                      <option value="EU868">EU868</option>
                      <option value="US915">US915</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Activation</label>
                    <select
                      value={configForm.activationMode}
                      onChange={e => setConfigForm({ ...configForm, activationMode: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="OTAA">OTAA</option>
                      <option value="ABP">ABP</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Power Source</label>
                    <select
                      value={configForm.powerSource}
                      onChange={e => setConfigForm({ ...configForm, powerSource: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="Solar + battery">Solar + battery</option>
                      <option value="Battery">Battery</option>
                      <option value="External DC">External DC</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Channel Profile</label>
                    <select
                      value={configForm.channelProfile}
                      onChange={e => setConfigForm({ ...configForm, channelProfile: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="8 × VW inputs">8 × VW inputs</option>
                      <option value="Model-defined">Model-defined</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Card 2: Priority 1: Rockfall Thresholds (m/s²) */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-800">Priority 1: Rockfall Thresholds (m/s²)</h4>
                  <span className="text-xs font-bold text-red-600">rockfallAlarm</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ON Threshold (Trigger peak)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={configForm.rockfall_on}
                      onChange={e => setConfigForm({ ...configForm, rockfall_on: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 12.0 m/s²</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">OFF Threshold (Recovery)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={configForm.rockfall_off}
                      onChange={e => setConfigForm({ ...configForm, rockfall_off: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 3.0 m/s²</span>
                  </div>
                </div>
              </div>

              {/* Card 3: Priority 2: Landslide Thresholds (deg & duration) */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-800">Priority 2: Landslide Thresholds (deg &amp; duration)</h4>
                  <span className="text-xs font-bold text-amber-600">Continuous Angle Drift</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ON Angle (°)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={configForm.landslide_on}
                      onChange={e => setConfigForm({ ...configForm, landslide_on: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 15.0°</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">OFF Angle (°)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={configForm.landslide_off}
                      onChange={e => setConfigForm({ ...configForm, landslide_off: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 5.0°</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Duration (Sec)</label>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={configForm.landslide_seconds}
                      onChange={e => setConfigForm({ ...configForm, landslide_seconds: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 5s</span>
                  </div>
                </div>
              </div>

              {/* Card 4: Priority 3: Human Touch Vibration Thresholds (m/s²) */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-800">Priority 3: Human Touch Vibration Thresholds (m/s²)</h4>
                  <span className="text-xs font-bold text-blue-600">Transient Touch</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ON Peak Threshold</label>
                    <input
                      type="number"
                      step="0.1"
                      value={configForm.human_touch_on}
                      onChange={e => setConfigForm({ ...configForm, human_touch_on: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 5.0 m/s²</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">OFF Peak Threshold</label>
                    <input
                      type="number"
                      step="0.1"
                      value={configForm.human_touch_off}
                      onChange={e => setConfigForm({ ...configForm, human_touch_off: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 1.5 m/s²</span>
                  </div>
                </div>
              </div>

              {/* Card 5: Priority 4: Air / Wind Disturbance Thresholds */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-800">Priority 4: Air / Wind Disturbance Thresholds</h4>
                  <span className="text-xs font-bold text-teal-600">Low-Frequency Wind Gusts</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ON (m/s²)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={configForm.air_wind_on}
                      onChange={e => setConfigForm({ ...configForm, air_wind_on: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 0.8</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">OFF (m/s²)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={configForm.air_wind_off}
                      onChange={e => setConfigForm({ ...configForm, air_wind_off: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 0.25</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Duration (Sec)</label>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={configForm.air_wind_seconds}
                      onChange={e => setConfigForm({ ...configForm, air_wind_seconds: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 12s</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Settle (Sec)</label>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={configForm.normal_seconds}
                      onChange={e => setConfigForm({ ...configForm, normal_seconds: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="block text-[11px] text-slate-400 mt-1">Default: 10s</span>
                  </div>
                </div>
              </div>

              {/* Card 6: Zero Reference Calibration (Tare Offset) */}
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-xs flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                    <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0" />
                    <span>Zero Reference Calibration (Tare Offset)</span>
                  </div>
                  <p className="text-xs text-indigo-900/80">
                    When enabled, marks current mounting angle as zero reference (Δθ = 0.000° datum)
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(configForm.calibrate)}
                  onChange={e => setConfigForm({ ...configForm, calibrate: e.target.checked })}
                  className="w-5 h-5 text-indigo-600 border-slate-300 rounded cursor-pointer shrink-0"
                />
              </div>

              {/* Card 7: Serial Debug Stream (*DBG) */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <h4 className="text-sm font-bold text-slate-900">Serial Debug Stream (*DBG)</h4>
                  <p className="text-xs text-slate-500">Enable 1-second compact UART sensor line</p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(configForm.debug)}
                  onChange={e => setConfigForm({ ...configForm, debug: e.target.checked })}
                  className="w-5 h-5 text-blue-600 border-slate-300 rounded cursor-pointer shrink-0"
                />
              </div>

              {/* Card 8: Operational State */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Device Operational State</h4>
                  <p className="text-xs text-slate-500">Enable or disable sensor device telemetry tracking</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configForm.status !== 'DISABLED' && configForm.status !== 'OFFLINE'}
                    onChange={e => setConfigForm({ ...configForm, status: e.target.checked ? 'ONLINE' : 'DISABLED' })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                  <span className="ml-2 text-xs font-bold text-slate-700">
                    {configForm.status !== 'DISABLED' && configForm.status !== 'OFFLINE' ? 'ONLINE' : 'DISABLED'}
                  </span>
                </label>
              </div>

              {/* Action Bar */}
              <div className="pt-3 flex items-center justify-between gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 font-medium cursor-pointer hover:bg-slate-100 transition-colors"
                >
                  Reset Defaults
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfigModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-medium cursor-pointer hover:bg-slate-100 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Sliders className="w-4 h-4" />
                    <span>Deploy Configuration</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
