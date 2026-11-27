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

const PEACH_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8CBAD' }
};

const PENDING_YELLOW_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFFF00' }
};

const STAGE_ROW_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF1F5F9' }
};

const SECTION_BANNER_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFEF3C7' }
};

const formatDate = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mon = months[d.getMonth()];
  const yr = String(d.getFullYear()).slice(-2);
  return `${day}-${mon}-${yr}`;
};

const getLatestRemarkText = (remarks, fallback = '') => {
  if (Array.isArray(remarks) && remarks.length > 0) {
    const last = remarks[remarks.length - 1];
    if (typeof last === 'string') return last;
    if (last && typeof last === 'object') {
      const txt = last.text || last.remark || last.note || '';
      const author = last.author || last.userName || last.createdByName || '';
      return author ? `${txt} (${author})` : txt;
    }
  }
  return fallback || '';
};

const sanitizeSheetName = (raw, usedNames) => {
  const cleaned = String(raw || 'WorkOrder')
    .replace(/[\\/*?:[\]]/g, '-')
    .trim()
    .slice(0, 28) || 'WorkOrder';
  let candidate = cleaned;
  let counter = 1;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = `_${counter++}`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
};

/**
 * Classifies BOM / PO line items into the 3 Purchase Sub-Categories:
 * 1. Fabrication & Laser Cut Parts
 * 2. Bought Out Parts
 * 3. Machining Parts
 */
const classifyPurchaseCategory = (item) => {
  const raw = `${item?.category || ''} ${item?.itemType || ''} ${item?.subAssemblyGroup || ''} ${item?.makeOrBuy || ''} ${item?.itemName || ''} ${item?.description || ''}`.toLowerCase();

  if (
    raw.includes('fabricat') ||
    raw.includes('laser') ||
    raw.includes('sheet') ||
    raw.includes('weld') ||
    raw.includes('frame') ||
    raw.includes('enclosure')
  ) {
    return 'FABRICATION';
  }
  if (
    raw.includes('machin') ||
    raw.includes('cnc') ||
    raw.includes('vmc') ||
    raw.includes('lathe') ||
    raw.includes('shaft') ||
    raw.includes('turning') ||
    raw.includes('milling')
  ) {
    return 'MACHINING';
  }
  if (
    raw.includes('bo') ||
    raw.includes('bought') ||
    raw.includes('buy') ||
    raw.includes('motor') ||
    raw.includes('plc') ||
    raw.includes('sensor') ||
    raw.includes('bearing') ||
    raw.includes('pneumatic') ||
    raw.includes('electrical')
  ) {
    return 'BOUGHT_OUT';
  }
  // Default MAKE -> Machining, BUY -> Bought Out
  if ((item?.makeOrBuy || '').toUpperCase() === 'MAKE') return 'MACHINING';
  return 'BOUGHT_OUT';
};

const computePurchaseCategoryStats = (bom, purchaseOrders, ecos) => {
  const categories = {
    FABRICATION: { label: 'Fabrication & Laser Cut Parts', total: 0, completed: 0, pending: 0 },
    BOUGHT_OUT: { label: 'Bought Out Parts', total: 0, completed: 0, pending: 0 },
    MACHINING: { label: 'Machining Parts', total: 0, completed: 0, pending: 0 }
  };

  // Count PO items status first
  const poItemStatusMap = new Map();
  const poList = Array.isArray(purchaseOrders) ? purchaseOrders : [];
  for (const po of poList) {
    const poClosed = ['CLOSED', 'RECEIVED', 'COMPLETED'].includes(String(po.status || '').toUpperCase());
    const poItems = Array.isArray(po.items) ? po.items : [];
    for (const it of poItems) {
      const code = String(it.itemCode || it.code || it.itemName || '').trim().toUpperCase();
      const qty = Number(it.quantity || it.qty || 0);
      const recv = Number(it.receivedQty || it.receivedQuantity || (poClosed ? qty : 0));
      const isDone = poClosed || (qty > 0 && recv >= qty);
      if (code) {
        poItemStatusMap.set(code, isDone);
      }
    }
  }

  const bomItems = Array.isArray(bom?.items) ? bom.items : [];
  if (bomItems.length > 0) {
    for (const item of bomItems) {
      const bucket = classifyPurchaseCategory(item);
      categories[bucket].total += 1;
      const code = String(item.itemCode || item.code || item.itemName || '').trim().toUpperCase();
      const statusStr = String(item.purchaseStatus || item.status || '').toUpperCase();
      const isDone =
        poItemStatusMap.get(code) === true ||
        ['COMPLETED', 'RECEIVED', 'IN_STOCK', 'ISSUED'].includes(statusStr);
      if (isDone) {
        categories[bucket].completed += 1;
      } else {
        categories[bucket].pending += 1;
      }
    }
  } else if (poList.length > 0) {
    // Fallback: count directly from PO items if no BOM attached
    for (const po of poList) {
      const poClosed = ['CLOSED', 'RECEIVED', 'COMPLETED'].includes(String(po.status || '').toUpperCase());
      const poItems = Array.isArray(po.items) ? po.items : [];
      for (const it of poItems) {
        const bucket = classifyPurchaseCategory(it);
        categories[bucket].total += 1;
        const qty = Number(it.quantity || it.qty || 0);
        const recv = Number(it.receivedQty || it.receivedQuantity || (poClosed ? qty : 0));
        if (poClosed || (qty > 0 && recv >= qty)) {
          categories[bucket].completed += 1;
        } else {
          categories[bucket].pending += 1;
        }
      }
    }
  }

  const latestEco = Array.isArray(ecos) && ecos.length > 0 ? ecos[0] : null;
  const ddrRef = latestEco?.ecoNumber || bom?.bomNumber || '';
  const releaseDate = formatDate(latestEco?.approvedAt || latestEco?.createdAt || bom?.approvedAt || bom?.createdAt);

  return {
    ddrRef,
    releaseDate,
    rows: [categories.FABRICATION, categories.BOUGHT_OUT, categories.MACHINING]
  };
};

const summarizeProductionLine = (milestones, lineKey) => {
  const subStages = [];
  for (const m of milestones || []) {
    for (const s of m.subStages || []) {
      if (String(s.departmentModule || '').toLowerCase() === 'production-trial') {
        const line = String(s.productionLine || 'MECHANICAL').toUpperCase();
        if (line === lineKey) subStages.push(s);
      }
    }
  }
  if (subStages.length === 0) return '—';
  const completed = subStages.filter((s) => s.status === 'COMPLETED').length;
  const avgPct = Math.round(
    subStages.reduce((acc, s) => acc + Number(s.completionPercent || (s.status === 'COMPLETED' ? 100 : 0)), 0) /
      subStages.length
  );
  return `${avgPct}%\n(${completed}/${subStages.length} Done)`;
};

const getDepartmentSummary = (milestones, deptSlug) => {
  const matching = (milestones || []).filter(
    (m) => String(m.departmentModule || '').toLowerCase() === deptSlug
  );
  if (matching.length === 0) return '';
  const parts = matching.map((m) => {
    const pct = Math.round(Number(m.completionPercent || 0));
    const remark = getLatestRemarkText(m.remarks, m.notes);
    return remark ? `${m.title}: ${m.status} (${pct}%) - ${remark}` : `${m.title}: ${m.status} (${pct}%)`;
  });
  return parts.join('\n');
};

const applyStatusStyle = (cell, status) => {
  const st = String(status || '').toUpperCase();
  if (st === 'COMPLETED' || st === 'APPROVED' || st === 'DISPATCHED') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
    cell.font = { bold: true, size: 9, color: { argb: 'FF065F46' } };
  } else if (st === 'IN_PROGRESS' || st === 'ACTIVE') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
    cell.font = { bold: true, size: 9, color: { argb: 'FF075985' } };
  } else if (st === 'DELAYED' || st === 'BLOCKED' || st === 'ON_HOLD') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
    cell.font = { bold: true, size: 9, color: { argb: 'FF991B1B' } };
  } else {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.font = { bold: true, size: 9, color: { argb: 'FF475569' } };
  }
};

/**
 * Builds a styled ExcelJS workbook buffer with 1 dedicated tab per Work Order.
 */
export async function buildWorkOrdersExcelBuffer(projects = [], context = {}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Machine House - Winding Technologies ERP';
  workbook.created = new Date();

  const {
    customerPoMap = new Map(),
    bomMap = new Map(),
    ecoMap = new Map(),
    purchaseOrderMap = new Map(),
    serviceTicketMap = new Map()
  } = context;

  if (!projects || projects.length === 0) {
    const ws = workbook.addWorksheet('No Work Orders');
    ws.getCell('A1').value = 'No Work Orders found matching the selected criteria.';
    ws.getCell('A1').font = { bold: true, size: 11 };
    ws.getColumn(1).width = 50;
    return workbook.xlsx.writeBuffer();
  }

  const usedSheetNames = new Set();

  for (const project of projects) {
    const sheetName = sanitizeSheetName(project.workOrderNumber || project.projectId, usedSheetNames);
    const ws = workbook.addWorksheet(sheetName, {
      views: [{ state: 'frozen', ySplit: 8 }]
    });

    const milestones = Array.isArray(project.milestones) ? project.milestones : [];
    const customerPo = project.customerPoId ? customerPoMap.get(project.customerPoId) : null;
    const bom = bomMap.get(project.projectId) || bomMap.get(project.workOrderNumber) || null;
    const ecos = ecoMap.get(project.projectId) || ecoMap.get(project.workOrderNumber) || [];
    const pos = purchaseOrderMap.get(project.projectId) || purchaseOrderMap.get(project.workOrderNumber) || [];
    const tickets = serviceTicketMap.get(project.projectId) || serviceTicketMap.get(project.workOrderNumber) || [];

    const purchaseStats = computePurchaseCategoryStats(bom, pos, ecos);
    const latestEco = ecos.length > 0 ? ecos[0] : null;

    // Set Column Widths (Cols A to P)
    ws.columns = [
      { width: 28 }, // A: Purchase Category / Dept
      { width: 16 }, // B: DDR / Stage Code
      { width: 15 }, // C: Release Date / Stage Title
      { width: 16 }, // D: No. of Line Items / Type
      { width: 26 }, // E: Purchase Status / Line
      { width: 26 }, // F: Production / Sub-Stage
      { width: 15 }, // G: Assembly - Electrical / Assignee
      { width: 15 }, // H: Assembly - Mechanical / Planned Start
      { width: 15 }, // I: Assembly - Automation / Target Date
      { width: 18 }, // J: Inhouse Trials / Actual Completion
      { width: 18 }, // K: Planned Dispatch Date / Progress %
      { width: 22 }, // L: Installation & Commissioning Date / Status
      { width: 20 }, // M: After Sales Issues / Latest Remark
      { width: 18 }, // N: CAPA
      { width: 16 }, // O: Status
      { width: 26 }  // P: Remarks
    ];

    // =====================================================================
    // SECTION 1: TOP METADATA BLOCK (Rows 1–6, Matching Reference Photo)
    // =====================================================================
    const woTitle = project.machineModel
      ? `${project.workOrderNumber} (${project.machineModel})`
      : `${project.workOrderNumber} (${project.projectName || project.projectId})`;

    ws.mergeCells('A1:D1');
    const titleCell = ws.getCell('A1');
    titleCell.value = woTitle;
    titleCell.font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 24;

    const metaRows = [
      ['Customer', project.customerName || '—'],
      ['PO Date', formatDate(customerPo?.poDate || project.startDate)],
      ['Delivery Date', formatDate(project.deliveryCommitmentDate || customerPo?.deliveryCommitmentDate)],
      ['Work Order Release Date', formatDate(project.approvedAt || project.createdAt)],
      ['Work Order Rev Release Date', formatDate(latestEco?.approvedAt || latestEco?.createdAt || bom?.updatedAt)]
    ];

    metaRows.forEach(([label, val], idx) => {
      const rNum = idx + 2;
      ws.mergeCells(`B${rNum}:D${rNum}`);
      const lblCell = ws.getCell(`A${rNum}`);
      const valCell = ws.getCell(`B${rNum}`);
      lblCell.value = label;
      lblCell.font = { bold: true, size: 10, color: { argb: 'FF0F172A' } };
      lblCell.alignment = { horizontal: 'center', vertical: 'middle' };

      valCell.value = val;
      valCell.font = { bold: true, size: 10, color: { argb: 'FF0F172A' } };
      valCell.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(rNum).height = 19;
    });

    // Apply borders to A1:D6
    for (let r = 1; r <= 6; r++) {
      for (let c = 1; c <= 4; c++) {
        ws.getCell(r, c).border = THIN_BORDER;
      }
    }

    // =====================================================================
    // SECTION 2: MAIN TRACKER MATRIX (Rows 7–11, Matching Reference Photo)
    // =====================================================================
    // Row 7: Gold/Amber Primary Headers
    const headerRow7 = ws.getRow(7);
    headerRow7.height = 26;

    const topHeaders = [
      { col: 1, text: 'Purchase Sub-Categories' },
      { col: 2, text: 'DDR' },
      { col: 3, text: 'Release Date' },
      { col: 4, text: 'No. of Line Items' },
      { col: 5, text: 'Purchase Status' },
      { col: 6, text: 'Production' },
      { col: 7, text: 'Assembly Status' }, // Merged G7:I7
      { col: 10, text: 'Inhouse Trials' },
      { col: 11, text: 'Planned Dispatch Date' },
      { col: 12, text: 'Installation & Commissioning Date' },
      { col: 13, text: 'After Sales Issues' },
      { col: 14, text: 'CAPA' },
      { col: 15, text: 'Status' },
      { col: 16, text: 'Remarks' }
    ];

    ws.mergeCells('G7:I7');

    for (const h of topHeaders) {
      const cell = ws.getCell(7, h.col);
      cell.value = h.text;
      cell.fill = HEADER_GOLD_FILL;
      cell.font = { bold: true, size: 10, color: { argb: 'FF000000' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    }
    for (let c = 1; c <= 16; c++) {
      const cell = ws.getCell(7, c);
      cell.fill = HEADER_GOLD_FILL;
      cell.border = THIN_BORDER;
    }

    // Row 8: Sub-Header Row (Electrical | Mechanical | Automation under Assembly Status)
    const headerRow8 = ws.getRow(8);
    headerRow8.height = 20;
    ws.getCell('G8').value = 'Electrical';
    ws.getCell('H8').value = 'Mechanical';
    ws.getCell('I8').value = 'Automation';
    for (let c = 1; c <= 16; c++) {
      const cell = ws.getCell(8, c);
      cell.font = { bold: true, size: 9, color: { argb: 'FF0F172A' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = THIN_BORDER;
    }

    // Rows 9–11: The 3 Purchase Sub-Category Rows
    const prodSummary = getDepartmentSummary(milestones, 'production-trial') || '—';
    const elecSummary = summarizeProductionLine(milestones, 'ELECTRICAL');
    const mechSummary = summarizeProductionLine(milestones, 'MECHANICAL');
    const autoSummary = summarizeProductionLine(milestones, 'AUTOMATION');

    const dispatchMilestones = milestones.filter(
      (m) => String(m.departmentModule || '').toLowerCase() === 'dispatch'
    );
    const trialsSummary =
      dispatchMilestones.length > 0
        ? dispatchMilestones
            .map((m) => `${m.title}: ${m.status} (${Math.round(Number(m.completionPercent || 0))}%)`)
            .join('\n')
        : '—';

    const afterSalesMilestones = milestones.filter(
      (m) => String(m.departmentModule || '').toLowerCase() === 'after-sales'
    );
    const commMilestone = afterSalesMilestones.find((m) =>
      String(m.title || '').toLowerCase().includes('commission')
    );
    const commDateStr =
      formatDate(commMilestone?.actualCompletionDate || commMilestone?.projectedDate) ||
      (afterSalesMilestones.length > 0 ? afterSalesMilestones[0].status : '');

    const openTickets = tickets.filter((t) => t.status !== 'RESOLVED_CLOSED');
    const afterSalesIssuesStr =
      tickets.length > 0
        ? `${openTickets.length} Open / ${tickets.length} Total\n${openTickets
            .slice(0, 2)
            .map((t) => `${t.ticketNumber}: ${t.title}`)
            .join('\n')}`
        : 'None';

    const capaNotes = tickets
      .filter((t) => t.resolutionNotes)
      .map((t) => `${t.ticketNumber}: ${t.resolutionNotes}`)
      .join('\n');

    const overallStatus = `${project.status || 'ACTIVE'}\n(${Math.round(Number(project.progressPercent || 0))}%)`;
    const latestProjectRemark = project.notes || '';

    purchaseStats.rows.forEach((cat, idx) => {
      const rNum = 9 + idx;
      const row = ws.getRow(rNum);
      row.height = 34;

      // Col A: Peach Category Label
      const catCell = ws.getCell(rNum, 1);
      catCell.value = cat.label;
      catCell.fill = PEACH_FILL;
      catCell.font = { bold: true, size: 9, color: { argb: 'FF000000' } };
      catCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

      // Col B: DDR
      const ddrCell = ws.getCell(rNum, 2);
      ddrCell.value = purchaseStats.ddrRef || '—';
      ddrCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      ddrCell.font = { size: 9 };

      // Col C: Release Date
      const relCell = ws.getCell(rNum, 3);
      relCell.value = purchaseStats.releaseDate || '—';
      relCell.alignment = { horizontal: 'center', vertical: 'middle' };
      relCell.font = { size: 9 };

      // Col D: No. of Line Items
      const countCell = ws.getCell(rNum, 4);
      countCell.value = cat.total;
      countCell.alignment = { horizontal: 'center', vertical: 'middle' };
      countCell.font = { bold: true, size: 9 };

      // Col E: Purchase Status (Yellow highlight if pending > 0)
      const statusCell = ws.getCell(rNum, 5);
      if (cat.total === 0) {
        statusCell.value = 'No Items';
      } else {
        statusCell.value = `${cat.completed} items Completed\n${cat.pending} items Pending`;
        if (cat.pending > 0) {
          statusCell.fill = PENDING_YELLOW_FILL;
        }
      }
      statusCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      statusCell.font = { bold: cat.pending > 0, size: 9 };
    });

    // Merge lifecycle columns (F to P) across Rows 9–11
    const mergedLifecycleValues = [
      { col: 6, val: prodSummary },
      { col: 7, val: elecSummary },
      { col: 8, val: mechSummary },
      { col: 9, val: autoSummary },
      { col: 10, val: trialsSummary },
      { col: 11, val: formatDate(project.targetDispatchDate) },
      { col: 12, val: commDateStr || '—' },
      { col: 13, val: afterSalesIssuesStr },
      { col: 14, val: capaNotes || '—' },
      { col: 15, val: overallStatus },
      { col: 16, val: latestProjectRemark || '—' }
    ];

    for (const item of mergedLifecycleValues) {
      ws.mergeCells(9, item.col, 11, item.col);
      const cell = ws.getCell(9, item.col);
      cell.value = item.val;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.font = { size: 9, bold: item.col === 15 };
    }

    // Apply borders to entire Matrix (Rows 9–11, Cols 1–16)
    for (let r = 9; r <= 11; r++) {
      for (let c = 1; c <= 16; c++) {
        ws.getCell(r, c).border = THIN_BORDER;
      }
    }

    // =====================================================================
    // SECTION 3: ATTACHED STAGES & SUB-STAGES BREAKDOWN (Row 14+)
    // =====================================================================
    const bannerRowIdx = 14;
    ws.mergeCells(`A${bannerRowIdx}:N${bannerRowIdx}`);
    const bannerCell = ws.getCell(`A${bannerRowIdx}`);
    bannerCell.value = `ATTACHED DEPARTMENT STAGES & SUB-STAGES — ${project.workOrderNumber} (${milestones.length} Stages)`;
    bannerCell.fill = SECTION_BANNER_FILL;
    bannerCell.font = { bold: true, size: 11, color: { argb: 'FF92400E' } };
    bannerCell.alignment = { horizontal: 'left', vertical: 'middle' };
    ws.getRow(bannerRowIdx).height = 24;
    for (let c = 1; c <= 14; c++) {
      ws.getCell(bannerRowIdx, c).border = THIN_BORDER;
    }

    const detailHeaderIdx = 15;
    const detailHeaders = [
      'Department',
      'Stage Code',
      'Stage Title',
      'Row Type',
      'Production Line',
      'Sub-Stage Code & Title',
      'Assigned To',
      'Planned Start',
      'Target Date',
      'Actual Completion',
      'Progress %',
      'Status',
      'Latest Remark',
      'Weight %'
    ];

    const detailHeaderRow = ws.getRow(detailHeaderIdx);
    detailHeaderRow.height = 22;
    detailHeaders.forEach((txt, idx) => {
      const cell = ws.getCell(detailHeaderIdx, idx + 1);
      cell.value = txt;
      cell.fill = HEADER_GOLD_FILL;
      cell.font = { bold: true, size: 9, color: { argb: 'FF000000' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = THIN_BORDER;
    });

    let currentRow = 16;

    if (milestones.length === 0) {
      ws.mergeCells(`A${currentRow}:N${currentRow}`);
      const emptyCell = ws.getCell(currentRow, 1);
      emptyCell.value = 'No stages attached to this Work Order yet.';
      emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
      emptyCell.font = { italic: true, size: 9, color: { argb: 'FF64748B' } };
      for (let c = 1; c <= 14; c++) ws.getCell(currentRow, c).border = THIN_BORDER;
    } else {
      const sortedMilestones = [...milestones].sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

      for (const stage of sortedMilestones) {
        const subStages = Array.isArray(stage.subStages)
          ? [...stage.subStages].sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
          : [];

        // Parent Stage Row
        const stageRow = ws.getRow(currentRow);
        stageRow.height = 22;
        const stageValues = [
          String(stage.departmentModule || 'project-setup').toUpperCase(),
          stage.stageCode || '—',
          stage.title || '—',
          'STAGE',
          '—',
          `(${subStages.length} sub-stages)`,
          stage.assignedToUserName || stage.leadRole || 'Unassigned',
          formatDate(stage.baselineDate),
          formatDate(stage.projectedDate),
          formatDate(stage.actualCompletionDate),
          `${Math.round(Number(stage.completionPercent || 0))}%`,
          stage.status || 'NOT_STARTED',
          getLatestRemarkText(stage.remarks, stage.notes) || '—',
          `${Number(stage.weightPercent || 0)}%`
        ];

        stageValues.forEach((val, idx) => {
          const cell = ws.getCell(currentRow, idx + 1);
          cell.value = val;
          cell.fill = STAGE_ROW_FILL;
          cell.font = { bold: true, size: 9, color: { argb: 'FF0F172A' } };
          cell.alignment = {
            horizontal: idx === 2 || idx === 5 || idx === 12 ? 'left' : 'center',
            vertical: 'middle',
            wrapText: true
          };
          cell.border = THIN_BORDER;
        });
        applyStatusStyle(ws.getCell(currentRow, 12), stage.status);
        currentRow++;

        // Child Sub-Stage Rows
        for (const sub of subStages) {
          const subRow = ws.getRow(currentRow);
          subRow.height = 20;
          const isProd = String(sub.departmentModule || stage.departmentModule || '').toLowerCase() === 'production-trial';
          const lineLabel = isProd ? String(sub.productionLine || 'MECHANICAL').toUpperCase() : '—';

          const subValues = [
            String(sub.departmentModule || stage.departmentModule || '').toUpperCase(),
            stage.stageCode || '—',
            `↳ ${stage.title || ''}`,
            'SUB-STAGE',
            lineLabel,
            `${sub.subStageCode ? `[${sub.subStageCode}] ` : ''}${sub.title || '—'}`,
            sub.assignedToUserName || 'Unassigned',
            formatDate(sub.baselineStartDate),
            formatDate(sub.targetEndDate),
            formatDate(sub.actualCompletionDate),
            `${Math.round(Number(sub.completionPercent || 0))}%`,
            sub.status || 'NOT_STARTED',
            getLatestRemarkText(sub.remarks, '') || '—',
            '—'
          ];

          subValues.forEach((val, idx) => {
            const cell = ws.getCell(currentRow, idx + 1);
            cell.value = val;
            cell.font = { size: 9, color: { argb: 'FF334155' } };
            cell.alignment = {
              horizontal: idx === 2 || idx === 5 || idx === 12 ? 'left' : 'center',
              vertical: 'middle',
              wrapText: true
            };
            cell.border = THIN_BORDER;
          });
          applyStatusStyle(ws.getCell(currentRow, 12), sub.status);
          currentRow++;
        }
      }
    }
  }

  return workbook.xlsx.writeBuffer();
}
