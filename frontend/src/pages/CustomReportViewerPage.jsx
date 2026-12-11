import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileDown,
  MapPin,
  Pencil,
  Play,
  RefreshCw,
} from 'lucide-react';
import {
  collectCustomReportSnapshot,
  getCustomReportRows,
} from '../api/apiClient';
import { resolveSelectedColumnDefs } from '../utils/customReportColumns';
import { formatFullDateTime } from '../utils/dateHelper';
import { exportCustomReportPDF } from '../utils/reportPdfExporter';

export default function CustomReportViewerPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [report, setReport] = useState(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [deviceFilter, setDeviceFilter] = useState('ALL');
  const [sensorFilter, setSensorFilter] = useState('ALL');

  const [loading, setLoading] = useState(true);
  const [collecting, setCollecting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const fetchRows = useCallback(async (targetPage = page) => {
    setLoading(true);
    try {
      const res = await getCustomReportRows(id, {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        deviceId: deviceFilter !== 'ALL' ? deviceFilter : undefined,
        sensorId: sensorFilter !== 'ALL' ? sensorFilter : undefined,
        page: targetPage,
        limit: 25,
      });
      setReport(res?.report || null);
      setRows(Array.isArray(res?.rows) ? res.rows : []);
      setTotal(Number(res?.total) || 0);
      setTotalPages(Math.max(1, Number(res?.totalPages) || 1));
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to load custom report data.' });
    } finally {
      setLoading(false);
    }
  }, [id, fromDate, toDate, deviceFilter, sensorFilter, page]);

  useEffect(() => {
    let cancelled = false;
    getCustomReportRows(id, {
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      deviceId: deviceFilter !== 'ALL' ? deviceFilter : undefined,
      sensorId: sensorFilter !== 'ALL' ? sensorFilter : undefined,
      page,
      limit: 25,
    })
      .then((res) => {
        if (cancelled) return;
        setReport(res?.report || null);
        setRows(Array.isArray(res?.rows) ? res.rows : []);
        setTotal(Number(res?.total) || 0);
        setTotalPages(Math.max(1, Number(res?.totalPages) || 1));
      })
      .catch((err) => {
        if (!cancelled) {
          setFeedback({ type: 'error', text: err?.message || 'Failed to load custom report data.' });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, fromDate, toDate, deviceFilter, sensorFilter, page]);

  const columnDefs = useMemo(
    () => resolveSelectedColumnDefs(report?.selectedColumns),
    [report?.selectedColumns]
  );

  const handleCollectNow = async () => {
    setCollecting(true);
    setFeedback(null);
    try {
      const res = await collectCustomReportSnapshot(id);
      setFeedback({
        type: 'success',
        text: `Captured ${res?.insertedCount || 0} snapshot rows into this table.`,
      });
      setPage(1);
      await fetchRows(1);
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to collect snapshot.' });
    } finally {
      setCollecting(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      const res = await getCustomReportRows(id, {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        deviceId: deviceFilter !== 'ALL' ? deviceFilter : undefined,
        sensorId: sensorFilter !== 'ALL' ? sensorFilter : undefined,
        all: true,
      });
      const allRows = res?.rows || [];
      if (allRows.length === 0) {
        alert('No rows available to export.');
        return;
      }

      const headers = [
        'Collected_At_IST',
        'Source',
        'Device',
        'Sensor',
        'Sensor_Type',
        ...columnDefs.map((c) => c.label.replace(/,/g, '')),
      ].join(',');

      const csvLines = allRows.map((r) =>
        [
          `"${formatFullDateTime(r.collectedAt || r.created_at)}"`,
          `"${r.source || 'SCHEDULED'}"`,
          `"${r.deviceName ? `${r.deviceName} (${r.deviceId})` : (r.deviceId || '--')}"`,
          `"${r.sensorId || '--'}"`,
          `"${r.sensorType || '--'}"`,
          ...columnDefs.map((c) => `"${String(c.format(r)).replace(/"/g, '""')}"`),
        ].join(',')
      );

      const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers, ...csvLines].join('\n');
      const link = document.createElement('a');
      link.href = encodeURI(csvContent);
      const safeName = String(report?.name || 'custom_report').replace(/[^a-zA-Z0-9_-]/g, '_');
      link.download = `${safeName}_custom_report.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      alert(err?.message || 'Failed to export CSV.');
    }
  };

  const handleExportPDF = async () => {
    setExportingPdf(true);
    try {
      const res = await getCustomReportRows(id, {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        deviceId: deviceFilter !== 'ALL' ? deviceFilter : undefined,
        sensorId: sensorFilter !== 'ALL' ? sensorFilter : undefined,
        all: true,
      });
      const allRows = res?.rows || [];
      if (allRows.length === 0) {
        alert('No rows available to export.');
        return;
      }
      await exportCustomReportPDF({
        report,
        rows: allRows,
        columnDefs,
        fromDate,
        toDate,
      });
    } catch (err) {
      alert(err?.message || 'Failed to generate PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  const deviceOptions = Array.isArray(report?.deviceIds) ? report.deviceIds : [];
  const sensorOptions = Array.isArray(report?.sensorIds) ? report.sensorIds : [];
  const timesList = Array.isArray(report?.collectionTimes) ? report.collectionTimes : [];

  return (
    <div className="space-y-4 font-sans text-slate-800">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/reports/custom')}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer shrink-0"
            title="Back to Custom Reports"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-950 tracking-tight truncate">
              {report?.name || 'Custom Report Data Table'}
            </h2>
            <div className="flex items-center gap-3 flex-wrap text-xs text-slate-500 font-medium mt-0.5">
              <span>{report?.projectName || 'All Projects'} / {report?.siteName || 'All Sites'}</span>
              {report?.locationField && (
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <MapPin className="w-3 h-3 text-blue-600" />
                  {report.locationField}
                </span>
              )}
              {timesList.length > 0 && (
                <span className="inline-flex items-center gap-1 font-mono text-blue-700 font-bold">
                  <Clock className="w-3 h-3" />
                  {timesList.map((t) => `${t} IST`).join(', ')}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => navigate(`/reports/custom/${id}/edit`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Edit Table</span>
          </button>
          <button
            type="button"
            disabled={collecting}
            onClick={handleCollectNow}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{collecting ? 'Collecting...' : 'Collect Now'}</span>
          </button>
          <button
            type="button"
            disabled={exportingPdf}
            onClick={handleExportPDF}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
          >
            {exportingPdf ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
            <span>{exportingPdf ? 'Generating...' : 'Export PDF'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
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

      {/* Filter Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 rounded-2xl border border-slate-200/90 bg-white shadow-2xs text-xs items-end">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
            <Calendar className="w-3 h-3 text-slate-400" />
            <span>From Date</span>
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
            <Calendar className="w-3 h-3 text-slate-400" />
            <span>To Date</span>
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Device Filter</label>
          <select
            value={deviceFilter}
            onChange={(e) => {
              setDeviceFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900"
          >
            <option value="ALL">All Devices ({deviceOptions.length})</option>
            {deviceOptions.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Sensor Filter</label>
          <select
            value={sensorFilter}
            onChange={(e) => {
              setSensorFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900"
          >
            <option value="ALL">All Sensors ({sensorOptions.length})</option>
            {sensorOptions.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center justify-between lg:justify-end gap-2">
          <span className="text-[11px] font-mono text-slate-500">
            {total} total row{total === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            onClick={() => fetchRows(page)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Dynamic Data Table */}
      <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-blue-600 !text-white font-extrabold uppercase text-[10.5px] tracking-wider">
                <th className="py-2.5 px-3 text-left whitespace-nowrap !text-white">Collected At (IST)</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap !text-white">Source</th>
                <th className="py-2.5 px-3 text-left whitespace-nowrap !text-white">Device</th>
                <th className="py-2.5 px-3 text-left whitespace-nowrap !text-white">Sensor</th>
                {columnDefs.map((c) => (
                  <th key={c.key} className="py-2.5 px-3 text-left whitespace-nowrap !text-white">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-[11px] text-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={4 + columnDefs.length} className="py-12 text-center text-slate-400 font-sans text-xs">
                    Loading custom report snapshots from PostgreSQL...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={4 + columnDefs.length} className="py-12 text-center text-slate-400 font-sans text-xs">
                    No collected snapshots match the current filter. Click &ldquo;Collect Now&rdquo; to capture a snapshot immediately.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3 font-sans font-semibold text-slate-900 whitespace-nowrap">
                      {formatFullDateTime(r.collectedAt || r.created_at)}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-sans ${
                          r.source === 'SCHEDULED'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {r.source || 'SCHEDULED'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                      {r.deviceName ? `${r.deviceName} (${r.deviceId})` : (r.deviceId || '--')}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                      {r.sensorId ? `${r.sensorId} · ${r.sensorType || 'Sensor'}` : '--'}
                    </td>
                    {columnDefs.map((c) => (
                      <td key={c.key} className="py-2.5 px-3 whitespace-nowrap font-semibold">
                        {c.format(r)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs">
            <span className="text-slate-500 font-medium text-[11px]">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 text-slate-600" />
              </button>
              <span className="px-2 py-1 font-mono font-bold text-slate-800 text-xs">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4 text-slate-600" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
