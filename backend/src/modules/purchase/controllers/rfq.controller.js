import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';
import { ensureDefaultVendorsAndPrices, DEFAULT_PURCHASE_PREFIX_POLICY } from './vendor.controller.js';
import { generateUniqueSequenceCode } from '../../../utils/sequenceGenerator.js';

const getActorName = (user) => {
  if (!user) return 'System';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'System';
};

const DEFAULT_RFQ_TIME_POLICY = {
  editHours: 12,
  deleteHours: 6,
  label: 'RFQ & Quotation',
  category: 'Procurement Inquiries'
};

const getRfqTimePolicy = async () => {
  try {
    const gov = await prisma.moduleGovernanceConfig.findUnique({
      where: { moduleKey: 'purchase' }
    });
    const policy = gov?.timePolicy && typeof gov.timePolicy === 'object' ? gov.timePolicy.rfqQuote : null;
    if (policy && typeof policy === 'object') {
      return {
        ...DEFAULT_RFQ_TIME_POLICY,
        ...policy,
        editHours: Number(policy.editHours ?? DEFAULT_RFQ_TIME_POLICY.editHours),
        deleteHours: Number(policy.deleteHours ?? DEFAULT_RFQ_TIME_POLICY.deleteHours)
      };
    }
  } catch {
    // fallback to default policy if table is empty/unavailable
  }
  return DEFAULT_RFQ_TIME_POLICY;
};

const sanitizeRfqItems = (items) =>
  Array.isArray(items)
    ? items.map((item) => {
        if (!item || typeof item !== 'object') return item;
        const {
          unitPrice,
          rate,
          price,
          targetRate,
          extendedCost,
          estimatedCost,
          estAmount,
          totalCost,
          amount,
          ...cleanItem
        } = item;
        return cleanItem;
      })
    : [];

export const getRfqs = async (req, res, next) => {
  try {
    const { projectId } = req.query;
    const where = {};
    if (projectId) where.projectId = String(projectId).toUpperCase();

    const [list, timePolicy] = await Promise.all([
      prisma.outwardRfq.findMany({
        where,
        orderBy: { createdAt: 'desc' }
      }),
      getRfqTimePolicy()
    ]);

    res.status(200).json({
      success: true,
      count: list.length,
      timePolicy,
      rfqs: list.map((r) => ({ ...r, _id: r.id }))
    });
  } catch (error) {
    next(error);
  }
};

export const createRfq = async (req, res, next) => {
  try {
    const config = await ensureDefaultVendorsAndPrices(req.user);
    const policy = {
      ...DEFAULT_PURCHASE_PREFIX_POLICY,
      ...(typeof config.prefixLockPolicy === 'object' ? config.prefixLockPolicy : {})
    };
    const rfqNumber = await generateUniqueSequenceCode({
      model: 'outwardRfq',
      field: 'rfqNumber',
      prefix: `${policy.rfqPrefix || 'RFQ'}-${new Date().getFullYear()}-`,
      startSeq: 1,
      padLength: 4
    });
    const actorName = getActorName(req.user);

    const { title, projectId, submissionDeadline, items = [], vendors = [], notes = '' } = req.body;

    // RFQs are strictly price-blind quote requests — strip any accidental price/rate/cost fields
    const sanitizedItems = sanitizeRfqItems(items);
    const sanitizedVendors = Array.isArray(vendors) ? vendors : [];

    const newRfq = await prisma.outwardRfq.create({
      data: {
        rfqNumber,
        projectId: projectId ? String(projectId).toUpperCase().trim() : '',
        title: title || 'Component Sourcing RFQ',
        vendorCount: sanitizedVendors.length > 0 ? sanitizedVendors.length : 1,
        itemCount: sanitizedItems.length > 0 ? sanitizedItems.length : 1,
        submissionDeadline: submissionDeadline || '',
        status: 'SENT',
        items: sanitizedItems,
        vendors: sanitizedVendors,
        notes,
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'OUTWARD_RFQ_CREATED',
      module: 'purchase',
      entityId: newRfq.id,
      entityType: 'OutwardRfq',
      notes: `Outward RFQ ${newRfq.rfqNumber} dispatched to vendors`
    });

    res.status(201).json({
      success: true,
      message: 'All set! Outward RFQ created and sent to vendors.',
      rfq: { ...newRfq, _id: newRfq.id }
    });
  } catch (error) {
    next(error);
  }
};

export const updateRfq = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.outwardRfq.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'We could not find this Outward RFQ record.'
      });
    }

    // Strict Purchase Master Time Policy enforcement (zero role bypass)
    const timePolicy = await getRfqTimePolicy();
    const editHours = Number(timePolicy.editHours);
    const elapsedMs = Date.now() - new Date(existing.createdAt).getTime();

    if (editHours === 0) {
      return res.status(403).json({
        success: false,
        message:
          'Editing Outward RFQs is locked by the Purchase Master Time Policy. Update the policy in Purchase → Masters → Settings & Governance to allow edits.'
      });
    }
    if (editHours > 0 && elapsedMs > editHours * 3600000) {
      return res.status(403).json({
        success: false,
        message: `This RFQ can no longer be edited because the ${editHours}-hour edit window has expired. Change the RFQ Time Policy to Unlimited in Purchase Masters if you need to edit it.`
      });
    }

    const { title, projectId, submissionDeadline, status, items, vendors, notes } = req.body;
    const actorName = getActorName(req.user);

    const sanitizedItems = items !== undefined ? sanitizeRfqItems(items) : existing.items;
    const sanitizedVendors = vendors !== undefined ? (Array.isArray(vendors) ? vendors : []) : existing.vendors;

    const updated = await prisma.outwardRfq.update({
      where: { id },
      data: {
        ...(title !== undefined ? { title: String(title).trim() || existing.title } : {}),
        ...(projectId !== undefined ? { projectId: String(projectId).toUpperCase().trim() } : {}),
        ...(submissionDeadline !== undefined ? { submissionDeadline: String(submissionDeadline) } : {}),
        ...(status !== undefined ? { status: String(status).toUpperCase() } : {}),
        ...(notes !== undefined ? { notes: String(notes) } : {}),
        items: sanitizedItems,
        itemCount: Array.isArray(sanitizedItems) && sanitizedItems.length > 0 ? sanitizedItems.length : 1,
        vendors: sanitizedVendors,
        vendorCount: Array.isArray(sanitizedVendors) && sanitizedVendors.length > 0 ? sanitizedVendors.length : 1,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'OUTWARD_RFQ_UPDATED',
      module: 'purchase',
      entityId: updated.id,
      entityType: 'OutwardRfq',
      notes: `Outward RFQ ${updated.rfqNumber} updated by ${actorName}`
    });

    res.status(200).json({
      success: true,
      message: 'Great! Outward RFQ updated successfully.',
      rfq: { ...updated, _id: updated.id }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteRfq = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.outwardRfq.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'We could not find this Outward RFQ record.'
      });
    }

    // Strict Purchase Master Time Policy enforcement (zero role bypass)
    const timePolicy = await getRfqTimePolicy();
    const deleteHours = Number(timePolicy.deleteHours);
    const elapsedMs = Date.now() - new Date(existing.createdAt).getTime();

    if (deleteHours === 0) {
      return res.status(403).json({
        success: false,
        message:
          'Deleting Outward RFQs is locked by the Purchase Master Time Policy. Update the policy in Purchase → Masters → Settings & Governance to allow deletion.'
      });
    }
    if (deleteHours > 0 && elapsedMs > deleteHours * 3600000) {
      return res.status(403).json({
        success: false,
        message: `This RFQ can no longer be deleted because the ${deleteHours}-hour delete window has expired. Change the RFQ Time Policy to Unlimited in Purchase Masters if you need to delete it.`
      });
    }

    await prisma.outwardRfq.delete({ where: { id } });

    const actorName = getActorName(req.user);
    await logAuditEvent({
      req,
      action: 'OUTWARD_RFQ_DELETED',
      module: 'purchase',
      entityId: existing.id,
      entityType: 'OutwardRfq',
      notes: `Outward RFQ ${existing.rfqNumber} deleted by ${actorName}`
    });

    res.status(200).json({
      success: true,
      message: `Outward RFQ ${existing.rfqNumber} deleted successfully.`
    });
  } catch (error) {
    next(error);
  }
};
