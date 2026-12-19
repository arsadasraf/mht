import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';
import { generateUniqueSequenceCode } from '../../../utils/sequenceGenerator.js';
import { resolveRequestDiscipline } from '../utils/designDiscipline.js';
import {
  checkItemBOMAttachments,
  checkItemPastTransactions,
  propagateItemNameChange
} from '../services/itemGovernance.service.js';

const getActorName = (user) => {
  if (!user) return 'System';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'System';
};

export const DESIGN_COMPONENT_CATEGORIES = [
  'Fabrication & Laser cuts Parts',
  'Bought Out Parts',
  'Machining Parts'
];

export const DESIGN_SERIES_OPTIONS = [
  'A Series',
  'B Series',
  'C Series',
  'D Series',
  'Z Series',
  'Common Components',
  'Standard BO'
];

const normalizeSingleSeries = (val) => {
  const clean = String(val || '').trim();
  if (!clean) return '';
  const norm = clean.toLowerCase().replace(/[-_\s]+/g, ' ').trim();
  const exact = DESIGN_SERIES_OPTIONS.find((opt) => opt.toLowerCase() === norm);
  if (exact) return exact;
  const compact = norm.replace(/\s+/g, '');
  if (compact === 'a' || compact === 'aseries') return 'A Series';
  if (compact === 'b' || compact === 'bseries') return 'B Series';
  if (compact === 'c' || compact === 'cseries') return 'C Series';
  if (compact === 'd' || compact === 'dseries') return 'D Series';
  if (compact === 'z' || compact === 'zseries') return 'Z Series';
  if (compact === 'common' || compact === 'commoncomponent' || compact === 'commoncomponents') return 'Common Components';
  if (compact === 'standardbo' || compact === 'stdbo' || compact === 'bo') return 'Standard BO';
  return clean;
};

const normalizeSeries = (input) => {
  if (!input) return [];
  const rawList = Array.isArray(input)
    ? input
    : String(input)
        .split(/[,;|]/)
        .map((s) => s.trim());
  const seen = new Set();
  const out = [];
  for (const item of rawList) {
    const clean = normalizeSingleSeries(item);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
};

const normalizeCategory = (val) => {
  const clean = String(val || '').trim();
  if (!clean) return '';
  const match = DESIGN_COMPONENT_CATEGORIES.find(
    (c) => c.toLowerCase() === clean.toLowerCase()
  );
  return match || clean;
};

const normalizeBelongsTo = (input) => {
  if (!input) return [];
  const rawList = Array.isArray(input)
    ? input
    : String(input)
        .split(/[,;|]/)
        .map((s) => s.trim());
  const seen = new Set();
  const out = [];
  for (const item of rawList) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
};

const computeBomDiff = (oldBom = [], newBom = []) => {
  const oldArr = Array.isArray(oldBom) ? oldBom : [];
  const newArr = Array.isArray(newBom) ? newBom : [];
  const oldMap = new Map();
  const newMap = new Map();

  oldArr.forEach((it) => {
    const k = String(it?.itemName || it?.itemCode || '').trim().toLowerCase();
    if (k) oldMap.set(k, { name: it.itemName || it.itemCode, qty: Number(it.quantity || 0), uom: it.uom || 'Nos' });
  });
  newArr.forEach((it) => {
    const k = String(it?.itemName || it?.itemCode || '').trim().toLowerCase();
    if (k) newMap.set(k, { name: it.itemName || it.itemCode, qty: Number(it.quantity || 0), uom: it.uom || 'Nos' });
  });

  const added = [];
  const removed = [];
  const qtyChanged = [];

  newMap.forEach((val, k) => {
    if (!oldMap.has(k)) {
      added.push(`${val.name} (${val.qty} ${val.uom})`);
    } else {
      const prev = oldMap.get(k);
      if (Math.abs(prev.qty - val.qty) > 0.0001) {
        qtyChanged.push(`${val.name}: ${prev.qty} → ${val.qty} ${val.uom}`);
      }
    }
  });
  oldMap.forEach((val, k) => {
    if (!newMap.has(k)) {
      removed.push(`${val.name} (${val.qty} ${val.uom})`);
    }
  });

  return { added, removed, qtyChanged };
};

const ALLOWED_FG_SORT_FIELDS = new Set([
  'name',
  'classification',
  'revision',
  'make',
  'categoryName',
  'uom',
  'hsnCode',
  'isActive',
  'createdAt',
  'updatedAt'
]);

const buildFgSearchClause = (rawSearch) => {
  const q = String(rawSearch || '').trim();
  if (!q) return null;
  const qNorm = q.toLowerCase().replace(/[-_\s]+/g, '');
  const searchOr = [
    { name: { contains: q, mode: 'insensitive' } },
    { description: { contains: q, mode: 'insensitive' } },
    { make: { contains: q, mode: 'insensitive' } },
    { categoryName: { contains: q, mode: 'insensitive' } },
    { revision: { contains: q, mode: 'insensitive' } },
    { hsnCode: { contains: q, mode: 'insensitive' } },
    { classification: { contains: q.replace(/[-\s]+/g, '_'), mode: 'insensitive' } }
  ];
  if (qNorm.includes('subassembly') || qNorm === 'sub' || qNorm === 'subasm') {
    searchOr.push({ classification: 'SUB_ASSEMBLY' });
  }
  if (qNorm.includes('assembly') && !qNorm.includes('subassembly')) {
    searchOr.push({ classification: 'ASSEMBLY' });
  }
  if (qNorm.includes('component') || qNorm === 'comp') {
    searchOr.push({ classification: 'COMPONENT' });
  }
  const matchedSeries = DESIGN_SERIES_OPTIONS.filter((opt) => {
    const optNorm = opt.toLowerCase().replace(/[-_\s]+/g, '');
    return optNorm.includes(qNorm) || qNorm.includes(optNorm);
  });
  if (matchedSeries.length > 0) {
    searchOr.push({ series: { hasSome: matchedSeries } });
  }
  return { OR: searchOr };
};

const parseSeriesFilter = (rawSeries) => {
  const clean = String(rawSeries || '').trim();
  if (!clean || clean.toUpperCase() === 'ALL') return [];
  return clean
    .split(',')
    .map((s) => normalizeSingleSeries(s))
    .filter((s) => s && s.toUpperCase() !== 'ALL');
};

const parseClassificationFilter = (rawClassification) => {
  const clean = String(rawClassification || '').trim();
  if (!clean || clean.toUpperCase() === 'ALL') return [];
  return clean
    .split(',')
    .map((c) => c.trim().toUpperCase().replace(/[-\s]+/g, '_'))
    .filter((c) => c && c !== 'ALL');
};

export const getFgItems = async (req, res, next) => {
  try {
    const { search, classification, series, category, isActive, page, limit, sortField, sortDirection, allDisciplines } = req.query;
    const discipline = resolveRequestDiscipline(req);

    const baseClauses = [];
    if (String(allDisciplines || '').toLowerCase() !== 'true') {
    }
    if (category && category !== 'ALL') {
      baseClauses.push({
        OR: [
          { categoryCode: { equals: String(category), mode: 'insensitive' } },
          { categoryName: { equals: String(category), mode: 'insensitive' } }
        ]
      });
    }
    if (isActive !== undefined) {
      baseClauses.push({ isActive: isActive === 'true' || isActive === true });
    }
    const searchClause = buildFgSearchClause(search);
    if (searchClause) {
      baseClauses.push(searchClause);
    }

    const baseWhere = baseClauses.length > 0 ? { AND: baseClauses } : {};
    const clsList = parseClassificationFilter(classification);
    const seriesList = parseSeriesFilter(series);
    const andClauses = [...baseClauses];
    if (clsList.length === 1) {
      andClauses.push({ classification: clsList[0] });
    } else if (clsList.length > 1) {
      andClauses.push({ classification: { in: clsList } });
    }
    if (seriesList.length > 0) {
      andClauses.push({ series: { hasSome: seriesList } });
    }

    const where = andClauses.length > 0 ? { AND: andClauses } : {};

    const dir = String(sortDirection || 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc';
    const mappedSortField = sortField === 'status' ? 'isActive' : String(sortField || '');
    const orderBy =
      mappedSortField && ALLOWED_FG_SORT_FIELDS.has(mappedSortField)
        ? [{ [mappedSortField]: dir }, { name: 'asc' }, { revision: 'desc' }]
        : [{ name: 'asc' }, { revision: 'desc' }];

    const computeClassificationCounts = (groupedRows) => {
      const counts = { ALL: 0, COMPONENT: 0, SUB_ASSEMBLY: 0, ASSEMBLY: 0 };
      for (const g of groupedRows) {
        const key = String(g.classification || 'COMPONENT').toUpperCase();
        const cnt = g._count?._all || 0;
        counts.ALL += cnt;
        if (key === 'SUB_ASSEMBLY') counts.SUB_ASSEMBLY += cnt;
        else if (key === 'ASSEMBLY') counts.ASSEMBLY += cnt;
        else counts.COMPONENT += cnt;
      }
      return counts;
    };

    const computeSeriesCounts = (seriesRows) => {
      const counts = { ALL: seriesRows.length };
      DESIGN_SERIES_OPTIONS.forEach((opt) => {
        counts[opt] = 0;
      });
      for (const row of seriesRows) {
        const arr = Array.isArray(row.series) ? row.series : [];
        const uniqueRowSeries = new Set(arr.map((s) => normalizeSingleSeries(s)).filter(Boolean));
        uniqueRowSeries.forEach((s) => {
          if (counts[s] !== undefined) counts[s] += 1;
        });
      }
      return counts;
    };

    if (page && limit) {
      const p = Math.max(1, parseInt(String(page), 10) || 1);
      const l = Math.min(200, Math.max(1, parseInt(String(limit), 10) || 50));

      const [total, rawItems, grouped, seriesRows] = await Promise.all([
        prisma.automationFgItemMaster.count({ where }),
        prisma.automationFgItemMaster.findMany({
          where,
          orderBy,
          skip: (p - 1) * l,
          take: l
        }),
        prisma.automationFgItemMaster.groupBy({
          by: ['classification'],
          _count: { _all: true },
          where: baseWhere
        }),
        prisma.automationFgItemMaster.findMany({
          where: baseWhere,
          select: { series: true }
        })
      ]);

      const mapped = rawItems.map((it) => ({ ...it, _id: it.id }));

      return res.status(200).json({
        success: true,
        total,
        count: mapped.length,
        page: p,
        pages: Math.ceil(total / l),
        classificationCounts: computeClassificationCounts(grouped),
        seriesCounts: computeSeriesCounts(seriesRows),
        items: mapped
      });
    }

    const [items, grouped, seriesRows] = await Promise.all([
      prisma.automationFgItemMaster.findMany({
        where,
        orderBy
      }),
      prisma.automationFgItemMaster.groupBy({
        by: ['classification'],
        _count: { _all: true },
        where: baseWhere
      }),
      prisma.automationFgItemMaster.findMany({
        where: baseWhere,
        select: { series: true }
      })
    ]);
    const mapped = items.map((it) => ({ ...it, _id: it.id }));

    res.status(200).json({
      success: true,
      total: mapped.length,
      count: mapped.length,
      classificationCounts: computeClassificationCounts(grouped),
      seriesCounts: computeSeriesCounts(seriesRows),
      data: mapped,
      items: mapped
    });
  } catch (error) {
    next(error);
  }
};

export const getFgCatalog = async (req, res, next) => {
  try {
    const { search, classification, isActive, allDisciplines } = req.query;
    const discipline = resolveRequestDiscipline(req);

    const andClauses = [];
    if (String(allDisciplines || '').toLowerCase() !== 'true') {
    }
    if (isActive !== undefined) {
      andClauses.push({ isActive: isActive === 'true' || isActive === true });
    }
    const clsList = parseClassificationFilter(classification);
    if (clsList.length === 1) {
      andClauses.push({ classification: clsList[0] });
    } else if (clsList.length > 1) {
      andClauses.push({ classification: { in: clsList } });
    }
    const searchClause = buildFgSearchClause(search);
    if (searchClause) {
      andClauses.push(searchClause);
    }

    const where = andClauses.length > 0 ? { AND: andClauses } : {};
    const items = await prisma.automationFgItemMaster.findMany({
      where,
      orderBy: [{ name: 'asc' }, { revision: 'desc' }],
      select: {
        id: true,
        name: true,
        classification: true,
        categoryCode: true,
        categoryName: true,
        belongsTo: true,
        series: true,
        revision: true,
        description: true,
        make: true,
        uom: true,
        hsnCode: true,
        bomItems: true,
        isActive: true
      }
    });

    const mapped = items.map((it) => ({ ...it, _id: it.id }));

    res.status(200).json({
      success: true,
      total: mapped.length,
      count: mapped.length,
      items: mapped
    });
  } catch (error) {
    next(error);
  }
};

export const createFgItem = async (req, res, next) => {
  try {
    const {
      name,
      classification,
      categoryCode,
      categoryName,
      belongsTo,
      series,
      revision,
      description,
      make,
      uom,
      hsnCode,
      photos,
      photoUrl,
      pdfUrl,
      pdfName,
      bomItems,
      changeCategory,
      revisionChangeNotes,
      changeNotes,
      impactScope
    } = req.body;
    const actorName = getActorName(req.user);

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Item Name is compulsory.'
      });
    }

    const cleanName = name.trim();
    const cleanRevision = (revision || 'Rev 1.0').trim();
    const discipline = resolveRequestDiscipline(req);

    // Check unique (name, revision, discipline) constraint
    const existing = await prisma.automationFgItemMaster.findFirst({
      where: {
        name: { equals: cleanName, mode: 'insensitive' },
        revision: { equals: cleanRevision, mode: 'insensitive' } }
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: `An FG item with name "${cleanName}" and revision "${cleanRevision}" already exists. Please choose a different revision code.`
      });
    }

    // Classification must be one of: COMPONENT, SUB_ASSEMBLY, ASSEMBLY
    const validClassifications = ['COMPONENT', 'SUB_ASSEMBLY', 'ASSEMBLY'];
    let resolvedClassification = (classification || 'COMPONENT').toUpperCase().replace(/[-\s]/g, '_');
    if (!validClassifications.includes(resolvedClassification)) {
      resolvedClassification = 'COMPONENT';
    }

    const normalizedPhotos = Array.isArray(photos) ? photos.filter(Boolean) : (photoUrl ? [photoUrl] : []);
    const primaryPhoto = photoUrl || (normalizedPhotos.length > 0 ? normalizedPhotos[0] : null);
    const normalizedBomItems = Array.isArray(bomItems) ? bomItems : [];

    const normalizedCategory = normalizeCategory(categoryName || categoryCode);
    if (!normalizedCategory) {
      return res.status(400).json({
        success: false,
        message: 'Category is compulsory. Please select a category from Design Masters.'
      });
    }
    const normalizedBelongsTo = normalizeBelongsTo(belongsTo);
    const normalizedSeries = normalizeSeries(series !== undefined ? series : belongsTo);

    const item = await prisma.automationFgItemMaster.create({
      data: {
        name: cleanName,
        classification: resolvedClassification,
        categoryCode: normalizedCategory,
        categoryName: normalizedCategory,
        belongsTo: normalizedBelongsTo,
        series: normalizedSeries,
        revision: cleanRevision,
        description: (description || '').trim(),
        make: (make || '').trim(),
        uom: (uom || 'NOS').trim(),
        hsnCode: (hsnCode || '8479').trim(),
        photos: normalizedPhotos,
        photoUrl: primaryPhoto,
        pdfUrl: pdfUrl ? String(pdfUrl).trim() : null,
        pdfName: pdfName ? String(pdfName).trim() : null,
        bomItems: normalizedBomItems,
        isActive: true,
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      userId: req.user?.id,
      userName: actorName,
      action: 'CREATE',
      entity: 'FgItemMaster',
      entityId: item.id,
      details: { name: item.name, classification: item.classification, revision: item.revision }
    });

    res.status(201).json({
      success: true,
      message: `All set! FG Item "${item.name}" (${item.revision}) created successfully.`,
      item: { ...item, _id: item.id }
    });
  } catch (error) {
    next(error);
  }
};

export const updateFgItem = async (req, res, next) => {
  try {
    const id = req.params.id || req.body.id;
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Item ID is required for update.'
      });
    }

    const {
      name,
      classification,
      categoryCode,
      categoryName,
      belongsTo,
      series,
      revision,
      description,
      make,
      uom,
      hsnCode,
      isActive,
      photos,
      photoUrl,
      pdfUrl,
      pdfName,
      bomItems,
      changeCategory,
      revisionChangeNotes,
      changeNotes,
      impactScope
    } = req.body;
    const actorName = getActorName(req.user);

    const existing = await prisma.automationFgItemMaster.findUnique({
      where: { id }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'FG item not found.'
      });
    }

    let cleanName = existing.name;
    if (name && name.trim()) {
      cleanName = name.trim();
    }
    let cleanRevision = existing.revision;
    if (revision && revision.trim()) {
      cleanRevision = revision.trim();
    }

    // Verify name + revision uniqueness excluding current item
    const duplicate = await prisma.automationFgItemMaster.findFirst({
      where: {
        name: { equals: cleanName, mode: 'insensitive' },
        revision: { equals: cleanRevision, mode: 'insensitive' },
        id: { not: id }
      }
    });

    if (duplicate) {
      return res.status(400).json({
        success: false,
        message: `An item with name "${cleanName}" and revision "${cleanRevision}" already exists. Name and revision must be uniquely paired.`
      });
    }

    let resolvedClassification = existing.classification;
    if (classification) {
      const c = classification.toUpperCase().replace(/[-\s]/g, '_');
      if (['COMPONENT', 'SUB_ASSEMBLY', 'ASSEMBLY'].includes(c)) {
        resolvedClassification = c;
      }
    }

    let updatedPhotos = existing.photos;
    if (photos !== undefined) {
      updatedPhotos = Array.isArray(photos) ? photos.filter(Boolean) : [photos];
    }
    let updatedPhotoUrl = existing.photoUrl;
    if (photoUrl !== undefined) {
      updatedPhotoUrl = photoUrl;
    } else if (photos !== undefined && updatedPhotos.length > 0) {
      updatedPhotoUrl = updatedPhotos[0];
    }

    const revisionChanged =
      cleanRevision.toLowerCase() !== String(existing.revision || '').trim().toLowerCase();
    const resolvedChangeNotes = String(revisionChangeNotes ?? changeNotes ?? '').trim();

    if (revisionChanged && !resolvedChangeNotes) {
      return res.status(400).json({
        success: false,
        message: 'Please enter Revision Change Notes / ECN details when changing the revision.'
      });
    }

    let nextEcnNumber = existing.ecnNumber || '';
    let nextPrevRev = existing.previousRevision || '';
    let nextChangeCat = existing.changeCategory || '';
    let nextChangeNotes = existing.revisionChangeNotes || '';
    let nextImpactScope = existing.impactScope || '';
    let nextRevHistory = Array.isArray(existing.revisionHistory) ? [...existing.revisionHistory] : [];

    const nextBomItems =
      bomItems !== undefined ? (Array.isArray(bomItems) ? bomItems : []) : existing.bomItems;

    if (revisionChanged) {
      nextEcnNumber = await generateUniqueSequenceCode({
        model: 'automationFgItemMaster',
        field: 'ecnNumber',
        prefix: `AECN-${new Date().getFullYear()}-`,
        startSeq: 1,
        padLength: 4
      });
      nextPrevRev = existing.revision;
      nextChangeCat = String(changeCategory || 'BOM_UPDATE').trim();
      nextChangeNotes = resolvedChangeNotes;
      nextImpactScope = String(impactScope || 'INTERCHANGEABLE').trim();
      const bomDiff = computeBomDiff(existing.bomItems, nextBomItems);
      nextRevHistory.unshift({
        ecnNumber: nextEcnNumber,
        fromRev: existing.revision,
        toRev: cleanRevision,
        changeCategory: nextChangeCat,
        impactScope: nextImpactScope,
        changeNotes: resolvedChangeNotes,
        bomDiff,
        changedByName: actorName,
        changedAt: new Date().toISOString()
      });
    }

    const updated = await prisma.automationFgItemMaster.update({
      where: { id },
      data: {
        name: cleanName,
        classification: resolvedClassification,
        categoryCode: categoryCode !== undefined ? normalizeCategory(categoryCode) : existing.categoryCode,
        categoryName: categoryName !== undefined ? normalizeCategory(categoryName) : existing.categoryName,
        belongsTo: belongsTo !== undefined ? normalizeBelongsTo(belongsTo) : existing.belongsTo,
        series: series !== undefined ? normalizeSeries(series) : existing.series,
        revision: cleanRevision,
        description: description !== undefined ? description.trim() : existing.description,
        make: make !== undefined ? make.trim() : existing.make,
        uom: uom !== undefined ? uom.trim() : existing.uom,
        hsnCode: hsnCode !== undefined ? hsnCode.trim() : existing.hsnCode,
        isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        photos: updatedPhotos,
        photoUrl: updatedPhotoUrl,
        pdfUrl: pdfUrl !== undefined ? (pdfUrl ? String(pdfUrl).trim() : null) : existing.pdfUrl,
        pdfName: pdfName !== undefined ? (pdfName ? String(pdfName).trim() : null) : existing.pdfName,
        bomItems: nextBomItems,
        ecnNumber: nextEcnNumber,
        previousRevision: nextPrevRev,
        changeCategory: nextChangeCat,
        revisionChangeNotes: nextChangeNotes,
        impactScope: nextImpactScope,
        revisionHistory: nextRevHistory,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      userId: req.user?.id,
      userName: actorName,
      action: 'UPDATE',
      entity: 'FgItemMaster',
      entityId: updated.id,
      details: { name: updated.name, revision: updated.revision, classification: updated.classification }
    });

    // Propagate name and description changes to attached BOMs
    if (existing.name !== updated.name || existing.description !== updated.description) {
      await propagateItemNameChange(updated.id, existing.name, updated.name, updated.description || '');
    }

    res.status(200).json({
      success: true,
      message: `All set! FG Item "${updated.name}" updated successfully.`,
      item: { ...updated, _id: updated.id }
    });
  } catch (error) {
    next(error);
  }
};

export const createFgRevision = async (req, res, next) => {
  try {
    const id = req.params.id || req.body.id;
    const {
      revision,
      changeNotes,
      revisionChangeNotes,
      changeCategory = 'BOM_UPDATE',
      impactScope = 'INTERCHANGEABLE',
      classification,
      categoryCode,
      categoryName,
      belongsTo,
      series,
      description,
      make,
      uom,
      hsnCode,
      photos,
      photoUrl,
      pdfUrl,
      pdfName,
      bomItems
    } = req.body;
    const actorName = getActorName(req.user);
    const resolvedNotes = String(revisionChangeNotes ?? changeNotes ?? '').trim();

    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Base item ID is required to create a new revision.'
      });
    }

    if (!resolvedNotes) {
      return res.status(400).json({
        success: false,
        message: 'Please enter Revision Change Notes / ECN details before creating a new revision.'
      });
    }

    const baseItem = await prisma.automationFgItemMaster.findUnique({
      where: { id }
    });

    if (!baseItem) {
      return res.status(404).json({
        success: false,
        message: 'Base FG item not found.'
      });
    }

    // Determine new revision code
    let newRevision = (revision || '').trim();
    if (!newRevision) {
      const match = baseItem.revision.match(/Rev\s*(\d+(\.\d+)?)/i);
      if (match) {
        const nextNum = (parseFloat(match[1]) + 1).toFixed(1);
        newRevision = `Rev ${nextNum}`;
      } else {
        newRevision = `${baseItem.revision}.1`;
      }
    }

    // Check duplicate (name, newRevision)
    const exists = await prisma.automationFgItemMaster.findFirst({
      where: {
        name: { equals: baseItem.name, mode: 'insensitive' },
        revision: { equals: newRevision, mode: 'insensitive' }
      }
    });

    if (exists) {
      return res.status(400).json({
        success: false,
        message: `Revision "${newRevision}" already exists for item "${baseItem.name}". Please specify a distinct revision.`
      });
    }

    const ecnNumber = await generateUniqueSequenceCode({
      model: 'automationFgItemMaster',
      field: 'ecnNumber',
      prefix: `AECN-${new Date().getFullYear()}-`,
      startSeq: 1,
      padLength: 4
    });

    const nextBomItems =
      bomItems !== undefined ? (Array.isArray(bomItems) ? bomItems : []) : baseItem.bomItems;
    const bomDiff = computeBomDiff(baseItem.bomItems, nextBomItems);

    const priorHistory = Array.isArray(baseItem.revisionHistory) ? [...baseItem.revisionHistory] : [];
    const newHistoryEntry = {
      ecnNumber,
      fromRev: baseItem.revision,
      toRev: newRevision,
      changeCategory: String(changeCategory || 'BOM_UPDATE').trim(),
      impactScope: String(impactScope || 'INTERCHANGEABLE').trim(),
      changeNotes: resolvedNotes,
      bomDiff,
      changedByName: actorName,
      changedAt: new Date().toISOString()
    };

    const nextPhotos =
      photos !== undefined ? (Array.isArray(photos) ? photos.filter(Boolean) : [photos]) : baseItem.photos;
    const nextPhotoUrl =
      photoUrl !== undefined ? photoUrl : nextPhotos.length > 0 ? nextPhotos[0] : baseItem.photoUrl;

    // Create new revision carrying updated specs, BOM, media, ECN & cumulative history
    const newItem = await prisma.automationFgItemMaster.create({
      data: {
        name: baseItem.name,
        classification: classification ? String(classification).toUpperCase().replace(/[-\s]/g, '_') : baseItem.classification,
        categoryCode: categoryCode !== undefined ? normalizeCategory(categoryCode) : baseItem.categoryCode,
        categoryName: categoryName !== undefined ? normalizeCategory(categoryName) : baseItem.categoryName,
        belongsTo: belongsTo !== undefined ? normalizeBelongsTo(belongsTo) : (baseItem.belongsTo || []),
        series: series !== undefined ? normalizeSeries(series) : (baseItem.series || []),
        revision: newRevision,
        description: description !== undefined ? String(description).trim() : baseItem.description,
        make: make !== undefined ? String(make).trim() : baseItem.make,
        uom: uom !== undefined ? String(uom).trim() : baseItem.uom,
        hsnCode: hsnCode !== undefined ? String(hsnCode).trim() : baseItem.hsnCode,
        photos: nextPhotos,
        photoUrl: nextPhotoUrl,
        pdfUrl: pdfUrl !== undefined ? (pdfUrl ? String(pdfUrl).trim() : null) : baseItem.pdfUrl,
        pdfName: pdfName !== undefined ? (pdfName ? String(pdfName).trim() : null) : baseItem.pdfName,
        bomItems: nextBomItems,
        ecnNumber,
        previousRevision: baseItem.revision,
        parentRevisionId: baseItem.id,
        changeCategory: newHistoryEntry.changeCategory,
        revisionChangeNotes: resolvedNotes,
        impactScope: newHistoryEntry.impactScope,
        revisionHistory: [newHistoryEntry, ...priorHistory],
        isActive: true,
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    // Supersede previous revision (can be reactivated anytime via Active toggle if required)
    await prisma.automationFgItemMaster.update({
      where: { id: baseItem.id },
      data: {
        isActive: false,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      userId: req.user?.id,
      userName: actorName,
      action: 'REVISION_CREATE',
      entity: 'FgItemMaster',
      entityId: newItem.id,
      details: {
        baseItemId: baseItem.id,
        name: newItem.name,
        oldRevision: baseItem.revision,
        newRevision: newItem.revision,
        ecnNumber,
        changeCategory: newHistoryEntry.changeCategory,
        impactScope: newHistoryEntry.impactScope,
        changeNotes: resolvedNotes
      }
    });

    res.status(201).json({
      success: true,
      message: `All set! ${newItem.revision} (${ecnNumber}) created for "${newItem.name}". Previous ${baseItem.revision} superseded.`,
      item: { ...newItem, _id: newItem.id }
    });
  } catch (error) {
    next(error);
  }
};

export const getFgRevisions = async (req, res, next) => {
  try {
    const { id } = req.params;
    const item = await prisma.automationFgItemMaster.findUnique({ where: { id } });
    if (!item) {
      return res.status(404).json({ success: false, message: 'FG item not found.' });
    }
    const revisions = await prisma.automationFgItemMaster.findMany({
      where: { name: { equals: item.name, mode: 'insensitive' } },
      orderBy: { createdAt: 'desc' }
    });
    res.status(200).json({
      success: true,
      count: revisions.length,
      revisions: revisions.map((r) => ({ ...r, _id: r.id }))
    });
  } catch (error) {
    next(error);
  }
};

export const getFgWhereUsed = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.automationFgItemMaster.findUnique({
      where: { id }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'FG Item not found.'
      });
    }

    const bomCheck = await checkItemBOMAttachments(id, existing.name);
    const txCheck = await checkItemPastTransactions(id, existing.name);

    res.status(200).json({
      success: true,
      item: { id: existing.id, _id: existing.id, name: existing.name, revision: existing.revision },
      bomCheck,
      txCheck
    });
  } catch (error) {
    next(error);
  }
};

export const deleteFgItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    const actorName = getActorName(req.user);

    const existing = await prisma.automationFgItemMaster.findUnique({
      where: { id }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'FG Item not found.'
      });
    }

    // Step 1: Check BOM Attachments (Case 1)
    const bomCheck = await checkItemBOMAttachments(id, existing.name);
    if (bomCheck.isAttached) {
      const bomNames = bomCheck.attachments.map((a) => a.assemblyName || a.name).join(', ');
      return res.status(400).json({
        success: false,
        isBlocked: true,
        message: `This item cannot be deleted or deactivated because it is attached to ${bomCheck.count} BOM(s): ${bomNames}. Please remove it from those BOMs first.`,
        attachments: bomCheck.attachments
      });
    }

    // Step 2: Check Past Transactions (Case 2)
    const txCheck = await checkItemPastTransactions(id, existing.name);
    if (txCheck.hasTransactions) {
      // Soft-deactivate to preserve historical integrity while blocking future transactions
      const updated = await prisma.automationFgItemMaster.update({
        where: { id },
        data: {
          isActive: false,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });

      await logAuditEvent({
        userId: req.user?.id,
        userName: actorName,
        action: 'DEACTIVATE_DUE_TO_TRANSACTIONS',
        entity: 'FgItemMaster',
        entityId: updated.id,
        details: { name: updated.name, txSummary: txCheck.summary }
      });

      return res.status(200).json({
        success: true,
        isDeactivated: true,
        message: `This item cannot be permanently deleted because past transactions exist (${txCheck.summary}). It has been deactivated to prevent future transactions while preserving historical records.`,
        item: { ...updated, _id: updated.id }
      });
    }

    // Step 3: Zero BOM attachments & Zero past transactions (Case 3) -> Permanent Delete
    await prisma.automationFgItemMaster.delete({
      where: { id }
    });

    await logAuditEvent({
      userId: req.user?.id,
      userName: actorName,
      action: 'PERMANENT_DELETE',
      entity: 'FgItemMaster',
      entityId: id,
      details: { name: existing.name }
    });

    return res.status(200).json({
      success: true,
      isDeleted: true,
      message: `All set! FG Item "${existing.name}" deleted permanently from the master catalog.`
    });
  } catch (error) {
    next(error);
  }
};

export const bulkImportFgItems = async (req, res, next) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No items provided for import.'
      });
    }

    const actorName = getActorName(req.user);

    // Fetch existing records from DB (both active and inactive) for duplicate checking & restore
    const existingItems = await prisma.automationFgItemMaster.findMany({
      select: { id: true, name: true, revision: true, isActive: true }
    });

    const activeKeySet = new Set();
    const inactiveMap = new Map();

    for (const it of existingItems) {
      const key = `${it.name.trim().toLowerCase()}:::${(it.revision || 'Rev 1.0').trim().toLowerCase()}`;
      if (it.isActive) {
        activeKeySet.add(key);
      } else {
        inactiveMap.set(key, it);
      }
    }

    const validToInsert = [];
    const itemsToReactivate = [];
    const skippedItems = [];
    const seenBatchKeys = new Set();

    for (let i = 0; i < items.length; i++) {
      const row = items[i];
      const rowNumber = row.rowNumber || i + 1;
      const rawName = String(row.name || row.itemName || row.partNumber || '').trim();
      const rawRevision = String(row.revision || 'Rev 1.0').trim();

      if (!rawName) {
        skippedItems.push({
          row: rowNumber,
          name: '(Empty Name)',
          revision: rawRevision,
          reason: 'Part Number / Item Name is compulsory and cannot be blank.'
        });
        continue;
      }

      const key = `${rawName.toLowerCase()}:::${rawRevision.toLowerCase()}`;

      // 1. In-file duplicate
      if (seenBatchKeys.has(key)) {
        skippedItems.push({
          row: rowNumber,
          name: rawName,
          revision: rawRevision,
          reason: `Duplicate row in uploaded file (Part "${rawName}", Revision "${rawRevision}").`
        });
        continue;
      }

      seenBatchKeys.add(key);

      // 2. Active duplicate in database
      if (activeKeySet.has(key)) {
        skippedItems.push({
          row: rowNumber,
          name: rawName,
          revision: rawRevision,
          reason: `FG Item with Part "${rawName}" and Revision "${rawRevision}" already exists and is active in the system.`
        });
        continue;
      }

      const classification = String(row.classification || 'COMPONENT').toUpperCase().trim();
      const validClass = ['COMPONENT', 'SUB_ASSEMBLY', 'ASSEMBLY'].includes(classification)
        ? classification
        : 'COMPONENT';

      const rowCategoryName = normalizeCategory(row.categoryName || row.category || row.categoryCode || '');
      const rowCategoryCode = rowCategoryName;
      const rowBelongsTo = normalizeBelongsTo(row.belongsTo || row['Belongs To'] || '');
      const rowSeries = normalizeSeries(row.series || row['Series'] || row.belongsTo || row['Belongs To'] || '');
      const rowDescription = String(row.description || '').trim();
      const rowMake = String(row.make || row.brand || row['Make / Brand'] || row['Make'] || '').trim();
      const rowUom = String(row.uom || 'Nos').trim();
      const rowHsnCode = String(row.hsnCode || '8479').trim();

      // 3. Previously deleted/deactivated item -> Reactivate & update with new file data!
      if (inactiveMap.has(key)) {
        const inactiveRec = inactiveMap.get(key);
        itemsToReactivate.push({
          id: inactiveRec.id,
          name: rawName,
          categoryName: rowCategoryName,
          belongsTo: rowBelongsTo,
          data: {
            isActive: true,
            classification: validClass,
            description: rowDescription,
            make: rowMake,
            categoryCode: rowCategoryCode,
            categoryName: rowCategoryName,
            belongsTo: rowBelongsTo,
            series: rowSeries,
            uom: rowUom,
            hsnCode: rowHsnCode,
            updatedById: req.user?.id || null,
            updatedByName: actorName
          }
        });
        continue;
      }

      // 4. Brand new item to insert
      validToInsert.push({
        name: rawName,
        classification: validClass,
        revision: rawRevision,
        categoryCode: rowCategoryCode,
        categoryName: rowCategoryName,
        belongsTo: rowBelongsTo,
        series: rowSeries,
        description: rowDescription,
        make: rowMake,
        uom: rowUom,
        hsnCode: rowHsnCode,
        bomItems: [],
        isActive: true,
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      });
    }

    // Auto-create missing Belongs To values in design_category_masters (from both new and reactivated items)
    const distinctBelongsTo = Array.from(
      new Set(
        [...validToInsert, ...itemsToReactivate]
          .flatMap((it) => (Array.isArray(it.belongsTo) ? it.belongsTo : Array.isArray(it.data?.belongsTo) ? it.data.belongsTo : []))
          .map((b) => String(b || '').trim())
          .filter((b) => Boolean(b) && b.length > 0)
      )
    );

    let createdCategoriesCount = 0;
    const createdCategories = [];

    if (distinctBelongsTo.length > 0) {
      const existingCategories = await prisma.automationCategoryMaster.findMany({
        select: { name: true }
      });
      const existingCategorySet = new Set(
        existingCategories.map((c) => c.name.trim().toLowerCase())
      );

      const newCategoriesToInsert = distinctBelongsTo
        .filter((cat) => !existingCategorySet.has(cat.toLowerCase()))
        .map((cat) => ({
          name: cat,
          description: 'Auto-created via Component bulk import',
          isActive: true,
          createdById: req.user?.id || null,
          createdByName: actorName,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }));

      if (newCategoriesToInsert.length > 0) {
        await prisma.automationCategoryMaster.createMany({
          data: newCategoriesToInsert,
          skipDuplicates: true
        });
        createdCategoriesCount = newCategoriesToInsert.length;
        newCategoriesToInsert.forEach((nc) => createdCategories.push(nc.name));

        await logAuditEvent({
          userId: req.user?.id,
          userName: actorName,
          action: 'BULK_AUTO_CREATE_CATEGORY',
          entityType: 'DESIGN_CATEGORY_MASTER',
          details: {
            createdCategories,
            source: 'FG_BULK_IMPORT'
          }
        });
      }
    }

    // Reactivate and update previously deleted items
    for (const reactivateItem of itemsToReactivate) {
      await prisma.automationFgItemMaster.update({
        where: { id: reactivateItem.id },
        data: reactivateItem.data
      });
    }

    // Insert brand new items
    if (validToInsert.length > 0) {
      await prisma.automationFgItemMaster.createMany({
        data: validToInsert
      });
    }

    const totalImported = validToInsert.length + itemsToReactivate.length;

    if (totalImported > 0) {
      await logAuditEvent({
        userId: req.user?.id,
        userName: actorName,
        action: 'BULK_IMPORT',
        entityType: 'FG_ITEM_MASTER',
        details: {
          insertedCount: validToInsert.length,
          restoredCount: itemsToReactivate.length,
          importedCount: totalImported,
          skippedCount: skippedItems.length,
          createdCategoriesCount
        }
      });
    }

    return res.status(200).json({
      success: true,
      message: `Import processed. ${totalImported} item(s) imported (${validToInsert.length} new, ${itemsToReactivate.length} restored), ${skippedItems.length} duplicate/invalid item(s) skipped.`,
      importedCount: totalImported,
      newCount: validToInsert.length,
      restoredCount: itemsToReactivate.length,
      skippedCount: skippedItems.length,
      skippedItems,
      createdCategoriesCount,
      createdCategories
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/automation-design/fg-items/resolve-or-create-bom-items
 * Resolves Excel BOM rows against Automation Design Master; auto-creates missing components and returns ready-to-attach BOM lines.
 */
export const resolveOrCreateBomItems = async (req, res, next) => {
  try {
    const { items = [], parentName = '' } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No BOM rows were provided to import.'
      });
    }

    const actorName = getActorName(req.user);
    const cleanParentKey = String(parentName || '').trim().toLowerCase();
    const skippedItems = [];
    const consolidatedMap = new Map();

    for (let i = 0; i < items.length; i++) {
      const raw = items[i] || {};
      const cleanName = String(raw.name || raw.itemName || raw.partNumber || '').trim();
      const qtyNum = Number(raw.quantity ?? raw.qty);

      if (!cleanName) {
        skippedItems.push({ row: i + 1, name: '', reason: 'Part Number / Item Name is required.' });
        continue;
      }
      if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
        skippedItems.push({ row: i + 1, name: cleanName, reason: 'Quantity must be greater than 0.' });
        continue;
      }
      const key = cleanName.toLowerCase();
      if (cleanParentKey && key === cleanParentKey) {
        skippedItems.push({ row: i + 1, name: cleanName, reason: 'Cannot attach a component to itself.' });
        continue;
      }

      if (consolidatedMap.has(key)) {
        const prev = consolidatedMap.get(key);
        prev.quantity = Math.round((prev.quantity + qtyNum) * 1000) / 1000;
      } else {
        const rawClass = String(raw.classification || 'COMPONENT').trim().toUpperCase().replace(/[-\s]+/g, '_');
        const safeClass =
          rawClass === 'ASSEMBLY' || rawClass === 'FG'
            ? 'ASSEMBLY'
            : rawClass === 'SUB_ASSEMBLY' || rawClass === 'SUBASSEMBLY'
            ? 'SUB_ASSEMBLY'
            : 'COMPONENT';
        consolidatedMap.set(key, {
          name: cleanName,
          quantity: Math.round(qtyNum * 1000) / 1000,
          revision: String(raw.revision || '').trim(),
          classification: safeClass,
          description: String(raw.description || '').trim(),
          make: String(raw.make || '').trim(),
          categoryName: normalizeCategory(raw.categoryName || raw.category || ''),
          series: normalizeSeries(raw.series || []),
          uom: String(raw.uom || 'Nos').trim() || 'Nos',
          hsnCode: String(raw.hsnCode || '8479').trim() || '8479'
        });
      }
    }

    const consolidatedRows = Array.from(consolidatedMap.values());
    if (consolidatedRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid BOM rows found to attach.',
        skippedItems
      });
    }

    const existingRecords = await prisma.automationFgItemMaster.findMany({
      orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }]
    });

    const byNameMap = new Map();
    for (const rec of existingRecords) {
      const k = String(rec.name || '').trim().toLowerCase();
      if (!byNameMap.has(k)) byNameMap.set(k, []);
      byNameMap.get(k).push(rec);
    }

    const resolvedItems = [];
    let matchedCount = 0;
    let createdCount = 0;

    for (const row of consolidatedRows) {
      const key = row.name.toLowerCase();
      const candidates = byNameMap.get(key) || [];
      let matched = null;

      if (candidates.length > 0) {
        if (row.revision) {
          matched =
            candidates.find((c) => String(c.revision || '').trim().toLowerCase() === row.revision.toLowerCase()) ||
            candidates[0];
        } else {
          matched = candidates.find((c) => c.isActive) || candidates[0];
        }
      }

      if (matched) {
        matchedCount++;
        resolvedItems.push({
          status: 'MATCHED',
          itemType: 'FG',
          itemId: matched.id,
          itemName: matched.name,
          quantity: row.quantity,
          uom: matched.uom || row.uom || 'Nos',
          description: matched.description || row.description || '',
          revision: matched.revision || 'Rev 1.0',
          classification: matched.classification || 'COMPONENT'
        });
      } else {
        const created = await prisma.automationFgItemMaster.create({
          data: {
            name: row.name,
            classification: row.classification,
            categoryCode: row.categoryName,
            categoryName: row.categoryName,
            series: row.series,
            revision: row.revision || 'Rev 1.0',
            description: row.description,
            make: row.make,
            uom: row.uom,
            hsnCode: row.hsnCode,
            photos: [],
            bomItems: [],
            isActive: true,
            createdById: req.user?.id || null,
            createdByName: actorName,
            updatedById: req.user?.id || null,
            updatedByName: actorName
          }
        });
        createdCount++;
        byNameMap.set(key, [created]);
        resolvedItems.push({
          status: 'CREATED',
          itemType: 'FG',
          itemId: created.id,
          itemName: created.name,
          quantity: row.quantity,
          uom: created.uom || 'Nos',
          description: created.description || '',
          revision: created.revision || 'Rev 1.0',
          classification: created.classification || 'COMPONENT'
        });
      }
    }

    if (createdCount > 0) {
      await logAuditEvent({
        userId: req.user?.id,
        userName: actorName,
        action: 'FG_BOM_EXCEL_IMPORT_AUTO_CREATED',
        entityType: 'AUTOMATION_FG_ITEM_MASTER',
        details: {
          parentName: parentName || '',
          matchedCount,
          createdCount,
          skippedCount: skippedItems.length
        }
      });
    }

    return res.status(200).json({
      success: true,
      message:
        createdCount > 0
          ? `All set! Created ${createdCount} new automation component(s) and prepared ${resolvedItems.length} BOM item(s).`
          : `All set! Matched ${matchedCount} existing automation component(s) for BOM attachment.`,
      resolvedItems,
      matchedCount,
      createdCount,
      skippedCount: skippedItems.length,
      skippedItems
    });
  } catch (error) {
    next(error);
  }
};

