import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';
import { generateUniqueSequenceCode } from '../../../utils/sequenceGenerator.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const getActorName = (user) => {
  if (!user) return 'System';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'System';
};

const isSuperAdminUser = (user) => {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  const roleSlug = String(user.role?.slug || '').toLowerCase();
  const roleName = String(user.role?.name || user.roleName || '').toLowerCase();
  return roleSlug === 'super-admin' || roleName.includes('super admin');
};

async function getPurchaseBillGovernance() {
  const gov = await prisma.moduleGovernanceConfig
    .findUnique({ where: { moduleKey: 'purchase' } })
    .catch(() => null);

  const approvalPolicy =
    gov?.approvalPolicy && typeof gov.approvalPolicy === 'object' && gov.approvalPolicy.purchaseBill
      ? gov.approvalPolicy.purchaseBill
      : { enabled: true, mode: 'ALL_USERS', approverIds: [] };

  const timePolicy =
    gov?.timePolicy && typeof gov.timePolicy === 'object' && gov.timePolicy.purchaseBill
      ? gov.timePolicy.purchaseBill
      : { editHours: 24, deleteHours: 12 };

  return { approvalPolicy, timePolicy };
}

function canUserApproveBill(user, approvalPolicy) {
  if (!user) return false;
  if (isSuperAdminUser(user)) return true;
  if (!approvalPolicy?.enabled) return true;
  if (approvalPolicy.mode === 'ALL_USERS') return true;
  const ids = Array.isArray(approvalPolicy.approverIds) ? approvalPolicy.approverIds : [];
  if (ids.length === 0) return true; // If no specific approvers configured yet, allow authorized purchase users
  return ids.includes(user.id);
}

function computeDueDateFromTerms(billDateStr, paymentTerms = '30 Days') {
  const base = billDateStr ? new Date(billDateStr) : new Date();
  if (Number.isNaN(base.getTime())) return new Date().toISOString().split('T')[0];
  const match = String(paymentTerms || '').match(/(\d+)\s*day/i);
  const days = match ? Number(match[1]) : 30;
  const due = new Date(base);
  due.setDate(due.getDate() + days);
  return due.toISOString().split('T')[0];
}

function computeOverdueInfo(dueDateStr, paymentStatus) {
  if (!dueDateStr || paymentStatus === 'PAID') return { isOverdue: false, overdueDays: 0 };
  const due = new Date(dueDateStr);
  if (Number.isNaN(due.getTime())) return { isOverdue: false, overdueDays: 0 };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  const diffDays = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
  return { isOverdue: diffDays > 0, overdueDays: Math.max(0, diffDays) };
}

function formatBill(bill) {
  const payments = Array.isArray(bill.payments) ? bill.payments : [];
  const totalPaid =
    payments.length > 0
      ? Math.round(payments.reduce((s, p) => s + (Number(p.amount) || 0), 0) * 100) / 100
      : Number(bill.paidAmount || 0);
  const totalTds =
    payments.length > 0
      ? Math.round(payments.reduce((s, p) => s + (Number(p.tdsDeducted) || 0), 0) * 100) / 100
      : Number(bill.tdsAmount || 0);
  const settled = Math.round((totalPaid + totalTds) * 100) / 100;
  const totalAmt = Number(bill.totalAmount || 0);
  const balance = Math.max(0, Math.round((totalAmt - settled) * 100) / 100);

  let paymentStatus = bill.paymentStatus || 'UNPAID';
  if (totalAmt > 0 && balance <= 1) paymentStatus = 'PAID';
  else if (settled > 0) paymentStatus = 'PARTIALLY_PAID';
  else paymentStatus = 'UNPAID';

  const { isOverdue, overdueDays } = computeOverdueInfo(bill.dueDate, paymentStatus);

  return {
    ...bill,
    _id: bill.id,
    paidAmount: totalPaid,
    tdsAmount: totalTds,
    settledAmount: settled,
    balanceAmount: balance,
    paymentStatus,
    isOverdue,
    overdueDays,
    payments: payments.map((p) => ({ ...p, _id: p.id }))
  };
}

/**
 * GET /api/v1/purchase/bills/grn-queue
 * Live queue of completed Store GRNs not yet billed into a Purchase Bill.
 */
export const getPendingGrnsForBilling = async (req, res, next) => {
  try {
    const [grns, existingBills, pos, vendors] = await Promise.all([
      prisma.storeGrnRecord.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.purchaseBill.findMany({ select: { grnId: true, grnNumber: true } }),
      prisma.purchaseOrder.findMany({
        select: { id: true, poNumber: true, projectId: true, vendorId: true, vendorCode: true, vendorName: true, totalAmount: true, notes: true }
      }),
      prisma.vendor.findMany({ select: { id: true, vendorCode: true, vendorName: true, paymentTerms: true, gstin: true } })
    ]);

    const billedGrnIds = new Set(existingBills.map((b) => b.grnId).filter(Boolean));
    const billedGrnNos = new Set(existingBills.map((b) => String(b.grnNumber || '').toUpperCase()).filter(Boolean));

    const poByNumber = new Map(pos.map((p) => [String(p.poNumber || '').toUpperCase(), p]));
    const vendorById = new Map(vendors.map((v) => [v.id, v]));
    const vendorByName = new Map(vendors.map((v) => [String(v.vendorName || '').toLowerCase(), v]));

    const pendingGrns = grns
      .filter((g) => !billedGrnIds.has(g.id) && !billedGrnNos.has(String(g.grnNumber || '').toUpperCase()))
      .map((g) => {
        const po = g.poNumber ? poByNumber.get(String(g.poNumber).toUpperCase()) : null;
        const vendor =
          (g.vendorId && vendorById.get(g.vendorId)) ||
          (po?.vendorId && vendorById.get(po.vendorId)) ||
          vendorByName.get(String(g.vendorName || po?.vendorName || '').toLowerCase()) ||
          null;

        const totalTax =
          (Number(g.totalItemTax) || 0) +
          (Number(g.transportationGstAmount) || 0) +
          (Number(g.packingGstAmount) || 0);

        return {
          ...g,
          _id: g.id,
          poId: g.poId || po?.id || null,
          poNumber: g.poNumber || po?.poNumber || '',
          poTotalINR: Number(po?.totalAmount?.baseAmountINR ?? po?.totalAmount?.amount ?? 0),
          projectId: g.projectId || po?.projectId || '',
          vendorId: g.vendorId || vendor?.id || po?.vendorId || null,
          vendorCode: vendor?.vendorCode || po?.vendorCode || '',
          vendorName: g.vendorName || vendor?.vendorName || po?.vendorName || 'Vendor',
          vendorGstin: vendor?.gstin || '',
          paymentTerms: vendor?.paymentTerms || '30 Days',
          totalTaxAmount: Math.round(totalTax * 100) / 100,
          itemCount: Array.isArray(g.items) ? g.items.length : 0
        };
      });

    res.status(200).json({
      success: true,
      count: pendingGrns.length,
      grns: pendingGrns
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/purchase/bills
 */
export const getBills = async (req, res, next) => {
  try {
    const [bills, governance] = await Promise.all([
      prisma.purchaseBill.findMany({
        include: {
          payments: { orderBy: { paymentDate: 'desc' } }
        },
        orderBy: { createdAt: 'desc' }
      }),
      getPurchaseBillGovernance()
    ]);

    res.status(200).json({
      success: true,
      count: bills.length,
      canApprove: canUserApproveBill(req.user, governance.approvalPolicy),
      approvalPolicy: governance.approvalPolicy,
      timePolicy: governance.timePolicy,
      bills: bills.map(formatBill)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/purchase/bills
 * Creates a Purchase Bill (from a Store GRN or direct PO entry) in PENDING_APPROVAL.
 */
export const createBill = async (req, res, next) => {
  try {
    const actorName = getActorName(req.user);
    const governance = await getPurchaseBillGovernance();
    const {
      billNumber,
      grnId,
      grnNumber = '',
      poId,
      poNumber = '',
      projectId = '',
      vendorId,
      vendorCode = '',
      vendorName = '',
      vendorInvoiceNo = '',
      vendorInvoiceDate = '',
      gateEntryNo = '',
      billDate,
      items,
      taxableAmount,
      taxAmount,
      transportationCharges = 0,
      packingCharges = 0,
      roundOff = 0,
      totalAmount,
      paymentTerms = '30 Days',
      dueDate = '',
      notes = ''
    } = req.body;

    // If linked to a GRN, load authoritative GRN record & block duplicate billing
    let grn = null;
    if (grnId && UUID_REGEX.test(String(grnId))) {
      grn = await prisma.storeGrnRecord.findUnique({ where: { id: String(grnId) } });
    } else if (grnNumber && String(grnNumber).trim()) {
      grn = await prisma.storeGrnRecord.findUnique({ where: { grnNumber: String(grnNumber).trim() } });
    }

    if (grn) {
      const existingForGrn = await prisma.purchaseBill.findFirst({
        where: { OR: [{ grnId: grn.id }, { grnNumber: grn.grnNumber }] }
      });
      if (existingForGrn) {
        return res.status(409).json({
          success: false,
          message: `GRN ${grn.grnNumber} is already billed under Purchase Bill ${existingForGrn.billNumber}.`
        });
      }
    }

    const finalBillNumber = billNumber && String(billNumber).trim()
      ? String(billNumber).trim().toUpperCase()
      : await generateUniqueSequenceCode({
          model: 'purchaseBill',
          field: 'billNumber',
          prefix: `PB-${new Date().getFullYear()}-`,
          startSeq: 1,
          padLength: 4
        });

    const dupBill = await prisma.purchaseBill.findUnique({ where: { billNumber: finalBillNumber } });
    if (dupBill) {
      return res.status(409).json({
        success: false,
        message: `Purchase Bill "${finalBillNumber}" already exists. Please use a unique bill number.`
      });
    }

    const resolvedPoNumber = String(poNumber || grn?.poNumber || '').trim();
    const resolvedVendorName = String(vendorName || grn?.vendorName || 'Vendor').trim();
    const resolvedBillDate = billDate || new Date().toISOString().split('T')[0];
    const resolvedTerms = String(paymentTerms || '30 Days').trim();
    const resolvedDueDate = dueDate || computeDueDateFromTerms(resolvedBillDate, resolvedTerms);

    const grnTotalTax = grn
      ? (Number(grn.totalItemTax) || 0) +
        (Number(grn.transportationGstAmount) || 0) +
        (Number(grn.packingGstAmount) || 0)
      : 0;

    const resolvedTaxable = taxableAmount !== undefined && taxableAmount !== '' ? Number(taxableAmount) || 0 : Number(grn?.taxableSubtotal || 0);
    const resolvedTax = taxAmount !== undefined && taxAmount !== '' ? Number(taxAmount) || 0 : Math.round(grnTotalTax * 100) / 100;
    const resolvedTransport = Number(transportationCharges || grn?.transportationCharges || 0);
    const resolvedPacking = Number(packingCharges || grn?.packingCharges || 0);
    const resolvedRoundOff = Number(roundOff || grn?.roundOff || 0);
    const resolvedTotal =
      totalAmount !== undefined && totalAmount !== ''
        ? Number(totalAmount) || 0
        : grn?.grandTotal
        ? Number(grn.grandTotal)
        : Math.round((resolvedTaxable + resolvedTax + resolvedTransport + resolvedPacking + resolvedRoundOff) * 100) / 100;

    const approvalRequired = governance.approvalPolicy?.enabled !== false;
    const initialApprovalStatus = approvalRequired ? 'PENDING_APPROVAL' : 'APPROVED';

    const bill = await prisma.purchaseBill.create({
      data: {
        billNumber: finalBillNumber,
        vendorId: vendorId && UUID_REGEX.test(String(vendorId)) ? String(vendorId) : grn?.vendorId || null,
        vendorCode: String(vendorCode || '').trim().toUpperCase(),
        vendorName: resolvedVendorName,
        poId: poId && UUID_REGEX.test(String(poId)) ? String(poId) : grn?.poId || null,
        poNumber: resolvedPoNumber,
        projectId: String(projectId || grn?.projectId || '').trim(),
        grnId: grn?.id || null,
        grnNumber: grn?.grnNumber || String(grnNumber || '').trim(),
        gateEntryNo: String(gateEntryNo || grn?.grnNumber || 'Direct Bill').trim(),
        vendorInvoiceNo: String(vendorInvoiceNo || grn?.invoiceNo || '').trim(),
        vendorInvoiceDate:
          vendorInvoiceDate || (grn?.invoiceDate ? new Date(grn.invoiceDate).toISOString().split('T')[0] : ''),
        billDate: resolvedBillDate,
        items: Array.isArray(items) && items.length > 0 ? items : Array.isArray(grn?.items) ? grn.items : [],
        taxableAmount: resolvedTaxable,
        taxAmount: resolvedTax,
        transportationCharges: resolvedTransport,
        packingCharges: resolvedPacking,
        roundOff: resolvedRoundOff,
        totalAmount: resolvedTotal,
        paymentTerms: resolvedTerms,
        dueDate: resolvedDueDate,
        status: initialApprovalStatus,
        approvalStatus: initialApprovalStatus,
        approvedById: !approvalRequired ? req.user?.id || null : null,
        approvedByName: !approvalRequired ? actorName : '',
        approvedAt: !approvalRequired ? new Date() : null,
        paymentStatus: 'UNPAID',
        paidAmount: 0,
        tdsAmount: 0,
        balanceAmount: resolvedTotal,
        notes: String(notes || grn?.notes || '').trim(),
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      },
      include: { payments: true }
    });

    await logAuditEvent({
      req,
      action: 'PURCHASE_BILL_CREATED',
      module: 'purchase',
      entityId: bill.id,
      entityType: 'PurchaseBill',
      notes: `Purchase Bill ${bill.billNumber} created against PO ${bill.poNumber || 'Direct'} / GRN ${bill.grnNumber || '—'}.`
    });

    res.status(201).json({
      success: true,
      message: approvalRequired
        ? `All set! Purchase Bill ${bill.billNumber} created and sent for approval.`
        : `All set! Purchase Bill ${bill.billNumber} created and approved.`,
      bill: formatBill(bill)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/v1/purchase/bills/:id/approve
 * Approve or Reject a Purchase Bill based on Purchase Approval Governance.
 */
export const approveOrRejectBill = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { action = 'APPROVE', rejectionReason = '' } = req.body;
    const actorName = getActorName(req.user);

    const [existing, governance] = await Promise.all([
      prisma.purchaseBill.findUnique({ where: { id }, include: { payments: true } }),
      getPurchaseBillGovernance()
    ]);

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Purchase Bill not found.' });
    }

    if (!canUserApproveBill(req.user, governance.approvalPolicy)) {
      return res.status(403).json({
        success: false,
        message: 'You are not listed as an approver in Purchase Masters → Settings → Approval Policy.'
      });
    }

    const normalizedAction = String(action).toUpperCase();
    if (normalizedAction === 'REJECT' && !String(rejectionReason || '').trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a reason before rejecting this Purchase Bill.'
      });
    }

    const nextApprovalStatus = normalizedAction === 'REJECT' ? 'REJECTED' : 'APPROVED';
    const updated = await prisma.purchaseBill.update({
      where: { id },
      data: {
        approvalStatus: nextApprovalStatus,
        status: nextApprovalStatus,
        approvedById: req.user?.id || null,
        approvedByName: actorName,
        approvedAt: new Date(),
        rejectionReason: normalizedAction === 'REJECT' ? String(rejectionReason).trim() : '',
        updatedById: req.user?.id || null,
        updatedByName: actorName
      },
      include: { payments: { orderBy: { paymentDate: 'desc' } } }
    });

    await logAuditEvent({
      req,
      action: normalizedAction === 'REJECT' ? 'PURCHASE_BILL_REJECTED' : 'PURCHASE_BILL_APPROVED',
      module: 'purchase',
      entityId: updated.id,
      entityType: 'PurchaseBill',
      notes: `Purchase Bill ${updated.billNumber} ${nextApprovalStatus.toLowerCase()} by ${actorName}.`
    });

    res.status(200).json({
      success: true,
      message:
        normalizedAction === 'REJECT'
          ? `Purchase Bill ${updated.billNumber} marked as Rejected.`
          : `Great! Purchase Bill ${updated.billNumber} approved for payment.`,
      bill: formatBill(updated)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/purchase/bills/payments
 * Complete vendor payment transaction ledger across all Purchase Bills.
 */
export const getAllBillPayments = async (req, res, next) => {
  try {
    const payments = await prisma.purchaseBillPayment.findMany({
      include: {
        purchaseBill: {
          select: {
            id: true,
            billNumber: true,
            poNumber: true,
            grnNumber: true,
            projectId: true,
            vendorCode: true,
            vendorName: true,
            vendorInvoiceNo: true,
            totalAmount: true,
            paymentStatus: true
          }
        }
      },
      orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }]
    });

    res.status(200).json({
      success: true,
      count: payments.length,
      payments: payments.map((p) => ({
        ...p,
        _id: p.id,
        billNumber: p.purchaseBill?.billNumber || '',
        poNumber: p.purchaseBill?.poNumber || '',
        grnNumber: p.purchaseBill?.grnNumber || '',
        projectId: p.purchaseBill?.projectId || '',
        vendorCode: p.purchaseBill?.vendorCode || '',
        vendorName: p.purchaseBill?.vendorName || '',
        vendorInvoiceNo: p.purchaseBill?.vendorInvoiceNo || ''
      }))
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Helper: Recalculate PurchaseBill paidAmount, tdsAmount, balanceAmount, paymentStatus
 */
async function syncBillPaymentTotals(billId, actorId, actorName) {
  const bill = await prisma.purchaseBill.findUnique({
    where: { id: billId },
    include: { payments: { orderBy: { paymentDate: 'desc' } } }
  });
  if (!bill) return null;

  const paidAmount = Math.round(bill.payments.reduce((s, p) => s + (Number(p.amount) || 0), 0) * 100) / 100;
  const tdsAmount = Math.round(bill.payments.reduce((s, p) => s + (Number(p.tdsDeducted) || 0), 0) * 100) / 100;
  const settled = paidAmount + tdsAmount;
  const totalAmt = Number(bill.totalAmount || 0);
  const balanceAmount = Math.max(0, Math.round((totalAmt - settled) * 100) / 100);

  let paymentStatus = 'UNPAID';
  if (totalAmt > 0 && balanceAmount <= 1) paymentStatus = 'PAID';
  else if (settled > 0) paymentStatus = 'PARTIALLY_PAID';

  const updated = await prisma.purchaseBill.update({
    where: { id: billId },
    data: {
      paidAmount,
      tdsAmount,
      balanceAmount,
      paymentStatus,
      status: paymentStatus === 'PAID' ? 'PAID' : bill.approvalStatus,
      updatedById: actorId || null,
      updatedByName: actorName
    },
    include: { payments: { orderBy: { paymentDate: 'desc' } } }
  });
  return updated;
}

/**
 * POST /api/v1/purchase/bills/:id/payments
 * Records a vendor payment transaction against an APPROVED Purchase Bill.
 */
export const recordBillPayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const actorName = getActorName(req.user);
    const {
      paymentDate,
      amount = 0,
      tdsDeducted = 0,
      paymentMode = 'NEFT',
      referenceNo = '',
      bankName = '',
      receiptUrl = '',
      receiptName = '',
      remarks = ''
    } = req.body;

    const bill = await prisma.purchaseBill.findUnique({
      where: { id },
      include: { payments: true }
    });
    if (!bill) {
      return res.status(404).json({ success: false, message: 'Purchase Bill not found.' });
    }

    if (bill.approvalStatus !== 'APPROVED') {
      return res.status(400).json({
        success: false,
        message: 'Just a heads up: this Purchase Bill must be approved before recording any payment.'
      });
    }

    const payAmt = Math.max(0, Number(amount) || 0);
    const tdsAmt = Math.max(0, Number(tdsDeducted) || 0);
    if (payAmt + tdsAmt <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid payment amount greater than ₹0.'
      });
    }

    const alreadySettled = bill.payments.reduce(
      (s, p) => s + (Number(p.amount) || 0) + (Number(p.tdsDeducted) || 0),
      0
    );
    const remaining = Math.max(0, Number(bill.totalAmount || 0) - alreadySettled);
    if (payAmt + tdsAmt > remaining + 1) {
      return res.status(400).json({
        success: false,
        message: `Payment + TDS exceeds the remaining balance of ₹${remaining.toLocaleString('en-IN')}.`
      });
    }

    const transactionNumber = await generateUniqueSequenceCode({
      model: 'purchaseBillPayment',
      field: 'transactionNumber',
      prefix: `PB-PAY-${new Date().getFullYear()}-`,
      startSeq: 1,
      padLength: 4
    });

    const payment = await prisma.purchaseBillPayment.create({
      data: {
        transactionNumber,
        purchaseBillId: bill.id,
        paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
        amount: payAmt,
        tdsDeducted: tdsAmt,
        paymentMode: String(paymentMode || 'NEFT').toUpperCase(),
        referenceNo: String(referenceNo || '').trim(),
        bankName: String(bankName || '').trim(),
        receiptUrl: String(receiptUrl || '').trim(),
        receiptName: String(receiptName || '').trim(),
        remarks: String(remarks || '').trim(),
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    const updatedBill = await syncBillPaymentTotals(bill.id, req.user?.id, actorName);

    await logAuditEvent({
      req,
      action: 'PURCHASE_BILL_PAYMENT_RECORDED',
      module: 'purchase',
      entityId: payment.id,
      entityType: 'PurchaseBillPayment',
      notes: `Payment ${transactionNumber} (₹${payAmt.toLocaleString('en-IN')}, ${payment.paymentMode}) recorded against Bill ${bill.billNumber}.`
    });

    res.status(201).json({
      success: true,
      message: `All set! Payment ${transactionNumber} recorded against ${bill.billNumber}.`,
      payment: { ...payment, _id: payment.id },
      bill: formatBill(updatedBill)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/v1/purchase/bills/:id/payments/:paymentId
 */
export const deleteBillPayment = async (req, res, next) => {
  try {
    const { id, paymentId } = req.params;
    const actorName = getActorName(req.user);

    const existing = await prisma.purchaseBillPayment.findFirst({
      where: { id: paymentId, purchaseBillId: id }
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Payment transaction not found.' });
    }

    await prisma.purchaseBillPayment.delete({ where: { id: paymentId } });
    const updatedBill = await syncBillPaymentTotals(id, req.user?.id, actorName);

    await logAuditEvent({
      req,
      action: 'PURCHASE_BILL_PAYMENT_DELETED',
      module: 'purchase',
      entityId: paymentId,
      entityType: 'PurchaseBillPayment',
      notes: `Payment transaction ${existing.transactionNumber} deleted.`
    });

    res.status(200).json({
      success: true,
      message: `Payment transaction ${existing.transactionNumber} removed.`,
      bill: updatedBill ? formatBill(updatedBill) : null
    });
  } catch (error) {
    next(error);
  }
};
