import {
  MhPdfCompanyInfo,
  buildMhPdfFooterHtml,
  buildMhPdfHeaderHtml,
  escapePdfHtml,
  normalizeCompanyPdfProfile,
  printMhHtmlDocument
} from '../../../utils/mhPdfEngine';

export type WorkOrderPdfTemplate = 'MACHINE_D27' | 'SPARES_MOD_Z220';

export const getWorkOrderPdfTemplate = (project: any): WorkOrderPdfTemplate => {
  const rawCc = String(
    project?.costCenter || project?.contractValue?.costCenter || ''
  )
    .trim()
    .toUpperCase();
  return rawCc === 'MACHINE' ? 'MACHINE_D27' : 'SPARES_MOD_Z220';
};

export interface MachineD27Item {
  slNo: number | string;
  partId: string;
  headerLine: string;
  specLines: string[];
  qty: number | string;
  unit: string;
}

export interface SparesModZ220Item {
  slNo: number | string;
  partId: string;
  rev: string;
  description: string;
  qty: number | string;
  unit: string;
}

const normalizeKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const splitUniqueLines = (texts: string[], excludeModel?: string): string[] => {
  const seen = new Set<string>();
  const rawModel = String(excludeModel || '').trim();
  const normFullModel = normalizeKey(rawModel);
  const modelLineKeys = new Set<string>(
    rawModel
      ? rawModel
          .split(/\r?\n/)
          .map((l) => normalizeKey(l))
          .filter(Boolean)
      : []
  );

  const modelPrefixRegex = rawModel
    ? new RegExp(`^${escapeRegExp(rawModel)}\\s*[-—:|]+\\s*`, 'i')
    : null;

  const out: string[] = [];

  const pushClean = (candidate: string) => {
    let clean = candidate.trim();
    if (!clean) return;

    // Strip legacy auto-fill prefixes like "#1 — " or "Specs: "
    clean = clean.replace(/^#\d+\s*[—-]\s*/i, '').trim();
    if (/^model\s*:/i.test(clean)) return;
    if (/^qty\s*:/i.test(clean)) return;
    clean = clean.replace(/^specs\s*:\s*/i, '').trim();

    if (modelPrefixRegex) {
      clean = clean.replace(modelPrefixRegex, '').trim();
    }

    const key = normalizeKey(clean);
    if (!key) return;
    if (normFullModel && key === normFullModel) return;
    if (modelLineKeys.has(key)) return;
    if (seen.has(key)) return;

    seen.add(key);
    out.push(clean);
  };

  for (const text of texts) {
    const raw = String(text || '').trim();
    if (!raw) continue;
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      // Handle legacy pipe-joined auto-fill lines ("#1 — Model: X | Desc | Specs: Y | Qty: 1 Nos")
      if (trimmed.includes(' | ') && (/^#\d+\s*[—-]/i.test(trimmed) || /\bModel:\s*/i.test(trimmed))) {
        for (const seg of trimmed.split(' | ')) {
          pushClean(seg);
        }
      } else {
        pushClean(trimmed);
      }
    }
  }

  return out;
};

export const buildMachineD27Items = (project: any): MachineD27Item[] => {
  const poItems: any[] = Array.isArray(project?.poItems) ? project.poItems : [];
  if (poItems.length > 0) {
    return poItems.map((it: any, idx: number) => {
      const modelName = String(
        it.modelCode ||
          it.partId ||
          (idx === 0 ? project?.machineModel || '' : '')
      ).trim();

      const itemDesc = String(it.description || '').trim();
      const itemSpecs = String(it.specifications || '').trim();

      // Only fall back to project.productDescription when the PO item itself has no description/specs
      const descSources =
        itemDesc || itemSpecs
          ? [itemDesc, itemSpecs]
          : idx === 0
            ? [String(project?.productDescription || '').trim()]
            : [];

      const lines = splitUniqueLines(descSources, modelName);

      return {
        slNo: it.slNo || idx + 1,
        partId: modelName,
        headerLine: lines[0] || '',
        specLines: lines.slice(1),
        qty: it.quantity ?? 1,
        unit: it.uom || it.unit || 'Nos'
      };
    });
  }

  const modelName = String(project?.machineModel || project?.attachedAssemblyCode || '').trim();
  const lines = splitUniqueLines([String(project?.productDescription || '').trim()], modelName);

  return [
    {
      slNo: 1,
      partId: modelName,
      headerLine: lines[0] || '',
      specLines: lines.slice(1),
      qty: 1,
      unit: 'Nos'
    }
  ];
};

export const buildSparesModZ220Items = (project: any): SparesModZ220Item[] => {
  const poItems: any[] = Array.isArray(project?.poItems) ? project.poItems : [];
  if (poItems.length > 0) {
    return poItems.map((it: any, idx: number) => {
      const modelName = String(
        it.modelCode ||
          it.partId ||
          (idx === 0 ? project?.machineModel || '' : '')
      ).trim();

      const itemDesc = String(it.description || '').trim();
      const itemSpecs = String(it.specifications || '').trim();
      const descSources =
        itemDesc || itemSpecs
          ? [itemDesc, itemSpecs]
          : idx === 0
            ? [String(project?.productDescription || '').trim()]
            : [];

      const description = splitUniqueLines(descSources, modelName).join('\n');

      return {
        slNo: it.slNo || idx + 1,
        partId: modelName,
        rev: String(it.revision || it.rev || '').trim(),
        description,
        qty: it.quantity ?? 1,
        unit: it.uom || it.unit || 'Nos.'
      };
    });
  }

  const modelName = String(project?.machineModel || project?.attachedAssemblyCode || '').trim();
  const description = splitUniqueLines([String(project?.productDescription || '').trim()], modelName).join('\n');

  return [
    {
      slNo: 1,
      partId: modelName,
      rev: String(project?.bomRevision || '').trim(),
      description,
      qty: 1,
      unit: 'Nos.'
    }
  ];
};

const formatWoShortDate = (dateStr?: string | null): string => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = d.toLocaleDateString('en-GB', { month: 'short' });
  const yr = String(d.getFullYear()).slice(-2);
  return `${day}-${month}-${yr}`;
};

/**
 * Unified, single-source-of-truth Work Order PDF printer (A4 Landscape).
 * Used by both ProjectsTab and ProjectApprovalPreviewModal — eliminates duplicate HTML templates,
 * popup blockers, and hardcoded logos/addresses.
 */
export const printWorkOrderPdf = (project: any, companyInfo?: MhPdfCompanyInfo | null): void => {
  if (!project) return;
  const company = normalizeCompanyPdfProfile(companyInfo);
  const template = getWorkOrderPdfTemplate(project);
  const isApproved = project.status !== 'CREATED';
  const woNo = String(project.workOrderNumber || project.projectId || 'WO').trim();
  const poNo = String(project.customerPoNumber || project.customerPoRef?.poNumber || '—').trim();
  const costCenter = String(project.costCenter || project.contractValue?.costCenter || 'Modification').trim();
  const poReceiptDate = formatWoShortDate(project.poReceiptDate || project.contractValue?.poReceiptDate);
  const releasedDate = isApproved
    ? formatWoShortDate(project.approvedAt || project.contractValue?.approvedAt || project.startDate)
    : 'Pending Approval';
  const targetDate = formatWoShortDate(project.targetEndDate || project.expectedDispatchDate);
  const preparedBy = String(project.createdByName || 'Project Lead').trim();
  const approvedBy = String(project.approvedByName || project.contractValue?.approvedByName || '').trim();
  const customerLabel =
    project.customerCode && project.customerName
      ? `[${project.customerCode}] ${project.customerName}`
      : project.customerName || project.projectName || '—';
  const techSpec = String(project.techSpec || project.contractValue?.techSpec || 'NA').trim();
  const remarks = String(project.notes || project.contractValue?.remarks || '').trim();

  const milestones: any[] = Array.isArray(project.milestones)
    ? [...project.milestones].sort((a, b) => Number(a.sequenceOrder || 0) - Number(b.sequenceOrder || 0))
    : [];

  let itemsTableHtml = '';
  if (template === 'MACHINE_D27') {
    const items = buildMachineD27Items(project);
    itemsTableHtml = `
      <table class="mh-table">
        <thead>
          <tr>
            <th style="width:5%;" class="mh-center">Sl.</th>
            <th style="width:20%;">Machine / Part ID</th>
            <th style="width:57%;">Description &amp; Specifications</th>
            <th style="width:9%;" class="mh-right">Qty</th>
            <th style="width:9%;" class="mh-center">Unit</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .map(
              (it) => `
              <tr>
                <td class="mh-center mh-mono">${escapePdfHtml(it.slNo)}</td>
                <td class="mh-mono mh-bold">${escapePdfHtml(it.partId || '—')}</td>
                <td>
                  ${it.headerLine ? `<div class="mh-bold">${escapePdfHtml(it.headerLine)}</div>` : ''}
                  ${
                    it.specLines.length > 0
                      ? `<div class="mh-muted" style="margin-top:2px;white-space:pre-line;">${it.specLines.map(escapePdfHtml).join('\n')}</div>`
                      : ''
                  }
                </td>
                <td class="mh-right mh-mono mh-bold">${escapePdfHtml(it.qty)}</td>
                <td class="mh-center">${escapePdfHtml(it.unit)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    `;
  } else {
    const items = buildSparesModZ220Items(project);
    itemsTableHtml = `
      <table class="mh-table">
        <thead>
          <tr>
            <th style="width:5%;" class="mh-center">Sl.</th>
            <th style="width:18%;">Part / Drawing ID</th>
            <th style="width:8%;" class="mh-center">Rev</th>
            <th style="width:51%;">Description</th>
            <th style="width:9%;" class="mh-right">Qty</th>
            <th style="width:9%;" class="mh-center">Unit</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .map(
              (it) => `
              <tr>
                <td class="mh-center mh-mono">${escapePdfHtml(it.slNo)}</td>
                <td class="mh-mono mh-bold">${escapePdfHtml(it.partId || '—')}</td>
                <td class="mh-center mh-mono">${escapePdfHtml(it.rev || '—')}</td>
                <td style="white-space:pre-line;">${escapePdfHtml(it.description || '—')}</td>
                <td class="mh-right mh-mono mh-bold">${escapePdfHtml(it.qty)}</td>
                <td class="mh-center">${escapePdfHtml(it.unit)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    `;
  }

  const timelineHtml =
    milestones.length > 0
      ? `
        <div class="mh-card-title" style="margin-top:6px;">Department Schedule &amp; Target Dates</div>
        <table class="mh-table">
          <thead>
            <tr>
              ${milestones.map((m) => `<th class="mh-center">${escapePdfHtml(m.title || m.stageCode)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            <tr>
              ${milestones
                .map(
                  (m) => `
                  <td class="mh-center mh-mono" style="font-size:9px;">
                    ${escapePdfHtml(formatWoShortDate(m.targetEndDate || m.dueDate))}
                  </td>`
                )
                .join('')}
            </tr>
          </tbody>
        </table>
      `
      : '';

  const bodyHtml = `
    <div class="mh-doc">
      ${buildMhPdfHeaderHtml({
        company,
        documentTitle: 'WORK ORDER',
        metaRightHtml: `
          <div class="mh-mono mh-bold" style="font-size:11px;color:#ea580c;">${escapePdfHtml(woNo)}</div>
          <div class="mh-muted">Cost Center: <b>${escapePdfHtml(costCenter)}</b></div>
          <div class="mh-muted">Status: <b>${isApproved ? 'Approved' : 'Draft / Pending Approval'}</b></div>
        `
      })}
      <div class="mh-body">
        <div class="mh-grid-4">
          <div class="mh-card">
            <div class="mh-card-title">Customer</div>
            <div class="mh-bold" style="font-size:10px;">${escapePdfHtml(customerLabel)}</div>
          </div>
          <div class="mh-card">
            <div class="mh-card-title">Customer PO &amp; Date</div>
            <div class="mh-mono mh-bold">${escapePdfHtml(poNo)}</div>
            <div class="mh-muted">PO Date: ${escapePdfHtml(poReceiptDate)}</div>
          </div>
          <div class="mh-card">
            <div class="mh-card-title">Release &amp; Dispatch Target</div>
            <div class="mh-kv-row"><span class="mh-kv-k">Released:</span><span class="mh-kv-v mh-mono">${escapePdfHtml(releasedDate)}</span></div>
            <div class="mh-kv-row"><span class="mh-kv-k">Target:</span><span class="mh-kv-v mh-mono">${escapePdfHtml(targetDate)}</span></div>
          </div>
          <div class="mh-card">
            <div class="mh-card-title">Ownership &amp; Tech Spec</div>
            <div class="mh-kv-row"><span class="mh-kv-k">Prepared:</span><span class="mh-kv-v">${escapePdfHtml(preparedBy)}</span></div>
            <div class="mh-kv-row"><span class="mh-kv-k">Tech Spec:</span><span class="mh-kv-v">${escapePdfHtml(techSpec)}</span></div>
          </div>
        </div>

        ${itemsTableHtml}
        ${timelineHtml}

        ${
          remarks
            ? `<div class="mh-note-box"><b>Remarks:</b> ${escapePdfHtml(remarks)}</div>`
            : ''
        }
      </div>
      ${buildMhPdfFooterHtml({
        company,
        documentNumber: woNo,
        leftSignatoryLabel: `Prepared By: ${preparedBy}`,
        rightSignatoryLabel: approvedBy ? `Approved By: ${approvedBy}` : 'Approved By (Plant Head)'
      })}
    </div>
  `;

  printMhHtmlDocument({
    documentTitle: `MH_Work_Order_${woNo.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
    bodyHtml,
    orientation: 'landscape',
    marginMm: 7
  });
};
