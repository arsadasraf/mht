import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';
import { generateUniqueSequenceCode } from '../../../utils/sequenceGenerator.js';
import { findInventoryItem } from '../../store/utils/inventoryRevision.helper.js';
import { resolveDispatchCompanyInfo } from '../../dispatch/controllers/dispatchMaster.controller.js';
import { generateScnWorkbook } from '../utils/iqcExcel.service.js';

const getActorName = (user) => {
  if (!user) return 'System';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'System';
};

/**
 * GET /api/v1/incoming-quality/scn
 * Lists all Supplier Corrective Notices (SCNs) generated from Incoming QC rejections.
 */
export const getScnRecords = async (req, res, next) => {
  try {
    const { status, correctiveAction, search } = req.query;
    const where = {};
    if (status && status !== 'ALL') where.status = String(status);
    if (correctiveAction && correctiveAction !== 'ALL') where.correctiveAction = String(correctiveAction);
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { scnNumber: { contains: q, mode: 'insensitive' } },
        { grnNumber: { contains: q, mode: 'insensitive' } },
        { poNumber: { contains: q, mode: 'insensitive' } },
        { vendorName: { contains: q, mode: 'insensitive' } },
        { itemCode: { contains: q, mode: 'insensitive' } },
        { itemName: { contains: q, mode: 'insensitive' } },
        { rejectionReason: { contains: q, mode: 'insensitive' } }
      ];
    }

    const scns = await prisma.supplierCorrectiveNotice.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });

    res.status(200).json({
      success: true,
      count: scns.length,
      scns: scns.map((s) => ({ ...s, _id: s.id }))
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/v1/incoming-quality/scn/:id/corrective-action
 * Option A Stock Ledger Flow:
 * 1. Moves rejectedQty from rejectedHoldQty -> acceptedQty (Store Stock) so it can be cleanly
 *    used (Deviation), dispatched via Returnable Rework DC, or returned via Vendor Return Bill.
 * 2. Optionally auto-generates a Returnable Rework DC (StoreDeliveryChallan) or Vendor Return Bill
 *    (PurchaseBill Debit Note) linked directly to this SCN.
 */
export const resolveScnCorrectiveAction = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      correctiveAction,
      correctiveActionNotes = '',
      autoCreateDocument = true
    } = req.body || {};

    const validActions = ['RETURN_TO_VENDOR', 'RETURN_FOR_REWORK', 'DEVIATION'];
    const cleanAction = String(correctiveAction || '').toUpperCase().trim();
    if (!validActions.includes(cleanAction)) {
      return res.status(400).json({
        success: false,
        message: 'Please select a valid corrective action: Return to Vendor, Return for Rework, or Deviation.'
      });
    }

    const existing = await prisma.supplierCorrectiveNotice.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'SCN record not found.' });
    }
    if (existing.status === 'CLOSED') {
      return res.status(400).json({
        success: false,
        message: `SCN ${existing.scnNumber} is already closed (${existing.correctiveAction}).`
      });
    }

    const actorName = getActorName(req.user);
    const rejQty = Number(existing.rejectedQty || 0);
    const cleanCode = String(existing.itemCode || '').toUpperCase().trim();

    let linkedDocType = 'DEVIATION_STOCK';
    let linkedDocNumber = '';

    // Step 1 (Option A): Release rejectedQty from rejectedHoldQty -> Store Stock (acceptedQty)
    if (cleanCode && rejQty > 0 && !existing.stockReleased) {
      const inv = await findInventoryItem(prisma, cleanCode, existing.revision);
      if (inv) {
        await prisma.inventoryItem.update({
          where: { id: inv.id },
          data: {
            rejectedHoldQty: Math.max(0, (inv.rejectedHoldQty || 0) - rejQty),
            acceptedQty: (inv.acceptedQty || 0) + rejQty,
            updatedById: req.user?.id || null,
            updatedByName: actorName
          }
        });
      }
    }

    // Step 2: Optional 1-click document generation for Rework DC or Vendor Return Bill
    if (cleanAction === 'RETURN_FOR_REWORK') {
      linkedDocType = 'REWORK_DC';
      if (autoCreateDocument) {
        const dcNumber = await generateUniqueSequenceCode({
          model: 'storeDeliveryChallan',
          field: 'dcNumber',
          prefix: `DC-${new Date().getFullYear()}-`,
          startSeq: 1,
          padLength: 4
        });
        await prisma.storeDeliveryChallan.create({
          data: {
            dcNumber,
            dcType: 'RETURNABLE',
            projectId: existing.projectId || '',
            vendorName: existing.vendorName || 'Rework Vendor',
            purpose: `QC Rework — ${existing.scnNumber} (${existing.rejectionReason || 'Rework required'})`,
            status: 'DISPATCHED',
            items: [
              {
                itemCode: existing.itemCode,
                itemName: existing.itemName,
                qty: rejQty,
                uom: existing.uom || 'Nos',
                scnNumber: existing.scnNumber
              }
            ],
            returnNotes: correctiveActionNotes || '',
            createdById: req.user?.id || null,
            createdByName: actorName,
            updatedById: req.user?.id || null,
            updatedByName: actorName
          }
        });
        linkedDocNumber = dcNumber;

        // Deduct from available stock on DC dispatch so stock ledger stays balanced
        if (cleanCode && rejQty > 0) {
          const invAfter = await findInventoryItem(prisma, cleanCode, existing.revision);
          if (invAfter) {
            await prisma.inventoryItem.update({
              where: { id: invAfter.id },
              data: {
                acceptedQty: Math.max(0, (invAfter.acceptedQty || 0) - rejQty),
                issuedQty: (invAfter.issuedQty || 0) + rejQty,
                updatedById: req.user?.id || null,
                updatedByName: actorName
              }
            });
          }
        }
      }
    } else if (cleanAction === 'RETURN_TO_VENDOR') {
      linkedDocType = 'RETURN_BILL';
      if (autoCreateDocument) {
        const dnNumber = await generateUniqueSequenceCode({
          model: 'purchaseBill',
          field: 'billNumber',
          prefix: `RTV-DN-${new Date().getFullYear()}-`,
          startSeq: 1,
          padLength: 4
        });
        const taxable = Math.round(rejQty * Number(existing.unitRate || 0) * 100) / 100;
        const tax = Math.round(taxable * 0.18 * 100) / 100;
        await prisma.purchaseBill.create({
          data: {
            billNumber: dnNumber,
            vendorName: existing.vendorName || 'Vendor',
            poNumber: existing.poNumber || '',
            gateEntryNo: `${existing.grnNumber} / ${existing.scnNumber}`,
            billDate: new Date().toISOString().split('T')[0],
            taxableAmount: -Math.abs(taxable),
            taxAmount: -Math.abs(tax),
            totalAmount: -Math.abs(taxable + tax),
            dueDate: new Date().toISOString().split('T')[0],
            status: 'VENDOR_RETURN_BILL',
            createdById: req.user?.id || null,
            createdByName: actorName,
            updatedById: req.user?.id || null,
            updatedByName: actorName
          }
        });
        linkedDocNumber = dnNumber;

        // Deduct from available stock on Vendor Return so stock ledger stays balanced
        if (cleanCode && rejQty > 0) {
          const invAfter = await findInventoryItem(prisma, cleanCode, existing.revision);
          if (invAfter) {
            await prisma.inventoryItem.update({
              where: { id: invAfter.id },
              data: {
                acceptedQty: Math.max(0, (invAfter.acceptedQty || 0) - rejQty),
                updatedById: req.user?.id || null,
                updatedByName: actorName
              }
            });
          }
        }
      }
    }

    const updated = await prisma.supplierCorrectiveNotice.update({
      where: { id },
      data: {
        status: 'CLOSED',
        correctiveAction: cleanAction,
        correctiveActionNotes: String(correctiveActionNotes || '').trim(),
        linkedDocType,
        linkedDocNumber,
        stockReleased: true,
        resolvedById: req.user?.id || null,
        resolvedByName: actorName,
        resolvedAt: new Date(),
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'SCN_CORRECTIVE_ACTION_RESOLVED',
      module: 'incoming-quality',
      entityId: updated.id,
      entityType: 'SupplierCorrectiveNotice',
      notes: `SCN ${updated.scnNumber} resolved as ${cleanAction}${linkedDocNumber ? ` (Linked: ${linkedDocNumber})` : ''} by ${actorName}.`
    });

    const msgMap = {
      DEVIATION: `All set! ${rejQty} ${existing.uom} accepted under deviation and added to Store available stock.`,
      RETURN_FOR_REWORK: linkedDocNumber
        ? `All set! ${existing.scnNumber} marked Return for Rework and Returnable DC ${linkedDocNumber} created.`
        : `All set! ${existing.scnNumber} marked Return for Rework and released to Store stock for DC creation.`,
      RETURN_TO_VENDOR: linkedDocNumber
        ? `All set! ${existing.scnNumber} marked Return to Vendor and Return Bill ${linkedDocNumber} created.`
        : `All set! ${existing.scnNumber} marked Return to Vendor and released to Store stock for Vendor Return Bill.`
    };

    res.status(200).json({
      success: true,
      message: msgMap[cleanAction],
      scn: { ...updated, _id: updated.id }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/incoming-quality/scn/:id/preview
 * Returns structured JSON data for the Branded SCN Preview Modal.
 */
export const getScnPreview = async (req, res, next) => {
  try {
    const rawId = String(req.params.id || '').trim();
    if (!rawId) {
      return res.status(400).json({ success: false, message: 'SCN ID is required.' });
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId);
    const [scn, companyResolved] = await Promise.all([
      prisma.supplierCorrectiveNotice.findFirst({
        where: isUuid ? { id: rawId } : { scnNumber: rawId }
      }),
      resolveDispatchCompanyInfo()
    ]);

    if (!scn) {
      return res.status(404).json({ success: false, message: 'We could not find that SCN record.' });
    }

    return res.status(200).json({
      success: true,
      scn: { ...scn, _id: scn.id },
      companyInfo: companyResolved.companyInfo || {}
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/incoming-quality/scn/:id/excel
 * Downloads Branded Supplier Corrective Notice (SCN) Excel (.xlsx).
 */
export const downloadScnExcel = async (req, res, next) => {
  try {
    const rawId = String(req.params.id || '').trim();
    if (!rawId) {
      return res.status(400).json({ success: false, message: 'SCN ID is required.' });
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId);
    const [scn, companyResolved] = await Promise.all([
      prisma.supplierCorrectiveNotice.findFirst({
        where: isUuid ? { id: rawId } : { scnNumber: rawId }
      }),
      resolveDispatchCompanyInfo()
    ]);

    if (!scn) {
      return res.status(404).json({ success: false, message: 'We could not find that SCN record.' });
    }

    const buffer = await generateScnWorkbook({
      scn,
      companyInfo: companyResolved.companyInfo
    });

    const safeScn = String(scn.scnNumber || 'SCN').replace(/[^A-Za-z0-9_-]/g, '_');
    const safeGrn = String(scn.grnNumber || 'GRN').replace(/[^A-Za-z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="MH_SCN_${safeScn}_${safeGrn}.xlsx"`);
    return res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
};
