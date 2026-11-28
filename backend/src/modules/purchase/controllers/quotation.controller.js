import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';
import { ensureDefaultVendorsAndPrices, DEFAULT_PURCHASE_PREFIX_POLICY } from './vendor.controller.js';
import { generateUniqueSequenceCode } from '../../../utils/sequenceGenerator.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const getActorName = (user) => {
  if (!user) return 'System';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'System';
};

const DEFAULT_INWARD_QUOTE_TIME_POLICY = {
  editHours: 24,
  deleteHours: 12,
  label: 'Inward Vendor Quotation',
  category: 'Vendor Price Submissions'
};

const getInwardQuoteTimePolicy = async () => {
  try {
    const gov = await prisma.moduleGovernanceConfig.findUnique({
      where: { moduleKey: 'purchase' }
    });
    const policy = gov?.timePolicy && typeof gov.timePolicy === 'object' ? gov.timePolicy.inwardQuote : null;
    if (policy && typeof policy === 'object') {
      return {
        ...DEFAULT_INWARD_QUOTE_TIME_POLICY,
        ...policy,
        editHours: Number(policy.editHours ?? DEFAULT_INWARD_QUOTE_TIME_POLICY.editHours),
        deleteHours: Number(policy.deleteHours ?? DEFAULT_INWARD_QUOTE_TIME_POLICY.deleteHours)
      };
    }
  } catch {
    // fallback to default policy
  }
  return DEFAULT_INWARD_QUOTE_TIME_POLICY;
};

const computeQuoteFinancials = (items, freightCharges, gstPercent, fallbackQuotedAmount) => {
  const cleanItems = Array.isArray(items)
    ? items.map((it) => {
        const qty = Math.max(0, Number(it?.qty ?? it?.quantity ?? 1) || 0);
        const unitRate = Math.max(0, Number(it?.unitRate ?? it?.rate ?? 0) || 0);
        const total = Number((qty * unitRate).toFixed(2));
        return {
          itemCode: String(it?.itemCode || '').trim(),
          itemName: String(it?.itemName || it?.itemCode || '').trim(),
          revision: String(it?.revision || '').trim(),
          description: String(it?.description || '').trim(),
          uom: String(it?.uom || 'Nos').trim(),
          qty,
          unitRate,
          total,
          leadTimeDays: Number(it?.leadTimeDays) || 0
        };
      })
    : [];

  const itemsSubtotal = Number(cleanItems.reduce((sum, it) => sum + it.total, 0).toFixed(2));
  const freight = Math.max(0, Number(freightCharges) || 0);
  const gst = Math.max(0, Number(gstPercent ?? 18) || 0);
  const taxable = itemsSubtotal + freight;
  const computedLanded = Number((taxable + (taxable * gst) / 100).toFixed(2));

  const subtotalAmount = itemsSubtotal > 0 ? itemsSubtotal : Math.max(0, Number(fallbackQuotedAmount) || 0);
  const quotedAmount =
    itemsSubtotal > 0 || freight > 0
      ? computedLanded
      : Number((Math.max(0, Number(fallbackQuotedAmount) || 0) * (1 + gst / 100)).toFixed(2));

  return {
    cleanItems,
    subtotalAmount,
    freightCharges: freight,
    gstPercent: gst,
    quotedAmount
  };
};

export const getQuotations = async (req, res, next) => {
  try {
    const { rfqNumber, projectId } = req.query;
    const where = {};
    if (rfqNumber) where.rfqNumber = String(rfqNumber);
    if (projectId) where.projectId = String(projectId).toUpperCase();

    const [list, timePolicy] = await Promise.all([
      prisma.inwardVendorQuotation.findMany({
        where,
        orderBy: { createdAt: 'desc' }
      }),
      getInwardQuoteTimePolicy()
    ]);

    res.status(200).json({
      success: true,
      count: list.length,
      timePolicy,
      quotations: list.map((q) => ({ ...q, _id: q.id }))
    });
  } catch (error) {
    next(error);
  }
};

export const createQuotation = async (req, res, next) => {
  try {
    const config = await ensureDefaultVendorsAndPrices(req.user);
    const policy = {
      ...DEFAULT_PURCHASE_PREFIX_POLICY,
      ...(typeof config.prefixLockPolicy === 'object' ? config.prefixLockPolicy : {})
    };

    const rawQuoteNo = req.body.quoteNumber ? String(req.body.quoteNumber).trim().toUpperCase() : '';
    let quoteNumber = rawQuoteNo;
    if (quoteNumber) {
      const dup = await prisma.inwardVendorQuotation.findUnique({ where: { quoteNumber } });
      if (dup) {
        return res.status(409).json({
          success: false,
          message: `Quotation number ${quoteNumber} is already in use. Please pick a unique number.`
        });
      }
    } else {
      quoteNumber = await generateUniqueSequenceCode({
        model: 'inwardVendorQuotation',
        field: 'quoteNumber',
        prefix: `${policy.inwardQuotePrefix || 'VQT'}-${new Date().getFullYear()}-`,
        startSeq: 1,
        padLength: 4
      });
    }

    const actorName = getActorName(req.user);
    const rfqNumber = String(req.body.rfqNumber || '').trim().toUpperCase();
    let projectId = req.body.projectId ? String(req.body.projectId).trim().toUpperCase() : '';
    let customerId = req.body.customerId && UUID_REGEX.test(String(req.body.customerId)) ? String(req.body.customerId) : null;
    let customerCode = String(req.body.customerCode || '').trim().toUpperCase();
    let customerName = String(req.body.customerName || '').trim();

    // Auto-resolve projectId & customer from linked RFQ / Project if missing
    if (rfqNumber && !projectId) {
      const linkedRfq = await prisma.outwardRfq.findUnique({ where: { rfqNumber } }).catch(() => null);
      if (linkedRfq?.projectId) projectId = String(linkedRfq.projectId).trim().toUpperCase();
    }
    if (projectId && (!customerCode || !customerName)) {
      const linkedProject = await prisma.project
        .findFirst({
          where: {
            OR: [{ workOrderNumber: projectId }, { projectId }]
          }
        })
        .catch(() => null);
      if (linkedProject) {
        if (!customerCode && linkedProject.customerCode) customerCode = linkedProject.customerCode;
        if (!customerName && linkedProject.customerName) customerName = linkedProject.customerName;
        if (!customerId && linkedProject.customerId && UUID_REGEX.test(linkedProject.customerId)) {
          customerId = linkedProject.customerId;
        }
      }
    }

    const vendorId = req.body.vendorId && UUID_REGEX.test(String(req.body.vendorId)) ? String(req.body.vendorId) : null;
    const vendorCode = String(req.body.vendorCode || '').trim().toUpperCase();
    const vendorName = String(req.body.vendorName || 'Vendor').trim();

    const { cleanItems, subtotalAmount, freightCharges, gstPercent, quotedAmount } = computeQuoteFinancials(
      req.body.items,
      req.body.freightCharges,
      req.body.gstPercent,
      req.body.quotedAmount
    );

    const quote = await prisma.inwardVendorQuotation.create({
      data: {
        quoteNumber,
        rfqNumber,
        projectId,
        vendorId,
        vendorCode,
        vendorName,
        customerId,
        customerCode,
        customerName,
        vendorQuoteRef: String(req.body.vendorQuoteRef || '').trim(),
        subtotalAmount,
        freightCharges,
        gstPercent,
        quotedAmount,
        leadTimeDays: Number(req.body.leadTimeDays) || 14,
        paymentTerms: String(req.body.paymentTerms || '30 Days Net').trim(),
        status: 'RECEIVED',
        receivedDate: req.body.receivedDate || new Date().toISOString().split('T')[0],
        items: cleanItems,
        attachmentUrl: String(req.body.attachmentUrl || '').trim(),
        attachmentName: String(req.body.attachmentName || '').trim(),
        notes: String(req.body.notes || ''),
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    // Mark linked RFQ as PARTIALLY_QUOTED if it was SENT
    if (rfqNumber) {
      await prisma.outwardRfq
        .updateMany({
          where: { rfqNumber, status: 'SENT' },
          data: { status: 'PARTIALLY_QUOTED' }
        })
        .catch(() => null);
    }

    await logAuditEvent({
      req,
      action: 'INWARD_QUOTATION_CREATED',
      module: 'purchase',
      entityId: quote.id,
      entityType: 'InwardVendorQuotation',
      notes: `Inward Quotation ${quote.quoteNumber} recorded from ${quote.vendorName}`
    });

    res.status(201).json({
      success: true,
      message: 'All set! Inward vendor quotation saved successfully.',
      quotation: { ...quote, _id: quote.id }
    });
  } catch (error) {
    next(error);
  }
};

export const updateQuotation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.inwardVendorQuotation.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'We could not find this inward quotation record.'
      });
    }

    // Strict Purchase Master Time Policy enforcement (zero role bypass)
    const timePolicy = await getInwardQuoteTimePolicy();
    const editHours = Number(timePolicy.editHours);
    const elapsedMs = Date.now() - new Date(existing.createdAt).getTime();

    if (editHours === 0) {
      return res.status(403).json({
        success: false,
        message:
          'Editing Inward Quotations is locked by the Purchase Master Time Policy. Update the policy in Purchase → Masters → Settings & Governance to allow edits.'
      });
    }
    if (editHours > 0 && elapsedMs > editHours * 3600000) {
      return res.status(403).json({
        success: false,
        message: `This quotation can no longer be edited because the ${editHours}-hour edit window has expired. Change the Inward Quotation Time Policy to Unlimited in Purchase Masters if you need to edit it.`
      });
    }

    const actorName = getActorName(req.user);
    const { cleanItems, subtotalAmount, freightCharges, gstPercent, quotedAmount } = computeQuoteFinancials(
      req.body.items !== undefined ? req.body.items : existing.items,
      req.body.freightCharges !== undefined ? req.body.freightCharges : existing.freightCharges,
      req.body.gstPercent !== undefined ? req.body.gstPercent : existing.gstPercent,
      req.body.quotedAmount !== undefined ? req.body.quotedAmount : existing.quotedAmount
    );

    const vendorId =
      req.body.vendorId !== undefined
        ? req.body.vendorId && UUID_REGEX.test(String(req.body.vendorId))
          ? String(req.body.vendorId)
          : null
        : existing.vendorId;
    const customerId =
      req.body.customerId !== undefined
        ? req.body.customerId && UUID_REGEX.test(String(req.body.customerId))
          ? String(req.body.customerId)
          : null
        : existing.customerId;

    const updated = await prisma.inwardVendorQuotation.update({
      where: { id },
      data: {
        ...(req.body.rfqNumber !== undefined ? { rfqNumber: String(req.body.rfqNumber).trim().toUpperCase() } : {}),
        ...(req.body.projectId !== undefined ? { projectId: String(req.body.projectId).trim().toUpperCase() } : {}),
        vendorId,
        ...(req.body.vendorCode !== undefined ? { vendorCode: String(req.body.vendorCode).trim().toUpperCase() } : {}),
        ...(req.body.vendorName !== undefined ? { vendorName: String(req.body.vendorName).trim() || existing.vendorName } : {}),
        customerId,
        ...(req.body.customerCode !== undefined ? { customerCode: String(req.body.customerCode).trim().toUpperCase() } : {}),
        ...(req.body.customerName !== undefined ? { customerName: String(req.body.customerName).trim() } : {}),
        ...(req.body.vendorQuoteRef !== undefined ? { vendorQuoteRef: String(req.body.vendorQuoteRef).trim() } : {}),
        ...(req.body.leadTimeDays !== undefined ? { leadTimeDays: Number(req.body.leadTimeDays) || 14 } : {}),
        ...(req.body.paymentTerms !== undefined ? { paymentTerms: String(req.body.paymentTerms).trim() } : {}),
        ...(req.body.receivedDate !== undefined ? { receivedDate: String(req.body.receivedDate) } : {}),
        ...(req.body.status !== undefined ? { status: String(req.body.status).toUpperCase() } : {}),
        ...(req.body.attachmentUrl !== undefined ? { attachmentUrl: String(req.body.attachmentUrl).trim() } : {}),
        ...(req.body.attachmentName !== undefined ? { attachmentName: String(req.body.attachmentName).trim() } : {}),
        ...(req.body.notes !== undefined ? { notes: String(req.body.notes) } : {}),
        items: cleanItems,
        subtotalAmount,
        freightCharges,
        gstPercent,
        quotedAmount,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'INWARD_QUOTATION_UPDATED',
      module: 'purchase',
      entityId: updated.id,
      entityType: 'InwardVendorQuotation',
      notes: `Inward Quotation ${updated.quoteNumber} updated by ${actorName}`
    });

    res.status(200).json({
      success: true,
      message: 'Great! Inward vendor quotation updated.',
      quotation: { ...updated, _id: updated.id }
    });
  } catch (error) {
    next(error);
  }
};

export const awardL1Quotation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.inwardVendorQuotation.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'We could not find this inward quotation record.'
      });
    }

    const actorName = getActorName(req.user);

    // Demote any previously accepted L1 quote on the same RFQ
    if (existing.rfqNumber) {
      await prisma.inwardVendorQuotation.updateMany({
        where: {
          rfqNumber: existing.rfqNumber,
          id: { not: id },
          status: 'ACCEPTED_L1'
        },
        data: {
          status: 'UNDER_REVIEW',
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
    }

    const awarded = await prisma.inwardVendorQuotation.update({
      where: { id },
      data: {
        status: 'ACCEPTED_L1',
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'INWARD_QUOTATION_AWARDED_L1',
      module: 'purchase',
      entityId: awarded.id,
      entityType: 'InwardVendorQuotation',
      notes: `Quotation ${awarded.quoteNumber} (${awarded.vendorName}) marked as L1 Approved`
    });

    res.status(200).json({
      success: true,
      message: `Awesome! ${awarded.vendorName} (${awarded.quoteNumber}) is now marked as L1 Approved.`,
      quotation: { ...awarded, _id: awarded.id }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteQuotation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.inwardVendorQuotation.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'We could not find this inward quotation record.'
      });
    }

    // Strict Purchase Master Time Policy enforcement (zero role bypass)
    const timePolicy = await getInwardQuoteTimePolicy();
    const deleteHours = Number(timePolicy.deleteHours);
    const elapsedMs = Date.now() - new Date(existing.createdAt).getTime();

    if (deleteHours === 0) {
      return res.status(403).json({
        success: false,
        message:
          'Deleting Inward Quotations is locked by the Purchase Master Time Policy. Update the policy in Purchase → Masters → Settings & Governance to allow deletion.'
      });
    }
    if (deleteHours > 0 && elapsedMs > deleteHours * 3600000) {
      return res.status(403).json({
        success: false,
        message: `This quotation can no longer be deleted because the ${deleteHours}-hour delete window has expired. Change the Inward Quotation Time Policy to Unlimited in Purchase Masters if you need to delete it.`
      });
    }

    await prisma.inwardVendorQuotation.delete({ where: { id } });

    const actorName = getActorName(req.user);
    await logAuditEvent({
      req,
      action: 'INWARD_QUOTATION_DELETED',
      module: 'purchase',
      entityId: existing.id,
      entityType: 'InwardVendorQuotation',
      notes: `Inward Quotation ${existing.quoteNumber} deleted by ${actorName}`
    });

    res.status(200).json({
      success: true,
      message: `Inward Quotation ${existing.quoteNumber} deleted successfully.`
    });
  } catch (error) {
    next(error);
  }
};
