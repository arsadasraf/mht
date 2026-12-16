import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';
import { generateUniqueSequenceCode } from '../../../utils/sequenceGenerator.js';
import { resolveRequestDiscipline, getDisciplineMeta } from '../utils/designDiscipline.js';

const getActorName = (user) => {
  if (!user) return 'System';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'System';
};

export const DEFAULT_DESIGN_PREFIX_POLICY = {
  rmPrefix: 'RM',
  boPrefix: 'BO',
  componentPrefix: 'CMP',
  subAssemblyPrefix: 'SUB',
  assemblyPrefix: 'ASM',
  bomPrefix: 'BOM',
  ecoPrefix: 'ECO',
  lockBomOnFreeze: true,
  autoSendNetDemandToPurchase: true,
  activeTeamUserIds: [],
  approvalRequired: true,
  approverRole: 'HEAD_OF_DESIGN',
  approverUserIds: [],
  lockMode: 'IMMEDIATE_ON_APPROVAL',
  lockWindowHours: 0,
  ecrRequiredAfterLock: true
};

export const ensureDefaultDesignMasters = async (user = null, discipline = 'MECHANICAL') => {
  const actorName = getActorName(user);
  const configKey = 'GLOBAL_AUTOMATION_MASTER_CONFIG';
  let config = await prisma.automationMasterConfig.findUnique({ where: { configKey } });
  if (!config) {
    config = await prisma.automationMasterConfig.create({
      data: {
        configKey,
        prefixLockPolicy: DEFAULT_DESIGN_PREFIX_POLICY,
        createdById: user?.id || null,
        createdByName: actorName,
        updatedById: user?.id || null,
        updatedByName: actorName
      }
    });
  }
  return config;
};

const formatDesignItem = (it) => ({
  ...it,
  _id: it.id,
  childItems: Array.isArray(it.childItems) ? it.childItems : [],
  fileVersions: Array.isArray(it.fileVersions)
    ? it.fileVersions.map((fv) => ({ ...fv, _id: fv.id }))
    : []
});

export const getDesignMasters = async (req, res, next) => {
  try {
    const config = await ensureDefaultDesignMasters(req.user, resolveRequestDiscipline(req));
    const { itemType, search } = req.query;
    const where = { isActive: true };
    if (itemType) {
      const typeUpper = String(itemType).toUpperCase();
      if (typeUpper === 'FG') {
        where.itemType = { in: ['FG', 'ASSEMBLY'] };
      } else {
        where.itemType = typeUpper;
      }
    }
    if (search) {
      const q = String(search).trim();
      where.OR = [
        { itemCode: { contains: q, mode: 'insensitive' } },
        { itemName: { contains: q, mode: 'insensitive' } },
        { drawingNumber: { contains: q, mode: 'insensitive' } }
      ];
    }

    const items = await prisma.automationItemMaster.findMany({
      where,
      include: {
        fileVersions: { orderBy: { versionNumber: 'desc' } }
      },
      orderBy: [{ itemType: 'asc' }, { itemCode: 'asc' }]
    });

    res.status(200).json({
      success: true,
      count: items.length,
      items: items.map(formatDesignItem),
      prefixLockPolicy: {
        ...DEFAULT_DESIGN_PREFIX_POLICY,
        ...(typeof config.prefixLockPolicy === 'object' ? config.prefixLockPolicy : {})
      }
    });
  } catch (error) {
    next(error);
  }
};

const COMPLETED_WORK_STATUSES = [
  'COMPLETED',
  'APPROVED',
  'DONE',
  'DISPATCHED',
  'COMMISSIONED',
  'CANCELLED',
  'CLOSED'
];

const DESIGN_DEPT_LABELS = {
  AUTOMATION_DESIGN: 'Mechanical Design',
  ELECTRICAL_DESIGN: 'Electrical & PLC Design',
  CAD_DETAILING: 'CAD Detailing & Drafting',
  BOM_ENGINEERING: 'BOM & Costing Engineering',
  SIMULATION_FEA: 'Simulation / FEA',
  DESIGN_SUPERVISION: 'Design Supervision'
};

const getDesignMemberWorkload = async (memberId, fullName) => {
  const cleanName = String(fullName || '').trim();
  const idMatch = memberId ? [{ assignedToUserId: memberId }] : [];
  const nameMatch = cleanName
    ? [{ assignedToUserName: { equals: cleanName, mode: 'insensitive' } }]
    : [];
  const orClause = [...idMatch, ...nameMatch];

  const projOrClause = [
    ...(memberId ? [{ leadDesignEngineerId: memberId }] : []),
    ...(cleanName ? [{ leadDesignEngineerName: { equals: cleanName, mode: 'insensitive' } }] : [])
  ];

  const [msTotal, msPending, subTotal, subPending, prjTotal, prjPending] = await Promise.all([
    orClause.length > 0 ? prisma.milestone.count({ where: { OR: orClause } }) : 0,
    orClause.length > 0
      ? prisma.milestone.count({
          where: {
            OR: orClause,
            status: { notIn: COMPLETED_WORK_STATUSES }
          }
        })
      : 0,
    orClause.length > 0 ? prisma.projectSubStage.count({ where: { OR: orClause } }) : 0,
    orClause.length > 0
      ? prisma.projectSubStage.count({
          where: {
            OR: orClause,
            status: { notIn: COMPLETED_WORK_STATUSES }
          }
        })
      : 0,
    projOrClause.length > 0 ? prisma.project.count({ where: { OR: projOrClause } }) : 0,
    projOrClause.length > 0
      ? prisma.project.count({
          where: {
            OR: projOrClause,
            status: { notIn: COMPLETED_WORK_STATUSES }
          }
        })
      : 0
  ]);

  const totalAssignedJobs = msTotal + subTotal + prjTotal;
  const pendingJobsCount = msPending + subPending + prjPending;
  return { totalAssignedJobs, pendingJobsCount };
};

const formatDesignTeamMember = (m, workload = { totalAssignedJobs: 0, pendingJobsCount: 0 }) => ({
  ...m,
  _id: m.id,
  name: m.fullName,
  roleName: m.designation,
  departmentLabel: DESIGN_DEPT_LABELS[m.department] || m.department,
  isInTeam: Boolean(m.isActive),
  totalAssignedJobs: workload.totalAssignedJobs,
  pendingJobsCount: workload.pendingJobsCount,
  canDelete: workload.totalAssignedJobs === 0,
  canDeactivate: workload.pendingJobsCount === 0
});

export const getDesignTeamUsers = async (req, res, next) => {
  try {
    const rawMembers = await prisma.automationTeamMember.findMany({
      orderBy: { createdAt: 'desc' }
    });

    const members = await Promise.all(
      rawMembers.map(async (m) => {
        const workload = await getDesignMemberWorkload(m.id, m.fullName);
        return formatDesignTeamMember(m, workload);
      })
    );

    const activeMembers = members.filter((m) => m.isActive);

    res.status(200).json({
      success: true,
      count: members.length,
      activeTeamCount: activeMembers.length,
      members,
      users: members,
      activeTeamMembers: activeMembers
    });
  } catch (error) {
    next(error);
  }
};

export const createDesignTeamMember = async (req, res, next) => {
  try {
    const {
      memberCode,
      fullName,
      designation,
      department = '',
      skillSpecialty = '',
      phone = '',
      email = '',
      isActive = true,
      notes = ''
    } = req.body;

    if (!String(fullName || '').trim() || !String(designation || '').trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please enter both Full Name and Designation for the Design Team member.'
      });
    }

    let finalCode = String(memberCode || '').trim().toUpperCase();
    if (finalCode) {
      const existingDup = await prisma.automationTeamMember.findUnique({
        where: { memberCode: finalCode }
      });
      if (existingDup) {
        return res.status(409).json({
          success: false,
          message: `Member code "${finalCode}" is already in use. Please choose a different code.`
        });
      }
    } else {
      finalCode = await generateUniqueSequenceCode({
        model: 'automationTeamMember',
        field: 'memberCode',
        prefix: 'DES-TM-',
        startSeq: 101,
        padLength: 3
      });
    }

    const actorName = getActorName(req.user);
    const created = await prisma.automationTeamMember.create({
      data: {
        memberCode: finalCode,
        fullName: String(fullName).trim(),
        designation: String(designation).trim(),
        department: String(department || '').trim(),
        skillSpecialty: String(skillSpecialty || '').trim(),
        phone: String(phone || '').trim(),
        email: String(email || '').trim(),
        isActive: isActive !== false,
        notes: String(notes || '').trim(),
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'DESIGN_TEAM_MEMBER_CREATED',
      module: 'automation-design',
      entityId: created.id,
      entityType: 'DesignTeamMember',
      afterData: { memberCode: created.memberCode, fullName: created.fullName }
    });

    res.status(201).json({
      success: true,
      message: `All set! ${created.fullName} (${created.memberCode}) added to the Design Team.`,
      member: formatDesignTeamMember(created)
    });
  } catch (error) {
    next(error);
  }
};

export const updateDesignTeamMember = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.automationTeamMember.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Design Team member not found.'
      });
    }

    const {
      memberCode,
      fullName,
      designation,
      department,
      skillSpecialty,
      phone,
      email,
      isActive,
      notes
    } = req.body;

    const cleanCode =
      memberCode !== undefined ? String(memberCode).trim().toUpperCase() : existing.memberCode;
    if (!cleanCode) {
      return res.status(400).json({
        success: false,
        message: 'Member code cannot be empty.'
      });
    }
    if (cleanCode !== existing.memberCode) {
      const dup = await prisma.automationTeamMember.findFirst({
        where: { memberCode: cleanCode, id: { not: id } }
      });
      if (dup) {
        return res.status(409).json({
          success: false,
          message: `Member code "${cleanCode}" is already used by another team member.`
        });
      }
    }

    const nextIsActive = isActive !== undefined ? Boolean(isActive) : existing.isActive;
    const workload = await getDesignMemberWorkload(existing.id, existing.fullName);

    // Block deactivation if member still has pending work
    if (existing.isActive && !nextIsActive && workload.pendingJobsCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Just a heads up: ${existing.fullName} still has ${workload.pendingJobsCount} pending design job(s). Complete or reassign pending work before deactivating.`
      });
    }

    const actorName = getActorName(req.user);
    const updated = await prisma.automationTeamMember.update({
      where: { id },
      data: {
        memberCode: cleanCode,
        fullName: fullName !== undefined ? String(fullName).trim() : existing.fullName,
        designation: designation !== undefined ? String(designation).trim() : existing.designation,
        department: department !== undefined ? String(department).trim() : existing.department,
        skillSpecialty: skillSpecialty !== undefined ? String(skillSpecialty).trim() : existing.skillSpecialty,
        phone: phone !== undefined ? String(phone).trim() : existing.phone,
        email: email !== undefined ? String(email).trim() : existing.email,
        isActive: nextIsActive,
        notes: notes !== undefined ? String(notes).trim() : existing.notes,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'DESIGN_TEAM_MEMBER_UPDATED',
      module: 'automation-design',
      entityId: updated.id,
      entityType: 'DesignTeamMember',
      beforeData: { isActive: existing.isActive, fullName: existing.fullName },
      afterData: { isActive: updated.isActive, fullName: updated.fullName }
    });

    res.status(200).json({
      success: true,
      message: `Great! ${updated.fullName} updated successfully.`,
      member: formatDesignTeamMember(updated, workload)
    });
  } catch (error) {
    next(error);
  }
};

export const deleteDesignTeamMember = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.automationTeamMember.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Design Team member not found.'
      });
    }

    const workload = await getDesignMemberWorkload(existing.id, existing.fullName);
    if (workload.totalAssignedJobs > 0) {
      return res.status(400).json({
        success: false,
        message: `Just a heads up: ${existing.fullName} has ${workload.totalAssignedJobs} assigned job(s) in work history and cannot be deleted. You can deactivate them once all pending work is completed.`
      });
    }

    await prisma.automationTeamMember.delete({ where: { id } });

    await logAuditEvent({
      req,
      action: 'DESIGN_TEAM_MEMBER_DELETED',
      module: 'automation-design',
      entityId: id,
      entityType: 'DesignTeamMember',
      beforeData: { memberCode: existing.memberCode, fullName: existing.fullName }
    });

    res.status(200).json({
      success: true,
      message: `Removed ${existing.fullName} (${existing.memberCode}) from the Design Team.`
    });
  } catch (error) {
    next(error);
  }
};

export const updateDesignTeamMembership = async (req, res, next) => {
  try {
    const { userId, isInTeam } = req.body;
    if (!userId) {
      return res.status(400).json({ success: false, message: 'Member ID is required.' });
    }
    req.params = { id: String(userId) };
    req.body = { isActive: Boolean(isInTeam) };
    return updateDesignTeamMember(req, res, next);
  } catch (error) {
    next(error);
  }
};

export const getDesignCategories = async (req, res, next) => {
  try {
    const { search, isActive, includeInactive } = req.query;

    const where = {};
    if (isActive !== undefined) {
      where.isActive = isActive === 'true' || isActive === true;
    } else if (includeInactive !== 'true') {
      where.isActive = true;
    }

    if (search) {
      const q = String(search).trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } }
      ];
    }

    const categories = await prisma.automationCategoryMaster.findMany({
      where,
      orderBy: { name: 'asc' }
    });

    res.status(200).json({
      success: true,
      count: categories.length,
      categories: categories.map((c) => ({ ...c, _id: c.id }))
    });
  } catch (error) {
    next(error);
  }
};

export const createDesignCategory = async (req, res, next) => {
  try {
    const { name, description } = req.body;
    const actorName = getActorName(req.user);

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Category Name is compulsory.'
      });
    }

    const cleanName = name.trim();

    // Check unique name (case-insensitive)
    const existing = await prisma.automationCategoryMaster.findFirst({
      where: {
        name: { equals: cleanName, mode: 'insensitive' }
      }
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: `A category with the name "${cleanName}" already exists. Name must be unique.`
      });
    }

    const created = await prisma.automationCategoryMaster.create({
      data: {
        name: cleanName,
        description: (description || '').trim(),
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
      entity: 'DesignCategoryMaster',
      entityId: created.id,
      details: { name: created.name }
    });

    res.status(201).json({
      success: true,
      message: `All set! Category "${created.name}" created successfully.`,
      category: { ...created, _id: created.id }
    });
  } catch (error) {
    next(error);
  }
};

export const updateDesignCategory = async (req, res, next) => {
  try {
    const id = req.params.id || req.body.id;
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Category ID is required for update.'
      });
    }

    const { name, description, isActive } = req.body;
    const actorName = getActorName(req.user);

    const existing = await prisma.automationCategoryMaster.findUnique({
      where: { id }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Category not found.'
      });
    }

    let cleanName = existing.name;
    if (name && name.trim()) {
      cleanName = name.trim();
      if (cleanName.toLowerCase() !== existing.name.toLowerCase()) {
        const duplicate = await prisma.automationCategoryMaster.findFirst({
          where: {
            name: { equals: cleanName, mode: 'insensitive' },
            id: { not: id }
          }
        });
        if (duplicate) {
          return res.status(400).json({
            success: false,
            message: `A category with the name "${cleanName}" already exists. Name must be unique.`
          });
        }
      }
    }

    const updated = await prisma.automationCategoryMaster.update({
      where: { id },
      data: {
        name: cleanName,
        description: description !== undefined ? description.trim() : existing.description,
        isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      userId: req.user?.id,
      userName: actorName,
      action: 'UPDATE',
      entity: 'DesignCategoryMaster',
      entityId: updated.id,
      details: { name: updated.name, changes: req.body }
    });

    res.status(200).json({
      success: true,
      message: `All set! Category "${updated.name}" updated successfully.`,
      category: { ...updated, _id: updated.id }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteDesignCategory = async (req, res, next) => {
  try {
    const id = req.params.id || req.body.id;
    const actorName = getActorName(req.user);

    const existing = await prisma.automationCategoryMaster.findUnique({
      where: { id }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Category not found.'
      });
    }

    const updated = await prisma.automationCategoryMaster.update({
      where: { id },
      data: {
        isActive: !existing.isActive,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    res.status(200).json({
      success: true,
      message: updated.isActive
        ? `Category "${updated.name}" activated.`
        : `Category "${updated.name}" deactivated.`,
      category: { ...updated, _id: updated.id }
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// DESIGN COMPONENT CATEGORIES (CUSTOM CATEGORY MASTER — ZERO HARDCODING)
// =========================================================================
export const getDesignComponentCategories = async (req, res, next) => {
  try {
    const { search, includeInactive } = req.query;
    const where = {};

    const discipline = resolveRequestDiscipline(req);

    if (includeInactive !== 'true' && includeInactive !== true) {
      where.isActive = true;
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } }
      ];
    }

    const categories = await prisma.automationComponentCategory.findMany({
      where,
      orderBy: [{ name: 'asc' }]
    });

    res.status(200).json({
      success: true,
      count: categories.length,
      categories: categories.map((c) => ({ ...c, _id: c.id }))
    });
  } catch (error) {
    next(error);
  }
};

export const createDesignComponentCategory = async (req, res, next) => {
  try {
    const { name, description, isActive } = req.body;
    const actorName = getActorName(req.user);

    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return res.status(400).json({
        success: false,
        message: 'Category Name is compulsory.'
      });
    }

    const discipline = resolveRequestDiscipline(req);
    const existing = await prisma.automationComponentCategory.findFirst({
      where: { name: { equals: cleanName, mode: 'insensitive' } }
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: `Category "${existing.name}" already exists. Please enter a unique name.`
      });
    }

    const created = await prisma.automationComponentCategory.create({
      data: {
        name: cleanName,
        description: String(description || '').trim(),
        isActive: isActive !== undefined ? Boolean(isActive) : true,
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'CREATE_DESIGN_COMPONENT_CATEGORY',
      module: 'automation-design',
      entity: 'DesignComponentCategory',
      entityId: created.id,
      notes: `Created Design Category "${created.name}"`
    });

    res.status(201).json({
      success: true,
      message: `All set! Category "${created.name}" created.`,
      category: { ...created, _id: created.id }
    });
  } catch (error) {
    next(error);
  }
};

export const updateDesignComponentCategory = async (req, res, next) => {
  try {
    const id = req.params.id || req.body.id;
    const { name, description, isActive } = req.body;
    const actorName = getActorName(req.user);

    const existing = await prisma.automationComponentCategory.findUnique({
      where: { id }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Category not found.'
      });
    }

    const cleanName = name !== undefined ? String(name).trim() : existing.name;
    if (!cleanName) {
      return res.status(400).json({
        success: false,
        message: 'Category Name cannot be empty.'
      });
    }

    if (cleanName.toLowerCase() !== existing.name.toLowerCase()) {
      const duplicate = await prisma.automationComponentCategory.findFirst({
        where: {
          name: { equals: cleanName, mode: 'insensitive' },
          id: { not: id }
        }
      });
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `Category "${duplicate.name}" already exists. Please choose a different name.`
        });
      }
    }

    const updated = await prisma.automationComponentCategory.update({
      where: { id },
      data: {
        name: cleanName,
        description: description !== undefined ? String(description).trim() : existing.description,
        isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'UPDATE_DESIGN_COMPONENT_CATEGORY',
      module: 'automation-design',
      entity: 'DesignComponentCategory',
      entityId: updated.id,
      notes: `Updated Design Category "${updated.name}"`
    });

    res.status(200).json({
      success: true,
      message: `Great! Category "${updated.name}" updated.`,
      category: { ...updated, _id: updated.id }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteDesignComponentCategory = async (req, res, next) => {
  try {
    const id = req.params.id || req.body.id;
    const actorName = getActorName(req.user);

    const existing = await prisma.automationComponentCategory.findUnique({
      where: { id }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Category not found.'
      });
    }

    await prisma.automationComponentCategory.delete({
      where: { id }
    });

    await logAuditEvent({
      req,
      action: 'DELETE_DESIGN_COMPONENT_CATEGORY',
      module: 'automation-design',
      entity: 'DesignComponentCategory',
      entityId: id,
      notes: `Deleted Design Category "${existing.name}" by ${actorName}`
    });

    res.status(200).json({
      success: true,
      message: `Category "${existing.name}" deleted.`
    });
  } catch (error) {
    next(error);
  }
};

export const createOrUpdateDesignItem = async (req, res, next) => {
  try {
    const body = req.body;
    const actorName = getActorName(req.user);

    if (!body.itemCode || !body.itemName) {
      return res.status(400).json({
        success: false,
        message: 'Item Code and Item Name are required.'
      });
    }

    const code = String(body.itemCode).toUpperCase().trim();
    const itemType = String(body.itemType || 'COMPONENT').toUpperCase();

    const saved = await prisma.automationItemMaster.upsert({
      where: { itemCode: code },
      update: {
        itemName: body.itemName.trim(),
        itemType,
        category: body.category || 'Mechanical',
        subAssemblyGroup: body.subAssemblyGroup || '',
        makeOrBuy: body.makeOrBuy || (['RM', 'BO'].includes(itemType) ? 'BUY' : 'MAKE'),
        baseUom: body.baseUom || 'Nos',
        altUom: body.altUom || body.baseUom || 'Nos',
        conversionRatio: Number(body.conversionRatio) || 1,
        hsnCode: body.hsnCode || '8479',
        standardRateINR: Number(body.standardRateINR) || 0,
        drawingNumber: body.drawingNumber || '',
        specifications: body.specifications || '',
        primaryPhotoUrl: body.primaryPhotoUrl || '/branding/mh_icon.png',
        primaryPdfUrl: body.primaryPdfUrl || '',
        primaryCadUrl: body.primaryCadUrl || '',
        childItems: Array.isArray(body.childItems) ? body.childItems : undefined,
        isActive: true,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      },
      create: {
        itemCode: code,
        itemName: body.itemName.trim(),
        itemType,
        category: body.category || 'Mechanical',
        subAssemblyGroup: body.subAssemblyGroup || '',
        makeOrBuy: body.makeOrBuy || (['RM', 'BO'].includes(itemType) ? 'BUY' : 'MAKE'),
        baseUom: body.baseUom || 'Nos',
        altUom: body.altUom || body.baseUom || 'Nos',
        conversionRatio: Number(body.conversionRatio) || 1,
        hsnCode: body.hsnCode || '8479',
        standardRateINR: Number(body.standardRateINR) || 0,
        drawingNumber: body.drawingNumber || '',
        currentVersion: 'v1',
        specifications: body.specifications || '',
        primaryPhotoUrl: body.primaryPhotoUrl || '/branding/mh_icon.png',
        primaryPdfUrl: body.primaryPdfUrl || '',
        primaryCadUrl: body.primaryCadUrl || '',
        childItems: Array.isArray(body.childItems) ? body.childItems : [],
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      },
      include: {
        fileVersions: { orderBy: { versionNumber: 'desc' } }
      }
    });

    res.status(200).json({
      success: true,
      message: `All set! ${saved.itemType} Master '${saved.itemCode}' saved.`,
      item: formatDesignItem(saved)
    });
  } catch (error) {
    next(error);
  }
};

export const addDesignItemFileVersion = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      fileCategory = 'PDF_2D', // PHOTO, PDF_2D, CAD_3D, SPEC_SHEET
      fileName,
      fileUrl = '',
      s3Key = '',
      mimeType = 'application/pdf',
      changeNotes = ''
    } = req.body;

    const item = await prisma.automationItemMaster.findUnique({
      where: { id },
      include: { fileVersions: { orderBy: { versionNumber: 'desc' } } }
    });

    if (!item) {
      return res.status(404).json({ success: false, message: 'Design item master not found.' });
    }

    const actorName = getActorName(req.user);
    const highestVer = item.fileVersions?.[0]?.versionNumber || 0;
    const nextVerNum = highestVer + 1;
    const nextVerCode = `v${nextVerNum}`;

    await prisma.automationItemFileVersion.updateMany({
      where: { designItemId: item.id, fileCategory },
      data: { isLatestVersion: false }
    });

    const newVer = await prisma.automationItemFileVersion.create({
      data: {
        designItemId: item.id,
        itemCode: item.itemCode,
        versionNumber: nextVerNum,
        versionCode: nextVerCode,
        fileCategory,
        fileName: fileName || `${item.itemCode}_${nextVerCode}.pdf`,
        fileUrl,
        s3Key,
        mimeType,
        changeNotes: changeNotes || `Uploaded ${nextVerCode} (${fileCategory})`,
        isLatestVersion: true,
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    const updatedItem = await prisma.automationItemMaster.update({
      where: { id: item.id },
      data: {
        currentVersion: nextVerCode,
        ...(fileCategory === 'PHOTO' && fileUrl ? { primaryPhotoUrl: fileUrl } : {}),
        ...(fileCategory === 'PDF_2D' && fileUrl ? { primaryPdfUrl: fileUrl } : {}),
        ...(fileCategory === 'CAD_3D' && fileUrl ? { primaryCadUrl: fileUrl } : {}),
        updatedById: req.user?.id || null,
        updatedByName: actorName
      },
      include: { fileVersions: { orderBy: { versionNumber: 'desc' } } }
    });

    await logAuditEvent({
      req,
      action: 'DESIGN_FILE_VERSION_RELEASED',
      module: 'automation-design',
      entityId: item.id,
      entityType: 'DesignItemMaster',
      notes: `New ${fileCategory} version ${nextVerCode} released for ${item.itemCode}`
    });

    res.status(201).json({
      success: true,
      message: `All set! Version ${nextVerCode} saved for ${item.itemCode}.`,
      version: { ...newVer, _id: newVer.id },
      item: formatDesignItem(updatedItem)
    });
  } catch (error) {
    next(error);
  }
};

export const deleteDesignItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    await prisma.automationItemMaster.delete({ where: { id } });
    res.status(200).json({ success: true, message: 'Design item master removed.' });
  } catch (error) {
    next(error);
  }
};

export const updateDesignMasterConfig = async (req, res, next) => {
  try {
    const config = await ensureDefaultDesignMasters(req.user, resolveRequestDiscipline(req));
    const actorName = getActorName(req.user);
    const nextPolicy = {
      ...DEFAULT_DESIGN_PREFIX_POLICY,
      ...(typeof config.prefixLockPolicy === 'object' ? config.prefixLockPolicy : {}),
      ...(req.body.prefixLockPolicy || req.body || {})
    };

    const updated = await prisma.automationMasterConfig.update({
      where: { id: config.id },
      data: {
        prefixLockPolicy: nextPolicy,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    res.status(200).json({
      success: true,
      message: 'All set! Design prefixes and lock policy saved.',
      prefixLockPolicy: updated.prefixLockPolicy
    });
  } catch (error) {
    next(error);
  }
};

