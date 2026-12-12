import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Box,
  Building2,
  FolderTree,
  FolderKanban,
  MapPin,
  Layers,
  Cpu,
  Users,
  BarChart2,
  FileText,
  FileSpreadsheet,
  Database,
  Bell,
  TicketCheck,
  Settings,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Gauge,
  Network,
  SlidersHorizontal,
  CheckSquare,
  Globe,
  Sliders,
  PlusSquare,
  Sun,
  Moon
} from 'lucide-react';
import appLogo from '../assets/logo/logo250x150.png';
import appLogoDark from '../assets/logo/logo250x150-dark.png';
import { formatAssetUrl } from '../api/apiClient';

const TOP_NAV_ITEMS = [
  { id: 'dashboard', path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'digital-twin', path: '/digital-twin', label: 'Digital Twin', icon: Box },
  { id: 'organizations', path: '/organizations', label: 'Organizations', icon: Building2, minRole: 'ORG_ADMIN' },
];

const PROJECT_SITE_SECTION = {
  id: 'project-site-section',
  label: 'Project & Site',
  icon: FolderKanban,
  items: [
    { id: 'projects', path: '/projects', label: 'Projects', icon: FolderTree },
    { id: 'locations', path: '/sites', label: 'Locations / Sites', icon: MapPin },
  ],
};

const DEVICES_SECTION = {
  id: 'devices-section',
  label: 'Devices',
  icon: Cpu,
  items: [
    { id: 'device-registration', path: '/devices/registration', label: 'Device Registration', icon: PlusSquare },
    { id: 'device-allocation', path: '/devices/allocation', label: 'Device Allocation', icon: Network },
    { id: 'device-configuration', path: '/devices/configuration', label: 'Device Configuration', icon: Sliders },
  ],
};

const INSTRUMENTATION_SECTION = {
  id: 'instrumentation-section',
  label: 'Instrumentation',
  icon: Gauge,
  items: [
    { id: 'inst-registration', path: '/instrumentation/registration', label: 'Instrument Registration', icon: Gauge },
    { id: 'inst-channels', path: '/instrumentation/channel-mapping', label: 'Channel Mapping', icon: Network },
    { id: 'inst-calibration', path: '/instrumentation/calibration', label: 'Calibration & Units', icon: SlidersHorizontal },
    { id: 'inst-installation', path: '/instrumentation/installation', label: 'Installation & Location', icon: MapPin },
    { id: 'inst-commissioning', path: '/instrumentation/commissioning', label: 'Testing & Commissioning', icon: CheckSquare },
  ],
};

const MID_NAV_ITEMS = [
  { id: 'assets', path: '/structures', label: 'Assets', icon: Layers },
  { id: 'users', path: '/users', label: 'Manage Users', icon: Users, minRole: 'ORG_ADMIN' },
  { id: 'trends', path: '/trends', label: 'Historical Data', icon: BarChart2 },
];

const REPORTS_SECTION = {
  id: 'reports-section',
  label: 'Reports',
  icon: FileText,
  items: [
    { id: 'reports-standard', path: '/reports', label: 'Telemetry & Tickets', icon: FileSpreadsheet },
    { id: 'reports-custom-list', path: '/reports/custom', label: 'Custom Report Tables', icon: Database },
    { id: 'reports-custom-new', path: '/reports/custom/new', label: 'Create Custom Report', icon: PlusSquare },
  ],
};

const BOTTOM_NAV_ITEMS = [
  { id: 'alarms', path: '/alarms', label: 'Alert & Notifications', icon: Bell, badge: '5' },
  { id: 'tickets', path: '/tickets', label: 'Tickets & Incidents', icon: TicketCheck },
  { id: 'settings', path: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({
  mobileOpen,
  onCloseMobile,
  desktopOpen = true,
  onToggleDesktop,
  user,
  logout,
  theme = 'light',
  onToggleTheme,
  isThemeLockedLight = false,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [projectSiteOpen, setProjectSiteOpen] = useState(true);
  const [devicesOpen, setDevicesOpen] = useState(true);
  const [instrumentationOpen, setInstrumentationOpen] = useState(true);
  const [reportsOpen, setReportsOpen] = useState(true);

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isOrgAdmin = user?.role === 'ORG_ADMIN';

  const getRoleLabel = (role) => {
    switch (role) {
      case 'SUPER_ADMIN': return 'Super Administrator';
      case 'ORG_ADMIN': return 'Organization Admin';
      case 'PROJECT_MANAGER':
      case 'PROJECT_ADMIN': return 'Project Manager';
      case 'SITE_ADMIN': return 'Site Administrator';
      case 'SITE_USER': return 'Site Operator';
      case 'TECHNICIAN': return 'Technician';
      case 'VIEWER': return 'Viewer';
      default: return role || 'Operator';
    }
  };

  const getInitials = (name, username) => {
    const target = name || username || 'AD';
    const parts = target.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return target.slice(0, 2).toUpperCase();
  };

  const canAccess = (item) => {
    if (!item.minRole) return true;
    if (item.minRole === 'SUPER_ADMIN') return isSuperAdmin;
    if (item.minRole === 'ORG_ADMIN') return isSuperAdmin || isOrgAdmin;
    return true;
  };

  const isItemActive = (item) =>
    location.pathname === item.path ||
    (item.path === '/' && (location.pathname === '' || location.pathname === '/dashboard')) ||
    (item.path === '/digital-twin' && location.pathname.startsWith('/digital-twin')) ||
    (item.path === '/projects' && location.pathname.startsWith('/projects')) ||
    (item.path === '/sites' && (location.pathname.startsWith('/sites') || location.pathname.startsWith('/locations'))) ||
    (item.path === '/structures' && (location.pathname.startsWith('/structures') || location.pathname.startsWith('/assets'))) ||
    (item.path === '/kml-mapping' && location.pathname.startsWith('/kml-mapping')) ||
    (item.path === '/devices/registration' && (location.pathname === '/devices' || location.pathname.startsWith('/devices/registration') || (location.pathname.startsWith('/devices/') && !location.pathname.startsWith('/devices/configuration') && !location.pathname.startsWith('/devices/allocation')))) ||
    (item.path === '/devices/allocation' && location.pathname.startsWith('/devices/allocation')) ||
    (item.path === '/devices/configuration' && location.pathname.startsWith('/devices/configuration')) ||
    (item.path.startsWith('/instrumentation/') && location.pathname.startsWith(item.path)) ||
    (item.path === '/trends' && (location.pathname.startsWith('/trends') || location.pathname.startsWith('/history'))) ||
    (item.path === '/reports' && location.pathname === '/reports') ||
    (item.path === '/reports/custom/new' && location.pathname === '/reports/custom/new') ||
    (item.path === '/reports/custom' && (location.pathname === '/reports/custom' || (location.pathname.startsWith('/reports/custom/') && location.pathname !== '/reports/custom/new'))) ||
    (item.path === '/alarms' && (location.pathname.startsWith('/alarms') || location.pathname.startsWith('/alerts'))) ||
    (item.path === '/tickets' && (location.pathname.startsWith('/tickets') || location.pathname.startsWith('/incidents'))) ||
    (item.path === '/users' && location.pathname.startsWith('/users')) ||
    (item.path === '/settings' && location.pathname.startsWith('/settings'));

  const isCompact = !desktopOpen && !mobileOpen;
  const projectSiteHasActive = PROJECT_SITE_SECTION.items.some(isItemActive);
  const devicesHasActive = DEVICES_SECTION.items.some(isItemActive);
  const instrumentationHasActive = INSTRUMENTATION_SECTION.items.some(isItemActive);
  const reportsHasActive = REPORTS_SECTION.items.some(isItemActive);

  const renderNavButton = (item, nested = false) => {
    const Icon = item.icon;
    const active = isItemActive(item);

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          navigate(item.path);
          onCloseMobile?.();
        }}
        title={item.label}
        className={`w-full flex items-center ${isCompact
          ? 'justify-center px-2 py-2.5 relative'
          : `justify-between ${nested ? 'pl-6 pr-3 py-2' : 'px-3.5 py-2.5'}`
          } rounded-xl text-xs font-medium transition-all cursor-pointer ${active
            ? 'bg-blue-50 text-blue-600 font-semibold dark:bg-blue-500/15 dark:text-blue-400'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800/70'
          }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'}`} />
          {!isCompact && <span className="truncate">{item.label}</span>}
        </div>
        {!isCompact && item.badge && (
          <span className="px-1.5 py-0.2 rounded-full bg-red-50 text-red-600 border border-red-200 text-[10px] font-semibold">
            {item.badge}
          </span>
        )}
        {isCompact && item.badge && (
          <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-red-500" />
        )}
      </button>
    );
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 backdrop-blur-xs md:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed md:static inset-y-0 left-0 z-50 h-screen overflow-hidden flex flex-col justify-between border-r border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-[#0b0c0e] text-slate-800 dark:text-zinc-200 transition-all duration-200 select-none ${mobileOpen ? 'translate-x-0 w-64 shadow-2xl' : '-translate-x-full md:translate-x-0'
          } ${desktopOpen ? 'md:w-64' : 'md:w-[72px]'
          }`}
      >
        {/* Top Logo & Platform Title + Desktop Show/Hide Icon Button */}
        <div className={`${isCompact ? 'p-3' : 'p-4 pb-3'} border-b border-slate-100 dark:border-zinc-800 flex flex-col items-center justify-center w-full relative`}>
          {onToggleDesktop && (
            <button
              type="button"
              onClick={onToggleDesktop}
              className={`hidden md:flex items-center justify-center p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-blue-600 dark:hover:text-zinc-100 hover:bg-blue-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer ${isCompact ? '' : 'absolute top-2.5 right-2.5'
                }`}
              title={desktopOpen ? 'Show Icons Only' : 'Show Full Sidebar'}
            >
              {desktopOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </button>
          )}
          {!isCompact && (() => {
            const activeDefaultLogo = theme === 'dark' ? appLogoDark : appLogo;
            return (
              <>
                <div className="w-full flex items-center justify-center">
                  <img
                    src={
                      isSuperAdmin
                        ? activeDefaultLogo
                        : (formatAssetUrl(user?.Organization?.logoUrl) ||
                          formatAssetUrl(user?.organizationLogo) ||
                          formatAssetUrl(localStorage.getItem('tiltmeter_org_logo')) ||
                          activeDefaultLogo)
                    }
                    alt={isSuperAdmin ? 'Platform Logo' : (user?.Organization?.name || 'Organization Logo')}
                    onError={(e) => {
                      if (e.currentTarget.src !== activeDefaultLogo) {
                        e.currentTarget.src = activeDefaultLogo;
                      }
                    }}
                    className="w-full max-h-16 object-contain transition-all"
                  />
                </div>
                {!isSuperAdmin && (user?.Organization?.name || localStorage.getItem('tiltmeter_org_name')) && (
                  <div className="mt-2 text-[10px] font-black tracking-wide text-slate-600 dark:text-zinc-400 uppercase text-center truncate max-w-full px-2">
                    {user?.Organization?.name || localStorage.getItem('tiltmeter_org_name')}
                  </div>
                )}
              </>
            );
          })()}
        </div>

        {/* Navigation Menu with Sections */}
        <nav className={`flex-1 ${isCompact ? 'px-2' : 'px-3'} py-2 space-y-1 overflow-y-auto`}>
          {TOP_NAV_ITEMS.filter(canAccess).map(item => renderNavButton(item))}

          {/* Project & Site Section (/projects, /sites) */}
          <div className="pt-1.5 pb-1">
            {isCompact ? (
              <div className="border-y border-slate-100 dark:border-zinc-800 py-1.5 my-1 space-y-1" title="Project & Site">
                {PROJECT_SITE_SECTION.items.map(item => renderNavButton(item))}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-100 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/70 p-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => setProjectSiteOpen(prev => !prev)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${projectSiteHasActive ? 'text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-500/15 font-semibold' : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100/70 dark:hover:bg-zinc-800/80'
                    }`}
                >
                  <span className="flex items-center gap-3">
                    <PROJECT_SITE_SECTION.icon className={`w-4 h-4 ${projectSiteHasActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-zinc-400'}`} />
                    <span>{PROJECT_SITE_SECTION.label}</span>
                  </span>
                  {projectSiteOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {projectSiteOpen && (
                  <div className="space-y-0.5 pt-0.5">
                    {PROJECT_SITE_SECTION.items.map(item => renderNavButton(item, true))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Devices Section (/devices/registration, /devices/configuration) */}
          <div className="pb-1">
            {isCompact ? (
              <div className="border-b border-slate-100 dark:border-zinc-800 pb-1.5 mb-1 space-y-1" title="Devices">
                {DEVICES_SECTION.items.map(item => renderNavButton(item))}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-100 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/70 p-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => setDevicesOpen(prev => !prev)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${devicesHasActive ? 'text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-500/15 font-semibold' : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100/70 dark:hover:bg-zinc-800/80'
                    }`}
                >
                  <span className="flex items-center gap-3">
                    <DEVICES_SECTION.icon className={`w-4 h-4 ${devicesHasActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-zinc-400'}`} />
                    <span>{DEVICES_SECTION.label}</span>
                  </span>
                  {devicesOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {devicesOpen && (
                  <div className="space-y-0.5 pt-0.5">
                    {DEVICES_SECTION.items.map(item => renderNavButton(item, true))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Instrumentation Section */}
          <div className="pb-1">
            {isCompact ? (
              <div className="border-b border-slate-100 dark:border-zinc-800 pb-1.5 mb-1 space-y-1" title="Instrumentation">
                {INSTRUMENTATION_SECTION.items.map(item => renderNavButton(item))}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-100 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/70 p-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => setInstrumentationOpen(prev => !prev)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${instrumentationHasActive ? 'text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-500/15 font-semibold' : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100/70 dark:hover:bg-zinc-800/80'
                    }`}
                >
                  <span className="flex items-center gap-3">
                    <INSTRUMENTATION_SECTION.icon className={`w-4 h-4 ${instrumentationHasActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-zinc-400'}`} />
                    <span>{INSTRUMENTATION_SECTION.label}</span>
                  </span>
                  {instrumentationOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {instrumentationOpen && (
                  <div className="space-y-0.5 pt-0.5">
                    {INSTRUMENTATION_SECTION.items.map(item => renderNavButton(item, true))}
                  </div>
                )}
              </div>
            )}
          </div>

          {MID_NAV_ITEMS.filter(canAccess).map(item => renderNavButton(item))}

          {/* Reports Section (/reports, /reports/custom, /reports/custom/new) */}
          <div className="pt-1 pb-1">
            {isCompact ? (
              <div className="border-y border-slate-100 dark:border-zinc-800 py-1.5 my-1 space-y-1" title="Reports">
                {REPORTS_SECTION.items.map(item => renderNavButton(item))}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-100 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/70 p-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => setReportsOpen(prev => !prev)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${reportsHasActive ? 'text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-500/15 font-semibold' : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100/70 dark:hover:bg-zinc-800/80'
                    }`}
                >
                  <span className="flex items-center gap-3">
                    <REPORTS_SECTION.icon className={`w-4 h-4 ${reportsHasActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-zinc-400'}`} />
                    <span>{REPORTS_SECTION.label}</span>
                  </span>
                  {reportsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {reportsOpen && (
                  <div className="space-y-0.5 pt-0.5">
                    {REPORTS_SECTION.items.map(item => renderNavButton(item, true))}
                  </div>
                )}
              </div>
            )}
          </div>

          {BOTTOM_NAV_ITEMS.filter(canAccess).map(item => renderNavButton(item))}
        </nav>

        {/* Bottom Section: Theme Toggle, System Operational Card & User Card */}
        <div className={`${isCompact ? 'p-2' : 'p-3'} border-t border-slate-100 dark:border-zinc-800 space-y-2`}>
          {/* Light / Dark Theme Mode Toggle */}
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              title={
                isThemeLockedLight
                  ? `Theme preference: ${theme === 'dark' ? 'Dark' : 'Light'} (Dashboard & Digital Twin stay in Light Mode)`
                  : theme === 'dark'
                  ? 'Switch to Light Mode'
                  : 'Switch to Dark Mode'
              }
              className={`w-full flex items-center ${isCompact ? 'justify-center p-2' : 'justify-between px-2.5 py-2'} rounded-xl bg-slate-50 dark:bg-zinc-900/70 border border-slate-100 dark:border-zinc-800 hover:bg-slate-100/80 dark:hover:bg-zinc-800 transition-colors cursor-pointer`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${
                  theme === 'dark'
                    ? 'bg-zinc-800 text-amber-300'
                    : 'bg-amber-50 text-amber-600'
                }`}>
                  {theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                </div>
                {!isCompact && (
                  <div className="text-left min-w-0">
                    <div className="text-[11px] font-semibold text-slate-900 dark:text-zinc-100 leading-tight">
                      {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
                    </div>
                    <div className="text-[9px] text-slate-500 dark:text-zinc-400 leading-tight truncate">
                      {isThemeLockedLight ? 'Light fixed on this page' : 'Click to switch theme'}
                    </div>
                  </div>
                )}
              </div>
              {!isCompact && (
                <span
                  className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                    theme === 'dark' ? 'bg-blue-600 justify-end' : 'bg-slate-200 justify-start'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full bg-white shadow-2xs" />
                </span>
              )}
            </button>
          )}

          {/* System Status Operational Card */}
          <div
            title="System Status: All Systems Operational"
            className={`flex items-center ${isCompact ? 'justify-center p-2' : 'gap-2.5 p-2.5'} rounded-xl bg-slate-50 dark:bg-zinc-900/70 border border-slate-100 dark:border-zinc-800`}
          >
            <div className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
              <CheckCircle className="w-3.5 h-3.5" />
            </div>
            {!isCompact && (
              <div>
                <div className="text-[11px] font-semibold text-slate-900 dark:text-zinc-100 leading-tight">System Status</div>
                <div className="text-[9px] text-slate-500 dark:text-zinc-400 font-normal leading-tight">All Systems Operational</div>
              </div>
            )}
          </div>

          {/* User Profile Card with Sign Out */}
          <div
            onClick={logout}
            title="Click to Sign Out"
            className={`flex items-center ${isCompact ? 'justify-center p-2' : 'justify-between p-2'} rounded-xl border border-slate-100 dark:border-zinc-800 hover:bg-red-50/50 dark:hover:bg-red-950/25 hover:border-red-100 dark:hover:border-red-900/40 cursor-pointer transition-colors group`}
          >
            {isCompact ? (
              <LogOut className="w-4 h-4 text-slate-500 dark:text-slate-400 group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors" />
            ) : (
              <>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 font-semibold text-xs flex items-center justify-center flex-shrink-0">
                    {getInitials(user?.fullName, user?.username)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {user?.fullName || user?.username || 'Operator User'}
                    </div>
                    <div className="text-[9px] text-blue-600 dark:text-blue-400 font-medium truncate">
                      {getRoleLabel(user?.role)}
                    </div>
                  </div>
                </div>
                <LogOut className="w-3.5 h-3.5 text-slate-400 group-hover:text-red-600 dark:group-hover:text-red-400 flex-shrink-0 transition-colors" />
              </>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
