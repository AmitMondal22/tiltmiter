import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { getDigitalTwin, getSites, getDevices, getInstruments } from '../api/apiClient';
import { mergeDevicesAndInstruments } from '../utils/twinSensorHelper';
import { useAuth } from '../context/AuthContext';
import DigitalTwinGlbViewer from '../components/DigitalTwinGlbViewer';

export default function DigitalTwinViewerPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user: currentUser } = useAuth();

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const isOrgAdmin = currentUser?.role === 'ORG_ADMIN';
  const canEdit = isSuperAdmin || isOrgAdmin || !currentUser?.role;

  const initialTwin = location.state?.twin || null;
  const [twin, setTwin] = useState(initialTwin);
  const [sitesList, setSitesList] = useState([]);
  const [devicesList, setDevicesList] = useState([]);
  const [instrumentsList, setInstrumentsList] = useState([]);
  const [loading, setLoading] = useState(!initialTwin);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let mounted = true;
    const twinPromise = initialTwin && String(initialTwin.id) === String(id)
      ? Promise.resolve({ digitalTwin: initialTwin })
      : getDigitalTwin(id);

    Promise.all([
      twinPromise,
      getSites().catch(() => ({ sites: [] })),
      getDevices().catch(() => ({ devices: [] })),
      getInstruments().catch(() => ({ instruments: [] })),
    ])
      .then(([twinRes, sitesRes, devRes, instRes]) => {
        if (!mounted) return;
        const resolvedTwin = twinRes?.digitalTwin || twinRes?.twin || (twinRes?.id ? twinRes : null);
        if (!resolvedTwin) {
          setErrorMsg('Digital Twin not found.');
        } else {
          setTwin(resolvedTwin);
        }
        setSitesList(Array.isArray(sitesRes?.sites) ? sitesRes.sites : []);
        setDevicesList(Array.isArray(devRes?.devices) ? devRes.devices : []);
        setInstrumentsList(Array.isArray(instRes?.instruments) ? instRes.instruments : []);
      })
      .catch((err) => {
        if (!mounted) return;
        setErrorMsg(err?.message || 'Failed to load Digital Twin.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [id, initialTwin]);

  // Poll live telemetry for devices & instruments only while the 3D viewer route is open
  useEffect(() => {
    if (!twin?.id) return undefined;
    let active = true;
    const poll = () => {
      Promise.all([
        getDevices().catch(() => null),
        getInstruments().catch(() => null),
      ]).then(([devRes, instRes]) => {
        if (!active) return;
        if (Array.isArray(devRes?.devices)) setDevicesList(devRes.devices);
        if (Array.isArray(instRes?.instruments)) setInstrumentsList(instRes.instruments);
      });
    };
    const timer = setInterval(poll, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [twin?.id]);

  const combinedSensorsList = useMemo(
    () => mergeDevicesAndInstruments(devicesList, instrumentsList),
    [devicesList, instrumentsList]
  );

  if (loading) {
    return (
      <div className="h-[calc(100vh-110px)] flex items-center justify-center bg-white border border-slate-200 rounded-2xl text-xs text-slate-500 font-medium">
        Loading 3D Digital Twin...
      </div>
    );
  }

  if (errorMsg || !twin) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
        <div className="text-sm font-semibold text-slate-800">{errorMsg || 'Digital Twin not found'}</div>
        <button
          type="button"
          onClick={() => navigate('/digital-twin')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Digital Twins
        </button>
      </div>
    );
  }

  return (
    <DigitalTwinGlbViewer
      key={`${twin.id}:${twin.glbUrl || ''}`}
      twin={twin}
      allDevices={combinedSensorsList}
      sites={sitesList}
      canEdit={canEdit}
      onBack={() => navigate('/digital-twin')}
      onTwinUpdated={(updated) => setTwin(updated)}
    />
  );
}
