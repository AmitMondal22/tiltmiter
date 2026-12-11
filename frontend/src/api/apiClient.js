const envApiUrl = import.meta.env?.VITE_API_BASE_URL;
const protocol = typeof window !== 'undefined' ? window.location.protocol : 'http:';
const hostname = typeof window !== 'undefined' ? (window.location.hostname || 'localhost') : 'localhost';
const isDevLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const port = isDevLocal ? '5001' : (typeof window !== 'undefined' && window.location.port ? window.location.port : '');
// Connect directly to local backend + local PostgreSQL (port 5001 in local dev)
export const API_BASE_URL = envApiUrl
  ? (envApiUrl.endsWith('/') ? envApiUrl.slice(0, -1) : envApiUrl)
  : `${protocol}//${hostname}${port ? `:${port}` : ''}/api`;

// Deployed/proxy base URL commented out for local backend + PostgreSQL development
// export const API_BASE_URL = isDevLocal && typeof window !== 'undefined'
//   ? `${window.location.origin}/api`
//   : 'https://tiltmeter-api.iotblitz.in/api';

export const SERVER_BASE_URL = API_BASE_URL.replace(/\/api$/, '');

export const formatAssetUrl = (url) => {
  if (!url) return null;
  // If it's an absolute URL, data URL, blob, or frontend Vite asset, return as is
  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('data:') ||
    url.startsWith('blob:') ||
    url.startsWith('/src/') ||
    url.startsWith('src/') ||
    url.startsWith('/assets/') ||
    url.startsWith('assets/') ||
    url.includes('/assets/logo') ||
    url.includes('logo250x150') ||
    url.includes('logo.png')
  ) {
    return url;
  }

  // Only prefix backend server url if it is an uploaded file path
  if (url.startsWith('/uploads/') || url.startsWith('uploads/')) {
    const cleanPath = url.startsWith('/') ? url : `/${url}`;
    return `${SERVER_BASE_URL}${cleanPath}`;
  }

  return url;
};

export const getWsUrl = (path = '/api/ws/telemetry') => {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;

  if (import.meta.env?.VITE_WS_URL) {
    const wsEnv = import.meta.env.VITE_WS_URL.trim();
    try {
      const parsedEnv = new URL(wsEnv);
      return `${parsedEnv.protocol}//${parsedEnv.host}${cleanPath}`;
    } catch (e) {
      return `${wsEnv.endsWith('/') ? wsEnv.slice(0, -1) : wsEnv}${cleanPath}`;
    }
  }

  // If API_BASE_URL is defined, derive WS url directly from it
  if (API_BASE_URL && (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://'))) {
    try {
      const parsed = new URL(API_BASE_URL);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${parsed.host}${cleanPath}`;
    } catch (e) { }
  }

  const wsProtocol = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const portPart = isDevLocal ? ':5001' : (window.location.port && window.location.port !== '80' && window.location.port !== '443' ? `:${window.location.port}` : '');
  return `${wsProtocol}//${hostname}${portPart}${cleanPath}`;
};

let isRefreshing = false;
let refreshSubscribers = [];

function subscribeTokenRefresh(cb) {
  refreshSubscribers.push(cb);
}

function onRefreshed(token) {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
}

// Retrieve current JWT authentication token
export async function getValidAuthToken() {
  return localStorage.getItem('tiltmeter_jwt_token') || null;
}

// Automatic Refresh Token Handler
async function refreshAccessToken() {
  const refreshToken = localStorage.getItem('tiltmeter_refresh_token');
  if (refreshToken) {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      const data = await response.json();
      if (response.ok && data.accessToken) {
        localStorage.setItem('tiltmeter_jwt_token', data.accessToken);
        if (data.refreshToken) {
          localStorage.setItem('tiltmeter_refresh_token', data.refreshToken);
        }
        return data.accessToken;
      }
    } catch (e) {
      console.warn('[apiClient] Refresh token error:', e);
    }
  }

  // Clear invalid session tokens
  localStorage.removeItem('tiltmeter_jwt_token');
  localStorage.removeItem('tiltmeter_refresh_token');
  localStorage.removeItem('tiltmeter_user');

  throw new Error('Session expired. Please log in again.');
}

// Universal HTTP Request Helper with JWT & Refresh Token interceptor
async function request(endpoint, options = {}, isRetry = false) {
  const token = localStorage.getItem('tiltmeter_jwt_token');

  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    // Handle 401 Token Expiration with Automatic Refresh Retry
    if (response.status === 401 && !isRetry && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh')) {
      if (!isRefreshing) {
        isRefreshing = true;
        try {
          const newAccessToken = await refreshAccessToken();
          isRefreshing = false;
          onRefreshed(newAccessToken);
          return await request(endpoint, options, true);
        } catch (err) {
          isRefreshing = false;
          throw err;
        }
      } else {
        return new Promise((resolve) => {
          subscribeTokenRefresh(async (newToken) => {
            options.headers = { ...options.headers, Authorization: `Bearer ${newToken}` };
            resolve(await request(endpoint, options, true));
          });
        });
      }
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || `API Request failed with status ${response.status}`);
    }
    return data;
  } catch (err) {
    if (err.name === 'TypeError' || err.message?.includes('fetch') || err.message?.includes('Failed to fetch') || err.message?.includes('NetworkError')) {
      console.warn(`[API] Connection refused / network offline to ${API_BASE_URL}${endpoint}`);
      return { ok: false, error: err.message, devices: [], history: [] };
    }
    throw err;
  }
}

// Authentication API
export async function loginUser(username, password) {
  const res = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  if (res.accessToken || res.token) {
    localStorage.setItem('tiltmeter_jwt_token', res.accessToken || res.token);
  }
  if (res.refreshToken) {
    localStorage.setItem('tiltmeter_refresh_token', res.refreshToken);
  }
  if (res.user) {
    localStorage.setItem('tiltmeter_user', JSON.stringify(res.user));
  }
  return res;
}

export async function registerUser(userData) {
  const res = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify(userData),
  });
  if (res.accessToken || res.token) {
    localStorage.setItem('tiltmeter_jwt_token', res.accessToken || res.token);
  }
  if (res.refreshToken) {
    localStorage.setItem('tiltmeter_refresh_token', res.refreshToken);
  }
  if (res.user) {
    localStorage.setItem('tiltmeter_user', JSON.stringify(res.user));
  }
  return res;
}

export async function refreshSession() {
  return await refreshAccessToken();
}

export async function getUserProfile() {
  return await request('/auth/profile');
}

// Multi-tenant Hierarchy APIs
export async function getOrganizations() {
  return await request('/organizations');
}

export async function createOrganization(data) {
  return await request('/organizations', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateOrganization(id, data) {
  return await request(`/organizations/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteOrganization(id) {
  return await request(`/organizations/${id}`, {
    method: 'DELETE',
  });
}

export async function uploadOrganizationLogo(id, logoUrl) {
  return await request(`/organizations/${id}/logo`, {
    method: 'POST',
    body: JSON.stringify({ logoUrl }),
  });
}

export async function deleteOrganizationLogo(id) {
  return await request(`/organizations/${id}/logo`, {
    method: 'DELETE',
  });
}

export async function getOrganizationLogo() {
  return await request('/organizations/logo');
}

export async function getPublicTenantLogo(params = {}) {
  const query = new URLSearchParams(params).toString();
  return await request(`/public/tenant-logo${query ? `?${query}` : ''}`);
}


// Projects API
export async function getProjects() {
  return await request('/projects');
}

export async function createProject(data) {
  return await request('/projects', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateProject(id, data) {
  return await request(`/projects/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteProject(id) {
  return await request(`/projects/${id}`, {
    method: 'DELETE',
  });
}

// Sites & Locations API
export async function getSites() {
  return await request('/sites');
}

export async function createSite(data) {
  return await request('/sites', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateSite(id, data) {
  return await request(`/sites/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteSite(id) {
  return await request(`/sites/${id}`, {
    method: 'DELETE',
  });
}

// Structures & Assets / Barriers API
export async function getStructures() {
  return await request('/structures');
}

export async function getStructure(id) {
  return await request(`/structures/${id}`);
}

export async function createStructure(data) {
  return await request('/structures', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateStructure(id, data) {
  return await request(`/structures/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function updateStructureDeviceLocation(structureId, deviceId, data) {
  return await request(`/structures/${structureId}/devices/${deviceId}/location`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function updateStructureDeviceLocationsBulk(structureId, updates) {
  return await request(`/structures/${structureId}/devices/locations`, {
    method: 'PUT',
    body: JSON.stringify({ updates }),
  });
}

export async function updateStructurePolygon(structureId, polygon, polygonColor = '#7c3aed') {
  return await request(`/structures/${structureId}/polygon`, {
    method: 'PUT',
    body: JSON.stringify({ polygon, polygonColor }),
  });
}

export async function deleteStructure(id) {
  return await request(`/structures/${id}`, {
    method: 'DELETE',
  });
}

// Devices Inventory API
export async function getDevices() {
  return await request('/devices');
}

export async function getDevice(id) {
  return await request(`/devices/${id}`);
}

export async function getDeviceById(id) {
  return await getDevice(id);
}

export async function createDevice(data) {
  return await request('/devices', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateDevice(id, data) {
  return await request(`/devices/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteDevice(id) {
  return await request(`/devices/${id}`, {
    method: 'DELETE',
  });
}

// ─── Device Installation Photo ────────────────────────────────────────────────
export async function uploadDeviceImage(id, imageUrl) {
  return await request(`/devices/${id}/image`, {
    method: 'POST',
    body: JSON.stringify({ imageUrl }),
  });
}

export async function deleteDeviceImage(id) {
  return await request(`/devices/${id}/image`, {
    method: 'DELETE',
  });
}
// ─────────────────────────────────────────────────────────────────────────────

export async function configureDeviceTelemetry(id, config) {
  return await request(`/devices/${id}`, {
    method: 'PUT',
    body: JSON.stringify(config),
  });
}

// ClinoX Reference-Zero Calibration APIs
export async function setDeviceReference(id, referenceData = {}) {
  return await request(`/devices/${id}/set-reference`, {
    method: 'POST',
    body: JSON.stringify(referenceData),
  });
}

export async function resetDeviceReference(id) {
  return await request(`/devices/${id}/reset-reference`, {
    method: 'POST',
  });
}

// Set Tilt and Displacement to 0 (Updating only tilt and displacement data)
export async function zeroDeviceReadings(id, options = {}) {
  await getValidAuthToken();
  return await request(`/devices/${id}/zero-readings`, {
    method: 'POST',
    body: JSON.stringify(options),
  });
}

// Bulk Set Tilt and Displacement to 0 for All or Selected Devices
export async function zeroAllDevicesReadings(options = {}) {
  await getValidAuthToken();
  return await request('/devices/bulk/zero-readings', {
    method: 'POST',
    body: JSON.stringify(options),
  });
}

// Historical Telemetry API
export async function getDeviceTelemetry(deviceId, fromDate, toDate, range) {
  let query = `/telemetry/${deviceId}`;
  const params = new URLSearchParams();
  if (fromDate) params.append('fromDate', fromDate);
  if (toDate) params.append('toDate', toDate);
  if (range) params.append('range', range);
  if (params.toString()) query += `?${params.toString()}`;
  return await request(query);
}

export async function getTelemetryHistory(deviceId, fromDate, toDate, range) {
  return await getDeviceTelemetry(deviceId, fromDate, toDate, range);
}

// Project-wise, Site-wise, Device-wise Reports & Analytics API
export async function getReportsAnalytics(filters = {}) {
  const params = new URLSearchParams();
  if (filters.organizationId) params.append('organizationId', filters.organizationId);
  if (filters.projectId) params.append('projectId', filters.projectId);
  if (filters.siteId) params.append('siteId', filters.siteId);
  if (filters.deviceId) params.append('deviceId', filters.deviceId);
  if (filters.fromDate) params.append('fromDate', filters.fromDate);
  if (filters.toDate) params.append('toDate', filters.toDate);
  const query = params.toString() ? `/reports/analytics?${params.toString()}` : '/reports/analytics';
  return await request(query);
}

// Alarms API
export async function getAlarms(deviceId = null) {
  const query = deviceId ? `/alarms?deviceId=${encodeURIComponent(deviceId)}` : '/alarms';
  return await request(query);
}

// Users Management API
export async function getUsers() {
  return await request('/users');
}

export async function createUser(data) {
  return await request('/users', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateUser(id, data) {
  return await request(`/users/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteUser(id) {
  return await request(`/users/${id}`, {
    method: 'DELETE',
  });
}

// Notifications, SMTP & Multiple Recipient Emails API
export async function getNotificationConfig() {
  return await request('/notifications/config');
}

export async function updateNotificationConfig(config) {
  return await request('/notifications/config', {
    method: 'POST',
    body: JSON.stringify(config),
  });
}

export async function addNotificationRecipient(email) {
  return await request('/notifications/recipients', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function removeNotificationRecipient(email) {
  return await request(`/notifications/recipients/${encodeURIComponent(email)}`, {
    method: 'DELETE',
  });
}

export async function sendTestAlertEmail(email = null) {
  return await request('/notifications/test-email', {
    method: 'POST',
    body: JSON.stringify(email ? { email } : {}),
  });
}

export async function verifySmtpConnection() {
  return await request('/notifications/verify-smtp');
}

// Multi-Device Alert Generation & Dispatch API
export async function generateAlert(payload) {
  return await request('/alarms/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getAlarmDevices() {
  return await request('/alarms/devices');
}

export async function clearAlarms() {
  return await request('/alarms/clear', {
    method: 'DELETE',
  });
}

// Alert Rules CRUD & Hierarchy API
export async function getAlertRules() {
  return await request('/alert-rules');
}

export async function createAlertRule(data) {
  return await request('/alert-rules', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateAlertRule(id, data) {
  return await request(`/alert-rules/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteAlertRule(id) {
  return await request(`/alert-rules/${id}`, {
    method: 'DELETE',
  });
}

export async function triggerAlertRule(id, data = {}) {
  return await request(`/alert-rules/${id}/trigger`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getAlertHierarchy() {
  return await request('/alert-rules/hierarchy');
}

// Tickets & Incidents Management API
export async function getTickets(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') query.append(k, v);
  });
  const qs = query.toString();
  return await request(`/tickets${qs ? `?${qs}` : ''}`);
}

export async function getTicketStats() {
  return await request('/tickets/stats');
}

export async function getTicketsReport(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') query.append(k, v);
  });
  const qs = query.toString();
  return await request(`/reports/tickets${qs ? `?${qs}` : ''}`);
}

export async function getTicket(id) {
  return await request(`/tickets/${id}`);
}

export async function createTicket(data) {
  return await request('/tickets', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function assignTicket(id, data) {
  return await request(`/tickets/${id}/assign`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function resolveTicket(id, data) {
  return await request(`/tickets/${id}/resolve`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function closeTicket(id, data = {}) {
  return await request(`/tickets/${id}/close`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function reopenTicket(id, data = {}) {
  return await request(`/tickets/${id}/reopen`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function addTicketComment(id, data) {
  return await request(`/tickets/${id}/comment`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function deleteTicket(id) {
  return await request(`/tickets/${id}`, {
    method: 'DELETE',
  });
}

export async function clearAllTickets() {
  return await request('/tickets/clear-all', {
    method: 'DELETE',
  });
}

// ─── Digital Twins (3D GLB Models & JSONB Mapped Sensors) ──────────────────────
export async function getDigitalTwins() {
  return await request('/digital-twins');
}

export async function getDigitalTwin(id) {
  return await request(`/digital-twins/${id}`);
}

export async function createDigitalTwin(data) {
  return await request('/digital-twins', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateDigitalTwin(id, data) {
  return await request(`/digital-twins/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function updateDigitalTwinDevices(id, devices) {
  return await request(`/digital-twins/${id}/devices`, {
    method: 'PATCH',
    body: JSON.stringify({ devices }),
  });
}

export async function uploadDigitalTwinGlb(id, file) {
  return await request(`/digital-twins/${id}/glb`, {
    method: 'POST',
    headers: {
      'Content-Type': 'model/gltf-binary',
      'X-File-Name': encodeURIComponent(file?.name || 'model.glb'),
    },
    body: file,
  });
}

export async function deleteDigitalTwin(id) {
  return await request(`/digital-twins/${id}`, {
    method: 'DELETE',
  });
}

// ─── Instrumentation Module API ───────────────────────────────────────────────
export async function getInstruments(siteId = null) {
  const qs = siteId ? `?siteId=${encodeURIComponent(siteId)}` : '';
  return await request(`/instruments${qs}`);
}

export async function createInstrument(data) {
  return await request('/instruments', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateInstrument(id, data) {
  return await request(`/instruments/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function updateInstrumentThresholds(id, thresholds) {
  return await request(`/instruments/${encodeURIComponent(id)}/thresholds`, {
    method: 'PUT',
    body: JSON.stringify(thresholds),
  });
}

export async function deleteInstrument(id) {
  return await request(`/instruments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function getDataloggerChannels(deviceId) {
  return await request(`/dataloggers/${encodeURIComponent(deviceId)}/channels`);
}

export async function updateDataloggerChannels(deviceId, channels) {
  return await request(`/dataloggers/${encodeURIComponent(deviceId)}/channels`, {
    method: 'PUT',
    body: JSON.stringify({ channels }),
  });
}

export async function updateInstrumentCalibration(id, data) {
  return await request(`/instruments/${encodeURIComponent(id)}/calibration`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function updateInstrumentInstallation(id, data) {
  return await request(`/instruments/${encodeURIComponent(id)}/installation`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function updateEquipmentLocation(deviceId, latitude, longitude) {
  return await request(`/equipment/${encodeURIComponent(deviceId)}/location`, {
    method: 'PUT',
    body: JSON.stringify({ latitude, longitude }),
  });
}

export async function getInstrumentCommissioning(id) {
  return await request(`/instruments/${encodeURIComponent(id)}/commissioning`);
}

export async function saveInstrumentCommissioning(id, checks) {
  return await request(`/instruments/${encodeURIComponent(id)}/commissioning`, {
    method: 'POST',
    body: JSON.stringify({ checks }),
  });
}

// Custom Scheduled Reports API
export async function getCustomReports() {
  return await request('/custom-reports');
}

export async function getCustomReport(id) {
  return await request(`/custom-reports/${encodeURIComponent(id)}`);
}

export async function createCustomReport(data) {
  return await request('/custom-reports', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateCustomReport(id, data) {
  return await request(`/custom-reports/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function deleteCustomReport(id) {
  return await request(`/custom-reports/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function getCustomReportRows(id, filters = {}) {
  const params = new URLSearchParams();
  if (filters.fromDate) params.append('fromDate', filters.fromDate);
  if (filters.toDate) params.append('toDate', filters.toDate);
  if (filters.deviceId) params.append('deviceId', filters.deviceId);
  if (filters.sensorId) params.append('sensorId', filters.sensorId);
  if (filters.page) params.append('page', String(filters.page));
  if (filters.limit) params.append('limit', String(filters.limit));
  if (filters.all) params.append('all', 'true');
  const q = params.toString() ? `?${params.toString()}` : '';
  return await request(`/custom-reports/${encodeURIComponent(id)}/rows${q}`);
}

export async function collectCustomReportSnapshot(id) {
  return await request(`/custom-reports/${encodeURIComponent(id)}/collect`, {
    method: 'POST',
  });
}




