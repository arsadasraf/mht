import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import ExcelJS from 'exceljs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ASSETS_DIR = path.resolve(__dirname, '../../../../assets');
const FRONTEND_PUBLIC_DIR = path.resolve(__dirname, '../../../../../frontend/public');

// Official Machine House Brand Color Palette (ARGB without #)
const COLORS = {
  SAFETY_ORANGE: 'FFFF6A00',
  ORANGE_DARK: 'FFC2410C',
  AMBER_ACCENT: 'FFF59E0B',
  AMBER_SOFT: 'FFFEF3C7',
  ORANGE_TINT: 'FFFFF7ED',
  SLATE_DARK: 'FF0F172A',
  SLATE_MID: 'FF334155',
  SLATE_MUTED: 'FF64748B',
  SLATE_LIGHT: 'FFF8FAFC',
  SLATE_BORDER: 'FFCBD5E1',
  WHITE: 'FFFFFFFF',
  EMERALD_DARK: 'FF047857',
  EMERALD_TINT: 'FFECFDF5',
  RED_DARK: 'FFB91C1C',
  RED_TINT: 'FFFEF2F2'
};

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } },
  left: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } },
  bottom: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } },
  right: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } }
};

/**
 * Load logo image buffer from either HTTP/HTTPS URL (S3) or local frontend/public path.
 * Returns { buffer, extension } or null if unavailable.
 */
async function loadLogoBuffer(logoUrl) {
  const candidates = [logoUrl, '/branding/mh_logo_plate.png', '/branding/mh_icon.png'].filter(Boolean);

  for (const raw of candidates) {
    try {
      const str = String(raw).trim();
      if (/^https?:\/\//i.test(str)) {
        const resp = await fetch(str);
        if (resp.ok) {
          const arrBuf = await resp.arrayBuffer();
          const contentType = (resp.headers.get('content-type') || '').toLowerCase();
          const ext = contentType.includes('jpeg') || contentType.includes('jpg') ? 'jpeg' : 'png';
          return { buffer: Buffer.from(arrBuf), extension: ext };
        }
      } else {
        const rel = str.replace(/^\/+/, '');
        const localCandidates = [
          path.join(BACKEND_ASSETS_DIR, rel),
          path.join(FRONTEND_PUBLIC_DIR, rel)
        ];
        for (const fullPath of localCandidates) {
          if (fs.existsSync(fullPath)) {
            const buffer = fs.readFileSync(fullPath);
            const ext = /\.jpe?g$/i.test(fullPath) ? 'jpeg' : 'png';
            return { buffer, extension: ext };
          }
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

/**
 * Format customer display as "[CODE] Name" per ERP standard.
 */
function formatCustomer(code, name) {
  const c = String(code || '').trim();
  const n = String(name || '').trim();
  if (c && n) return `[${c}] ${n}`;
  return n || c || '—';
}

function formatDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTime(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatSubStageComments(s) {
  const parts = [];
  if (Array.isArray(s.remarks) && s.remarks.length > 0) {
    s.remarks.forEach((r) => {
      if (typeof r === 'string' && r.trim()) {
        parts.push(r.trim());
      } else if (r && typeof r === 'object') {
        const author = r.authorName || r.userName || r.createdByName || r.author || '';
        const dt = r.createdAt || r.timestamp ? formatDateTime(r.createdAt || r.timestamp) : '';
        const text = r.text || r.comment || r.message || r.remark || r.note || '';
        if (text) {
          parts.push([author && `[${author}${dt ? ` • ${dt}` : ''}]`, text].filter(Boolean).join(' '));
        }
      }
    });
  } else if (typeof s.remarks === 'string' && s.remarks.trim()) {
    parts.push(s.remarks.trim());
  }
  if (typeof s.notes === 'string' && s.notes.trim() && s.notes.trim() !== String(s.remarks || '').trim()) {
    parts.push(s.notes.trim());
  }
  if (Array.isArray(s.comments) && s.comments.length > 0) {
    s.comments.forEach((c) => {
      const author = c.authorName || c.userName || c.createdByName || '';
      const dt = c.createdAt ? formatDateTime(c.createdAt) : '';
      const text = c.text || c.comment || c.message || '';
      if (text) {
        parts.push([author && `[${author}${dt ? ` • ${dt}` : ''}]`, text].filter(Boolean).join(' '));
      }
    });
  }
  return parts.length > 0 ? parts.join('\n') : '—';
}

/**
 * Adds the unified Machine House branded letterhead + document ribbon to rows 1–6.
 * Returns the next available row index (7).
 */
async function addCompanyLetterhead(workbook, sheet, colCount, companyInfo, documentTitle, documentSubtitle) {
  const info = companyInfo || {};
  const companyName = info.companyName || info.legalEntityName || 'Machine House - Winding Technologies';
  const tagline = info.tagline || 'House of Innovations.....';
  const worksAddress = info.worksAddress || info.registeredOffice || '';
  const contactLine = [
    info.phone ? `Tel: ${info.phone}` : '',
    info.email || info.billingEmail ? `Email: ${info.email || info.billingEmail}` : '',
    info.website ? `Web: ${info.website}` : ''
  ]
    .filter(Boolean)
    .join('   |   ');
  const taxLine = [
    info.gstin ? `GSTIN: ${info.gstin}` : '',
    info.pan ? `PAN: ${info.pan}` : '',
    info.cin ? `CIN: ${info.cin}` : ''
  ]
    .filter(Boolean)
    .join('   |   ');

  // Row 1: Industrial Amber Top Accent Stripe
  sheet.mergeCells(1, 1, 1, colCount);
  const stripeRow = sheet.getRow(1);
  stripeRow.height = 6;
  stripeRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.AMBER_ACCENT } };

  // Rows 2–5: White Header Block (Cols 1-2 for Logo, Cols 3..colCount for Company Details)
  sheet.mergeCells(2, 1, 5, 2);
  const logoCell = sheet.getCell(2, 1);
  logoCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };
  logoCell.alignment = { vertical: 'middle', horizontal: 'center' };

  const logo = await loadLogoBuffer(info.logoPlateUrl || info.logoUrl || info.logoIconUrl);
  if (logo) {
    const imgId = workbook.addImage({ buffer: logo.buffer, extension: logo.extension });
    sheet.addImage(imgId, {
      tl: { col: 0.12, row: 1.15 },
      ext: { width: 155, height: 64 }
    });
  }

  // Row 2: Company Name
  sheet.mergeCells(2, 3, 2, colCount);
  const r2 = sheet.getRow(2);
  r2.height = 24;
  const nameCell = r2.getCell(3);
  nameCell.value = companyName.toUpperCase();
  nameCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: COLORS.SLATE_DARK } };
  nameCell.alignment = { vertical: 'middle', horizontal: 'left' };
  nameCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };

  // Row 3: Tagline
  sheet.mergeCells(3, 3, 3, colCount);
  const r3 = sheet.getRow(3);
  r3.height = 16;
  const tagCell = r3.getCell(3);
  tagCell.value = tagline;
  tagCell.font = { name: 'Calibri', size: 10, italic: true, bold: true, color: { argb: COLORS.SAFETY_ORANGE } };
  tagCell.alignment = { vertical: 'middle', horizontal: 'left' };
  tagCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };

  // Row 4: Works Address
  sheet.mergeCells(4, 3, 4, colCount);
  const r4 = sheet.getRow(4);
  r4.height = 18;
  const addrCell = r4.getCell(3);
  addrCell.value = worksAddress || '—';
  addrCell.font = { name: 'Calibri', size: 9, color: { argb: COLORS.SLATE_MID } };
  addrCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  addrCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };

  // Row 5: Contact & Tax Line
  sheet.mergeCells(5, 3, 5, colCount);
  const r5 = sheet.getRow(5);
  r5.height = 17;
  const contactCell = r5.getCell(3);
  contactCell.value = [contactLine, taxLine].filter(Boolean).join('   |   ') || '—';
  contactCell.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: COLORS.SLATE_MUTED } };
  contactCell.alignment = { vertical: 'middle', horizontal: 'left' };
  contactCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };

  // Add subtle bottom border to letterhead
  for (let c = 1; c <= colCount; c++) {
    sheet.getCell(5, c).border = { bottom: { style: 'medium', color: { argb: COLORS.SAFETY_ORANGE } } };
  }

  // Row 6: Safety Orange Document Title Ribbon
  sheet.mergeCells(6, 1, 6, colCount);
  const r6 = sheet.getRow(6);
  r6.height = 28;
  const ribbonCell = r6.getCell(1);
  ribbonCell.value = documentSubtitle ? `${documentTitle}  —  ${documentSubtitle}` : documentTitle;
  ribbonCell.font = { name: 'Calibri', size: 12, bold: true, color: { argb: COLORS.WHITE } };
  ribbonCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SAFETY_ORANGE } };
  ribbonCell.alignment = { vertical: 'middle', horizontal: 'center' };

  return 7;
}

/**
 * Helper to render a styled 2-pair metadata row (Label1 | Value1 | Label2 | Value2).
 */
function addMetaRow(sheet, rowIdx, colCount, label1, val1, label2, val2) {
  const mid = Math.floor(colCount / 2);
  sheet.mergeCells(rowIdx, 1, rowIdx, 2);
  sheet.mergeCells(rowIdx, 3, rowIdx, mid);
  sheet.mergeCells(rowIdx, mid + 1, rowIdx, mid + 2);
  sheet.mergeCells(rowIdx, mid + 3, rowIdx, colCount);

  const row = sheet.getRow(rowIdx);
  row.height = 21;

  const setCell = (col, value, isLabel) => {
    const cell = row.getCell(col);
    cell.value = value ?? '—';
    cell.font = {
      name: 'Calibri',
      size: 9.5,
      bold: isLabel,
      color: { argb: isLabel ? COLORS.ORANGE_DARK : COLORS.SLATE_DARK }
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isLabel ? COLORS.ORANGE_TINT : COLORS.WHITE }
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  };

  setCell(1, label1, true);
  setCell(3, val1, false);
  setCell(mid + 1, label2, true);
  setCell(mid + 3, val2, false);

  for (let c = 1; c <= colCount; c++) {
    row.getCell(c).border = THIN_BORDER;
  }
}

/**
 * Adds a clean official sign-off block at the bottom of the sheet.
 */
function addSignOffFooter(sheet, startRow, colCount, companyInfo, leftLabel, midLabel, rightLabel) {
  const info = companyInfo || {};
  const sigName = info.authorizedSignatory || 'Authorized Signatory';
  const sigDesig = info.signatoryDesignation || '';
  const companyName = info.companyName || info.legalEntityName || 'Machine House - Winding Technologies';

  const rTitle = startRow + 1;
  const third = Math.floor(colCount / 3);
  const c1End = third;
  const c2Start = third + 1;
  const c2End = third * 2;
  const c3Start = third * 2 + 1;

  // Section header
  sheet.mergeCells(rTitle, 1, rTitle, colCount);
  const hdrRow = sheet.getRow(rTitle);
  hdrRow.height = 22;
  const hdrCell = hdrRow.getCell(1);
  hdrCell.value = 'SIGN-OFF & AUTHORIZATION';
  hdrCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.WHITE } };
  hdrCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_DARK } };
  hdrCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  // Signature space rows (3 rows)
  const boxStart = rTitle + 1;
  const boxEnd = rTitle + 3;
  sheet.mergeCells(boxStart, 1, boxEnd, c1End);
  sheet.mergeCells(boxStart, c2Start, boxEnd, c2End);
  sheet.mergeCells(boxStart, c3Start, boxEnd, colCount);

  for (let r = boxStart; r <= boxEnd; r++) {
    sheet.getRow(r).height = 18;
    for (let c = 1; c <= colCount; c++) {
      sheet.getCell(r, c).border = THIN_BORDER;
      sheet.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_LIGHT } };
    }
  }

  sheet.getCell(boxStart, 1).value = `${leftLabel}\n\nSignature & Date: ___________________`;
  sheet.getCell(boxStart, 1).font = { name: 'Calibri', size: 9, bold: true, color: { argb: COLORS.SLATE_MID } };
  sheet.getCell(boxStart, 1).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

  sheet.getCell(boxStart, c2Start).value = `${midLabel}\n\nSignature & Date: ___________________`;
  sheet.getCell(boxStart, c2Start).font = { name: 'Calibri', size: 9, bold: true, color: { argb: COLORS.SLATE_MID } };
  sheet.getCell(boxStart, c2Start).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

  sheet.getCell(boxStart, c3Start).value = `For ${companyName}\n${sigName}${sigDesig ? ` (${sigDesig})` : ''}\n${rightLabel}`;
  sheet.getCell(boxStart, c3Start).font = { name: 'Calibri', size: 9, bold: true, color: { argb: COLORS.SLATE_DARK } };
  sheet.getCell(boxStart, c3Start).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
}

/**
 * Generates a branded Inspection Report Excel (.xlsx) Buffer.
 */
export async function generateInspectionReportWorkbook({ project, subStages, companyInfo }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = companyInfo?.companyName || 'Machine House ERP';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Inspection Report', {
    views: [{ state: 'frozen', ySplit: 12 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 }
    }
  });

  const colCount = 10;
  sheet.columns = [
    { width: 6 },   // #
    { width: 15 },  // Sub-Stage Code
    { width: 28 },  // Sub-Stage Title
    { width: 20 },  // Inspector
    { width: 14 },  // Status
    { width: 10 },  // Std Days
    { width: 14 },  // Planned Start
    { width: 14 },  // Planned End
    { width: 15 },  // Completed On
    { width: 42 }   // Comments / Remarks
  ];

  const completedCount = subStages.filter((s) => s.status === 'COMPLETED').length;
  const pct = subStages.length > 0 ? Math.round((completedCount / subStages.length) * 100) : 0;

  let rowIdx = await addCompanyLetterhead(
    workbook,
    sheet,
    colCount,
    companyInfo,
    'TRIAL & PRE-DISPATCH INSPECTION REPORT',
    project.workOrderNumber || project.projectCode || ''
  );

  // Spacer row
  sheet.getRow(rowIdx).height = 6;
  rowIdx++;

  // Metadata Grid (Rows 8–10)
  addMetaRow(
    sheet,
    rowIdx++,
    colCount,
    'Work Order No.',
    project.workOrderNumber || '—',
    'Project Code',
    project.projectCode || '—'
  );
  addMetaRow(
    sheet,
    rowIdx++,
    colCount,
    'Customer',
    formatCustomer(project.customerCode, project.customerName),
    'Machine Model',
    project.machineModel || '—'
  );
  addMetaRow(
    sheet,
    rowIdx++,
    colCount,
    'Target Dispatch',
    formatDate(project.targetDispatchDate),
    'Inspection Status',
    `${completedCount} / ${subStages.length} Completed (${pct}%)  •  Generated ${formatDateTime(new Date())}`
  );

  // Spacer row
  sheet.getRow(rowIdx).height = 8;
  rowIdx++;

  // Table Header Row (Row 12)
  const headers = [
    '#',
    'STAGE CODE',
    'INSPECTION SUB-STAGE',
    'INSPECTOR ASSIGNED',
    'STATUS',
    'STD DAYS',
    'PLANNED START',
    'PLANNED END',
    'COMPLETED ON',
    'COMMENTS / REMARKS'
  ];
  const headerRow = sheet.getRow(rowIdx++);
  headerRow.height = 24;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_DARK } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: i === 0 || i === 4 || i === 5 ? 'center' : 'left',
      wrapText: true
    };
    cell.border = THIN_BORDER;
  });

  // Sub-Stages Data Rows
  subStages.forEach((s, idx) => {
    const isCompleted = s.status === 'COMPLETED';
    const commentText = formatSubStageComments(s);
    const zebraFill = idx % 2 === 1 ? COLORS.SLATE_LIGHT : COLORS.WHITE;
    const row = sheet.getRow(rowIdx++);
    const lineCount = Math.max(1, String(commentText).split('\n').length, Math.ceil(String(commentText).length / 42));
    row.height = Math.max(22, Math.min(90, lineCount * 15 + 6));

    const vals = [
      idx + 1,
      s.subStageCode || `DSP-${String(idx + 1).padStart(2, '0')}`,
      s.title || s.subStageName || '—',
      s.assignedToUserName || s.technicianName || '—',
      isCompleted ? 'COMPLETED' : s.status || 'PENDING',
      Number(s.standardDays) || Math.max(1, Math.round((Number(s.estimatedHours) || 8) / 8)),
      formatDate(s.baselineStartDate || s.startDate),
      formatDate(s.targetEndDate || s.endDate),
      formatDate(s.actualCompletionDate || s.completedAt || (isCompleted ? s.updatedAt : null)),
      commentText
    ];

    vals.forEach((v, i) => {
      const cell = row.getCell(i + 1);
      cell.value = v;
      cell.border = THIN_BORDER;

      if (i === 4) {
        cell.font = {
          name: 'Calibri',
          size: 9,
          bold: true,
          color: { argb: isCompleted ? COLORS.EMERALD_DARK : COLORS.ORANGE_DARK }
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isCompleted ? COLORS.EMERALD_TINT : COLORS.AMBER_SOFT }
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (i === 1) {
        cell.font = { name: 'Consolas', size: 9, bold: true, color: { argb: COLORS.ORANGE_DARK } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraFill } };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      } else {
        cell.font = {
          name: 'Calibri',
          size: 9.5,
          bold: i === 2,
          color: { argb: COLORS.SLATE_DARK }
        };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraFill } };
        cell.alignment = {
          vertical: 'middle',
          horizontal: i === 0 || i === 5 ? 'center' : 'left',
          wrapText: i === 2 || i === 9
        };
      }
    });
  });

  // Summary Bar
  sheet.mergeCells(rowIdx, 1, rowIdx, 4);
  sheet.mergeCells(rowIdx, 5, rowIdx, colCount);
  const sumRow = sheet.getRow(rowIdx++);
  sumRow.height = 24;
  const s1 = sumRow.getCell(1);
  s1.value = `TOTAL INSPECTION SUB-STAGES: ${subStages.length}`;
  s1.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.ORANGE_DARK } };
  s1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.ORANGE_TINT } };
  s1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const s2 = sumRow.getCell(5);
  s2.value = `COMPLETED: ${completedCount} / ${subStages.length} (${pct}%)   |   FINAL DISPATCH CLEARANCE: ${
    pct >= 100 ? 'APPROVED & READY FOR PACKING' : 'IN PROGRESS'
  }`;
  s2.font = {
    name: 'Calibri',
    size: 10,
    bold: true,
    color: { argb: pct >= 100 ? COLORS.EMERALD_DARK : COLORS.ORANGE_DARK }
  };
  s2.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: pct >= 100 ? COLORS.EMERALD_TINT : COLORS.AMBER_SOFT }
  };
  s2.alignment = { vertical: 'middle', horizontal: 'center' };
  for (let c = 1; c <= colCount; c++) {
    sumRow.getCell(c).border = {
      top: { style: 'medium', color: { argb: COLORS.SAFETY_ORANGE } },
      bottom: { style: 'medium', color: { argb: COLORS.SAFETY_ORANGE } },
      left: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } },
      right: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } }
    };
  }

  // Sign-off block
  addSignOffFooter(sheet, rowIdx, colCount, companyInfo, 'INSPECTED BY', 'QUALITY ASSURANCE HEAD', 'AUTHORIZED SIGNATORY');

  // Optional Sheet 2: Detailed Comments Log
  const commentEntries = [];
  subStages.forEach((s, idx) => {
    const code = s.subStageCode || `DSP-${String(idx + 1).padStart(2, '0')}`;
    const title = s.title || s.subStageName || '—';
    if (Array.isArray(s.remarks)) {
      s.remarks.forEach((r) => {
        if (typeof r === 'string' && r.trim()) {
          commentEntries.push({
            code,
            title,
            author: s.assignedToUserName || 'Inspector',
            date: formatDateTime(s.updatedAt),
            text: r.trim()
          });
        } else if (r && typeof r === 'object') {
          const text = r.text || r.comment || r.message || r.remark || r.note || '';
          if (text) {
            commentEntries.push({
              code,
              title,
              author: r.authorName || r.userName || r.createdByName || r.author || s.assignedToUserName || 'Inspector',
              date: formatDateTime(r.createdAt || r.timestamp || s.updatedAt),
              text
            });
          }
        }
      });
    } else if (typeof s.remarks === 'string' && s.remarks.trim()) {
      commentEntries.push({
        code,
        title,
        author: s.assignedToUserName || 'Inspector',
        date: formatDateTime(s.updatedAt),
        text: s.remarks.trim()
      });
    }
    if (Array.isArray(s.comments)) {
      s.comments.forEach((c) => {
        const text = c.text || c.comment || c.message || '';
        if (text) {
          commentEntries.push({
            code,
            title,
            author: c.authorName || c.userName || c.createdByName || 'Inspector',
            date: formatDateTime(c.createdAt),
            text
          });
        }
      });
    }
  });

  if (commentEntries.length > 0) {
    const cSheet = workbook.addWorksheet('Comments Log', {
      views: [{ state: 'frozen', ySplit: 2 }],
      pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
    });
    cSheet.columns = [
      { width: 6 },
      { width: 16 },
      { width: 28 },
      { width: 22 },
      { width: 22 },
      { width: 55 }
    ];
    cSheet.mergeCells(1, 1, 1, 6);
    const cr1 = cSheet.getRow(1);
    cr1.height = 26;
    cr1.getCell(1).value = `INSPECTION COMMENTS LOG — ${project.workOrderNumber || ''}`;
    cr1.getCell(1).font = { name: 'Calibri', size: 12, bold: true, color: { argb: COLORS.WHITE } };
    cr1.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SAFETY_ORANGE } };
    cr1.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    const cHdr = cSheet.getRow(2);
    cHdr.height = 22;
    ['#', 'STAGE CODE', 'SUB-STAGE TITLE', 'COMMENTED BY', 'DATE & TIME', 'COMMENT'].forEach((h, i) => {
      const cell = cHdr.getCell(i + 1);
      cell.value = h;
      cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_DARK } };
      cell.alignment = { vertical: 'middle', horizontal: i === 0 ? 'center' : 'left' };
      cell.border = THIN_BORDER;
    });

    commentEntries.forEach((entry, idx) => {
      const r = cSheet.getRow(idx + 3);
      r.height = 22;
      const fill = idx % 2 === 1 ? COLORS.SLATE_LIGHT : COLORS.WHITE;
      [idx + 1, entry.code, entry.title, entry.author, entry.date, entry.text].forEach((v, i) => {
        const cell = r.getCell(i + 1);
        cell.value = v;
        cell.font = { name: 'Calibri', size: 9.5, color: { argb: COLORS.SLATE_DARK } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
        cell.alignment = { vertical: 'middle', horizontal: i === 0 ? 'center' : 'left', wrapText: i === 5 };
        cell.border = THIN_BORDER;
      });
    });
  }

  return workbook.xlsx.writeBuffer();
}

/**
 * Generates a branded Packing List Excel (.xlsx) Buffer.
 */
export async function generatePackingListWorkbook({ packingList, companyInfo }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = companyInfo?.companyName || 'Machine House ERP';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Packing List', {
    views: [{ state: 'frozen', ySplit: 13 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 }
    }
  });

  const colCount = 10;
  sheet.columns = [
    { width: 6 },   // #
    { width: 15 },  // Crate / Box No.
    { width: 34 },  // Item Description
    { width: 18 },  // Part / Serial No.
    { width: 9 },   // Qty
    { width: 10 },  // UOM
    { width: 14 },  // Net Wt (kg)
    { width: 14 },  // Gross Wt (kg)
    { width: 18 },  // Dimensions
    { width: 26 }   // Remarks
  ];

  const items = Array.isArray(packingList.items) ? packingList.items : [];
  const totalPackages =
    packingList.totalPackages ||
    Math.max(1, new Set(items.map((i) => i.boxNo).filter(Boolean)).size || items.length);
  const totalNet =
    packingList.totalNetWeightKg ??
    Math.round(items.reduce((s, i) => s + (Number(i.netWeightKg) || 0), 0) * 100) / 100;
  const totalGross =
    packingList.totalGrossWeightKg ??
    Math.round(items.reduce((s, i) => s + (Number(i.grossWeightKg) || 0), 0) * 100) / 100;

  let rowIdx = await addCompanyLetterhead(
    workbook,
    sheet,
    colCount,
    companyInfo,
    'DISPATCH PACKING LIST',
    packingList.packingListNumber || ''
  );

  sheet.getRow(rowIdx).height = 6;
  rowIdx++;

  // Metadata Grid (Rows 8–11)
  addMetaRow(
    sheet,
    rowIdx++,
    colCount,
    'Packing List No.',
    packingList.packingListNumber || '—',
    'Dispatch Date',
    formatDate(packingList.dispatchDate)
  );
  addMetaRow(
    sheet,
    rowIdx++,
    colCount,
    'Work Order No.',
    packingList.projectId || '—',
    'Machine Model',
    packingList.machineModel || '—'
  );
  addMetaRow(
    sheet,
    rowIdx++,
    colCount,
    'Customer',
    formatCustomer(packingList.customerCode, packingList.customerName),
    'Transporter',
    packingList.transporterName || '—'
  );
  addMetaRow(
    sheet,
    rowIdx++,
    colCount,
    'Vehicle No.',
    packingList.vehicleNumber || '—',
    'Total Packages / Gross Wt',
    `${totalPackages} Package(s)   |   Net: ${totalNet} kg   |   Gross: ${totalGross} kg`
  );

  sheet.getRow(rowIdx).height = 8;
  rowIdx++;

  // Table Header Row (Row 13)
  const headers = [
    '#',
    'CRATE / BOX NO.',
    'ITEM DESCRIPTION',
    'PART / SERIAL NO.',
    'QTY',
    'UOM',
    'NET WT (KG)',
    'GROSS WT (KG)',
    'DIMENSIONS',
    'REMARKS'
  ];
  const headerRow = sheet.getRow(rowIdx++);
  headerRow.height = 24;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_DARK } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: i === 0 || i === 5 ? 'center' : i === 4 || i === 6 || i === 7 ? 'right' : 'left',
      wrapText: true
    };
    cell.border = THIN_BORDER;
  });

  // Crate / Package Line Items
  items.forEach((it, idx) => {
    const zebraFill = idx % 2 === 1 ? COLORS.SLATE_LIGHT : COLORS.WHITE;
    const row = sheet.getRow(rowIdx++);
    row.height = 23;

    const vals = [
      idx + 1,
      it.boxNo || `BOX-${String(idx + 1).padStart(2, '0')}`,
      it.description || '—',
      it.partSerialNo || '—',
      Number(it.qty) || 1,
      it.uom || 'Nos',
      Number(it.netWeightKg) || 0,
      Number(it.grossWeightKg) || 0,
      it.dimensions || '—',
      it.remarks || '—'
    ];

    vals.forEach((v, i) => {
      const cell = row.getCell(i + 1);
      cell.value = v;
      cell.border = THIN_BORDER;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraFill } };
      cell.font = {
        name: i === 1 || i === 3 ? 'Consolas' : 'Calibri',
        size: 9.5,
        bold: i === 1 || i === 2,
        color: { argb: i === 1 ? COLORS.ORANGE_DARK : COLORS.SLATE_DARK }
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: i === 0 || i === 5 ? 'center' : i === 4 || i === 6 || i === 7 ? 'right' : 'left',
        wrapText: i === 2 || i === 9
      };
      if (i === 6 || i === 7) {
        cell.numFmt = '#,##0.00';
      }
    });
  });

  // Grand Totals Row
  const totRow = sheet.getRow(rowIdx++);
  totRow.height = 25;
  sheet.mergeCells(totRow.number, 1, totRow.number, 2);
  totRow.getCell(1).value = 'GRAND TOTAL';
  totRow.getCell(3).value = `${totalPackages} Package(s) / ${items.length} Line Item(s)`;
  totRow.getCell(4).value = '';
  totRow.getCell(5).value = items.reduce((s, i) => s + (Number(i.qty) || 0), 0);
  totRow.getCell(6).value = 'Total';
  totRow.getCell(7).value = totalNet;
  totRow.getCell(8).value = totalGross;
  totRow.getCell(9).value = '';
  totRow.getCell(10).value = 'Verified for Dispatch';

  for (let c = 1; c <= colCount; c++) {
    const cell = totRow.getCell(c);
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: c === 8 ? COLORS.EMERALD_DARK : COLORS.ORANGE_DARK }
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: c === 8 ? COLORS.EMERALD_TINT : COLORS.ORANGE_TINT }
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: c === 1 || c === 6 ? 'center' : c === 5 || c === 7 || c === 8 ? 'right' : 'left'
    };
    if (c === 7 || c === 8) cell.numFmt = '#,##0.00';
    cell.border = {
      top: { style: 'medium', color: { argb: COLORS.SAFETY_ORANGE } },
      bottom: { style: 'medium', color: { argb: COLORS.SAFETY_ORANGE } },
      left: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } },
      right: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } }
    };
  }

  // Dispatch & Handling Notes + Standard Terms
  const notesLines = [];
  if (packingList.notes && String(packingList.notes).trim()) {
    notesLines.push(`Handling Notes: ${String(packingList.notes).trim()}`);
  }
  const stdTerms = Array.isArray(companyInfo?.dispatchTerms)
    ? companyInfo.dispatchTerms.filter(Boolean)
    : typeof companyInfo?.dispatchTerms === 'string' && companyInfo.dispatchTerms.trim()
    ? companyInfo.dispatchTerms.split('\n').filter(Boolean)
    : [];
  if (stdTerms.length > 0) {
    notesLines.push(`Standard Dispatch Terms:\n${stdTerms.join('\n')}`);
  }

  if (notesLines.length > 0) {
    sheet.getRow(rowIdx).height = 6;
    rowIdx++;
    sheet.mergeCells(rowIdx, 1, rowIdx, colCount);
    const nRow = sheet.getRow(rowIdx++);
    const fullText = notesLines.join('\n\n');
    const lines = fullText.split('\n').length;
    nRow.height = Math.max(28, lines * 14 + 10);
    const nCell = nRow.getCell(1);
    nCell.value = fullText;
    nCell.font = { name: 'Calibri', size: 8.5, color: { argb: COLORS.SLATE_MID } };
    nCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_LIGHT } };
    nCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    for (let c = 1; c <= colCount; c++) {
      nRow.getCell(c).border = THIN_BORDER;
    }
  }

  // Sign-off footer
  addSignOffFooter(
    sheet,
    rowIdx,
    colCount,
    companyInfo,
    'PACKED & CHECKED BY',
    'TRANSPORTER / RECEIVER ACKNOWLEDGMENT',
    'AUTHORIZED SIGNATORY'
  );

  return workbook.xlsx.writeBuffer();
}
