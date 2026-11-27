import ExcelJS from 'exceljs';

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } }
};

const HEADER_GOLD_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFC000' }
};

const BANNER_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFF7ED' }
};

const formatDate = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day}-${months[d.getMonth()]}-${String(d.getFullYear()).slice(-2)}`;
};

const STATUS_LABELS = {
  RECEIVED: 'Received',
  OA_ISSUED: 'OA Issued',
  WORK_ORDER_CREATED: 'Work Order Created',
  PROJECT_CONVERTED: 'Work Order Created',
  IN_PROGRESS: 'In Progress',
  DISPATCHED: 'Dispatched',
  COMMISSIONED: 'Commissioned',
  CANCELLED: 'Cancelled'
};

const applyStatusCellStyle = (cell, status) => {
  const st = String(status || '').toUpperCase();
  if (st === 'COMMISSIONED' || st === 'DISPATCHED') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
    cell.font = { bold: true, size: 9, color: { argb: 'FF065F46' } };
  } else if (st === 'IN_PROGRESS' || st === 'WORK_ORDER_CREATED' || st === 'PROJECT_CONVERTED') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
    cell.font = { bold: true, size: 9, color: { argb: 'FF075985' } };
  } else if (st === 'OA_ISSUED') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
    cell.font = { bold: true, size: 9, color: { argb: 'FF92400E' } };
  } else if (st === 'CANCELLED') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
    cell.font = { bold: true, size: 9, color: { argb: 'FF991B1B' } };
  } else {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.font = { bold: true, size: 9, color: { argb: 'FF334155' } };
  }
};

/**
 * Resolves all 6 PO lifecycle stage dates from statusHistory + historical fallbacks.
 */
export function resolvePoStageDates(po, linkedProject = null) {
  const hist = po?.statusHistory && typeof po.statusHistory === 'object' ? po.statusHistory : {};

  const receivedDate = hist.RECEIVED || po.createdAt || po.poDate || null;
  const oaIssuedDate =
    hist.OA_ISSUED ||
    (po.orderAcceptanceNumber ? po.orderAcceptanceDate || po.oaSentAt : null) ||
    null;
  const workOrderCreatedDate =
    hist.WORK_ORDER_CREATED ||
    hist.PROJECT_CONVERTED ||
    po.convertedAt ||
    linkedProject?.createdAt ||
    null;
  const inProgressDate =
    hist.IN_PROGRESS ||
    (linkedProject && ['IN_PROGRESS', 'DISPATCHED', 'COMPLETED'].includes(String(linkedProject.status || '').toUpperCase())
      ? linkedProject.startDate
      : null) ||
    null;
  const dispatchDate =
    hist.DISPATCHED ||
    linkedProject?.actualDispatchDate ||
    (po.status === 'DISPATCHED' ? po.updatedAt : null) ||
    null;
  const commissionDate =
    hist.COMMISSIONED ||
    (po.status === 'COMMISSIONED' ? po.updatedAt : null) ||
    null;

  return {
    receivedDate,
    oaIssuedDate,
    workOrderCreatedDate,
    inProgressDate,
    dispatchDate,
    commissionDate
  };
}

/**
 * Builds a single-sheet styled Customer PO Register Excel (.xlsx) workbook.
 */
export async function buildCustomerPoExcelBuffer(pos = [], projectMap = new Map(), filterSummary = '') {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Machine House - Winding Technologies ERP';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Customer PO Register', {
    views: [{ state: 'frozen', ySplit: 3 }]
  });

  ws.columns = [
    { width: 8 },  // 1. Sl. No.
    { width: 28 }, // 2. Company Name
    { width: 20 }, // 3. PO Number
    { width: 46 }, // 4. Machine with Description & Qty
    { width: 14 }, // 5. PO Date
    { width: 15 }, // 6. Committed Date
    { width: 20 }, // 7. Current Status
    { width: 15 }, // 8. Received Date
    { width: 15 }, // 9. OA Issued Date
    { width: 20 }, // 10. Work Order Created Date
    { width: 15 }, // 11. In Progress Date
    { width: 15 }, // 12. Dispatch Date
    { width: 16 }  // 13. Commission Date
  ];

  // Row 1: Title Banner
  ws.mergeCells('A1:M1');
  const titleCell = ws.getCell('A1');
  titleCell.value = `MACHINE HOUSE - WINDING TECHNOLOGIES — CUSTOMER PO REGISTER (${pos.length} POs)`;
  titleCell.fill = BANNER_FILL;
  titleCell.font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getRow(1).height = 26;
  for (let c = 1; c <= 13; c++) ws.getCell(1, c).border = THIN_BORDER;

  // Row 2: Export Metadata / Active Filters
  ws.mergeCells('A2:M2');
  const metaCell = ws.getCell('A2');
  const filterNote = filterSummary ? `Active Filters: ${filterSummary}` : 'Scope: All Customer POs';
  metaCell.value = `Exported: ${formatDate(new Date())}  |  ${filterNote}`;
  metaCell.font = { italic: true, size: 9, color: { argb: 'FF475569' } };
  metaCell.alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getRow(2).height = 18;
  for (let c = 1; c <= 13; c++) ws.getCell(2, c).border = THIN_BORDER;

  // Row 3: Gold/Amber Column Headers
  const headers = [
    'Sl. No.',
    'Company Name',
    'PO Number',
    'Machine with Description & Qty',
    'PO Date',
    'Committed Date',
    'Current Status',
    'Received Date',
    'OA Issued Date',
    'Work Order Created Date',
    'In Progress Date',
    'Dispatch Date',
    'Commission Date'
  ];

  const headerRow = ws.getRow(3);
  headerRow.height = 26;
  headers.forEach((h, idx) => {
    const cell = ws.getCell(3, idx + 1);
    cell.value = h;
    cell.fill = HEADER_GOLD_FILL;
    cell.font = { bold: true, size: 10, color: { argb: 'FF000000' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = THIN_BORDER;
  });

  if (!pos || pos.length === 0) {
    ws.mergeCells('A4:M4');
    const emptyCell = ws.getCell('A4');
    emptyCell.value = 'No Customer Purchase Orders match the active filters.';
    emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
    emptyCell.font = { italic: true, size: 10, color: { argb: 'FF64748B' } };
    ws.getRow(4).height = 24;
    for (let c = 1; c <= 13; c++) ws.getCell(4, c).border = THIN_BORDER;
    return workbook.xlsx.writeBuffer();
  }

  pos.forEach((po, idx) => {
    const rowIdx = 4 + idx;
    const linkedProject =
      projectMap.get(po.id) ||
      (po.convertedProjectId ? projectMap.get(po.convertedProjectId) : null) ||
      null;

    const dates = resolvePoStageDates(po, linkedProject);

    // Format attached machines / items with description & qty
    const items = Array.isArray(po.items) ? po.items : [];
    const itemsText =
      items.length > 0
        ? items
            .map((it, i) => {
              const code = it.modelCode || it.itemCode ? `[${it.modelCode || it.itemCode}] ` : '';
              const desc = (it.description || '').trim();
              const isExtra = it.qtyType === 'EXTRA' || String(it.qtyLabel || '').toUpperCase() === 'EXTRA';
              const qtyStr = isExtra
                ? 'Extra'
                : `${it.qtyLabel || it.quantity || 1} ${it.uom || 'No.'}`;
              return `${i + 1}. ${code}${desc} — Qty: ${qtyStr}`;
            })
            .join('\n')
        : '—';

    const row = ws.getRow(rowIdx);
    row.height = Math.max(24, items.length * 16 + 10);

    const values = [
      idx + 1,
      po.companyName || po.customerName || '—',
      po.poNumber || '—',
      itemsText,
      formatDate(po.poDate),
      formatDate(po.deliveryCommitmentDate),
      STATUS_LABELS[po.status] || po.status || 'Received',
      formatDate(dates.receivedDate),
      formatDate(dates.oaIssuedDate),
      formatDate(dates.workOrderCreatedDate),
      formatDate(dates.inProgressDate),
      formatDate(dates.dispatchDate),
      formatDate(dates.commissionDate)
    ];

    values.forEach((val, colIdx) => {
      const cell = ws.getCell(rowIdx, colIdx + 1);
      cell.value = val;
      cell.font = {
        size: 9,
        bold: colIdx === 2 || colIdx === 1
      };
      cell.alignment = {
        horizontal: colIdx === 1 || colIdx === 3 ? 'left' : 'center',
        vertical: 'middle',
        wrapText: true
      };
      cell.border = THIN_BORDER;
    });

    applyStatusCellStyle(ws.getCell(rowIdx, 7), po.status);

    // Subtle emerald highlight on completed Dispatch / Commission dates
    if (dates.dispatchDate) {
      ws.getCell(rowIdx, 12).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
      ws.getCell(rowIdx, 12).font = { bold: true, size: 9, color: { argb: 'FF065F46' } };
    }
    if (dates.commissionDate) {
      ws.getCell(rowIdx, 13).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
      ws.getCell(rowIdx, 13).font = { bold: true, size: 9, color: { argb: 'FF065F46' } };
    }
  });

  return workbook.xlsx.writeBuffer();
}
