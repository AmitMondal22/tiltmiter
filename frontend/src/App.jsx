import React, { useState, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import { PageSkeleton } from './components/SkeletonLoader';
import { AuthProvider, useAuth } from './context/AuthContext';
import { InstrumentationProvider } from './context/InstrumentationContext';
import { getDevices } from './api/apiClient';
import { Menu } from 'lucide-react';

// Eagerly loaded critical pages
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';

// Lazy loaded feature pages for bundle size optimization & fast initial page load
const OrganizationsPage = lazy(() => import('./pages/OrganizationsPage'));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage'));
const SitesPage = lazy(() => import('./pages/SitesPage'));
const SiteDetailPage = lazy(() => import('./pages/SiteDetailPage'));
const StructuresPage = lazy(() => import('./pages/StructuresPage'));
const StructureDetailPage = lazy(() => import('./pages/StructureDetailPage'));
const DevicesPage = lazy(() => import('./pages/DevicesPage'));
const DeviceAllocationPage = lazy(() => import('./pages/DeviceAllocationPage'));
const DeviceConfigurationPage = lazy(() => import('./pages/DeviceConfigurationPage'));
const DeviceDetailPage = lazy(() => import('./pages/DeviceDetailPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const TrendsPage = lazy(() => import('./pages/TrendsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const CustomReportsListPage = lazy(() => import('./pages/CustomReportsListPage'));
const CustomReportBuilderPage = lazy(() => import('./pages/CustomReportBuilderPage'));
const CustomReportViewerPage = lazy(() => import('./pages/CustomReportViewerPage'));
const AlarmsPage = lazy(() => import('./pages/AlarmsPage'));
const TicketsPage = lazy(() => import('./pages/TicketsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const InstrumentRegistrationPage = lazy(() => import('./pages/instrumentation/InstrumentRegistrationPage'));
const ChannelMappingPage = lazy(() => import('./pages/instrumentation/ChannelMappingPage'));
const CalibrationUnitsPage = lazy(() => import('./pages/instrumentation/CalibrationUnitsPage'));
const InstallationLocationPage = lazy(() => import('./pages/instrumentation/InstallationLocationPage'));
const TestingCommissioningPage = lazy(() => import('./pages/instrumentation/TestingCommissioningPage'));
const KmlMappingPage = lazy(() => import('./pages/KmlMappingPage'));
const DigitalTwinPage = lazy(() => import('./pages/DigitalTwinPage'));
const DigitalTwinFormPage = lazy(() => import('./pages/DigitalTwinFormPage'));
const DigitalTwinViewerPage = lazy(() => import('./pages/DigitalTwinViewerPage'));

// Sleek skeleton fallback component for lazy-loaded route transitions
function PageLoader() {
  return <PageSkeleton />;
}

function MainLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [devices, setDevices] = useState([]);
  const [currentDevice, setCurrentDevice] = useState(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('inclinox_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  // Dashboard and Digital Twin stay in their original light design
  const isExcludedThemeRoute =
    location.pathname === '/' ||
    location.pathname === '/dashboard' ||
    location.pathname.startsWith('/digital-twin');
  const effectiveTheme = isExcludedThemeRoute ? 'light' : theme;

  const toggleTheme = () => {
    setTheme(prev => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('inclinox_theme', next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const isDark = effectiveTheme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.body.style.backgroundColor = isDark ? '#0f172a' : '#f8fafc';
    document.body.style.color = isDark ? '#cbd5e1' : '#0f172a';
  }, [effectiveTheme]);

  // Fetch real database devices from API
  useEffect(() => {
    getDevices()
      .then(data => {
        if (data?.devices?.length) {
          setDevices(data.devices);
          setCurrentDevice(prev => {
            if (!prev) return data.devices[0];
            const stillExists = data.devices.find(d => d.id === prev.id);
            return stillExists || data.devices[0];
          });
        } else {
          setDevices([]);
          setCurrentDevice(null);
        }
      })
      .catch(() => {
        setDevices([]);
        setCurrentDevice(null);
      });
  }, [user]);

  return (
    <div
      className={`h-screen overflow-hidden flex font-sans ${isExcludedThemeRoute
          ? 'bg-[#f8fafc] text-slate-900'
          : `app-theme-scope ${effectiveTheme === 'dark' ? 'dark bg-slate-900 text-slate-200' : 'bg-[#f8fafc] text-slate-900'}`
        }`}
    >
      {/* Sidebar Navigation */}
      <Sidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        desktopOpen={sidebarOpen}
        onToggleDesktop={() => setSidebarOpen(prev => !prev)}
        user={user}
        logout={logout}
        theme={theme}
        onToggleTheme={toggleTheme}
        isThemeLockedLight={isExcludedThemeRoute}
      />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
        {/* Mobile Hamburger Button */}
        <div className="md:hidden p-3 pb-0 flex items-center justify-between">
          <button
            onClick={() => setMobileSidebarOpen(true)}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shadow-2xs cursor-pointer"
            title="Show Sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Page Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<DashboardPage devices={devices} currentDevice={currentDevice} onSelectDevice={setCurrentDevice} />} />
              <Route path="/dashboard" element={<DashboardPage devices={devices} currentDevice={currentDevice} onSelectDevice={setCurrentDevice} />} />
              <Route path="/digital-twin" element={<DigitalTwinPage />} />
              <Route path="/digital-twin/new" element={<DigitalTwinFormPage />} />
              <Route path="/digital-twin/:id/edit" element={<DigitalTwinFormPage />} />
              <Route path="/digital-twin/:id" element={<DigitalTwinViewerPage />} />
              <Route path="/organizations" element={<OrganizationsPage isDark={false} />} />
              <Route path="/projects" element={<ProjectsPage isDark={false} />} />
              <Route path="/sites" element={<SitesPage isDark={false} />} />
              <Route path="/sites/:siteId" element={<SiteDetailPage />} />
              <Route path="/locations" element={<SitesPage isDark={false} />} />
              <Route path="/locations/:siteId" element={<SiteDetailPage />} />
              <Route path="/structures" element={<StructuresPage isDark={false} />} />
              <Route path="/structures/:structureId" element={<StructureDetailPage />} />
              <Route path="/assets" element={<StructuresPage isDark={false} />} />
              <Route path="/assets/:structureId" element={<StructureDetailPage />} />
              <Route path="/devices" element={<DevicesPage isDark={false} />} />
              <Route path="/devices/registration" element={<DevicesPage isDark={false} />} />
              <Route path="/devices/allocation" element={<DeviceAllocationPage />} />
              <Route path="/devices/configuration" element={<DeviceConfigurationPage />} />
              <Route path="/devices/:deviceId" element={<DeviceDetailPage />} />
              <Route path="/users" element={<UsersPage isDark={false} />} />
              <Route path="/trends" element={<TrendsPage isDark={false} />} />
              <Route path="/history" element={<TrendsPage isDark={false} />} />

              <Route path="/reports" element={<ReportsPage currentDevice={currentDevice} isDark={false} />} />
              <Route path="/reports/custom" element={<CustomReportsListPage />} />
              <Route path="/reports/custom/new" element={<CustomReportBuilderPage />} />
              <Route path="/reports/custom/:id/edit" element={<CustomReportBuilderPage />} />
              <Route path="/reports/custom/:id" element={<CustomReportViewerPage />} />

              <Route path="/alarms" element={<AlarmsPage isDark={false} />} />
              <Route path="/alerts" element={<AlarmsPage isDark={false} />} />
              <Route path="/tickets" element={<TicketsPage />} />
              <Route path="/incidents" element={<TicketsPage />} />
              <Route path="/instrumentation/registration" element={<InstrumentRegistrationPage />} />
              <Route path="/instrumentation/channel-mapping" element={<ChannelMappingPage />} />
              <Route path="/instrumentation/calibration" element={<CalibrationUnitsPage />} />
              <Route path="/instrumentation/installation" element={<InstallationLocationPage />} />
              <Route path="/instrumentation/commissioning" element={<TestingCommissioningPage />} />
              <Route path="/kml-mapping" element={<KmlMappingPage />} />
              <Route path="/zero-readings" element={<Navigate to="/devices" replace />} />
              <Route path="/zero" element={<Navigate to="/devices" replace />} />
              <Route path="/zero-calibration" element={<Navigate to="/devices" replace />} />
              <Route path="/calibration" element={<Navigate to="/devices" replace />} />
              <Route path="/settings" element={<SettingsPage isDark={false} />} />
              <Route path="/login" element={<Navigate to="/" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </div>
      </main>
    </div>
  );
}

function AppContent() {
  const { user, token, loading: authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center font-sans bg-slate-50 text-slate-900">
        <div className="flex items-center gap-3 font-semibold text-sm">
          <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <span>Loading platform...</span>
        </div>
      </div>
    );
  }

  if (!user && !token) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return <MainLayout />;
}

export default function App() {
  return (
    <AuthProvider>
      <InstrumentationProvider>
        <Router>
          <AppContent />
        </Router>
      </InstrumentationProvider>
    </AuthProvider>
  );
}
