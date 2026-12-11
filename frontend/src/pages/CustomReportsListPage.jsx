import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Clock,
  Database,
  Eye,
  FileDown,
  FileSpreadsheet,
  MapPin,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  collectCustomReportSnapshot,
  deleteCustomReport,
  getCustomReportRows,
  getCustomReports,
  updateCustomReport,
} from '../api/apiClient';
import { resolveSelectedColumnDefs } from '../utils/customReportColumns';
import { formatFullDateTime } from '../utils/dateHelper';
import { exportCustomReportPDF } from '../utils/reportPdfExporter';

export default function CustomReportsListPage() {
  const navigate = useNavigate();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await getCustomReports();
      setReports(Array.isArray(res?.reports) ? res.reports : []);
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to load custom reports.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    getCustomReports()
      .then((res) => {
        if (!cancelled) {
          setReports(Array.isArray(res?.reports) ? res.reports : []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFeedback({ type: 'error', text: err?.message || 'Failed to load custom reports.' });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter((r) =>
      [r.name, r.projectName, r.siteName, r.locationField, r.description]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [reports, search]);

  const handleToggleActive = async (report) => {
    setBusyId(`toggle-${report.id}`);
    try {
      const res = await updateCustomReport(report.id, { isActive: !report.isActive });
      if (res?.report) {
        setReports((prev) => prev.map((r) => (r.id === report.id ? res.report : r)));
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to update schedule status.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleCollectNow = async (report) => {
    setBusyId(`collect-${report.id}`);
    setFeedback(null);
    try {
      const res = await collectCustomReportSnapshot(report.id);
      if (res?.report) {
        setReports((prev) => prev.map((r) => (r.id === report.id ? res.report : r)));
      }
      setFeedback({
        type: 'success',
        text: `Captured ${res?.insertedCount || 0} snapshot rows into "${report.name}".`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to collect snapshot.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleExportPdf = async (report) => {
    setBusyId(`pdf-${report.id}`);
    try {
      const res = await getCustomReportRows(report.id, { all: true });
      const rows = res?.rows || [];
      if (rows.length === 0) {
        alert('No collected rows exist for this report yet. Click Collect Now or wait for its scheduled time.');
        return;
      }
      const columnDefs = resolveSelectedColumnDefs(report.selectedColumns);
      await exportCustomReportPDF({ report, rows, columnDefs });
    } catch (err) {
      alert(err?.message || 'Failed to export custom report PDF.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (report) => {
    if (!window.confirm(`Delete custom report "${report.name}" and all its collected snapshot rows?`)) {
      return;
    }
    setBusyId(`del-${report.id}`);
    try {
      await deleteCustomReport(report.id);
      setReports((prev) => prev.filter((r) => r.id !== report.id));
      setFeedback({ type: 'success', text: `Deleted custom report "${report.name}".` });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to delete custom report.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4 font-sans text-slate-800">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-900 flex items-center justify-center shadow-2xs">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-950 tracking-tight">
              Custom Scheduled Reports
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Configure PostgreSQL scheduled report tables by project, site, location, devices, sensors &amp; IST collection time
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center p-1 bg-slate-50 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => navigate('/reports')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Standard Reports</span>
            </button>
            <button
              type="button"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-blue-600 shadow-xs border border-slate-200/80 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Custom Reports</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigate('/reports/custom/new')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 !text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5 !text-white" />
            <span className="!text-white">Create Custom Report</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Refresh Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search custom reports by name, project, site, or location..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
          />
        </div>
        <button
          type="button"
          onClick={loadReports}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Configured Custom Report Tables Directory */}
      <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-700">
                <th className="py-3 px-3 text-left w-10">#</th>
                <th className="py-3 px-3 text-left">Report Table</th>
                <th className="py-3 px-3 text-left">Project / Site</th>
                <th className="py-3 px-3 text-left">Location Field</th>
                <th className="py-3 px-3 text-left">Devices &amp; Sensors</th>
                <th className="py-3 px-3 text-left">Daily Time (IST)</th>
                <th className="py-3 px-3 text-left">Last Collected</th>
                <th className="py-3 px-3 text-center">Rows</th>
                <th className="py-3 px-3 text-center">Schedule</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400 text-xs font-medium">
                    Loading configured custom report tables...
                  </td>
                </tr>
              ) : filteredReports.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-14 text-center space-y-3">
                    <div className="text-slate-500 font-semibold text-sm">
                      No custom scheduled report tables found.
                    </div>
                    <p className="text-xs text-slate-400">
                      Create a report table to schedule daily automatic snapshots for selected devices and sensors.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/reports/custom/new')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 !text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 !text-white" />
                      <span className="!text-white">Create First Custom Report</span>
                    </button>
                  </td>
                </tr>
              ) : (
                filteredReports.map((r, idx) => {
                  const devCount = Array.isArray(r.deviceIds) ? r.deviceIds.length : 0;
                  const senCount = Array.isArray(r.sensorIds) ? r.sensorIds.length : 0;
                  const times = Array.isArray(r.collectionTimes) ? r.collectionTimes : [];
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-slate-500">{idx + 1}</td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-950 text-[13px]">{r.name}</div>
                        {r.description && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                            {r.description}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{r.projectName || 'All Projects'}</div>
                        <div className="text-[11px] text-slate-500">{r.siteName || 'All Sites'}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="inline-flex items-center gap-1 text-slate-700 font-medium">
                          <MapPin className="w-3 h-3 text-blue-600 shrink-0" />
                          <span>{r.locationField || '--'}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[10.5px]">
                            {devCount} Device{devCount === 1 ? '' : 's'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 font-bold text-[10.5px]">
                            {senCount} Sensor{senCount === 1 ? '' : 's'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1 flex-wrap">
                          {times.map((t) => (
                            <span
                              key={t}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono font-bold text-[10.5px]"
                            >
                              <Clock className="w-2.5 h-2.5 text-slate-500" />
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {r.lastCollectedAt ? formatFullDateTime(r.lastCollectedAt) : 'Pending'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-900 font-mono font-bold text-[11px]">
                          {r.rowCount ?? 0}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          disabled={busyId === `toggle-${r.id}`}
                          onClick={() => handleToggleActive(r)}
                          className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer transition-colors ${
                            r.isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-500 border border-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          {r.isActive ? 'ACTIVE' : 'PAUSED'}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/reports/custom/${r.id}`)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 !text-white text-[11px] font-bold cursor-pointer"
                            title="Open dynamic data table"
                          >
                            <Eye className="w-3.5 h-3.5 !text-white" />
                            <span className="!text-white">View Data</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `collect-${r.id}`}
                            onClick={() => handleCollectNow(r)}
                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 text-emerald-700 cursor-pointer disabled:opacity-50"
                            title="Capture snapshot right now"
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `pdf-${r.id}`}
                            onClick={() => handleExportPdf(r)}
                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 text-blue-700 cursor-pointer disabled:opacity-50"
                            title="Download report PDF"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/reports/custom/${r.id}/edit`)}
                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                            title="Edit report configuration"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `del-${r.id}`}
                            onClick={() => handleDelete(r)}
                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-rose-600 cursor-pointer disabled:opacity-50"
                            title="Delete report configuration"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
