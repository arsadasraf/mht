/**
 * Machine House (MH) ERP — Unified Frontend Excel (.xlsx) Export Helper
 *
 * Replaces raw .csv downloads & unstyled SheetJS dumps with clean, concise,
 * standardized .xlsx workbooks with compact corporate title headers, auto-sized
 * column widths, and uniform `MH_<Document>_<YYYY-MM-DD>.xlsx` filenames.
 */

import * as XLSX from 'xlsx';

export interface MhExcelSheetSpec {
  name: string;
  title?: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
  maxColWidth?: number;
}

export interface MhExcelExportOptions {
  /** Base filename without extension, e.g. `MH_Customers_Master` (date appended automatically if appendDate !== false) */
  filePrefix: string;
  appendDate?: boolean;
  companyName?: string;
  sheets: MhExcelSheetSpec[];
}

const sanitizeSheetName = (name: string, fallback: string): string => {
  const cleaned = String(name || fallback)
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim();
  return (cleaned || fallback).slice(0, 31);
};

const sanitizeFileName = (name: string): string =>
  String(name || 'MH_Export')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');

export const exportMhExcelWorkbook = ({
  filePrefix,
  appendDate = true,
  companyName = 'Machine House - Winding Technologies',
  sheets
}: MhExcelExportOptions): void => {
  const wb = XLSX.utils.book_new();
  const today = new Date().toISOString().split('T')[0];
  const generatedStamp = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  sheets.forEach((sheet, idx) => {
    const aoa: (string | number | boolean | null | undefined)[][] = [];

    // Compact 3-row header block (Company + Document Title + Metadata)
    const docHeading = sheet.title || sheet.name;
    aoa.push([`${companyName} — ${docHeading}`]);
    aoa.push([
      sheet.subtitle
        ? `${sheet.subtitle}  |  Records: ${sheet.rows.length}  |  Generated: ${generatedStamp}`
        : `Records: ${sheet.rows.length}  |  Generated: ${generatedStamp}`
    ]);
    aoa.push([]);

    // Table headers + rows
    aoa.push(sheet.headers);
    sheet.rows.forEach((r) => aoa.push(r));

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Merge title & subtitle across all columns
    const lastCol = Math.max(0, sheet.headers.length - 1);
    if (lastCol > 0) {
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: lastCol } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: lastCol } }
      ];
    }

    // Smart auto-fit column widths (capped so sheets stay crisp & readable)
    const cap = sheet.maxColWidth || 42;
    const colWidths = sheet.headers.map((header, colIdx) => {
      let maxLen = String(header || '').length + 3;
      sheet.rows.forEach((row) => {
        const cellVal = row[colIdx];
        const strLen = cellVal === null || cellVal === undefined ? 0 : String(cellVal).length;
        if (strLen + 2 > maxLen) maxLen = strLen + 2;
      });
      return { wch: Math.min(Math.max(maxLen, 10), cap) };
    });
    ws['!cols'] = colWidths;

    // Enable Excel AutoFilter on header row (row index 3 -> Excel row 4)
    if (sheet.headers.length > 0) {
      const endColLetter = XLSX.utils.encode_col(lastCol);
      const endRowNum = 4 + sheet.rows.length;
      ws['!autofilter'] = { ref: `A4:${endColLetter}${endRowNum}` };
    }

    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(sheet.name, `Sheet${idx + 1}`));
  });

  const base = sanitizeFileName(filePrefix);
  const finalName = appendDate ? `${base}_${today}.xlsx` : `${base}.xlsx`;
  XLSX.writeFile(wb, finalName);
};
