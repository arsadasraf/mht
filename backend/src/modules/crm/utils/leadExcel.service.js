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
  ORANGE_TINT: 'FFFFF7ED',
  AMBER_ACCENT: 'FFF59E0B',
  AMBER_TINT: 'FFFEF3C7',
  SLATE_DARK: 'FF0F172A',
  SLATE_MID: 'FF334155',
  SLATE_MUTED: 'FF64748B',
  SLATE_LIGHT: 'FFF8FAFC',
  SLATE_HEADER: 'FFF1F5F9',
  SLATE_BORDER: 'FFCBD5E1',
  WHITE: 'FFFFFFFF',
  EMERALD_DARK: 'FF047857',
  EMERALD_TINT: 'FFECFDF5'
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

function formatAttachmentList(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return '—';
  const lines = arr.map((f, i) => {
    const name = String(f?.name || `File ${i + 1}`).trim();
    const url = String(f?.url || '').trim();
    if (!url || url.startsWith('data:')) {
      return `${i + 1}. ${name} [Embedded]`;
    }
    return `${i + 1}. ${name} (${url})`;
  });
  return `${arr.length} file(s):\n${lines.join('\n')}`.slice(0, 30000);
}

async function addBrandedSheetHeader(workbook, sheet, colCount, companyInfo, bannerTitle, metaRight) {
  const info = companyInfo || {};
  const companyName = info.companyName || info.legalEntityName || 'Machine House - Winding Technologies';
  const tagline = info.tagline || 'House of Innovations.....';
  const worksAddress = info.worksAddress || info.registeredOffice || '';
  const taxContact = [
    info.gstin ? `GSTIN: ${info.gstin}` : '',
    info.pan ? `PAN: ${info.pan}` : '',
    info.phone ? `Tel: ${info.phone}` : '',
    info.email ? `Email: ${info.email}` : ''
  ]
    .filter(Boolean)
    .join('   |   ');

  // Row 1: Amber Top Accent Stripe
  sheet.mergeCells(1, 1, 1, colCount);
  sheet.getRow(1).height = 6;
  sheet.getRow(1).getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.AMBER_ACCENT } };

  // Rows 2-4: Crisp White Letterhead
  sheet.mergeCells(2, 1, 4, 2);
  sheet.getCell(2, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.WHITE } };

  const logo = await loadLogoBuffer(info.logoPlateUrl || info.logoUrl || info.logoIconUrl);
  if (logo) {
    const imgId = workbook.addImage({ buffer: logo.buffer, extension: logo.extension });
    sheet.addImage(imgId, { tl: { col: 0.12, row: 1.15 }, ext: { width: 148, height: 56 } });
  }

  sheet.mergeCells(2, 3, 2, colCount);
  sheet.getRow(2).height = 24;
  const r2 = sheet.getRow(2).getCell(3);
  r2.value = companyName.toUpperCase();
  r2.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.SLATE_DARK } };
  r2.alignment = { vertical: 'middle', horizontal: 'left' };

  sheet.mergeCells(3, 3, 3, colCount);
  sheet.getRow(3).height = 17;
  const r3 = sheet.getRow(3).getCell(3);
  r3.value = [tagline, worksAddress].filter(Boolean).join('   •   ');
  r3.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: COLORS.SLATE_MUTED } };
  r3.alignment = { vertical: 'middle', horizontal: 'left' };

  sheet.mergeCells(4, 3, 4, colCount);
  sheet.getRow(4).height = 16;
  const r4 = sheet.getRow(4).getCell(3);
  r4.value = taxContact || 'CRM & Sales Execution Register';
  r4.font = { name: 'Calibri', size: 9, color: { argb: COLORS.SLATE_MID } };
  r4.alignment = { vertical: 'middle', horizontal: 'left' };

  // Row 5: Safety Orange Banner
  sheet.mergeCells(5, 1, 5, colCount);
  sheet.getRow(5).height = 24;
  const r5 = sheet.getRow(5).getCell(1);
  r5.value = `${bannerTitle}   —   ${metaRight}`;
  r5.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SAFETY_ORANGE } };
  r5.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.WHITE } };
  r5.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  // Row 6: Spacer
  sheet.getRow(6).height = 8;
}

function styleHeaderRow(row, colCount) {
  row.height = 24;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_HEADER } };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.SLATE_DARK } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = THIN_BORDER;
  }
}

function styleDataRow(row, colCount, isAlt) {
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    if (isAlt) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.SLATE_LIGHT } };
    }
    cell.font = { name: 'Calibri', size: 9.5, color: { argb: COLORS.SLATE_DARK } };
    cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
    cell.border = THIN_BORDER;
  }
}

/**
 * Generates a Branded 3-Sheet Excel Workbook for CRM Leads & Enquiries:
 *   Sheet 1: Leads Summary (All Basic Fields)
 *   Sheet 2: Requirement Details (Line-by-Line Customer Requirements + Specs + Remarks + Attachments)
 *   Sheet 3: Follow-Up & Stage History (Complete Audit Timeline)
 */
export async function generateLeadsExportWorkbook({ leads = [], companyInfo = {} }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Machine House ERP';
  workbook.created = new Date();
  const exportTimestamp = formatDateTime(new Date());

  /* ==========================================================================
   * SHEET 1: LEADS SUMMARY (ALL BASIC FIELDS)
   * ======================================================================== */
  const summarySheet = workbook.addWorksheet('Leads Summary', {
    views: [{ state: 'frozen', ySplit: 7 }]
  });

  const summaryCols = [
    { header: '#', width: 6 },
    { header: 'Lead #', width: 18 },
    { header: 'Enquiry Date', width: 15 },
    { header: 'Company Name', width: 28 },
    { header: 'Contact Person', width: 22 },
    { header: 'Phone / WhatsApp', width: 18 },
    { header: 'Email', width: 26 },
    { header: 'City', width: 15 },
    { header: 'State', width: 15 },
    { header: 'Country', width: 14 },
    { header: 'Source', width: 16 },
    { header: 'Priority', width: 12 },
    { header: 'Stage', width: 18 },
    { header: 'Categories', width: 28 },
    { header: 'Customer Requirements (Summary)', width: 38 },
    { header: 'Req. Count', width: 12 },
    { header: 'Total Qty', width: 12 },
    { header: 'Quotation #', width: 20 },
    { header: 'General Notes', width: 32 },
    { header: 'Created By', width: 20 },
    { header: 'Created At', width: 20 },
    { header: 'Last Updated By', width: 20 },
    { header: 'Last Updated At', width: 20 }
  ];

  await addBrandedSheetHeader(
    workbook,
    summarySheet,
    summaryCols.length,
    companyInfo,
    'CRM LEADS & ENQUIRIES — SUMMARY REGISTER',
    `${leads.length} Record(s) • Exported: ${exportTimestamp}`
  );

  summaryCols.forEach((col, i) => {
    summarySheet.getColumn(i + 1).width = col.width;
  });

  const s1Header = summarySheet.getRow(7);
  summaryCols.forEach((col, i) => {
    s1Header.getCell(i + 1).value = col.header;
  });
  styleHeaderRow(s1Header, summaryCols.length);

  leads.forEach((ld, idx) => {
    const prods = Array.isArray(ld.products) ? ld.products : [];
    const catLabels = Array.from(
      new Set(
        prods
          .map((p) =>
            p?.categoryCode && p?.categoryName
              ? `[${p.categoryCode}] ${p.categoryName}`
              : p?.categoryName || p?.categoryCode || ''
          )
          .filter(Boolean)
      )
    );
    const reqSummary =
      prods.length > 0
        ? prods
            .map((p) => {
              const q = Number(p?.quantity) || 1;
              const name = p?.modelName || p?.modelCode || 'Custom Requirement';
              return q > 1 ? `${q}x ${name}` : name;
            })
            .join('\n')
        : ld.machineModel || ld.machineRequirement || '—';

    const totalQty = prods.reduce((acc, p) => acc + (Number(p?.quantity) || 1), 0);
    const quotes = Array.isArray(ld.quotations) ? ld.quotations : [];
    const quoteNums = quotes.map((q) => q.quoteNumber).filter(Boolean).join(', ') || '—';
    const createdBy = ld.createdBy
      ? `${ld.createdBy.firstName || ''} ${ld.createdBy.lastName || ''}`.trim()
      : ld.createdByName || 'System';
    const updatedBy = ld.updatedBy
      ? `${ld.updatedBy.firstName || ''} ${ld.updatedBy.lastName || ''}`.trim()
      : ld.updatedByName || createdBy;

    const row = summarySheet.addRow([
      idx + 1,
      ld.leadNumber || '—',
      formatDate(ld.createdAt),
      ld.companyName || '—',
      ld.customerName || '—',
      ld.contactPhone || '—',
      ld.contactEmail || '—',
      ld.city || '—',
      ld.state || '—',
      ld.country || '—',
      ld.source || 'DIRECT_SALES',
      ld.priority || 'MEDIUM',
      String(ld.stage || 'NEW').replace(/_/g, ' '),
      catLabels.length > 0 ? catLabels.join(', ') : '—',
      reqSummary,
      prods.length,
      totalQty || (ld.machineModel ? 1 : 0),
      quoteNums,
      ld.notes || '—',
      createdBy,
      formatDateTime(ld.createdAt),
      updatedBy,
      formatDateTime(ld.updatedAt)
    ]);
    styleDataRow(row, summaryCols.length, idx % 2 === 1);
    row.getCell(1).alignment = { vertical: 'top', horizontal: 'center' };
    row.getCell(16).alignment = { vertical: 'top', horizontal: 'right' };
    row.getCell(17).alignment = { vertical: 'top', horizontal: 'right' };
  });

  summarySheet.autoFilter = {
    from: { row: 7, column: 1 },
    to: { row: Math.max(7, 7 + leads.length), column: summaryCols.length }
  };

  /* ==========================================================================
   * SHEET 2: REQUIREMENT DETAILS (LINE-BY-LINE CUSTOMER REQUIREMENTS)
   * ======================================================================== */
  const reqSheet = workbook.addWorksheet('Requirement Details', {
    views: [{ state: 'frozen', ySplit: 7 }]
  });

  const reqCols = [
    { header: '#', width: 6 },
    { header: 'Lead #', width: 18 },
    { header: 'Company Name', width: 26 },
    { header: 'Contact Person', width: 20 },
    { header: 'Stage', width: 16 },
    { header: 'Category Code', width: 16 },
    { header: 'Category Name', width: 24 },
    { header: 'Customer Requirement', width: 32 },
    { header: 'Qty', width: 10 },
    { header: 'Technical Specifications & Details', width: 42 },
    { header: 'Remark', width: 30 },
    { header: 'Photos (Count & Links)', width: 34 },
    { header: 'PDFs (Count & Links)', width: 34 },
    { header: 'Excel Files (Count & Links)', width: 34 }
  ];

  const allReqRows = [];
  leads.forEach((ld) => {
    const prods = Array.isArray(ld.products) && ld.products.length > 0
      ? ld.products
      : ld.machineModel || ld.machineRequirement
      ? [{ modelName: ld.machineModel || ld.machineRequirement, quantity: 1, specifications: ld.machineRequirement || '' }]
      : [];

    prods.forEach((p) => {
      allReqRows.push({
        leadNumber: ld.leadNumber || '—',
        companyName: ld.companyName || '—',
        customerName: ld.customerName || '—',
        stage: String(ld.stage || 'NEW').replace(/_/g, ' '),
        categoryCode: p?.categoryCode || '—',
        categoryName: p?.categoryName || '—',
        requirement: p?.modelName || p?.modelCode || 'Custom Requirement',
        qty: Number(p?.quantity) || 1,
        specifications: p?.specifications || '—',
        remark: p?.remark || '—',
        photos: formatAttachmentList(p?.photos),
        pdfs: formatAttachmentList(p?.pdfs),
        excels: formatAttachmentList(p?.excels)
      });
    });
  });

  await addBrandedSheetHeader(
    workbook,
    reqSheet,
    reqCols.length,
    companyInfo,
    'CUSTOMER REQUIREMENT DETAILS — SPECIFICATIONS, REMARKS & ATTACHMENTS',
    `${allReqRows.length} Requirement(s) across ${leads.length} Lead(s) • Exported: ${exportTimestamp}`
  );

  reqCols.forEach((col, i) => {
    reqSheet.getColumn(i + 1).width = col.width;
  });

  const s2Header = reqSheet.getRow(7);
  reqCols.forEach((col, i) => {
    s2Header.getCell(i + 1).value = col.header;
  });
  styleHeaderRow(s2Header, reqCols.length);

  allReqRows.forEach((item, idx) => {
    const row = reqSheet.addRow([
      idx + 1,
      item.leadNumber,
      item.companyName,
      item.customerName,
      item.stage,
      item.categoryCode,
      item.categoryName,
      item.requirement,
      item.qty,
      item.specifications,
      item.remark,
      item.photos,
      item.pdfs,
      item.excels
    ]);
    styleDataRow(row, reqCols.length, idx % 2 === 1);
    row.getCell(1).alignment = { vertical: 'top', horizontal: 'center' };
    row.getCell(9).alignment = { vertical: 'top', horizontal: 'right' };
  });

  reqSheet.autoFilter = {
    from: { row: 7, column: 1 },
    to: { row: Math.max(7, 7 + allReqRows.length), column: reqCols.length }
  };

  /* ==========================================================================
   * SHEET 3: FOLLOW-UP & STAGE HISTORY
   * ======================================================================== */
  const historySheet = workbook.addWorksheet('Follow-Up & Stage History', {
    views: [{ state: 'frozen', ySplit: 7 }]
  });

  const historyCols = [
    { header: '#', width: 6 },
    { header: 'Lead #', width: 18 },
    { header: 'Company Name', width: 28 },
    { header: 'Event Type', width: 18 },
    { header: 'Stage / Transition', width: 26 },
    { header: 'Note / Loss Reason', width: 46 },
    { header: 'Next Follow-Up Date', width: 18 },
    { header: 'Logged By', width: 22 },
    { header: 'Logged At', width: 20 }
  ];

  const historyRows = [];
  leads.forEach((ld) => {
    const followUps = Array.isArray(ld.followUpNotes) ? ld.followUpNotes : [];
    const stageEvents = Array.isArray(ld.stageHistory) ? ld.stageHistory : [];

    followUps.forEach((n) => {
      historyRows.push({
        leadNumber: ld.leadNumber || '—',
        companyName: ld.companyName || '—',
        eventType: 'Follow-Up Note',
        stageTransition: String(n.stage || ld.stage || 'NEW').replace(/_/g, ' '),
        note: n.note || '—',
        nextFollowUp: n.nextFollowUp ? formatDate(n.nextFollowUp) : '—',
        loggedBy: n.createdByName || 'Sales User',
        loggedAt: n.createdAt
      });
    });

    stageEvents.forEach((h) => {
      historyRows.push({
        leadNumber: ld.leadNumber || '—',
        companyName: ld.companyName || '—',
        eventType: 'Stage Transition',
        stageTransition: `${String(h.fromStage || '').replace(/_/g, ' ')} -> ${String(h.toStage || '').replace(/_/g, ' ')}`,
        note: [h.note, h.lossReason ? `Loss Reason: ${h.lossReason}` : ''].filter(Boolean).join(' | ') || '—',
        nextFollowUp: '—',
        loggedBy: h.createdByName || 'Sales User',
        loggedAt: h.createdAt
      });
    });
  });

  historyRows.sort((a, b) => new Date(b.loggedAt || 0).getTime() - new Date(a.loggedAt || 0).getTime());

  await addBrandedSheetHeader(
    workbook,
    historySheet,
    historyCols.length,
    companyInfo,
    'FOLLOW-UP NOTES & STAGE TRANSITION AUDIT LOG',
    `${historyRows.length} Event(s) • Exported: ${exportTimestamp}`
  );

  historyCols.forEach((col, i) => {
    historySheet.getColumn(i + 1).width = col.width;
  });

  const s3Header = historySheet.getRow(7);
  historyCols.forEach((col, i) => {
    s3Header.getCell(i + 1).value = col.header;
  });
  styleHeaderRow(s3Header, historyCols.length);

  historyRows.forEach((ev, idx) => {
    const row = historySheet.addRow([
      idx + 1,
      ev.leadNumber,
      ev.companyName,
      ev.eventType,
      ev.stageTransition,
      ev.note,
      ev.nextFollowUp,
      ev.loggedBy,
      formatDateTime(ev.loggedAt)
    ]);
    styleDataRow(row, historyCols.length, idx % 2 === 1);
    row.getCell(1).alignment = { vertical: 'top', horizontal: 'center' };
  });

  historySheet.autoFilter = {
    from: { row: 7, column: 1 },
    to: { row: Math.max(7, 7 + historyRows.length), column: historyCols.length }
  };

  return workbook.xlsx.writeBuffer();
}
