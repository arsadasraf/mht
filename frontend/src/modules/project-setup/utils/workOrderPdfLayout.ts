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
