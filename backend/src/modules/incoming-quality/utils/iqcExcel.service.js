import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import ExcelJS from 'exceljs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ASSETS_DIR = path.resolve(__dirname, '../../../../assets');
const FRONTEND_PUBLIC_DIR = path.resolve(__dirname, '../../../../../frontend/public');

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
  RED_PRIMARY: 'FFDC2626',
  RED_DARK: 'FFB91C1C',
  RED_TINT: 'FFFEF2F2'
};

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } },
  left: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } },
  bottom: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } },
  right: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } }
};

async function loadLogoBuffer(logoUrl) {
  const candidates = [logoUrl, '/branding/mh_logo_plate.png', '/branding/mh_icon.png'].filter(Boolean);
  for (const raw of candidates) {
    try {
      const str = String(raw).trim();
      if (/^https?:\/\//i.test(str)) {
        const resp = await fetch(str);
        if (resp.ok) {
          const arrBuf = await resp.arrayBuffer();
          const ct = (resp.headers.get('content-type') || '').toLowerCase();
          return { buffer: Buffer.from(arrBuf), extension: ct.includes('jpeg') || ct.includes('jpg') ? 'jpeg' : 'png' };
        }
      } else {
        const rel = str.replace(/^\/+/, '');
        for (const fullPath of [path.join(BACKEND_ASSETS_DIR, rel), path.join(FRONTEND_PUBLIC_DIR, rel)]) {
          if (fs.existsSync(fullPath)) {
            return { buffer: fs.readFileSync(fullPath), extension: /\.jpe?g$/i.test(fullPath) ? 'jpeg' : 'png' };
          }
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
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

async function addCompanyLetterhead(workbook, sheet, colCount, companyInfo, title, subtitle, ribbonColor = COLORS.SAFETY_ORANGE) {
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
  const taxLine = [info.gstin ? `GSTIN: ${info.gstin}` : '', info.pan ? `PAN: ${info.pan}` : '']
    .filter(Boolean)
    .join('   |   ');

  // Row 1: Amber Top Accent Stripe
  sheet.mergeCells(1, 1, 1, colCount);
  sheet.getRow(1).height = 6;
  sheet.getRow(1).getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.AMBER_ACCENT } };

  // Rows 2–5: White Header Block
  sheet.mergeCells(2, 1, 5, 2);
  sheet.getCell(2, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };

  const logo = await loadLogoBuffer(info.logoPlateUrl || info.logoUrl || info.logoIconUrl);
  if (logo) {
    const imgId = workbook.addImage({ buffer: logo.buffer, extension: logo.extension });
    sheet.addImage(imgId, { tl: { col: 0.12, row: 1.15 }, ext: { width: 155, height: 64 } });
  }

  sheet.mergeCells(2, 3, 2, colCount);
  sheet.getRow(2).height = 24;
  const c2 = sheet.getRow(2).getCell(3);
  c2.value = companyName.toUpperCase();
  c2.font = { name: 'Calibri', size: 15, bold: true, color: { argb: COLORS.SLATE_DARK } };
  c2.alignment = { vertical: 'middle', horizontal: 'left' };
  c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };

  sheet.mergeCells(3, 3, 3, colCount);
  sheet.getRow(3).height = 16;
  const c3 = sheet.getRow(3).getCell(3);
  c3.value = tagline;
  c3.font = { name: 'Calibri', size: 10, italic: true, bold: true, color: { argb: COLORS.SAFETY_ORANGE } };
  c3.alignment = { vertical: 'middle', horizontal: 'left' };
  c3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };

  sheet.mergeCells(4, 3, 4, colCount);
  sheet.getRow(4).height = 18;
  const c4 = sheet.getRow(4).getCell(3);
  c4.value = worksAddress || '—';
  c4.font = { name: 'Calibri', size: 9, color: { argb: COLORS.SLATE_MID } };
  c4.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  c4.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };

  sheet.mergeCells(5, 3, 5, colCount);
  sheet.getRow(5).height = 17;
  const c5 = sheet.getRow(5).getCell(3);
  c5.value = [contactLine, taxLine].filter(Boolean).join('   |   ') || '—';
  c5.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: COLORS.SLATE_MUTED } };
  c5.alignment = { vertical: 'middle', horizontal: 'left' };
  c5.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };

  for (let c = 1; c <= colCount; c++) {
    sheet.getCell(5, c).border = { bottom: { style: 'medium', color: { argb: ribbonColor } } };
  }

  // Row 6: Document Title Ribbon
  sheet.mergeCells(6, 1, 6, colCount);
  sheet.getRow(6).height = 28;
  const r6 = sheet.getRow(6).getCell(1);
  r6.value = subtitle ? `${title}  —  ${subtitle}` : title;
  r6.font = { name: 'Calibri', size: 12, bold: true, color: { argb: COLORS.WHITE } };
  r6.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ribbonColor } };
  r6.alignment = { vertical: 'middle', horizontal: 'center' };

  return 7;
}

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
    cell.font = { name: 'Calibri', size: 9.5, bold: isLabel, color: { argb: isLabel ? COLORS.ORANGE_DARK : COLORS.SLATE_DARK } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isLabel ? COLORS.ORANGE_TINT : COLORS.WHITE } };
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

function addSignOffFooter(sheet, startRow, colCount, companyInfo, leftLabel, midLabel, rightLabel) {
  const info = companyInfo || {};
  const sigName = info.authorizedSignatory || 'Authorized Signatory';
  const companyName = info.companyName || info.legalEntityName || 'Machine House - Winding Technologies';

  const rTitle = startRow + 1;
  const third = Math.floor(colCount / 3);
  const c1End = third;
  const c2Start = third + 1;
  const c2End = third * 2;
  const c3Start = third * 2 + 1;

  sheet.mergeCells(rTitle, 1, rTitle, colCount);
  sheet.getRow(rTitle).height = 22;
  const hdr = sheet.getRow(rTitle).getCell(1);
  hdr.value = 'QUALITY SIGN-OFF & AUTHORIZATION';
  hdr.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.WHITE } };
  hdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_DARK } };
  hdr.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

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

  sheet.getCell(boxStart, c3Start).value = `For ${companyName}\n${sigName}\n${rightLabel}`;
  sheet.getCell(boxStart, c3Start).font = { name: 'Calibri', size: 9, bold: true, color: { argb: COLORS.SLATE_DARK } };
  sheet.getCell(boxStart, c3Start).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
}

/**
 * Generates Branded IQC Quality Inspection Report (.xlsx)
 */
export async function generateIqcReportWorkbook({ grn, inspections, scns, companyInfo }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = companyInfo?.companyName || 'Machine House ERP';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('IQC Quality Report', {
    views: [{ state: 'frozen', ySplit: 13 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 }
    }
  });

  const colCount = 10;
  sheet.columns = [
    { width: 6 },
    { width: 16 },
    { width: 18 },
    { width: 28 },
    { width: 9 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 18 },
    { width: 36 }
  ];

  let rowIdx = await addCompanyLetterhead(
    workbook,
    sheet,
    colCount,
    companyInfo,
    'INCOMING QUALITY (IQC) INSPECTION REPORT',
    grn?.grnNumber || inspections?.[0]?.grnNumber || ''
  );

  sheet.getRow(rowIdx++).height = 6;

  const inspectorName = inspections?.[0]?.createdByName || grn?.updatedByName || 'QC Inspector';
  const inspectedOn = inspections?.[0]?.inspectedAt || inspections?.[0]?.createdAt || new Date();

  addMetaRow(sheet, rowIdx++, colCount, 'GRN Number', grn?.grnNumber || inspections?.[0]?.grnNumber || '—', 'Against PO #', grn?.poNumber || inspections?.[0]?.poNumber || '—');
  addMetaRow(sheet, rowIdx++, colCount, 'Vendor Name', grn?.vendorName || '—', 'Work Order / Project', grn?.projectId || inspections?.[0]?.projectId || '—');
  addMetaRow(sheet, rowIdx++, colCount, 'Vendor Invoice #', `${grn?.invoiceNo || '—'} (${formatDate(grn?.invoiceDate)})`, 'GRN Received Date', formatDate(grn?.receivedDate));
  addMetaRow(sheet, rowIdx++, colCount, 'Overall QC Status', (grn?.qcStatus || 'QC_INSPECTED').replace(/_/g, ' '), 'Inspected By & On', `${inspectorName} • ${formatDateTime(inspectedOn)}`);

  sheet.getRow(rowIdx++).height = 8;

  const headers = [
    '#',
    'INSPECTION #',
    'ITEM CODE',
    'ITEM DESCRIPTION',
    'UOM',
    'RECEIVED',
    'APPROVED',
    'REJECTED',
    'VERDICT',
    'REJECTION REASON & REMARKS'
  ];
  const hdrRow = sheet.getRow(rowIdx++);
  hdrRow.height = 24;
  headers.forEach((h, i) => {
    const cell = hdrRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_DARK } };
    cell.alignment = { vertical: 'middle', horizontal: i === 0 || i === 4 || i === 8 ? 'center' : i >= 5 && i <= 7 ? 'right' : 'left', wrapText: true };
    cell.border = THIN_BORDER;
  });

  let sumRec = 0;
  let sumAcc = 0;
  let sumRej = 0;

  (inspections || []).forEach((insp, idx) => {
    const rec = Number(insp.receivedQty?.baseQty ?? insp.receivedQty ?? 0);
    const acc = Number(insp.acceptedQty?.baseQty ?? insp.acceptedQty ?? 0);
    const rej = Number(insp.rejectedQty?.baseQty ?? insp.rejectedQty ?? 0);
    const uom = insp.receivedQty?.baseUom || 'Nos';
    sumRec += rec;
    sumAcc += acc;
    sumRej += rej;

    const defectReasons = Array.isArray(insp.defects)
      ? insp.defects.map((d) => d?.reason).filter(Boolean).join('; ')
      : '';
    const notesText = [defectReasons && `Reason: ${defectReasons}`, insp.inspectorRemarks].filter(Boolean).join('\n') || '—';

    const row = sheet.getRow(rowIdx++);
    row.height = Math.max(23, notesText.split('\n').length * 15 + 6);
    const zebra = idx % 2 === 1 ? COLORS.SLATE_LIGHT : COLORS.WHITE;
    const isPass = rej <= 0;

    const vals = [
      idx + 1,
      insp.inspectionNumber || '—',
      insp.itemCode || '—',
      insp.itemName || '—',
      uom,
      rec,
      acc,
      rej,
      (insp.overallVerdict || (isPass ? 'ACCEPTED' : 'REJECTED_HOLD')).replace(/_/g, ' '),
      notesText
    ];

    vals.forEach((v, i) => {
      const cell = row.getCell(i + 1);
      cell.value = v;
      cell.border = THIN_BORDER;
      if (i === 8) {
        cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: isPass ? COLORS.EMERALD_DARK : COLORS.RED_DARK } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isPass ? COLORS.EMERALD_TINT : COLORS.RED_TINT } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else {
        cell.font = {
          name: i === 1 || i === 2 ? 'Consolas' : 'Calibri',
          size: 9.5,
          bold: i === 2 || i === 3 || i === 6 || (i === 7 && rej > 0),
          color: { argb: i === 6 ? COLORS.EMERALD_DARK : i === 7 && rej > 0 ? COLORS.RED_DARK : COLORS.SLATE_DARK }
        };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
        cell.alignment = { vertical: 'middle', horizontal: i === 0 || i === 4 ? 'center' : i >= 5 && i <= 7 ? 'right' : 'left', wrapText: i === 3 || i === 9 };
      }
    });
  });

  // Totals Summary Row
  const totRow = sheet.getRow(rowIdx++);
  totRow.height = 25;
  sheet.mergeCells(totRow.number, 1, totRow.number, 5);
  totRow.getCell(1).value = `TOTAL INSPECTED LINES: ${(inspections || []).length}`;
  totRow.getCell(6).value = sumRec;
  totRow.getCell(7).value = sumAcc;
  totRow.getCell(8).value = sumRej;
  sheet.mergeCells(totRow.number, 9, totRow.number, 10);
  const scnList = (scns || []).map((s) => s.scnNumber).filter(Boolean).join(', ');
  totRow.getCell(9).value = scnList ? `SCNs Issued: ${scnList}` : 'Zero Rejections — Cleared to Store';

  for (let c = 1; c <= colCount; c++) {
    const cell = totRow.getCell(c);
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: c === 7 ? COLORS.EMERALD_DARK : c === 8 && sumRej > 0 ? COLORS.RED_DARK : COLORS.ORANGE_DARK }
    };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.ORANGE_TINT } };
    cell.alignment = { vertical: 'middle', horizontal: c >= 6 && c <= 8 ? 'right' : 'left', indent: c === 1 || c === 9 ? 1 : 0 };
    cell.border = {
      top: { style: 'medium', color: { argb: COLORS.SAFETY_ORANGE } },
      bottom: { style: 'medium', color: { argb: COLORS.SAFETY_ORANGE } },
      left: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } },
      right: { style: 'thin', color: { argb: COLORS.SLATE_BORDER } }
    };
  }

  addSignOffFooter(sheet, rowIdx, colCount, companyInfo, 'INSPECTED BY (IQC)', 'QUALITY ASSURANCE HEAD', 'STORE RECEIPT ACKNOWLEDGMENT');

  return workbook.xlsx.writeBuffer();
}

/**
 * Generates Branded Supplier Corrective Notice (SCN) (.xlsx)
 */
export async function generateScnWorkbook({ scn, companyInfo }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = companyInfo?.companyName || 'Machine House ERP';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Supplier Corrective Notice', {
    views: [{ state: 'frozen', ySplit: 13 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 }
    }
  });

  const colCount = 10;
  sheet.columns = [
    { width: 16 },
    { width: 28 },
    { width: 9 },
    { width: 11 },
    { width: 11 },
    { width: 12 },
    { width: 14 },
    { width: 16 },
    { width: 26 },
    { width: 28 }
  ];

  let rowIdx = await addCompanyLetterhead(
    workbook,
    sheet,
    colCount,
    companyInfo,
    'SUPPLIER CORRECTIVE NOTICE (SCN) — NON-CONFORMING MATERIAL',
    scn.scnNumber || '',
    COLORS.RED_PRIMARY
  );

  sheet.getRow(rowIdx++).height = 6;

  addMetaRow(sheet, rowIdx++, colCount, 'SCN Number', scn.scnNumber || '—', 'Inspection Ref #', scn.inspectionNumber || '—');
  addMetaRow(sheet, rowIdx++, colCount, 'Vendor / Supplier', scn.vendorName || '—', 'Against PO #', scn.poNumber || '—');
  addMetaRow(sheet, rowIdx++, colCount, 'GRN Reference', scn.grnNumber || '—', 'Work Order / Project', scn.projectId || '—');
  addMetaRow(sheet, rowIdx++, colCount, 'SCN Status', (scn.status || 'OPEN_HOLD').replace(/_/g, ' '), 'Corrective Action', `${(scn.correctiveAction || 'PENDING').replace(/_/g, ' ')} • Issued ${formatDateTime(scn.createdAt)}`);

  sheet.getRow(rowIdx++).height = 8;

  const headers = [
    'ITEM CODE',
    'ITEM DESCRIPTION',
    'UOM',
    'RECEIVED',
    'APPROVED',
    'REJECTED',
    'UNIT RATE (₹)',
    'REJECTED VALUE (₹)',
    'REJECTION REASON',
    'INSPECTOR REMARKS'
  ];
  const hdrRow = sheet.getRow(rowIdx++);
  hdrRow.height = 24;
  headers.forEach((h, i) => {
    const cell = hdrRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: COLORS.WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_DARK } };
    cell.alignment = { vertical: 'middle', horizontal: i === 2 ? 'center' : i >= 3 && i <= 7 ? 'right' : 'left', wrapText: true };
    cell.border = THIN_BORDER;
  });

  const rec = Number(scn.receivedQty || 0);
  const acc = Number(scn.approvedQty || 0);
  const rej = Number(scn.rejectedQty || 0);
  const rate = Number(scn.unitRate || 0);
  const rejVal = Math.round(rej * rate * 100) / 100;

  const dataRow = sheet.getRow(rowIdx++);
  dataRow.height = 34;
  [
    scn.itemCode || '—',
    scn.itemName || '—',
    scn.uom || 'Nos',
    rec,
    acc,
    rej,
    rate,
    rejVal,
    scn.rejectionReason || 'Non-conformance observed during IQC',
    scn.inspectorRemarks || '—'
  ].forEach((v, i) => {
    const cell = dataRow.getCell(i + 1);
    cell.value = v;
    cell.border = THIN_BORDER;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i === 5 || i === 7 ? COLORS.RED_TINT : COLORS.WHITE } };
    cell.font = {
      name: i === 0 ? 'Consolas' : 'Calibri',
      size: 9.5,
      bold: i === 0 || i === 1 || i === 5 || i === 7,
      color: { argb: i === 5 || i === 7 ? COLORS.RED_DARK : COLORS.SLATE_DARK }
    };
    cell.alignment = { vertical: 'middle', horizontal: i === 2 ? 'center' : i >= 3 && i <= 7 ? 'right' : 'left', wrapText: true };
    if (i === 6 || i === 7) cell.numFmt = '#,##0.00';
  });

  // Action Notice Banner
  sheet.getRow(rowIdx++).height = 8;
  sheet.mergeCells(rowIdx, 1, rowIdx, colCount);
  const noticeRow = sheet.getRow(rowIdx++);
  noticeRow.height = 38;
  const nc = noticeRow.getCell(1);
  nc.value =
    'SUPPLIER ACTION REQUIRED: Rejected material has been segregated and placed in QC Hold / Quarantine. Please arrange replacement, rework, or credit/debit note settlement within 48 hours and submit root-cause corrective action to Quality & Purchase.';
  nc.font = { name: 'Calibri', size: 9, bold: true, color: { argb: COLORS.RED_DARK } };
  nc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.RED_TINT } };
  nc.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  for (let c = 1; c <= colCount; c++) {
    noticeRow.getCell(c).border = THIN_BORDER;
  }

  addSignOffFooter(sheet, rowIdx, colCount, companyInfo, 'ISSUED BY (QA INSPECTOR)', 'PURCHASE / VENDOR COORDINATOR', 'SUPPLIER ACKNOWLEDGMENT');

  return workbook.xlsx.writeBuffer();
}
