import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';
import { ensureDefaultDesignMasters } from './designMaster.controller.js';
import { generateUniqueSequenceCode } from '../../../utils/sequenceGenerator.js';
import { resolveRequestDiscipline, getDisciplineMeta } from '../utils/designDiscipline.js';

const getActorName = (user) => {
  if (!user) return 'System';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'System';
};

export const calculateBomSummary = (items = []) => {
  let assemblyCount = 0;
  let subAssemblyCount = 0;
  let componentCount = 0;
  let buyCount = 0;
  let makeCount = 0;
  let drawingsCount = 0;
  let estimatedTotalCostINR = 0;

  for (const it of items) {
    const t = String(it.itemType || '').toUpperCase();
    if (t === 'ASSEMBLY' || t === 'FG') assemblyCount++;
    else if (t === 'SUB_ASSEMBLY') subAssemblyCount++;
    else componentCount++;

    const mob = String(it.makeOrBuy || '').toUpperCase();
    if (mob === 'BUY') buyCount++;
    else makeCount++;

    if (it.drawingNumber || it.drawingPdfUrl || it.primaryPdfUrl || it.pdfUrl) drawingsCount++;

    const qty = Number(it.quantityPerMachine || it.baseQty) || 1;
    const rate = Number(it.standardRateINR) || 0;
    estimatedTotalCostINR += qty * rate;
  }

  return {
    totalItems: items.length,
    assemblyCount,
    subAssemblyCount,
    componentCount,
    buyCount,
    makeCount,
    drawingsCount,
    estimatedTotalCostINR: Math.round(estimatedTotalCostINR * 100) / 100
  };
};

const formatBom = (b) => {
  const items = Array.isArray(b.items) ? b.items : [];
  const attachedDrawings =
    Array.isArray(b.attachedDrawings) && b.attachedDrawings.length > 0
      ? b.attachedDrawings
      : Array.isArray(b.summary?.attachedDrawings)
      ? b.summary.attachedDrawings
      : [];

  const rawSummary =
    typeof b.summary === 'object' && b.summary !== null ? b.summary : {};

  const summary = {
    ...calculateBomSummary(items),
    ...rawSummary,
    attachedDrawings
  };

  const primaryDrawing = attachedDrawings[0] || null;

  return {
    ...b,
    _id: b.id,
    assemblyCode: b.attachedAssemblyCode || primaryDrawing?.itemCode || '',
    assemblyName: b.attachedAssemblyName || primaryDrawing?.itemName || '',
    attachedDrawingType: b.attachedDrawingType || primaryDrawing?.classification || 'ASSEMBLY',
    attachedDrawingNumber: b.attachedDrawingNumber || primaryDrawing?.drawingNumber || '',
    attachedDrawings,
    approvalStatus: b.approvalStatus || (b.isFrozen ? 'LOCKED_FREEZE' : 'DRAFT'),
    rejectionReason: b.rejectionReason || '',
    summary,
    items
  };
};

/**
 * Universal Master Drawing Finder:
 * Checks FgItemMaster (Design Drawings / Assemblies / Sub-Assemblies / Components),
 * RmItemMaster (Raw Materials & Buyouts), and DesignItemMaster.
 */
export const findMasterDrawing = async (identifier) => {
  if (!identifier) return null;
  const clean = String(identifier).trim();

  // 1. Check FgItemMaster (by id or by name)
  const fg = await prisma.automationFgItemMaster.findFirst({
    where: {
      OR: [
        { id: clean.length === 36 ? clean : undefined },
        { name: { equals: clean, mode: 'insensitive' } }
      ],
      isActive: true
    }
  });

  if (fg) {
    return {
      source: 'FG',
      id: fg.id,
      itemCode: fg.name,
      itemName: fg.description ? `${fg.name} — ${fg.description}` : fg.name,
      classification: (fg.classification || 'COMPONENT').toUpperCase(),
      itemType: (fg.classification || 'COMPONENT').toUpperCase(),
      category: fg.categoryName || 'Design Drawing',
      subAssemblyGroup: fg.categoryName || '',
      revision: fg.revision || 'Rev 1.0',
      description: fg.description || '',
      uom: fg.uom || 'Nos',
      baseUom: fg.uom || 'Nos',
      hsnCode: fg.hsnCode || '8479',
      drawingNumber: fg.name,
      primaryPdfUrl: fg.pdfUrl || '',
      primaryPhotoUrl: fg.photoUrl || (Array.isArray(fg.photos) && fg.photos[0]) || '',
      bomItems: Array.isArray(fg.bomItems) ? fg.bomItems : [],
      standardRateINR: 0
    };
  }

  // 2. Legacy DesignItemMaster fallback (RmItemMaster has been removed)

  // 3. Check DesignItemMaster
  const dm = await prisma.automationItemMaster.findFirst({
    where: {
      OR: [
        { id: clean.length === 36 ? clean : undefined },
        { itemCode: { equals: clean, mode: 'insensitive' } },
        { itemName: { equals: clean, mode: 'insensitive' } }
      ],
      isActive: true
    }
  });

  if (dm) {
    return {
      source: 'DESIGN_MASTER',
      id: dm.id,
      itemCode: dm.itemCode,
      itemName: dm.itemName,
      classification: (dm.itemType || 'COMPONENT').toUpperCase(),
      itemType: (dm.itemType || 'COMPONENT').toUpperCase(),
      category: dm.category || 'Mechanical',
      subAssemblyGroup: dm.subAssemblyGroup || '',
      revision: dm.currentVersion || 'v1',
      description: dm.specifications || '',
      uom: dm.baseUom || 'Nos',
      baseUom: dm.baseUom || 'Nos',
      hsnCode: dm.hsnCode || '8479',
      drawingNumber: dm.drawingNumber || dm.itemCode,
      primaryPdfUrl: dm.primaryPdfUrl || '',
      primaryPhotoUrl: dm.primaryPhotoUrl || '',
      childItems: Array.isArray(dm.childItems) ? dm.childItems : [],
      standardRateINR: dm.standardRateINR || 0
    };
  }

  return null;
};

export const getBoms = async (req, res, next) => {
  try {
    const { projectId, search, allDisciplines } = req.query;
    const discipline = resolveRequestDiscipline(req);
    const where = {};
    if (String(allDisciplines || '').toLowerCase() !== 'true') {
    }
    if (projectId) where.projectId = String(projectId).toUpperCase();
    if (search) where.bomNumber = { contains: String(search), mode: 'insensitive' };

    const boms = await prisma.automationBom.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });

    res.status(200).json({
      success: true,
      count: boms.length,
      boms: boms.map(formatBom)
    });
  } catch (error) {
    next(error);
  }
};

export const getBomByProject = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const cleanPrj = String(projectId).toUpperCase().trim();
    const discipline = resolveRequestDiscipline(req);

    const bom = await prisma.automationBom.findUnique({
      where: { projectId: cleanPrj }
    });

    if (!bom) {
      return res.status(404).json({
        success: false,
        message: `No ${'Automation Design'} BOM found yet for Work Order ${cleanPrj}. Attach an Assembly or add BOM items to begin.`
      });
    }

    res.status(200).json({
      success: true,
      bom: formatBom(bom)
    });
  } catch (error) {
    next(error);
  }
};

export const createOrUpdateBom = async (req, res, next) => {
  try {
    const { projectId, items, revision = 'REV-0', assemblyCode, assemblyName, status } = req.body;
    if (!projectId || !Array.isArray(items)) {
      return res.status(400).json({
        success: false,
        message: 'projectId and items array are required.'
      });
    }

    const cleanPrj = String(projectId).toUpperCase().trim();
    const discipline = resolveRequestDiscipline(req);
    const discMeta = getDisciplineMeta(discipline);
    const actorName = getActorName(req.user);

    const existing = await prisma.automationBom.findUnique({
      where: { projectId: cleanPrj }
    });

    if (existing && existing.isFrozen && existing.approvalStatus === 'LOCKED_FREEZE') {
      return res.status(400).json({
        success: false,
        message:
          'This BOM is permanently locked. Any design updates or modifications strictly require an Engineering Change Request (ECO).'
      });
    }

    const summary = calculateBomSummary(items);

    let bom;
    if (!existing) {
      const bomNumber = await generateUniqueSequenceCode({
        model: 'automationBom',
        field: 'bomNumber',
        prefix: `ABOM-${cleanPrj}-`,
        startSeq: 1,
        padLength: 3
      });

      bom = await prisma.automationBom.create({
        data: {
          projectId: cleanPrj,
          bomNumber,
          revision,
          attachedAssemblyCode: assemblyCode || '',
          attachedAssemblyName: assemblyName || '',
          approvalStatus: 'DRAFT',
          summary,
          items,
          createdById: req.user?.id || null,
          createdByName: actorName,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
    } else {
      bom = await prisma.automationBom.update({
        where: { id: existing.id },
        data: {
          items,
          summary,
          revision: revision || existing.revision,
          attachedAssemblyCode: assemblyCode !== undefined ? assemblyCode : existing.attachedAssemblyCode,
          attachedAssemblyName: assemblyName !== undefined ? assemblyName : existing.attachedAssemblyName,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
    }

    await logAuditEvent({
      req,
      action: 'BOM_SAVED',
      module: 'automation-design',
      entityId: bom.id,
      entityType: 'Bom',
      notes: `Hierarchical BOM saved for Project ${cleanPrj}. Total items: ${items.length}`
    });

    res.status(200).json({
      success: true,
      message: `All set! BOM saved for ${cleanPrj}.`,
      bom: formatBom(bom)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Universal Drawing Attachment to Work Order:
 * Supports attaching MULTIPLE drawings (Assemblies, Sub-Assemblies, Components).
 * Automatically looks up FgItemMaster, RmItemMaster, and DesignItemMaster.
 */
export const attachDrawingToProject = async (req, res, next) => {
  try {
    const config = await ensureDefaultDesignMasters(req.user);
    const policy = config?.prefixLockPolicy || {};

    const {
      projectId,
      itemCode,
      assemblyCode,
      drawingType,
      machineQuantity = 1,
      mode = 'APPEND' // Default to APPEND so multiple drawings can be added!
    } = req.body;

    const targetCode = itemCode || assemblyCode;
    if (!projectId || !targetCode) {
      return res.status(400).json({
        success: false,
        message: 'Work Order Number and Drawing / Item Code from Master are required.'
      });
    }

    const cleanPrj = String(projectId).toUpperCase().trim();
    const discipline = resolveRequestDiscipline(req);
    const discMeta = getDisciplineMeta(discipline);
    const qtyMultiplier = Math.max(1, Number(machineQuantity) || 1);
    const actorName = getActorName(req.user);

    const existingBom = await prisma.automationBom.findUnique({
      where: { projectId: cleanPrj }
    });
    if (existingBom && existingBom.isFrozen && existingBom.approvalStatus === 'LOCKED_FREEZE') {
      return res.status(400).json({
        success: false,
        message:
          'This Work Order is permanently locked. Any drawing modification strictly requires an Engineering Change Request (ECO).'
      });
    }

    // Look up drawing across all master tables
    const rootMaster = await findMasterDrawing(targetCode);
    if (!rootMaster) {
      return res.status(404).json({
        success: false,
        message: `Design Item / Drawing '${targetCode}' was not found in Design Masters or FG Items.`
      });
    }

    const resolvedType = (drawingType || rootMaster.classification || rootMaster.itemType || 'ASSEMBLY').toUpperCase();
    const drawingId = `DRG_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    // Build the new drawing record for attachedDrawings list
    const newDrawingRecord = {
      drawingId,
      masterId: rootMaster.id,
      itemCode: rootMaster.itemCode,
      itemName: rootMaster.description ? `${rootMaster.itemCode} — ${rootMaster.description}` : rootMaster.itemName,
      classification: resolvedType,
      drawingNumber: rootMaster.drawingNumber || rootMaster.itemCode,
      revision: rootMaster.revision || 'Rev 1.0',
      description: rootMaster.description || '',
      quantity: qtyMultiplier,
      baseUom: rootMaster.baseUom || 'Nos',
      pdfUrl: rootMaster.primaryPdfUrl || '',
      photoUrl: rootMaster.primaryPhotoUrl || '',
      attachedAt: new Date().toISOString(),
      attachedByName: actorName
    };

    // Expand items based on type
    const newExpandedItems = [];

    const buildNode = ({
      level,
      parentCode,
      master,
      qty,
      directQty,
      overrideType
    }) => ({
      id: `${master.itemCode || 'ITEM'}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      attachedDrawingId: drawingId,
      level,
      parentItemCode: parentCode,
      itemCode: master.itemCode,
      itemName: master.itemName,
      description: master.description || '',
      make: master.make || '',
      classification: overrideType || master.classification || master.itemType || 'COMPONENT',
      itemType: overrideType || master.itemType || master.classification || 'COMPONENT',
      category: master.category || 'Mechanical',
      subAssemblyGroup: master.subAssemblyGroup || '',
      makeOrBuy: master.makeOrBuy || (['RM', 'BO'].includes(master.itemType) ? 'BUY' : 'MAKE'),
      directQty: directQty !== undefined ? directQty : qty,
      quantityPerMachine: qty,
      baseQty: qty,
      baseUom: master.baseUom || master.uom || 'Nos',
      altQty: qty * (master.conversionRatio || 1),
      altUom: master.altUom || master.uom || 'Nos',
      conversionRatio: master.conversionRatio || 1,
      drawingNumber: master.drawingNumber || master.itemCode || '',
      versionCode: master.revision || master.currentVersion || 'v1',
      drawingPdfUrl: master.primaryPdfUrl || master.pdfUrl || '',
      drawingPhotoUrl: master.primaryPhotoUrl || master.photoUrl || '',
      drawingCadUrl: master.primaryCadUrl || '',
      standardRateINR: master.standardRateINR || 0,
      totalCostINR: Math.round(qty * (master.standardRateINR || 0) * 100) / 100,
      ecoStatus: 'ACTIVE',
      ecoReference: null
    });

    const expandRecursive = async (
      master,
      parentCode,
      level,
      qty,
      directQty,
      overrideType,
      visited
    ) => {
      const codeKey = String(master.itemCode || master.name || '').trim().toUpperCase();
      newExpandedItems.push(
        buildNode({
          level,
          parentCode,
          master,
          qty,
          directQty,
          overrideType: overrideType || master.classification || master.itemType || 'COMPONENT'
        })
      );

      const children = Array.isArray(master.bomItems) && master.bomItems.length > 0
        ? master.bomItems
        : Array.isArray(master.childItems) && master.childItems.length > 0
          ? master.childItems
          : [];

      if (children.length === 0) return;

      const nextVisited = new Set(visited);
      if (codeKey) nextVisited.add(codeKey);

      for (const child of children) {
        const childCode = String(child.itemName || child.itemCode || child.name || '').trim();
        if (!childCode) continue;
        const childKey = childCode.toUpperCase();
        if (nextVisited.has(childKey)) continue;

        const childMaster = (await findMasterDrawing(childCode)) || {
          itemCode: childCode,
          itemName: child.description || childCode,
          description: child.description || '',
          make: '',
          itemType: child.itemType === 'RM-BO' ? 'BO' : 'COMPONENT',
          classification: child.itemType === 'RM-BO' ? 'BO' : 'COMPONENT',
          makeOrBuy: child.itemType === 'RM-BO' ? 'BUY' : 'MAKE',
          baseUom: child.uom || 'Nos',
          drawingNumber: childCode,
          bomItems: []
        };

        const childType = String(
          childMaster.classification || childMaster.itemType || 'COMPONENT'
        ).toUpperCase();
        const childDirectQty = Number(child.quantity) || 1;
        const childQty = childDirectQty * qty;

        await expandRecursive(
          childMaster,
          master.itemCode || codeKey,
          level + 1,
          childQty,
          childDirectQty,
          childType,
          nextVisited
        );
      }
    };

    const rootOverrideType =
      resolvedType === 'ASSEMBLY' || resolvedType === 'FG'
        ? 'ASSEMBLY'
        : resolvedType === 'SUB_ASSEMBLY'
          ? 'SUB_ASSEMBLY'
          : resolvedType;

    await expandRecursive(
      rootMaster,
      null,
      1,
      qtyMultiplier,
      qtyMultiplier,
      rootOverrideType,
      new Set()
    );

    // Maintain attachedDrawings array
    const existingDrawings =
      Array.isArray(existingBom?.attachedDrawings) && existingBom.attachedDrawings.length > 0
        ? existingBom.attachedDrawings
        : Array.isArray(existingBom?.summary?.attachedDrawings)
        ? existingBom.summary.attachedDrawings
        : [];

    let currentDrawings = [...existingDrawings];
    let currentItems = Array.isArray(existingBom?.items) ? [...existingBom.items] : [];

    if (mode === 'REPLACE') {
      currentDrawings = [newDrawingRecord];
      currentItems = newExpandedItems;
    } else {
      // APPEND mode: add or update drawing in attachedDrawings
      const existingIdx = currentDrawings.findIndex((d) => d.itemCode.toUpperCase() === rootMaster.itemCode.toUpperCase());
      if (existingIdx >= 0) {
        currentDrawings[existingIdx] = newDrawingRecord;
        // replace old items of this drawing
        currentItems = currentItems.filter(
          (i) => i.attachedDrawingId !== currentDrawings[existingIdx].drawingId && i.itemCode !== rootMaster.itemCode
        );
      } else {
        currentDrawings.push(newDrawingRecord);
      }
      currentItems = [...currentItems, ...newExpandedItems];
    }

    const summary = {
      ...calculateBomSummary(currentItems),
      attachedDrawings: currentDrawings
    };

    // Check Design > Masters > Settings > Approval Workflow (ModuleGovernanceConfig)
    const govRecord = await prisma.moduleGovernanceConfig
      .findUnique({ where: { moduleKey: 'automation-design' } })
      .catch(() => null);
    const bomReleaseRule = govRecord?.approvalPolicy?.bomRelease || null;
    const drawingStampRule = govRecord?.approvalPolicy?.drawingStamp || null;
    const govApproverIds = Array.from(
      new Set([
        ...(Array.isArray(bomReleaseRule?.approverIds) ? bomReleaseRule.approverIds : []),
        ...(Array.isArray(drawingStampRule?.approverIds) ? drawingStampRule.approverIds : [])
      ].filter(Boolean))
    );
    const legacyApproverIds = Array.isArray(policy.approverUserIds)
      ? policy.approverUserIds.filter(Boolean)
      : [];

    const explicitlyDisabledInGov =
      bomReleaseRule &&
      bomReleaseRule.enabled === false &&
      (!drawingStampRule || drawingStampRule.enabled === false) &&
      legacyApproverIds.length === 0;

    // Approval Policy Check (never auto-approve when Master approval is enabled or approvers are configured)
    const approvalRequired =
      !explicitlyDisabledInGov &&
      (govApproverIds.length > 0 ||
        legacyApproverIds.length > 0 ||
        bomReleaseRule?.enabled !== false ||
        policy.approvalRequired !== false);
    let nextApprovalStatus = 'PENDING_APPROVAL';
    let isFrozen = false;
    let approvedAt = null;
    let approvedByName = '';

    if (!approvalRequired) {
      nextApprovalStatus = policy.lockMode === 'IMMEDIATE_ON_APPROVAL' ? 'LOCKED_FREEZE' : 'APPROVED';
      isFrozen = policy.lockMode === 'IMMEDIATE_ON_APPROVAL';
      approvedAt = new Date();
      approvedByName = actorName;
    }

    const primaryAsm = currentDrawings.find((d) => d.classification === 'ASSEMBLY') || currentDrawings[0];

    let bom;
    if (!existingBom) {
      const bomNumber = await generateUniqueSequenceCode({
        model: 'automationBom',
        field: 'bomNumber',
        prefix: `ABOM-${cleanPrj}-`,
        startSeq: 1,
        padLength: 3
      });

      bom = await prisma.automationBom.create({
        data: {
          projectId: cleanPrj,
          bomNumber,
          revision: 'REV-0',
          attachedAssemblyCode: primaryAsm?.itemCode || rootMaster.itemCode,
          attachedAssemblyName: primaryAsm?.itemName || rootMaster.itemName,
          attachedDrawingType: primaryAsm?.classification || resolvedType,
          attachedDrawingNumber: primaryAsm?.drawingNumber || rootMaster.drawingNumber || '',
          approvalStatus: nextApprovalStatus,
          isFrozen,
          approvedAt,
          approvedByName,
          rejectionReason: '',
          summary,
          items: currentItems,
          createdById: req.user?.id || null,
          createdByName: actorName,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
    } else {
      bom = await prisma.automationBom.update({
        where: { id: existingBom.id },
        data: {
          attachedAssemblyCode: primaryAsm?.itemCode || existingBom.attachedAssemblyCode || rootMaster.itemCode,
          attachedAssemblyName: primaryAsm?.itemName || existingBom.attachedAssemblyName || rootMaster.itemName,
          attachedDrawingType: primaryAsm?.classification || existingBom.attachedDrawingType || resolvedType,
          attachedDrawingNumber: primaryAsm?.drawingNumber || existingBom.attachedDrawingNumber || '',
          approvalStatus: nextApprovalStatus,
          isFrozen,
          approvedAt,
          approvedByName,
          rejectionReason: '',
          summary,
          items: currentItems,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
    }

    // Update Project record if it exists
    const projectRecord = await prisma.project.findUnique({ where: { projectId: cleanPrj } });
    if (projectRecord) {
      const nextStatus =
        projectRecord.status === 'APPROVED' || projectRecord.status === 'ASSIGNED_TO_DEPARTMENT'
          ? 'IN_PROGRESS'
          : projectRecord.status;
      await prisma.project.update({
        where: { projectId: cleanPrj },
        data: {
          status: nextStatus,
          attachedAssemblyCode: primaryAsm?.itemCode || rootMaster.itemCode,
          attachedAssemblyName: primaryAsm?.itemName || rootMaster.itemName,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
    }

    await logAuditEvent({
      req,
      action: 'DRAWING_ATTACHED_TO_PROJECT',
      module: 'automation-design',
      entityId: bom.id,
      entityType: 'Bom',
      notes: `Attached Master Drawing '${rootMaster.itemCode}' (${resolvedType}) to Work Order ${cleanPrj}. Total drawings: ${currentDrawings.length}.`
    });

    res.status(200).json({
      success: true,
      message: `All set! Drawing '${rootMaster.itemCode}' added to Work Order ${cleanPrj} (${currentDrawings.length} drawings total).`,
      bom: formatBom(bom)
    });
  } catch (error) {
    next(error);
  }
};

// Backwards-compatible alias for existing frontend callers
export const attachAssemblyToProject = attachDrawingToProject;

/**
 * Remove an attached drawing from a Work Order:
 * Removes the drawing record from attachedDrawings and its nodes from items.
 */
const checkPurchaseActivityForWorkOrder = async (projectId) => {
  const [activePos, rfqs, grns] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where: {
        projectId: { equals: projectId, mode: 'insensitive' },
        status: { not: 'CANCELLED' }
      },
      select: { poNumber: true },
      take: 5
    }),
    prisma.outwardRfq.findMany({
      where: { projectId: { equals: projectId, mode: 'insensitive' } },
      select: { rfqNumber: true },
      take: 5
    }),
    prisma.grnRecord.findMany({
      where: {
        projectId: { equals: projectId, mode: 'insensitive' },
        qcStatus: { not: 'QC_REJECTED' }
      },
      select: { grnNumber: true },
      take: 5
    })
  ]);

  const docs = [
    ...activePos.map((p) => p.poNumber).filter(Boolean),
    ...rfqs.map((r) => r.rfqNumber).filter(Boolean),
    ...grns.map((g) => g.grnNumber).filter(Boolean)
  ];
  return { hasPurchase: docs.length > 0, docs };
};

export const removeAttachedDrawing = async (req, res, next) => {
  try {
    const { projectId, drawingId, itemCode } = req.body;
    if (!projectId || (!drawingId && !itemCode)) {
      return res.status(400).json({
        success: false,
        message: 'projectId and drawingId or itemCode are required.'
      });
    }

    const cleanPrj = String(projectId).toUpperCase().trim();
    const discipline = resolveRequestDiscipline(req);
    const actorName = getActorName(req.user);

    const existingBom = await prisma.automationBom.findUnique({
      where: { projectId: cleanPrj }
    });
    if (!existingBom) {
      return res.status(404).json({ success: false, message: `BOM not found for ${cleanPrj}.` });
    }

    if (existingBom.isFrozen && existingBom.approvalStatus === 'LOCKED_FREEZE') {
      return res.status(400).json({
        success: false,
        message: 'This BOM is permanently locked. Removal strictly requires an Engineering Change Request (ECO).'
      });
    }

    const purchaseCheck = await checkPurchaseActivityForWorkOrder(cleanPrj);
    if (purchaseCheck.hasPurchase) {
      return res.status(400).json({
        success: false,
        message: `Just a heads up: purchase activity (${purchaseCheck.docs.slice(0, 3).join(', ')}) has already started for this Work Order, so existing assemblies or items cannot be deleted. You can only add additional line items.`
      });
    }

    const currentDrawings =
      Array.isArray(existingBom.attachedDrawings) && existingBom.attachedDrawings.length > 0
        ? existingBom.attachedDrawings
        : Array.isArray(existingBom.summary?.attachedDrawings)
        ? existingBom.summary.attachedDrawings
        : [];
    const currentItems = Array.isArray(existingBom.items) ? existingBom.items : [];

    const targetDrawing = currentDrawings.find(
      (d) => (drawingId && d.drawingId === drawingId) || (itemCode && d.itemCode.toUpperCase() === itemCode.toUpperCase())
    );

    const targetCode = targetDrawing?.itemCode || itemCode;
    const targetDrgId = targetDrawing?.drawingId || drawingId;

    const remainingDrawings = currentDrawings.filter(
      (d) => d.drawingId !== targetDrgId && (!targetCode || d.itemCode.toUpperCase() !== targetCode.toUpperCase())
    );

    const remainingItems = currentItems.filter(
      (i) => i.attachedDrawingId !== targetDrgId && (!targetCode || (i.itemCode !== targetCode && i.parentItemCode !== targetCode))
    );

    const summary = {
      ...calculateBomSummary(remainingItems),
      attachedDrawings: remainingDrawings
    };
    const primaryAsm = remainingDrawings.find((d) => d.classification === 'ASSEMBLY') || remainingDrawings[0];

    const updatedBom = await prisma.automationBom.update({
      where: { id: existingBom.id },
      data: {
        attachedAssemblyCode: primaryAsm?.itemCode || '',
        attachedAssemblyName: primaryAsm?.itemName || '',
        attachedDrawingType: primaryAsm?.classification || 'ASSEMBLY',
        attachedDrawingNumber: primaryAsm?.drawingNumber || '',
        items: remainingItems,
        summary,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'DRAWING_REMOVED_FROM_PROJECT',
      module: 'automation-design',
      entityId: updatedBom.id,
      entityType: 'Bom',
      notes: `Removed drawing '${targetCode}' from Work Order ${cleanPrj}. Remaining drawings: ${remainingDrawings.length}.`
    });

    res.status(200).json({
      success: true,
      message: `Drawing removed from Work Order ${cleanPrj}.`,
      bom: formatBom(updatedBom)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Approve BOM & Drawing for Work Order:
 * Transitions status to LOCKED_FREEZE, sets isFrozen=true, records approver,
 * and permanently locks the tree (changes strictly require ECO/ECR).
 */
const verifyDesignMasterApprovalAuthority = async (user) => {
  const [govRecord, designConfig] = await Promise.all([
    prisma.moduleGovernanceConfig.findUnique({ where: { moduleKey: 'automation-design' } }).catch(() => null),
    prisma.automationMasterConfig.findFirst({ orderBy: { createdAt: 'asc' } }).catch(() => null)
  ]);

  const bomReleaseRule = govRecord?.approvalPolicy?.bomRelease || null;
  const drawingStampRule = govRecord?.approvalPolicy?.drawingStamp || null;
  const legacyApproverIds = Array.isArray(designConfig?.prefixLockPolicy?.approverUserIds)
    ? designConfig.prefixLockPolicy.approverUserIds.filter(Boolean)
    : [];

  const govApproverIds = Array.from(
    new Set(
      [
        ...(Array.isArray(bomReleaseRule?.approverIds) ? bomReleaseRule.approverIds : []),
        ...(Array.isArray(drawingStampRule?.approverIds) ? drawingStampRule.approverIds : [])
      ].filter(Boolean)
    )
  );

  const combinedApproverIds = Array.from(new Set([...govApproverIds, ...legacyApproverIds]));

  const allowAllUsers =
    legacyApproverIds.length === 0 &&
    ((bomReleaseRule && (bomReleaseRule.enabled === false || bomReleaseRule.mode === 'ALL_USERS')) ||
      (drawingStampRule && (drawingStampRule.enabled === false || drawingStampRule.mode === 'ALL_USERS')));

  if (allowAllUsers && combinedApproverIds.length === 0) {
    return { allowed: true };
  }

  if (combinedApproverIds.length === 0) {
    return {
      allowed: false,
      message:
        'No approval authority is configured yet. Please assign an authorized approver in Design > Masters > Settings > Approval Workflow.'
    };
  }

  if (!user?.id || !combinedApproverIds.includes(user.id)) {
    return {
      allowed: false,
      message:
        'Just a heads up: only users with approval authority in Design > Masters > Settings > Approval Workflow can approve or reject drawings & BOM.'
    };
  }

  return { allowed: true };
};

export const approveBom = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const cleanPrj = String(projectId).toUpperCase().trim();
    const actorName = getActorName(req.user);

    const authCheck = await verifyDesignMasterApprovalAuthority(req.user);
    if (!authCheck.allowed) {
      return res.status(403).json({
        success: false,
        message: authCheck.message
      });
    }

    const discipline = resolveRequestDiscipline(req);
    const existing = await prisma.automationBom.findFirst({
      where: { projectId: { equals: cleanPrj, mode: 'insensitive' } }
    });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: `No BOM found for Work Order ${cleanPrj}.`
      });
    }

    const items = Array.isArray(existing.items) ? existing.items : [];
    const existingDrawings =
      Array.isArray(existing.attachedDrawings) && existing.attachedDrawings.length > 0
        ? existing.attachedDrawings
        : Array.isArray(existing.summary?.attachedDrawings)
        ? existing.summary.attachedDrawings
        : [];
    const prevSummary = existing.summary && typeof existing.summary === 'object' ? existing.summary : {};
    const summary = {
      ...prevSummary,
      ...calculateBomSummary(items),
      attachedDrawings: existingDrawings,
      frozenSnapshot: true,
      frozenAt: new Date().toISOString()
    };

    const updated = await prisma.automationBom.update({
      where: { id: existing.id },
      data: {
        approvalStatus: 'LOCKED_FREEZE',
        isFrozen: true,
        approvedById: req.user?.id || null,
        approvedByName: actorName,
        approvedAt: new Date(),
        rejectionReason: '',
        summary,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'BOM_APPROVED_AND_LOCKED',
      module: 'automation-design',
      entityId: updated.id,
      entityType: 'Bom',
      notes: `Approved and permanently locked BOM for Work Order ${cleanPrj} by ${actorName}.`
    });

    res.status(200).json({
      success: true,
      message: `All set! BOM approved and permanently locked for Work Order ${cleanPrj}.`,
      bom: formatBom(updated)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Reject BOM & Drawing for Work Order:
 * Returns status to REJECTED with reason so the design engineer can revise.
 */
export const rejectBom = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const { rejectionReason } = req.body;
    const cleanPrj = String(projectId).toUpperCase().trim();
    const actorName = getActorName(req.user);

    const authCheck = await verifyDesignMasterApprovalAuthority(req.user);
    if (!authCheck.allowed) {
      return res.status(403).json({
        success: false,
        message: authCheck.message
      });
    }

    const discipline = resolveRequestDiscipline(req);
    const existing = await prisma.automationBom.findFirst({
      where: { projectId: { equals: cleanPrj, mode: 'insensitive' } }
    });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: `No BOM found for Work Order ${cleanPrj}.`
      });
    }

    const updated = await prisma.automationBom.update({
      where: { id: existing.id },
      data: {
        approvalStatus: 'REJECTED',
        isFrozen: false,
        rejectionReason: rejectionReason || 'Requires revision by design engineer',
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'BOM_REJECTED',
      module: 'automation-design',
      entityId: updated.id,
      entityType: 'Bom',
      notes: `BOM rejected for Work Order ${cleanPrj} by ${actorName}. Reason: ${rejectionReason || 'Requires revision'}`
    });

    res.status(200).json({
      success: true,
      message: `BOM returned for revision: ${rejectionReason || 'Requires revision'}`,
      bom: formatBom(updated)
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// FROZEN BOM CHANGE REQUESTS (ADD / REMOVE WITH MANDATORY NOTE & APPROVAL)
// + CROSS-MODULE BOM REVISION ACKNOWLEDGEMENT
// =========================================================================

/**
 * POST /api/v1/design/bom/project/:projectId/change-request
 * Submits a pending ADD or REMOVE request on an already-approved (LOCKED_FREEZE) BOM.
 * Strictly requires a non-empty note.
 */
export const requestFrozenBomChange = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const { action, drawingId, itemCode, quantity = 1, note } = req.body;
    const cleanPrj = String(projectId || '').toUpperCase().trim();
    const cleanAction = String(action || '').toUpperCase().trim();
    const cleanNote = String(note || '').trim();
    const actorName = getActorName(req.user);

    if (!cleanPrj || !['ADD', 'REMOVE'].includes(cleanAction)) {
      return res.status(400).json({
        success: false,
        message: 'Please specify a valid change action (ADD or REMOVE).'
      });
    }

    if (!cleanNote) {
      return res.status(400).json({
        success: false,
        message: 'A change note / reason is compulsory when modifying an approved BOM.'
      });
    }

    const discipline = resolveRequestDiscipline(req);
    const existing = await prisma.automationBom.findFirst({
      where: { projectId: { equals: cleanPrj, mode: 'insensitive' } }
    });
    if (
      !existing ||
      !(
        existing.isFrozen ||
        existing.approvalStatus === 'LOCKED_FREEZE' ||
        existing.approvalStatus === 'APPROVED'
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'Change requests apply only to approved (frozen) Work Order BOMs.'
      });
    }

    const existingDrawings =
      Array.isArray(existing.attachedDrawings) && existing.attachedDrawings.length > 0
        ? existing.attachedDrawings
        : Array.isArray(existing.summary?.attachedDrawings)
          ? existing.summary.attachedDrawings
          : [];

    let targetCode = String(itemCode || '').trim();
    let targetName = targetCode;
    let targetClassification = 'COMPONENT';
    let targetRevision = 'Rev 1.0';
    let targetDrawingId = drawingId || '';

    if (cleanAction === 'REMOVE') {
      const purchaseCheck = await checkPurchaseActivityForWorkOrder(cleanPrj);
      if (purchaseCheck.hasPurchase) {
        return res.status(400).json({
          success: false,
          message: `Just a heads up: purchase activity (${purchaseCheck.docs.slice(0, 3).join(', ')}) has already started for this Work Order, so existing assemblies or items cannot be deleted. You can only add additional line items.`
        });
      }

      const matched = existingDrawings.find(
        (d) =>
          (drawingId && d.drawingId === drawingId) ||
          (targetCode && String(d.itemCode || '').toUpperCase() === targetCode.toUpperCase())
      );
      if (!matched) {
        return res.status(404).json({
          success: false,
          message: 'That attached drawing was not found on this Work Order BOM.'
        });
      }
      targetCode = matched.itemCode;
      targetName = matched.itemName || matched.itemCode;
      targetClassification = matched.classification || 'COMPONENT';
      targetRevision = matched.revision || 'Rev 1.0';
      targetDrawingId = matched.drawingId || '';
    } else {
      if (!targetCode) {
        return res.status(400).json({
          success: false,
          message: 'Please select an Assembly, Sub-Assembly, or Component to add.'
        });
      }
      const master = await findMasterDrawing(targetCode);
      if (!master) {
        return res.status(404).json({
          success: false,
          message: `Drawing "${targetCode}" not found in Design Masters.`
        });
      }
      targetCode = master.itemCode;
      targetName = master.itemName || master.itemCode;
      targetClassification = String(master.classification || master.itemType || 'COMPONENT').toUpperCase();
      targetRevision = master.revision || 'Rev 1.0';
    }

    const prevSummary = existing.summary && typeof existing.summary === 'object' ? { ...existing.summary } : {};
    const pendingList = Array.isArray(prevSummary.pendingChangeRequests)
      ? [...prevSummary.pendingChangeRequests]
      : [];

    const requestObj = {
      id: `BCR-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
      action: cleanAction,
      drawingId: targetDrawingId,
      itemCode: targetCode,
      itemName: targetName,
      classification: targetClassification,
      revision: targetRevision,
      quantity: Math.max(1, Number(quantity) || 1),
      note: cleanNote,
      status: 'PENDING',
      requestedById: req.user?.id || null,
      requestedByName: actorName,
      requestedAt: new Date().toISOString()
    };

    pendingList.push(requestObj);
    prevSummary.pendingChangeRequests = pendingList;

    const updated = await prisma.automationBom.update({
      where: { id: existing.id },
      data: {
        summary: prevSummary,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'BOM_CHANGE_REQUESTED',
      module: 'automation-design',
      entityId: updated.id,
      entityType: 'Bom',
      notes: `${actorName} requested to ${cleanAction} "${targetCode}" on frozen BOM ${cleanPrj}. Note: ${cleanNote}`
    });

    res.status(201).json({
      success: true,
      message: `All set! ${cleanAction === 'ADD' ? 'Addition' : 'Removal'} request for "${targetCode}" submitted for Design approval.`,
      changeRequest: requestObj,
      bom: formatBom(updated)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/design/bom/project/:projectId/change-request/:requestId/approve
 * Approves a pending ADD or REMOVE change request on a frozen BOM, updates the frozen snapshot,
 * increments BOM revision (BOM-REV-1, BOM-REV-2...), and triggers cross-module BOM Revision Alerts.
 */
export const approveFrozenBomChange = async (req, res, next) => {
  try {
    const { projectId, requestId } = req.params;
    const cleanPrj = String(projectId || '').toUpperCase().trim();
    const actorName = getActorName(req.user);

    const authCheck = await verifyDesignMasterApprovalAuthority(req.user);
    if (!authCheck.allowed) {
      return res.status(403).json({
        success: false,
        message: authCheck.message
      });
    }

    const discipline = resolveRequestDiscipline(req);
    const existing = await prisma.automationBom.findFirst({
      where: { projectId: { equals: cleanPrj, mode: 'insensitive' } }
    });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: `No BOM found for Work Order ${cleanPrj}.`
      });
    }

    const prevSummary = existing.summary && typeof existing.summary === 'object' ? { ...existing.summary } : {};
    const pendingList = Array.isArray(prevSummary.pendingChangeRequests)
      ? [...prevSummary.pendingChangeRequests]
      : [];
    const reqIndex = pendingList.findIndex((r) => r.id === requestId);
    if (reqIndex === -1) {
      return res.status(404).json({
        success: false,
        message: 'That BOM change request was not found or has already been processed.'
      });
    }

    const changeReq = pendingList[reqIndex];
    let currentDrawings =
      Array.isArray(existing.attachedDrawings) && existing.attachedDrawings.length > 0
        ? [...existing.attachedDrawings]
        : Array.isArray(prevSummary.attachedDrawings)
          ? [...prevSummary.attachedDrawings]
          : [];
    let currentItems = Array.isArray(existing.items) ? [...existing.items] : [];

    if (changeReq.action === 'REMOVE') {
      const purchaseCheck = await checkPurchaseActivityForWorkOrder(cleanPrj);
      if (purchaseCheck.hasPurchase) {
        return res.status(400).json({
          success: false,
          message: `Just a heads up: purchase activity (${purchaseCheck.docs.slice(0, 3).join(', ')}) has already started for this Work Order, so existing assemblies or items cannot be deleted. You can only add additional line items.`
        });
      }

      const matchCode = String(changeReq.itemCode || '').toUpperCase();
      currentDrawings = currentDrawings.filter(
        (d) =>
          !(
            (changeReq.drawingId && d.drawingId === changeReq.drawingId) ||
            (matchCode && String(d.itemCode || '').toUpperCase() === matchCode)
          )
      );
      currentItems = currentItems.filter(
        (it) =>
          !(
            (changeReq.drawingId && it.attachedDrawingId === changeReq.drawingId) ||
            (!it.attachedDrawingId && matchCode && String(it.itemCode || '').toUpperCase() === matchCode)
          )
      );
    } else if (changeReq.action === 'ADD') {
      const rootMaster = await findMasterDrawing(changeReq.itemCode);
      if (!rootMaster) {
        return res.status(404).json({
          success: false,
          message: `Drawing "${changeReq.itemCode}" no longer exists in Design Masters.`
        });
      }

      const newDrawingId = `DRG-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      const qtyMultiplier = Math.max(1, Number(changeReq.quantity) || 1);
      const resolvedType = String(
        rootMaster.classification || rootMaster.itemType || 'COMPONENT'
      ).toUpperCase();

      const newDrawingEntry = {
        drawingId: newDrawingId,
        itemCode: rootMaster.itemCode,
        itemName: rootMaster.itemName || rootMaster.itemCode,
        description: rootMaster.description || '',
        classification: resolvedType,
        itemType: resolvedType,
        revision: rootMaster.revision || 'Rev 1.0',
        quantity: qtyMultiplier,
        quantityPerMachine: qtyMultiplier,
        uom: rootMaster.baseUom || 'Nos',
        pdfUrl: rootMaster.pdfUrl || rootMaster.primaryPdfUrl || '',
        photoUrl: rootMaster.photoUrl || rootMaster.primaryPhotoUrl || '',
        attachedById: changeReq.requestedById || req.user?.id || null,
        attachedByName: changeReq.requestedByName || actorName,
        attachedAt: new Date().toISOString()
      };

      const newExpanded = [];
      const expandSnapshot = async (master, parentCode, level, qty, directQty, overrideType, visited) => {
        const codeKey = String(master.itemCode || master.name || '').trim().toUpperCase();
        newExpanded.push({
          id: `${master.itemCode || 'ITEM'}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          attachedDrawingId: newDrawingId,
          level,
          parentItemCode: parentCode,
          itemCode: master.itemCode,
          itemName: master.itemName,
          description: master.description || '',
          make: master.make || '',
          classification: overrideType || master.classification || master.itemType || 'COMPONENT',
          itemType: overrideType || master.itemType || master.classification || 'COMPONENT',
          category: master.category || 'Mechanical',
          subAssemblyGroup: master.subAssemblyGroup || '',
          makeOrBuy: master.makeOrBuy || (['RM', 'BO'].includes(master.itemType) ? 'BUY' : 'MAKE'),
          directQty: directQty !== undefined ? directQty : qty,
          quantityPerMachine: qty,
          baseQty: qty,
          baseUom: master.baseUom || master.uom || 'Nos',
          altQty: qty * (master.conversionRatio || 1),
          altUom: master.altUom || master.uom || 'Nos',
          conversionRatio: master.conversionRatio || 1,
          drawingNumber: master.drawingNumber || master.itemCode || '',
          versionCode: master.revision || master.currentVersion || 'v1',
          drawingPdfUrl: master.primaryPdfUrl || master.pdfUrl || '',
          drawingPhotoUrl: master.primaryPhotoUrl || master.photoUrl || '',
          drawingCadUrl: master.primaryCadUrl || '',
          standardRateINR: master.standardRateINR || 0,
          totalCostINR: Math.round(qty * (master.standardRateINR || 0) * 100) / 100,
          ecoStatus: 'ACTIVE',
          ecoReference: null
        });

        const children =
          Array.isArray(master.bomItems) && master.bomItems.length > 0
            ? master.bomItems
            : Array.isArray(master.childItems) && master.childItems.length > 0
              ? master.childItems
              : [];
        if (children.length === 0) return;

        const nextVisited = new Set(visited);
        if (codeKey) nextVisited.add(codeKey);

        for (const child of children) {
          const childCode = String(child.itemName || child.itemCode || child.name || '').trim();
          if (!childCode) continue;
          if (nextVisited.has(childCode.toUpperCase())) continue;

          const childMaster = (await findMasterDrawing(childCode)) || {
            itemCode: childCode,
            itemName: child.description || childCode,
            description: child.description || '',
            make: '',
            itemType: child.itemType === 'RM-BO' ? 'BO' : 'COMPONENT',
            classification: child.itemType === 'RM-BO' ? 'BO' : 'COMPONENT',
            makeOrBuy: child.itemType === 'RM-BO' ? 'BUY' : 'MAKE',
            baseUom: child.uom || 'Nos',
            drawingNumber: childCode,
            bomItems: []
          };
          const childType = String(childMaster.classification || childMaster.itemType || 'COMPONENT').toUpperCase();
          const childDirect = Number(child.quantity) || 1;
          await expandSnapshot(
            childMaster,
            master.itemCode || codeKey,
            level + 1,
            childDirect * qty,
            childDirect,
            childType,
            nextVisited
          );
        }
      };

      const rootType =
        resolvedType === 'ASSEMBLY' || resolvedType === 'FG'
          ? 'ASSEMBLY'
          : resolvedType === 'SUB_ASSEMBLY'
            ? 'SUB_ASSEMBLY'
            : resolvedType;

      await expandSnapshot(rootMaster, null, 1, qtyMultiplier, qtyMultiplier, rootType, new Set());
      currentDrawings.push(newDrawingEntry);
      currentItems.push(...newExpanded);
    }

    // Remove from pending and append to bomRevisions (broadcasts alert to all operational modules)
    pendingList.splice(reqIndex, 1);
    const bomRevisions = Array.isArray(prevSummary.bomRevisions) ? [...prevSummary.bomRevisions] : [];
    const nextRevNumber = bomRevisions.length + 1;
    const revisionCode = `BOM-REV-${nextRevNumber}`;

    const revisionRecord = {
      revisionCode,
      requestId: changeReq.id,
      action: changeReq.action,
      itemCode: changeReq.itemCode,
      itemName: changeReq.itemName,
      classification: changeReq.classification,
      revision: changeReq.revision,
      quantity: changeReq.quantity,
      note: changeReq.note,
      requestedByName: changeReq.requestedByName,
      requestedAt: changeReq.requestedAt,
      approvedById: req.user?.id || null,
      approvedByName: actorName,
      approvedAt: new Date().toISOString(),
      acknowledgedModules: []
    };
    bomRevisions.push(revisionRecord);

    const nextSummary = {
      ...prevSummary,
      ...calculateBomSummary(currentItems),
      attachedDrawings: currentDrawings,
      pendingChangeRequests: pendingList,
      bomRevisions,
      frozenSnapshot: true,
      frozenAt: new Date().toISOString()
    };

    const primaryDrawing = currentDrawings[0] || null;
    const updated = await prisma.automationBom.update({
      where: { id: existing.id },
      data: {
        revision: revisionCode,
        attachedAssemblyCode: primaryDrawing?.itemCode || '',
        attachedAssemblyName: primaryDrawing?.itemName || '',
        attachedDrawingNumber: primaryDrawing?.itemCode || '',
        attachedDrawings: currentDrawings,
        items: currentItems,
        summary: nextSummary,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'BOM_CHANGE_APPROVED',
      module: 'automation-design',
      entityId: updated.id,
      entityType: 'Bom',
      notes: `${actorName} approved ${changeReq.action} of "${changeReq.itemCode}" on ${cleanPrj} (${revisionCode}). Note: ${changeReq.note}`
    });

    res.status(200).json({
      success: true,
      message: `All set! ${changeReq.action === 'ADD' ? 'Addition' : 'Removal'} of "${changeReq.itemCode}" approved (${revisionCode}) and all modules alerted.`,
      revision: revisionRecord,
      bom: formatBom(updated)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/design/bom/project/:projectId/change-request/:requestId/reject
 * Rejects a pending ADD or REMOVE change request on a frozen BOM.
 */
export const rejectFrozenBomChange = async (req, res, next) => {
  try {
    const { projectId, requestId } = req.params;
    const { rejectionReason = '' } = req.body || {};
    const cleanPrj = String(projectId || '').toUpperCase().trim();
    const actorName = getActorName(req.user);

    const authCheck = await verifyDesignMasterApprovalAuthority(req.user);
    if (!authCheck.allowed) {
      return res.status(403).json({
        success: false,
        message: authCheck.message
      });
    }

    const discipline = resolveRequestDiscipline(req);
    const existing = await prisma.automationBom.findFirst({
      where: { projectId: { equals: cleanPrj, mode: 'insensitive' } }
    });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: `No BOM found for Work Order ${cleanPrj}.`
      });
    }

    const prevSummary = existing.summary && typeof existing.summary === 'object' ? { ...existing.summary } : {};
    const pendingList = Array.isArray(prevSummary.pendingChangeRequests)
      ? [...prevSummary.pendingChangeRequests]
      : [];
    const reqIndex = pendingList.findIndex((r) => r.id === requestId);
    if (reqIndex === -1) {
      return res.status(404).json({
        success: false,
        message: 'That BOM change request was not found or has already been processed.'
      });
    }

    const rejectedReq = pendingList.splice(reqIndex, 1)[0];
    const history = Array.isArray(prevSummary.changeRequestHistory)
      ? [...prevSummary.changeRequestHistory]
      : [];
    history.push({
      ...rejectedReq,
      status: 'REJECTED',
      rejectionReason: String(rejectionReason || '').trim(),
      rejectedByName: actorName,
      rejectedAt: new Date().toISOString()
    });

    prevSummary.pendingChangeRequests = pendingList;
    prevSummary.changeRequestHistory = history;

    const updated = await prisma.automationBom.update({
      where: { id: existing.id },
      data: {
        summary: prevSummary,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'BOM_CHANGE_REJECTED',
      module: 'automation-design',
      entityId: updated.id,
      entityType: 'Bom',
      notes: `${actorName} rejected ${rejectedReq.action} request for "${rejectedReq.itemCode}" on ${cleanPrj}.`
    });

    res.status(200).json({
      success: true,
      message: `Change request for "${rejectedReq.itemCode}" rejected.`,
      bom: formatBom(updated)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/design/bom/project/:projectId/revisions/:revisionCode/acknowledge
 * Marks an approved BOM revision alert as acknowledged for a specific module/department.
 */
export const acknowledgeBomRevision = async (req, res, next) => {
  try {
    const { projectId, revisionCode } = req.params;
    const { moduleKey, message = '' } = req.body || {};
    const cleanPrj = String(projectId || '').toUpperCase().trim();
    const cleanModule = String(moduleKey || '').trim().toLowerCase();
    const cleanMessage = String(message || '').trim();
    const actorName = getActorName(req.user);

    if (!cleanPrj || !revisionCode || !cleanModule) {
      return res.status(400).json({
        success: false,
        message: 'Work Order ID, revision code, and module key are required.'
      });
    }

    const discipline = resolveRequestDiscipline(req);
    const existing = await prisma.automationBom.findFirst({
      where: { projectId: { equals: cleanPrj, mode: 'insensitive' } }
    });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: `No BOM found for Work Order ${cleanPrj}.`
      });
    }

    const prevSummary = existing.summary && typeof existing.summary === 'object' ? { ...existing.summary } : {};
    const bomRevisions = Array.isArray(prevSummary.bomRevisions)
      ? prevSummary.bomRevisions.map((r) => ({ ...r }))
      : [];
    const targetRev = bomRevisions.find(
      (r) => String(r.revisionCode || '').toUpperCase() === String(revisionCode).toUpperCase()
    );

    if (!targetRev) {
      return res.status(404).json({
        success: false,
        message: `BOM revision "${revisionCode}" not found.`
      });
    }

    const acks = Array.isArray(targetRev.acknowledgedModules) ? [...targetRev.acknowledgedModules] : [];
    const existingIdx = acks.findIndex(
      (a) => String(a.moduleKey || '').trim().toLowerCase() === cleanModule
    );
    const ackEntry = {
      moduleKey: cleanModule,
      acknowledgedById: req.user?.id || null,
      acknowledgedByName: actorName,
      acknowledgedAt: new Date().toISOString(),
      message: cleanMessage
    };
    if (existingIdx === -1) {
      acks.push(ackEntry);
    } else if (cleanMessage) {
      acks[existingIdx] = { ...acks[existingIdx], ...ackEntry };
    }
    targetRev.acknowledgedModules = acks;
    prevSummary.bomRevisions = bomRevisions;

    const updated = await prisma.automationBom.update({
      where: { id: existing.id },
      data: { summary: prevSummary }
    });

    res.status(200).json({
      success: true,
      message: `All set! BOM revision ${revisionCode} acknowledged.`,
      bom: formatBom(updated)
    });
  } catch (error) {
    next(error);
  }
};
