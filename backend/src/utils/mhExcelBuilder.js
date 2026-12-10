/**
 * Machine House (MH) ERP — Unified Backend ExcelJS Corporate Workbook Builder
 *
 * Single source of truth for all backend-generated .xlsx workbooks:
 * - Strict S3 Logo Loading (ONLY embeds logo when an uploaded http/https/s3 URL exists; zero /branding/ fallback).
 * - Unified crisp 4-row corporate letterhead with Safety Orange (#FF6A00) accent bar.
 * - Consistent Slate table header styling, alternating zebra rows, auto-filter, frozen header row.
 * - Consistent `MH_<Document>_<RefOrDate>.xlsx` filename sanitizer.
 */

import ExcelJS from 'exceljs';

export const MH_EXCEL_COLORS = {
  brandOrange: 'FF6A00',
  amberAccent: 'F59E0B',
  crimsonAccent: 'DC2626',
  slateHeaderBg: '1E293B',
  slateSubtleBg: 'F8FAFC',
  borderSlate: 'CBD5E1',
  textDark: '0F172A',
  textMuted: '64748B',
  white: 'FFFFFF'
};

export const sanitizeExcelFilename = (name) =>
  String(name || 'MH_Export')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');

export const buildMhExcelFilename = (prefix, refOrDate) => {
  const dateStr = new Date().toISOString().split('T')[0];
  const suffix = refOrDate ? sanitizeExcelFilename(refOrDate) : dateStr;
  return `${sanitizeExcelFilename(prefix)}_${suffix}.xlsx`;
};

/**
 * Loads an uploaded S3 / HTTP(S) company logo buffer for ExcelJS.
 * Strictly returns null if no real uploaded logo exists (never falls back to static /branding/ files).
 */
export const loadCompanyLogoFromS3 = async (logoUrl) => {
  const clean = String(logoUrl || '').trim();
  if (!clean) return null;
  if (clean.includes('/branding/mh_logo_plate.png') || clean.includes('/branding/mh_icon.png')) {
    return null;
  }
  if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
    return null;
  }
  try {
    const resp = await fetch(clean);
    if (!resp.ok) return null;
    const arrayBuf = await resp.arrayBuffer();
    const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
    const extension = contentType.includes('jpeg') || contentType.includes('jpg') ? 'jpeg' : 'png';
    return { buffer: Buffer.from(arrayBuf), extension };
  } catch {
    return null;
  }
};

/**
 * Applies the unified 4-row Machine House ERP corporate letterhead + Safety Orange accent ribbon
 * to a worksheet and returns the next available row index (typically row 6).
 */
export const applyMhExcelLetterhead = async ({
  workbook,
  worksheet,
  companyInfo = {},
  documentTitle,
  subtitle = '',
  totalColumns = 8,
  accentHex = MH_EXCEL_COLORS.brandOrange
}) => {
  const lastCol = Math.max(2, totalColumns);
  const companyName = String(
    companyInfo.legalName || companyInfo.companyName || 'Machine House - Winding Technologies'
  ).trim();
  const addressLine = [
    companyInfo.registeredAddress || companyInfo.address || '',
    companyInfo.gstin ? `GSTIN: ${companyInfo.gstin}` : '',
    companyInfo.phone ? `Ph: ${companyInfo.phone}` : '',
    companyInfo.email ? companyInfo.email : ''
  ]
    .filter(Boolean)
    .join('  |  ');

  const generatedStamp = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  // Row 1: Thin Brand Accent Stripe
  worksheet.mergeCells(1, 1, 1, lastCol);
  worksheet.getRow(1).height = 5;
  worksheet.getCell(1, 1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: `FF${accentHex}` }
  };

  // Optional S3 Logo in top-left (Cols A–B across Rows 2–3)
  const logoData = await loadCompanyLogoFromS3(companyInfo.logoUrl);
  const textStartCol = logoData ? 3 : 1;

  if (logoData && workbook) {
    try {
      const imgId = workbook.addImage({
        buffer: logoData.buffer,
        extension: logoData.extension
      });
      worksheet.addImage(imgId, {
        tl: { col: 0.15, row: 1.15 },
        ext: { width: 120, height: 34 }
      });
    } catch {
      // Ignore image embed failure cleanly
    }
  }

  // Row 2: Company Legal Name
  worksheet.mergeCells(2, textStartCol, 2, lastCol);
  const r2 = worksheet.getRow(2);
  r2.height = 22;
  const c2 = worksheet.getCell(2, textStartCol);
  c2.value = companyName;
  c2.font = { name: 'Calibri', size: 13, bold: true, color: { argb: `FF${MH_EXCEL_COLORS.textDark}` } };
  c2.alignment = { vertical: 'middle', horizontal: 'left' };

  // Row 3: Address / GSTIN / Contact
  worksheet.mergeCells(3, textStartCol, 3, lastCol);
  const r3 = worksheet.getRow(3);
  r3.height = 16;
  const c3 = worksheet.getCell(3, textStartCol);
  c3.value = addressLine || 'Engineer-to-Order Manufacturing ERP';
  c3.font = { name: 'Calibri', size: 9, color: { argb: `FF${MH_EXCEL_COLORS.textMuted}` } };
  c3.alignment = { vertical: 'middle', horizontal: 'left' };

  // Row 4: Document Title Banner
  worksheet.mergeCells(4, 1, 4, lastCol);
  const r4 = worksheet.getRow(4);
  r4.height = 22;
  const c4 = worksheet.getCell(4, 1);
  c4.value = subtitle
    ? `${String(documentTitle || '').toUpperCase()}  —  ${subtitle}  (Generated: ${generatedStamp})`
    : `${String(documentTitle || '').toUpperCase()}  —  Generated: ${generatedStamp}`;
  c4.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: `FF${MH_EXCEL_COLORS.white}` } };
  c4.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: `FF${accentHex}` }
  };
  c4.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  // Row 5: Blank spacer
  worksheet.getRow(5).height = 6;

  return 6;
};

/**
 * Styles a table header row with crisp dark-slate fill and white bold typography.
 */
export const styleMhTableHeaderRow = (row, colCount) => {
  row.height = 22;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: `FF${MH_EXCEL_COLORS.white}` } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: `FF${MH_EXCEL_COLORS.slateHeaderBg}` }
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: `FF${MH_EXCEL_COLORS.borderSlate}` } },
      bottom: { style: 'thin', color: { argb: `FF${MH_EXCEL_COLORS.borderSlate}` } },
      left: { style: 'thin', color: { argb: `FF${MH_EXCEL_COLORS.borderSlate}` } },
      right: { style: 'thin', color: { argb: `FF${MH_EXCEL_COLORS.borderSlate}` } }
    };
  }
};

/**
 * Styles a data row with crisp borders and subtle zebra striping.
 */
export const styleMhDataRow = (row, colCount, isEven = false) => {
  row.height = 19;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.font = { name: 'Calibri', size: 9.5, color: { argb: `FF${MH_EXCEL_COLORS.textDark}` } };
    if (isEven) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: `FF${MH_EXCEL_COLORS.slateSubtleBg}` }
      };
    }
    cell.alignment = { vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'hair', color: { argb: `FF${MH_EXCEL_COLORS.borderSlate}` } },
      bottom: { style: 'hair', color: { argb: `FF${MH_EXCEL_COLORS.borderSlate}` } },
      left: { style: 'hair', color: { argb: `FF${MH_EXCEL_COLORS.borderSlate}` } },
      right: { style: 'hair', color: { argb: `FF${MH_EXCEL_COLORS.borderSlate}` } }
    };
  }
};

export const createMhWorkbook = () => {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Machine House ERP';
  wb.created = new Date();
  return wb;
};
