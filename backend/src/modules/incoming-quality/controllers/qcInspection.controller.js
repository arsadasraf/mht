import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';
import { generateUniqueSequenceCode } from '../../../utils/sequenceGenerator.js';
import { findInventoryItem, normalizeRevision } from '../../store/utils/inventoryRevision.helper.js';
import { resolveDispatchCompanyInfo } from '../../dispatch/controllers/dispatchMaster.controller.js';
import { generateIqcReportWorkbook } from '../utils/iqcExcel.service.js';

const getActorName = (user) => {
  if (!user) return 'System';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'System';
};

export const getInspections = async (req, res, next) => {
  try {
    const { projectId, verdict, search } = req.query;
    const where = {};
    if (projectId) where.projectId = String(projectId).toUpperCase();
    if (verdict) where.overallVerdict = String(verdict);
    if (search) {
      const q = String(search).trim();
      where.OR = [
        { inspectionNumber: { contains: q, mode: 'insensitive' } },
        { poNumber: { contains: q, mode: 'insensitive' } },
        { itemCode: { contains: q, mode: 'insensitive' } }
      ];
    }

    const inspections = await prisma.qcInspection.findMany({
      where,
      orderBy: { inspectedAt: 'desc' }
    });

    res.status(200).json({
      success: true,
      count: inspections.length,
      inspections: inspections.map((i) => ({ ...i, _id: i.id }))
    });
  } catch (error) {
    next(error);
  }
};

export const createInspection = async (req, res, next) => {
  try {
    const inspectionNumber = await generateUniqueSequenceCode({
      model: 'qcInspection',
      field: 'inspectionNumber',
      prefix: `QC-${new Date().getFullYear()}-`,
      startSeq: 1,
      padLength: 4
    });
    const actorName = getActorName(req.user);

    const {
      gateEntryId,
      grnNumber = '',
      projectId,
      poNumber,
      itemCode,
      itemName,
      receivedQty = { baseQty: 1, baseUom: 'Nos' },
      acceptedQty = { baseQty: 1, baseUom: 'Nos' },
      rejectedQty = { baseQty: 0, baseUom: 'Nos' },
      reworkQty = { baseQty: 0, baseUom: 'Nos' },
      overallVerdict = 'ACCEPTED',
      defects = [],
      inspectorRemarks = ''
    } = req.body;

    const cleanPrj = String(projectId || 'WO-2026-1001').toUpperCase().trim();
    const cleanPo = String(poNumber || 'PO-2026-0001').toUpperCase().trim();
    const cleanCode = String(itemCode).toUpperCase().trim();

    const inspection = await prisma.qcInspection.create({
      data: {
        inspectionNumber,
        gateEntryId: gateEntryId || null,
        grnNumber,
        projectId: cleanPrj,
        poNumber: cleanPo,
        itemCode: cleanCode,
        itemName: itemName || cleanCode,
        receivedQty: typeof receivedQty === 'object' ? receivedQty : { baseQty: Number(receivedQty), baseUom: 'Nos' },
        acceptedQty: typeof acceptedQty === 'object' ? acceptedQty : { baseQty: Number(acceptedQty), baseUom: 'Nos' },
        rejectedQty: typeof rejectedQty === 'object' ? rejectedQty : { baseQty: Number(rejectedQty || 0), baseUom: 'Nos' },
        reworkQty: typeof reworkQty === 'object' ? reworkQty : { baseQty: Number(reworkQty || 0), baseUom: 'Nos' },
        overallVerdict,
        defects: Array.isArray(defects) ? defects : [],
        inspectorRemarks,
        inspectedAt: new Date(),
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    if (gateEntryId) {
      await prisma.gateEntry.update({
        where: { id: gateEntryId },
        data: {
          status: overallVerdict === 'REJECTED_RTV' ? 'REJECTED_AT_GATE' : 'QC_CLEARED',
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      }).catch(() => null);
    }

    if (grnNumber) {
      await prisma.grnRecord.update({
        where: { grnNumber },
        data: {
          qcStatus: overallVerdict === 'REJECTED_RTV' ? 'QC_REJECTED' : 'QC_ACCEPTED',
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      }).catch(() => null);
    }

    const recQty = Number(receivedQty?.baseQty ?? receivedQty ?? 0);
    const accQty = Number(acceptedQty?.baseQty ?? acceptedQty ?? 0);
    const uom = String(acceptedQty?.baseUom || 'Nos').toUpperCase();

    if (accQty > 0) {
      const rev = normalizeRevision(req.body.revision);
      const existingInv = await findInventoryItem(prisma, cleanCode, req.body.revision);
      if (!existingInv) {
        await prisma.inventoryItem.create({
          data: {
            itemCode: cleanCode,
            revision: rev,
            itemName: itemName || cleanCode,
            baseUom: uom,
            alternateUom: uom,
            acceptedQty: accQty,
            reservedQuantity: accQty,
            createdById: req.user?.id || null,
            createdByName: actorName,
            updatedById: req.user?.id || null,
            updatedByName: actorName
          }
        });
      } else {
        await prisma.inventoryItem.update({
          where: { id: existingInv.id },
          data: {
            inQcQty: Math.max(0, (existingInv.inQcQty || 0) - recQty),
            acceptedQty: (existingInv.acceptedQty || 0) + accQty,
            reservedQuantity: (existingInv.reservedQuantity || 0) + accQty,
            updatedById: req.user?.id || null,
            updatedByName: actorName
          }
        });
      }

      const allocationNumber = await generateUniqueSequenceCode({
        model: 'stockAllocation',
        field: 'allocationNumber',
        prefix: 'ALC-',
        startSeq: 1,
        padLength: 4
      });
      await prisma.stockAllocation.create({
        data: {
          allocationNumber,
          projectId: cleanPrj,
          itemCode: cleanCode,
          itemName: itemName || cleanCode,
          allocatedQty: accQty,
          baseUom: uom,
          status: 'HARD_LOCKED',
          createdById: req.user?.id || null,
          createdByName: actorName,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
    }

    await logAuditEvent({
      req,
      action: 'QC_INSPECTION_COMPLETED',
      module: 'incoming-quality',
      entityId: inspection.id,
      entityType: 'QcInspection',
      notes: `QC ${inspectionNumber} completed for item ${cleanCode}. Verdict: ${overallVerdict}, Accepted: ${accQty}`
    });

    res.status(201).json({
      success: true,
      message: `All set! QC inspection ${inspectionNumber} recorded and ${accQty} ${uom} hard-locked to ${cleanPrj}.`,
      inspection: { ...inspection, _id: inspection.id }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/incoming-quality/inspections/pending-grns
 * Returns all Store GRNs sent with Quality Toggle ON (qcStatus === 'PENDING_IQC')
 */
export const getPendingGrnsForQc = async (req, res, next) => {
  try {
    const { search } = req.query;
    const where = { qcStatus: 'PENDING_IQC' };
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { grnNumber: { contains: q, mode: 'insensitive' } },
        { poNumber: { contains: q, mode: 'insensitive' } },
        { vendorName: { contains: q, mode: 'insensitive' } },
        { projectId: { contains: q, mode: 'insensitive' } }
      ];
    }

    const grns = await prisma.grnRecord.findMany({
      where,
      orderBy: { receivedDate: 'desc' }
    });

    res.status(200).json({
      success: true,
      count: grns.length,
      grns: grns.map((g) => ({
        ...g,
        _id: g.id,
        items: Array.isArray(g.items) ? g.items : []
      }))
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/incoming-quality/inspections/inspect-grn
 * Performs line-by-line Incoming QC on a PENDING_IQC GRN:
 * - Approved Qty moves from Store inQcQty -> acceptedQty (Available Stock)
 * - Rejected Qty moves from Store inQcQty -> rejectedHoldQty (Hold) AND auto-generates an SCN (SCN-YYYY-XXXX)
 */
export const inspectGrn = async (req, res, next) => {
  try {
    const { grnId, grnNumber, lineResults = [], inspectorRemarks = '' } = req.body || {};
    const actorName = getActorName(req.user);

    const grn = grnId
      ? await prisma.grnRecord.findUnique({ where: { id: String(grnId) } })
      : grnNumber
      ? await prisma.grnRecord.findUnique({ where: { grnNumber: String(grnNumber) } })
      : null;

    if (!grn) {
      return res.status(404).json({ success: false, message: 'GRN record not found.' });
    }
    if (grn.qcStatus !== 'PENDING_IQC') {
      return res.status(400).json({
        success: false,
        message: `GRN ${grn.grnNumber} has already been inspected (status: ${grn.qcStatus}).`
      });
    }

    const grnItems = Array.isArray(grn.items) ? grn.items : [];
    if (!Array.isArray(lineResults) || lineResults.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide inspection quantities for at least one line item.'
      });
    }

    // Validate every line before mutating
    for (let i = 0; i < lineResults.length; i++) {
      const lr = lineResults[i];
      const rec = Number(lr.receivedQty ?? 0);
      const app = Number(lr.approvedQty ?? 0);
      const rej = Number(lr.rejectedQty ?? 0);
      if (app < 0 || rej < 0) {
        return res.status(400).json({
          success: false,
          message: `Quantities cannot be negative for ${lr.itemCode || lr.itemName || `line #${i + 1}`}.`
        });
      }
      if (Math.abs(app + rej - rec) > 0.001) {
        return res.status(400).json({
          success: false,
          message: `Approved (${app}) + Rejected (${rej}) must equal Received (${rec}) for ${lr.itemCode || lr.itemName}.`
        });
      }
      if (rej > 0 && !String(lr.rejectionReason || '').trim()) {
        return res.status(400).json({
          success: false,
          message: `Please enter a rejection reason for ${lr.itemCode || lr.itemName} (rejected qty: ${rej}).`
        });
      }
    }

    const createdInspections = [];
    const createdScns = [];
    let totalApprovedAll = 0;
    let totalRejectedAll = 0;

    const linkedGateEntry = await prisma.gateEntry
      .findFirst({ where: { grnNumber: grn.grnNumber } })
      .catch(() => null);

    for (let idx = 0; idx < lineResults.length; idx++) {
      const lr = lineResults[idx];
      const fallbackItem = grnItems[idx] || {};
      const cleanCode = String(lr.itemCode || fallbackItem.itemCode || fallbackItem.name || '')
        .toUpperCase()
        .trim();
      const itemName = String(lr.itemName || fallbackItem.itemName || fallbackItem.description || cleanCode).trim();
      const uom = String(lr.uom || fallbackItem.baseUom || fallbackItem.uom || 'Nos').trim();
      const unitRate = Number(lr.unitRate ?? fallbackItem.unitRate ?? fallbackItem.rate ?? 0);

      const recQty = Number(lr.receivedQty ?? fallbackItem.receivedQty ?? fallbackItem.quantity ?? 0);
      const accQty = Number(lr.approvedQty ?? 0);
      const rejQty = Number(lr.rejectedQty ?? 0);
      const reason = String(lr.rejectionReason || '').trim();
      const remarks = String(lr.remarks || inspectorRemarks || '').trim();

      totalApprovedAll += accQty;
      totalRejectedAll += rejQty;

      const verdict =
        rejQty <= 0
          ? 'ACCEPTED'
          : accQty > 0
          ? 'PARTIALLY_ACCEPTED'
          : 'REJECTED_HOLD';

      const inspectionNumber = await generateUniqueSequenceCode({
        model: 'qcInspection',
        field: 'inspectionNumber',
        prefix: `QC-${new Date().getFullYear()}-`,
        startSeq: 1,
        padLength: 4
      });

      const inspection = await prisma.qcInspection.create({
        data: {
          inspectionNumber,
          gateEntryId: linkedGateEntry?.id || null,
          grnNumber: grn.grnNumber,
          projectId: grn.projectId || '',
          poNumber: grn.poNumber || '',
          itemCode: cleanCode,
          itemName,
          receivedQty: { baseQty: recQty, baseUom: uom },
          acceptedQty: { baseQty: accQty, baseUom: uom },
          rejectedQty: { baseQty: rejQty, baseUom: uom },
          reworkQty: { baseQty: 0, baseUom: uom },
          overallVerdict: verdict,
          defects: rejQty > 0 ? [{ reason, qty: rejQty }] : [],
          inspectorRemarks: remarks,
          inspectedAt: new Date(),
          createdById: req.user?.id || null,
          createdByName: actorName,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
      createdInspections.push({ ...inspection, _id: inspection.id });

      // Update Store Inventory: release recQty from inQcQty, add ONLY accQty to acceptedQty, hold rejQty in rejectedHoldQty
      if (cleanCode) {
        const rawRevision = lr.revision || fallbackItem.revision || '';
        const rev = normalizeRevision(rawRevision);
        const existingInv = await findInventoryItem(prisma, cleanCode, rawRevision);
        if (existingInv) {
          await prisma.inventoryItem.update({
            where: { id: existingInv.id },
            data: {
              inQcQty: Math.max(0, (existingInv.inQcQty || 0) - recQty),
              acceptedQty: (existingInv.acceptedQty || 0) + accQty,
              rejectedHoldQty: (existingInv.rejectedHoldQty || 0) + rejQty,
              updatedById: req.user?.id || null,
              updatedByName: actorName
            }
          });
        } else {
          await prisma.inventoryItem.create({
            data: {
              itemCode: cleanCode,
              revision: rev,
              itemName,
              baseUom: uom,
              alternateUom: uom,
              locationName: grn.binLocation || 'General Store',
              binLocation: grn.binLocation || 'General Store',
              inQcQty: 0,
              acceptedQty: accQty,
              rejectedHoldQty: rejQty,
              createdById: req.user?.id || null,
              createdByName: actorName,
              updatedById: req.user?.id || null,
              updatedByName: actorName
            }
          });
        }
      }

      // Auto-generate SCN when any quantity is rejected
      if (rejQty > 0) {
        const scnNumber = await generateUniqueSequenceCode({
          model: 'supplierCorrectiveNotice',
          field: 'scnNumber',
          prefix: `SCN-${new Date().getFullYear()}-`,
          startSeq: 1,
          padLength: 4
        });

        const scn = await prisma.supplierCorrectiveNotice.create({
          data: {
            scnNumber,
            inspectionId: inspection.id,
            inspectionNumber,
            grnNumber: grn.grnNumber,
            poNumber: grn.poNumber || '',
            projectId: grn.projectId || '',
            vendorId: grn.vendorId || null,
            vendorName: grn.vendorName || '',
            itemCode: cleanCode,
            itemName,
            uom,
            unitRate,
            receivedQty: recQty,
            approvedQty: accQty,
            rejectedQty: rejQty,
            rejectionReason: reason,
            inspectorRemarks: remarks,
            status: 'OPEN_HOLD',
            correctiveAction: 'PENDING',
            createdById: req.user?.id || null,
            createdByName: actorName,
            updatedById: req.user?.id || null,
            updatedByName: actorName
          }
        });
        createdScns.push({ ...scn, _id: scn.id });
      }
    }

    const nextGrnQcStatus =
      totalRejectedAll <= 0
        ? 'QC_ACCEPTED'
        : totalApprovedAll > 0
        ? 'PARTIAL_QC_HOLD'
        : 'QC_REJECTED';

    await prisma.grnRecord.update({
      where: { id: grn.id },
      data: {
        qcStatus: nextGrnQcStatus,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    if (linkedGateEntry) {
      await prisma.gateEntry
        .update({
          where: { id: linkedGateEntry.id },
          data: {
            status: totalRejectedAll > 0 && totalApprovedAll === 0 ? 'REJECTED_AT_GATE' : 'QC_CLEARED',
            updatedById: req.user?.id || null,
            updatedByName: actorName
          }
        })
        .catch(() => null);
    }

    await logAuditEvent({
      req,
      action: 'GRN_IQC_INSPECTED',
      module: 'incoming-quality',
      entityId: grn.id,
      entityType: 'GrnRecord',
      notes: `GRN ${grn.grnNumber} inspected by ${actorName}. Approved: ${totalApprovedAll}, Rejected (Hold): ${totalRejectedAll}, SCNs generated: ${createdScns.length}.`
    });

    res.status(201).json({
      success: true,
      message:
        createdScns.length > 0
          ? `Inspection complete! ${totalApprovedAll} approved to stock, ${totalRejectedAll} placed on Hold with ${createdScns.length} SCN(s) generated.`
          : `All set! GRN ${grn.grnNumber} passed QC and ${totalApprovedAll} unit(s) added to available stock.`,
      grnNumber: grn.grnNumber,
      poNumber: grn.poNumber || '',
      vendorName: grn.vendorName || '',
      totalApproved: totalApprovedAll,
      totalRejected: totalRejectedAll,
      grnQcStatus: nextGrnQcStatus,
      inspections: createdInspections,
      scns: createdScns
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/incoming-quality/inspections/grn/:grnNumber/report
 * Returns structured JSON data for the Branded IQC Quality Inspection Report Preview Modal.
 */
export const getIqcReportPreview = async (req, res, next) => {
  try {
    const grnNumber = String(req.params.grnNumber || '').trim();
    if (!grnNumber) {
      return res.status(400).json({ success: false, message: 'GRN Number is required.' });
    }

    const [grn, inspections, scns, companyResolved] = await Promise.all([
      prisma.grnRecord.findUnique({ where: { grnNumber } }),
      prisma.qcInspection.findMany({
        where: { grnNumber },
        orderBy: { createdAt: 'asc' }
      }),
      prisma.supplierCorrectiveNotice.findMany({
        where: { grnNumber },
        orderBy: { createdAt: 'asc' }
      }),
      resolveDispatchCompanyInfo()
    ]);

    if (!grn && inspections.length === 0) {
      return res.status(404).json({ success: false, message: `No inspection records found for GRN ${grnNumber}.` });
    }

    return res.status(200).json({
      success: true,
      grn: grn ? { ...grn, _id: grn.id } : null,
      inspections: inspections.map((i) => ({ ...i, _id: i.id })),
      scns: scns.map((s) => ({ ...s, _id: s.id })),
      companyInfo: companyResolved.companyInfo || {}
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/incoming-quality/inspections/grn/:grnNumber/excel
 * Downloads Branded IQC Quality Inspection Report (.xlsx) for a GRN.
 */
export const downloadIqcReportExcel = async (req, res, next) => {
  try {
    const grnNumber = String(req.params.grnNumber || '').trim();
    if (!grnNumber) {
      return res.status(400).json({ success: false, message: 'GRN Number is required.' });
    }

    const [grn, inspections, scns, companyResolved] = await Promise.all([
      prisma.grnRecord.findUnique({ where: { grnNumber } }),
      prisma.qcInspection.findMany({
        where: { grnNumber },
        orderBy: { createdAt: 'asc' }
      }),
      prisma.supplierCorrectiveNotice.findMany({
        where: { grnNumber },
        orderBy: { createdAt: 'asc' }
      }),
      resolveDispatchCompanyInfo()
    ]);

    if (!grn && inspections.length === 0) {
      return res.status(404).json({ success: false, message: `No inspection records found for GRN ${grnNumber}.` });
    }

    const buffer = await generateIqcReportWorkbook({
      grn,
      inspections,
      scns,
      companyInfo: companyResolved.companyInfo
    });

    const safeGrn = grnNumber.replace(/[^A-Za-z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="MH_IQC_Report_${safeGrn}.xlsx"`);
    return res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
};
