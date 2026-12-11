import { formatFullDateTime } from './dateHelper';

const cleanPdfText = (val) =>
  String(val ?? '')
    .replace(/[\u202f\u00a0]/g, ' ')
    .replace(/[^\x20-\x7E\u00B0]/g, ' ')
    .trim();

function drawReportHeader(doc, { metaPairs = [] }) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;

  // Metadata strip at top of page
  let cursorY = 10;
  if (metaPairs.length > 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, cursorY, pageWidth - margin * 2, 11, 2, 2, 'FD');

    const colWidth = (pageWidth - margin * 2) / metaPairs.length;
    metaPairs.forEach((pair, idx) => {
      const x = margin + 4 + idx * colWidth;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(cleanPdfText(`${pair.label}:`), x, cursorY + 4.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(cleanPdfText(pair.value), x, cursorY + 8.8);
    });
    cursorY += 15;
  }

  return cursorY;
}

function drawKpiRow(doc, startY, kpis = []) {
  if (!kpis.length) return startY;
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const gap = 3;
  const totalW = pageWidth - margin * 2;
  const boxW = (totalW - gap * (kpis.length - 1)) / kpis.length;
  const boxH = 14;

  kpis.forEach((item, idx) => {
    const x = margin + idx * (boxW + gap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, startY, boxW, boxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(cleanPdfText(item.label.toUpperCase()), x + 3, startY + 5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    const rgb = item.rgb || [15, 23, 42];
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);
    doc.text(cleanPdfText(item.value), x + 3, startY + 11);
  });

  return startY + boxH + 5;
}

function addPageFooters(doc) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('TiltMeter Structural & Geotechnical Monitoring Platform', 12, pageHeight - 6);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 12, pageHeight - 6, { align: 'right' });
  }
}

export async function exportTelemetryReportPDF({
  reportRows = [],
  stats = {},
  selectedDevice = '',
  deviceName = '',
  siteName = 'All Sites',
  fromDate = '',
  toDate = '',
  paramCategory = 'ALL',
}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  let y = drawReportHeader(doc, {
    title: 'Telemetry & Sensor Data Report',
    subtitle: 'Multi-parameter geotechnical telemetry log and statistical summary',
    metaPairs: [
      { label: 'Device Node', value: deviceName ? `${deviceName} (${selectedDevice})` : selectedDevice || 'Selected Device' },
      { label: 'Site Location', value: siteName || 'All Sites' },
      { label: 'Date Range (IST)', value: `${fromDate} to ${toDate}` },
      { label: 'Parameter View', value: paramCategory },
    ],
  });

  y = drawKpiRow(doc, y, [
    { label: 'Total Readings', value: String(stats.count ?? reportRows.length), rgb: [15, 23, 42] },
    { label: 'Peak Incline', value: `${Number(stats.maxTilt || 0).toFixed(1)}°`, rgb: [126, 34, 206] },
    { label: 'Max Disp', value: `${Number(stats.maxDisp || 0).toFixed(1)} mm`, rgb: [190, 24, 93] },
    { label: 'Peak Vibration', value: `${Number(stats.maxVib || 0).toFixed(1)} g`, rgb: [180, 83, 9] },
    { label: 'Rockfall Alarms', value: String(stats.rockfallAlarmCount ?? 0), rgb: (stats.rockfallAlarmCount || 0) > 0 ? [220, 38, 38] : [15, 23, 42] },
    { label: 'Motion State', value: stats.latestMotionClassification || 'STABLE', rgb: [67, 56, 202] },
  ]);

  const headers = ['Timestamp (IST)', 'Node ID'];
  const showHazards = paramCategory === 'ALL' || paramCategory === 'HAZARDS';
  const showTilt = paramCategory === 'ALL' || paramCategory === 'TILT';
  const showDisp = paramCategory === 'ALL' || paramCategory === 'DISPLACEMENT';
  const showVib = paramCategory === 'ALL' || paramCategory === 'VIBRATION';
  const showEnv = paramCategory === 'ALL' || paramCategory === 'ENVIRONMENT';

  if (showHazards) {
    headers.push('Classification', 'Event Type', 'Rockfall', 'New Event', 'Seq', 'Queue');
  }
  if (showTilt) {
    headers.push('X Tilt (°)', 'Y Tilt (°)', 'Resultant (°)');
  }
  if (showDisp) {
    headers.push('X Disp (mm)', 'Y Disp (mm)', 'Total Disp (mm)');
  }
  if (showVib) {
    headers.push('Accel (g)', 'Vib RMS (g)', 'Vib Peak (g)');
  }
  if (showEnv) {
    headers.push('Temp (°C)', 'Stability');
  }

  const body = reportRows.map((r) => {
    const row = [
      cleanPdfText(formatFullDateTime(r.timestamp || r.time)),
      cleanPdfText(r.deviceId || selectedDevice || '--'),
    ];

    if (showHazards) {
      row.push(
        cleanPdfText(r.motionClassification || 'STABLE'),
        cleanPdfText(r.motionEventType || r.motionClassification || 'STABLE'),
        r.rockfallActive ? 'ACTIVE' : 'OFF',
        r.rockfallNewEvent ? 'YES' : 'NO',
        r.rockfallSequence !== null && r.rockfallSequence !== undefined ? `#${r.rockfallSequence}` : '--',
        r.eventPending ? 'PENDING' : 'SYNCED'
      );
    }
    if (showTilt) {
      row.push(
        r.xTilt !== null && r.xTilt !== undefined ? `${r.xTilt >= 0 ? '+' : ''}${Number(r.xTilt).toFixed(1)}°` : '--',
        r.yTilt !== null && r.yTilt !== undefined ? `${r.yTilt >= 0 ? '+' : ''}${Number(r.yTilt).toFixed(1)}°` : '--',
        r.resultant !== null && r.resultant !== undefined ? `${Number(r.resultant).toFixed(1)}°` : '--'
      );
    }
    if (showDisp) {
      row.push('0.0 mm', '0.0 mm', '0.0 mm');
    }
    if (showVib) {
      row.push(
        r.accMag !== null && r.accMag !== undefined ? Number(r.accMag).toFixed(1) : '--',
        (r.vibRMS ?? r.vibrationRMS) !== null && (r.vibRMS ?? r.vibrationRMS) !== undefined
          ? Number(r.vibRMS ?? r.vibrationRMS).toFixed(1)
          : '--',
        (r.vibPeak ?? r.vibrationPeak) !== null && (r.vibPeak ?? r.vibrationPeak) !== undefined
          ? Number(r.vibPeak ?? r.vibrationPeak).toFixed(1)
          : '--'
      );
    }
    if (showEnv) {
      const d = parseFloat(r.totalDisp || r.totalDisplacement || 0);
      const status = d >= 15 ? 'CRITICAL' : d >= 5 ? 'WARNING' : 'NORMAL';
      const tempVal = r.temperature ?? r.temp;
      row.push(
        tempVal !== null && tempVal !== undefined ? `${Number(tempVal).toFixed(1)} °C` : '--',
        status
      );
    }
    return row;
  });

  autoTable(doc, {
    startY: y,
    head: [headers],
    body,
    margin: { left: 12, right: 12, bottom: 12 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: paramCategory === 'ALL' ? 6.8 : 8,
      cellPadding: 1.6,
      textColor: [51, 65, 85],
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: paramCategory === 'ALL' ? 6.8 : 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  addPageFooters(doc);
  const safeDevice = cleanPdfText(selectedDevice || 'report').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`telemetry_report_${safeDevice}_${fromDate}_to_${toDate}.pdf`);
}

export async function exportTicketsReportPDF({
  ticketRows = [],
  ticketSummary = null,
  fromDate = '',
  toDate = '',
  siteName = 'All Sites',
}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  let y = drawReportHeader(doc, {
    title: 'Incident & Maintenance Tickets Report',
    subtitle: 'Geotechnical incident log, root cause diagnostics & resolution audit',
    metaPairs: [
      { label: 'Site Location', value: siteName || 'All Sites' },
      { label: 'Date Range (IST)', value: `${fromDate} to ${toDate}` },
      { label: 'Total Tickets', value: String(ticketSummary?.total ?? ticketRows.length) },
    ],
  });

  const headers = [
    'Ticket Code',
    'Title',
    'Priority',
    'Status',
    'Device ID',
    'Assigned To',
    'Root Cause',
    'Resolution Remarks',
    'Created At',
  ];

  const body = ticketRows.map((t) => [
    cleanPdfText(t.incidentCode || '--'),
    cleanPdfText(t.title || '--'),
    cleanPdfText(t.severity || '--'),
    cleanPdfText(t.status || '--'),
    cleanPdfText(t.deviceId || '--'),
    cleanPdfText(t.assignedUserName || '--'),
    cleanPdfText(t.rootCause || '--'),
    cleanPdfText(t.siteRemarks || t.correctiveAction || '--'),
    cleanPdfText(t.createdAt ? formatFullDateTime(t.createdAt) : '--'),
  ]);

  autoTable(doc, {
    startY: y,
    head: [headers],
    body,
    margin: { left: 12, right: 12, bottom: 12 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 1.8,
      textColor: [51, 65, 85],
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  addPageFooters(doc);
  doc.save(`incident_tickets_report_${fromDate}_to_${toDate}.pdf`);
}

export async function exportCustomReportPDF({
  report,
  rows = [],
  columnDefs = [],
  fromDate = '',
  toDate = '',
}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const timesLabel = Array.isArray(report?.collectionTimes) && report.collectionTimes.length > 0
    ? report.collectionTimes.map((t) => `${t} IST`).join(', ')
    : '--';
  const dateWindow = fromDate && toDate ? `${fromDate} to ${toDate}` : 'All Dates';

  const y = drawReportHeader(doc, {
    metaPairs: [
      { label: 'Custom Report Table', value: report?.name || 'Custom Report' },
      { label: 'Project / Site', value: `${report?.projectName || 'All Projects'} / ${report?.siteName || 'All Sites'}` },
      { label: 'Location Field', value: report?.locationField || '--' },
      { label: 'Daily Schedule', value: `${timesLabel} (${dateWindow})` },
    ],
  });

  const headers = [
    'Collected At (IST)',
    'Source',
    'Device',
    'Sensor',
    ...columnDefs.map((c) => cleanPdfText(c.label)),
  ];

  const body = rows.map((r) => [
    cleanPdfText(formatFullDateTime(r.collectedAt || r.created_at)),
    cleanPdfText(r.source || 'SCHEDULED'),
    cleanPdfText(r.deviceName ? `${r.deviceName} (${r.deviceId})` : (r.deviceId || '--')),
    cleanPdfText(r.sensorId ? `${r.sensorId} (${r.sensorType || 'Sensor'})` : '--'),
    ...columnDefs.map((c) => cleanPdfText(c.format(r))),
  ]);

  autoTable(doc, {
    startY: y,
    head: [headers],
    body,
    margin: { left: 12, right: 12, bottom: 12 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: headers.length > 10 ? 6.8 : 8,
      cellPadding: 1.6,
      textColor: [51, 65, 85],
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: headers.length > 10 ? 6.8 : 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  addPageFooters(doc);
  const safeName = cleanPdfText(report?.name || 'custom_report').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${safeName}_custom_report.pdf`);
}
