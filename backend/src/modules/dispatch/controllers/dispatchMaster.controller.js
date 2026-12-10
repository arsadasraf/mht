import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';
import { generateUniqueSequenceCode } from '../../../utils/sequenceGenerator.js';
import {
  generateInspectionReportWorkbook,
  generatePackingListWorkbook
} from '../utils/dispatchExcel.service.js';

const getActorName = (user) => {
  if (!user) return 'System';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'System';
};

// ----------------------------------------------------
// DISPATCH TEAM MEMBERS
// ----------------------------------------------------

export const getDispatchTeam = async (req, res, next) => {
  try {
    const { search, designation, department, includeInactive } = req.query;
    const where = {};

    if (includeInactive !== 'true') {
      where.isActive = true;
    }
    if (designation) {
      where.designation = String(designation);
    }
    if (department) {
      where.department = String(department);
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { memberCode: { contains: q, mode: 'insensitive' } },
        { fullName: { contains: q, mode: 'insensitive' } },
        { designation: { contains: q, mode: 'insensitive' } },
        { skillSpecialty: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } }
      ];
    }

    const members = await prisma.dispatchTeamMember.findMany({
      where,
      orderBy: [{ memberCode: 'asc' }, { fullName: 'asc' }]
    });

    res.status(200).json({
      success: true,
      count: members.length,
      members: members.map((m) => ({ ...m, _id: m.id }))
    });
  } catch (error) {
    next(error);
  }
};

export const createDispatchTeamMember = async (req, res, next) => {
  try {
    const actorName = getActorName(req.user);
    const {
      fullName,
      designation,
      email = '',
      phone = '',
      department = 'TRIAL_AND_DISPATCH',
      skillSpecialty = 'Trial & Final QC Inspection',
      notes = ''
    } = req.body;

    if (!fullName || !fullName.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Team member full name is required.'
      });
    }
    if (!designation || !designation.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Designation is required.'
      });
    }

    // Auto-generate collision-free member code DSP-TM-101
    let memberCode = req.body.memberCode ? String(req.body.memberCode).trim().toUpperCase() : '';
    if (!memberCode) {
      memberCode = await generateUniqueSequenceCode({
        model: 'dispatchTeamMember',
        field: 'memberCode',
        prefix: 'DSP-TM-',
        startSeq: 101,
        padLength: 3
      });
    } else {
      // Check pre-save duplicate
      const existing = await prisma.dispatchTeamMember.findUnique({ where: { memberCode } });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `Team Member Code "${memberCode}" is already in use.`
        });
      }
    }

    const member = await prisma.dispatchTeamMember.create({
      data: {
        memberCode,
        fullName: fullName.trim(),
        designation: designation.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        department: String(department).trim(),
        skillSpecialty: String(skillSpecialty).trim(),
        notes: notes.trim(),
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      userId: req.user?.id,
      userName: actorName,
      userRole: req.user?.role?.name || 'User',
      action: 'CREATE_DISPATCH_TEAM_MEMBER',
      module: 'dispatch',
      targetId: member.id,
      details: { memberCode, fullName: member.fullName, designation: member.designation }
    });

    res.status(201).json({
      success: true,
      message: `All set! ${member.fullName} (${memberCode}) added to Trial & Dispatch Team.`,
      member: { ...member, _id: member.id }
    });
  } catch (error) {
    next(error);
  }
};

export const updateDispatchTeamMember = async (req, res, next) => {
  try {
    const { id } = req.params;
    const actorName = getActorName(req.user);

    const existing = await prisma.dispatchTeamMember.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Dispatch team member not found.' });
    }

    const {
      fullName,
      designation,
      email,
      phone,
      department,
      skillSpecialty,
      isActive,
      notes
    } = req.body;

    const data = {
      ...(fullName !== undefined ? { fullName: fullName.trim() } : {}),
      ...(designation !== undefined ? { designation: designation.trim() } : {}),
      ...(email !== undefined ? { email: email.trim().toLowerCase() } : {}),
      ...(phone !== undefined ? { phone: phone.trim() } : {}),
      ...(department !== undefined ? { department: String(department).trim() } : {}),
      ...(skillSpecialty !== undefined ? { skillSpecialty: String(skillSpecialty).trim() } : {}),
      ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
      ...(notes !== undefined ? { notes: notes.trim() } : {}),
      updatedById: req.user?.id || null,
      updatedByName: actorName
    };

    const updated = await prisma.dispatchTeamMember.update({
      where: { id },
      data
    });

    res.status(200).json({
      success: true,
      message: `All set! Details updated for ${updated.fullName}.`,
      member: { ...updated, _id: updated.id }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteDispatchTeamMember = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.dispatchTeamMember.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Dispatch team member not found.' });
    }

    await prisma.dispatchTeamMember.delete({ where: { id } });

    res.status(200).json({
      success: true,
      message: `All set! ${existing.fullName} (${existing.memberCode}) removed from Trial & Dispatch Team.`
    });
  } catch (error) {
    next(error);
  }
};

// ----------------------------------------------------
// DISPATCH SUB-STAGES (DepartmentSubStageMaster)
// ----------------------------------------------------

export const getDispatchSubStages = async (req, res, next) => {
  try {
    const { includeInactive } = req.query;
    const where = { departmentModule: 'dispatch' };
    if (includeInactive !== 'true') {
      where.isActive = true;
    }

    const list = await prisma.departmentSubStageMaster.findMany({
      where,
      orderBy: [{ defaultOrder: 'asc' }, { subStageCode: 'asc' }]
    });

    res.status(200).json({
      success: true,
      count: list.length,
      subStages: list.map((s) => ({ ...s, _id: s.id, name: s.subStageName }))
    });
  } catch (error) {
    next(error);
  }
};

export const createDispatchSubStage = async (req, res, next) => {
  try {
    const actorName = getActorName(req.user);
    const {
      name,
      subStageName,
      parentStageCode = 'TRIAL_DISPATCH',
      defaultOrder = 1,
      standardDays = 3,
      weightPercent = 10,
      description = ''
    } = req.body;

    const finalName = String(subStageName || name || '').trim();
    if (!finalName) {
      return res.status(400).json({
        success: false,
        message: 'Sub-stage name is required.'
      });
    }

    // Auto-generate collision-free sub-stage code DSP-SS-101
    let subStageCode = req.body.subStageCode ? String(req.body.subStageCode).trim().toUpperCase() : '';
    if (!subStageCode) {
      subStageCode = await generateUniqueSequenceCode({
        model: 'departmentSubStageMaster',
        field: 'subStageCode',
        prefix: 'DSP-SS-',
        startSeq: 101,
        padLength: 3
      });
    } else {
      // Check pre-save duplicate
      const existing = await prisma.departmentSubStageMaster.findUnique({ where: { subStageCode } });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `Sub-stage code "${subStageCode}" is already in use.`
        });
      }
    }

    const stage = await prisma.departmentSubStageMaster.create({
      data: {
        departmentModule: 'dispatch',
        parentStageCode: String(parentStageCode).trim().toUpperCase(),
        subStageCode,
        subStageName: finalName,
        defaultOrder: Number(defaultOrder) || 1,
        standardDays: Number(standardDays) || 3,
        weightPercent: Number(weightPercent) || 10,
        description: String(description || '').trim(),
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      userId: req.user?.id,
      userName: actorName,
      userRole: req.user?.role?.name || 'User',
      action: 'CREATE_DISPATCH_SUB_STAGE',
      module: 'dispatch',
      targetId: stage.id,
      details: { subStageCode, subStageName: stage.subStageName }
    });

    res.status(201).json({
      success: true,
      message: `All set! Inspection Sub-stage "${stage.subStageName}" (${subStageCode}) created.`,
      subStage: { ...stage, _id: stage.id, name: stage.subStageName }
    });
  } catch (error) {
    next(error);
  }
};

export const updateDispatchSubStage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const actorName = getActorName(req.user);

    const existing = await prisma.departmentSubStageMaster.findUnique({ where: { id } });
    if (!existing || existing.departmentModule !== 'dispatch') {
      return res.status(404).json({ success: false, message: 'Inspection sub-stage not found.' });
    }

    const {
      name,
      subStageName,
      parentStageCode,
      defaultOrder,
      standardDays,
      weightPercent,
      description,
      isActive
    } = req.body;

    const data = {
      ...(subStageName !== undefined || name !== undefined
        ? { subStageName: String(subStageName || name).trim() }
        : {}),
      ...(parentStageCode !== undefined ? { parentStageCode: String(parentStageCode).trim().toUpperCase() } : {}),
      ...(defaultOrder !== undefined ? { defaultOrder: Number(defaultOrder) } : {}),
      ...(standardDays !== undefined ? { standardDays: Number(standardDays) } : {}),
      ...(weightPercent !== undefined ? { weightPercent: Number(weightPercent) } : {}),
      ...(description !== undefined ? { description: String(description).trim() } : {}),
      ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
      updatedById: req.user?.id || null,
      updatedByName: actorName
    };

    const updated = await prisma.departmentSubStageMaster.update({
      where: { id },
      data
    });

    res.status(200).json({
      success: true,
      message: `All set! Inspection Sub-stage "${updated.subStageName}" updated.`,
      subStage: { ...updated, _id: updated.id, name: updated.subStageName }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteDispatchSubStage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.departmentSubStageMaster.findUnique({ where: { id } });
    if (!existing || existing.departmentModule !== 'dispatch') {
      return res.status(404).json({ success: false, message: 'Inspection sub-stage not found.' });
    }

    await prisma.departmentSubStageMaster.delete({ where: { id } });

    res.status(200).json({
      success: true,
      message: `All set! Inspection Sub-stage "${existing.subStageName}" (${existing.subStageCode}) deleted.`
    });
  } catch (error) {
    next(error);
  }
};

// ----------------------------------------------------
// DISPATCH PACKING LISTS (DispatchPackingList)
// ----------------------------------------------------

export const getPackingLists = async (req, res, next) => {
  try {
    const { projectId } = req.query;
    const where = {};
    if (projectId) where.projectId = String(projectId).trim().toUpperCase();

    const list = await prisma.dispatchPackingList.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });

    res.status(200).json({
      success: true,
      count: list.length,
      packingLists: list.map((p) => ({ ...p, _id: p.id }))
    });
  } catch (error) {
    next(error);
  }
};

export const savePackingList = async (req, res, next) => {
  try {
    const actorName = getActorName(req.user);
    const {
      id,
      projectId,
      customerCode = '',
      customerName = '',
      machineModel = '',
      dispatchDate = new Date().toISOString().split('T')[0],
      vehicleNumber = '',
      transporterName = '',
      items = [],
      notes = ''
    } = req.body;

    const cleanProjectId = String(projectId || '').trim().toUpperCase();
    if (!cleanProjectId) {
      return res.status(400).json({
        success: false,
        message: 'Work Order reference is required to generate a Packing List.'
      });
    }

    const cleanItems = Array.isArray(items)
      ? items.map((it, idx) => ({
          boxNo: String(it?.boxNo || `BOX-${idx + 1}`).trim(),
          description: String(it?.description || '').trim(),
          partSerialNo: String(it?.partSerialNo || '').trim(),
          qty: Math.max(1, Number(it?.qty) || 1),
          uom: String(it?.uom || 'Nos').trim(),
          netWeightKg: Math.max(0, Number(it?.netWeightKg) || 0),
          grossWeightKg: Math.max(0, Number(it?.grossWeightKg) || 0),
          dimensions: String(it?.dimensions || '').trim(),
          remarks: String(it?.remarks || '').trim()
        }))
      : [];

    const totalPackages = Math.max(1, new Set(cleanItems.map((i) => i.boxNo).filter(Boolean)).size || cleanItems.length || 1);
    const totalNetWeightKg = Math.round(cleanItems.reduce((s, i) => s + i.netWeightKg, 0) * 100) / 100;
    const totalGrossWeightKg = Math.round(cleanItems.reduce((s, i) => s + i.grossWeightKg, 0) * 100) / 100;

    let saved;
    if (id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id))) {
      saved = await prisma.dispatchPackingList.update({
        where: { id: String(id) },
        data: {
          customerCode: String(customerCode).trim().toUpperCase(),
          customerName: String(customerName).trim(),
          machineModel: String(machineModel).trim(),
          dispatchDate: String(dispatchDate).trim(),
          vehicleNumber: String(vehicleNumber).trim().toUpperCase(),
          transporterName: String(transporterName).trim(),
          totalPackages,
          totalNetWeightKg,
          totalGrossWeightKg,
          items: cleanItems,
          notes: String(notes || '').trim(),
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
    } else {
      const packingListNumber = await generateUniqueSequenceCode({
        model: 'dispatchPackingList',
        field: 'packingListNumber',
        prefix: `PL-${new Date().getFullYear()}-`,
        startSeq: 1,
        padLength: 4
      });

      saved = await prisma.dispatchPackingList.create({
        data: {
          packingListNumber,
          projectId: cleanProjectId,
          customerCode: String(customerCode).trim().toUpperCase(),
          customerName: String(customerName).trim(),
          machineModel: String(machineModel).trim(),
          dispatchDate: String(dispatchDate).trim(),
          vehicleNumber: String(vehicleNumber).trim().toUpperCase(),
          transporterName: String(transporterName).trim(),
          totalPackages,
          totalNetWeightKg,
          totalGrossWeightKg,
          items: cleanItems,
          notes: String(notes || '').trim(),
          createdById: req.user?.id || null,
          createdByName: actorName,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
    }

    res.status(id ? 200 : 201).json({
      success: true,
      message: `All set! Packing List ${saved.packingListNumber} saved for ${cleanProjectId}.`,
      packingList: { ...saved, _id: saved.id }
    });
  } catch (error) {
    next(error);
  }
};

// ----------------------------------------------------
// DISPATCH COMPANY INFO MASTER (Zero Auto-Seeding)
// ----------------------------------------------------

const DISPATCH_COMPANY_CONFIG_KEY = 'DISPATCH_COMPANY_INFO';

const normalizeCompanyInfo = (raw = {}) => ({
  companyName: raw.companyName || raw.legalEntityName || '',
  tagline: raw.tagline || '',
  logoPlateUrl: raw.logoPlateUrl || raw.logoUrl || '/branding/mh_logo_plate.png',
  logoIconUrl: raw.logoIconUrl || raw.iconUrl || '/branding/mh_icon.png',
  worksAddress: raw.worksAddress || raw.registeredOffice || '',
  phone: raw.phone || '',
  email: raw.email || raw.billingEmail || '',
  website: raw.website || '',
  gstin: raw.gstin || '',
  pan: raw.pan || '',
  cin: raw.cin || '',
  bankName: raw.bankName || '',
  bankBranch: raw.bankBranch || '',
  accountNumber: raw.accountNumber || '',
  ifscCode: raw.ifscCode || '',
  swiftCode: raw.swiftCode || '',
  authorizedSignatory: raw.authorizedSignatory || '',
  signatoryDesignation: raw.signatoryDesignation || '',
  signatoryPhone: raw.signatoryPhone || '',
  dispatchTerms: Array.isArray(raw.dispatchTerms)
    ? raw.dispatchTerms
    : typeof raw.dispatchTerms === 'string' && raw.dispatchTerms.trim()
    ? raw.dispatchTerms.split('\n').map((s) => s.trim()).filter(Boolean)
    : []
});

/**
 * Resolves Company Info read-only:
 * 1) Dispatch Master Config (if explicitly saved by user)
 * 2) CRM Master Config (read-only fallback)
 * 3) Store Config (read-only fallback)
 * Strictly never auto-inserts or seeds any database record.
 */
export const resolveDispatchCompanyInfo = async () => {
  const dispatchCfg = await prisma.dispatchConfig.findUnique({
    where: { configKey: DISPATCH_COMPANY_CONFIG_KEY }
  });
  if (dispatchCfg && dispatchCfg.companyInfo && typeof dispatchCfg.companyInfo === 'object') {
    const info = normalizeCompanyInfo(dispatchCfg.companyInfo);
    if (info.companyName || info.worksAddress || info.gstin || info.logoPlateUrl) {
      return {
        companyInfo: info,
        source: 'dispatch',
        updatedAt: dispatchCfg.updatedAt,
        updatedByName: dispatchCfg.updatedByName || ''
      };
    }
  }

  // Read-only fallback from CRM Master Config
  try {
    const crmCfg = await prisma.crmMasterConfig.findFirst({ orderBy: { updatedAt: 'desc' } });
    if (crmCfg && crmCfg.companyBillingInfo && typeof crmCfg.companyBillingInfo === 'object') {
      return {
        companyInfo: normalizeCompanyInfo(crmCfg.companyBillingInfo),
        source: 'crm',
        updatedAt: crmCfg.updatedAt,
        updatedByName: crmCfg.updatedByName || ''
      };
    }
  } catch {
    // Ignore if CRM config model is unavailable
  }

  // Read-only fallback from Store Config
  try {
    const storeCfg = await prisma.storeConfig.findUnique({ where: { configKey: 'GLOBAL_STORE_CONFIG' } });
    if (storeCfg && storeCfg.companyProfile && typeof storeCfg.companyProfile === 'object') {
      return {
        companyInfo: normalizeCompanyInfo(storeCfg.companyProfile),
        source: 'store',
        updatedAt: storeCfg.updatedAt,
        updatedByName: storeCfg.updatedByName || ''
      };
    }
  } catch {
    // Ignore if Store config model is unavailable
  }

  return {
    companyInfo: normalizeCompanyInfo({}),
    source: 'empty',
    updatedAt: null,
    updatedByName: ''
  };
};

export const getDispatchCompanyInfo = async (req, res, next) => {
  try {
    const resolved = await resolveDispatchCompanyInfo();
    res.status(200).json({
      success: true,
      ...resolved
    });
  } catch (error) {
    next(error);
  }
};

export const updateDispatchCompanyInfo = async (req, res, next) => {
  try {
    const actorName = getActorName(req.user);
    const incoming = req.body.companyInfo || req.body || {};
    const companyInfo = normalizeCompanyInfo(incoming);

    const existing = await prisma.dispatchConfig.findUnique({
      where: { configKey: DISPATCH_COMPANY_CONFIG_KEY }
    });

    const saved = existing
      ? await prisma.dispatchConfig.update({
          where: { configKey: DISPATCH_COMPANY_CONFIG_KEY },
          data: {
            companyInfo,
            updatedById: req.user?.id || null,
            updatedByName: actorName
          }
        })
      : await prisma.dispatchConfig.create({
          data: {
            configKey: DISPATCH_COMPANY_CONFIG_KEY,
            companyInfo,
            createdById: req.user?.id || null,
            createdByName: actorName,
            updatedById: req.user?.id || null,
            updatedByName: actorName
          }
        });

    await logAuditEvent({
      userId: req.user?.id,
      action: 'UPDATE_DISPATCH_COMPANY_INFO',
      entity: 'DispatchConfig',
      entityId: saved.id,
      details: { companyName: companyInfo.companyName }
    });

    res.status(200).json({
      success: true,
      message: 'All set! Dispatch Company Info saved successfully.',
      companyInfo,
      source: 'dispatch',
      updatedAt: saved.updatedAt,
      updatedByName: saved.updatedByName
    });
  } catch (error) {
    next(error);
  }
};

// ----------------------------------------------------
// BRANDED EXCELJS DOWNLOADS (INSPECTION & PACKING LIST)
// ----------------------------------------------------

export const downloadInspectionReportExcel = async (req, res, next) => {
  try {
    const rawId = String(req.params.projectId || '').trim();
    if (!rawId) {
      return res.status(400).json({ success: false, message: 'Work Order or Project ID is required.' });
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId);
    const project = await prisma.project.findFirst({
      where: isUuid
        ? { id: rawId }
        : {
            OR: [{ projectId: rawId }, { workOrderNumber: rawId }]
          },
      include: {
        milestones: {
          include: {
            subStages: {
              orderBy: [{ order: 'asc' }, { createdAt: 'asc' }]
            }
          },
          orderBy: { order: 'asc' }
        }
      }
    });

    if (!project) {
      return res.status(404).json({ success: false, message: 'We could not find that Work Order.' });
    }

    // Resolve customerCode from Customer Master if available
    let customerCode = '';
    if (project.customerName) {
      const cust = await prisma.customer.findFirst({
        where: { companyName: { equals: project.customerName, mode: 'insensitive' } },
        select: { customerCode: true }
      });
      customerCode = cust?.customerCode || '';
    }

    const milestones = project.milestones || [];
    const dispatchMilestone =
      milestones.find(
        (m) =>
          m.departmentModule?.toLowerCase() === 'dispatch' ||
          m.stage?.toLowerCase().includes('dispatch') ||
          m.stage?.toLowerCase().includes('trial') ||
          m.title?.toLowerCase().includes('dispatch')
      ) || milestones[0];

    const subStages = dispatchMilestone?.subStages || [];
    const { companyInfo } = await resolveDispatchCompanyInfo();

    const buffer = await generateInspectionReportWorkbook({
      project: {
        ...project,
        projectCode: project.projectId,
        customerCode
      },
      subStages,
      companyInfo
    });

    const safeWo = String(project.workOrderNumber || project.projectId || 'WO').replace(/[^A-Za-z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="MH_Inspection_Report_${safeWo}.xlsx"`);
    return res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
};

export const downloadPackingListExcel = async (req, res, next) => {
  try {
    const rawId = String(req.params.id || '').trim();
    if (!rawId) {
      return res.status(400).json({ success: false, message: 'Packing List ID is required.' });
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId);
    const packingList = await prisma.dispatchPackingList.findFirst({
      where: isUuid
        ? { id: rawId }
        : {
            OR: [{ packingListNumber: rawId }, { projectId: rawId }]
          },
      orderBy: { createdAt: 'desc' }
    });

    if (!packingList) {
      return res.status(404).json({ success: false, message: 'We could not find that Packing List.' });
    }

    const { companyInfo } = await resolveDispatchCompanyInfo();
    const buffer = await generatePackingListWorkbook({ packingList, companyInfo });

    const safeWo = String(packingList.projectId || 'WO').replace(/[^A-Za-z0-9_-]/g, '_');
    const safePl = String(packingList.packingListNumber || 'PL').replace(/[^A-Za-z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="MH_Packing_List_${safeWo}_${safePl}.xlsx"`);
    return res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
};

