import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';
import { generateUniqueSequenceCode } from '../../../utils/sequenceGenerator.js';
import { findInventoryItem } from '../utils/inventoryRevision.helper.js';

const getActorName = (user) => {
  if (!user) return 'Store Officer';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.fullName || user.email || 'Store Officer';
};

const getDcPrefix = async () => {
  try {
    const cfg = await prisma.storeMasterConfig.findFirst({ orderBy: { createdAt: 'asc' } });
    const policy = cfg?.prefixLockPolicy;
    if (policy && typeof policy === 'object' && policy.dcPrefix) {
      return String(policy.dcPrefix).trim().toUpperCase() || 'DC';
    }
  } catch {
    // Fallback to default
  }
  return 'DC';
};

const formatDc = (dc) => {
  if (!dc) return null;
  let computedStatus = dc.status || 'DISPATCHED';
  if (
    dc.dcType === 'RETURNABLE' &&
    computedStatus !== 'CLOSED' &&
    computedStatus !== 'RETURNED' &&
    dc.expectedReturnDate
  ) {
    const exp = new Date(dc.expectedReturnDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (!isNaN(exp.getTime()) && exp < today) {
      computedStatus = 'RETURN_OVERDUE';
    }
  }
  return {
    ...dc,
    _id: dc.id,
    challanNumber: dc.dcNumber,
    consigneeName: dc.vendorName,
    gstin: dc.vendorGstin,
    consigneeAddress: dc.vendorAddress,
    computedStatus
  };
};

export const getNextDcNumber = async (req, res, next) => {
  try {
    const dcPrefix = await getDcPrefix();
    const year = new Date().getFullYear();
    const nextDcNumber = await generateUniqueSequenceCode({
      model: 'storeDeliveryChallan',
      field: 'dcNumber',
      prefix: `${dcPrefix}-${year}-`,
      startSeq: 1,
      padLength: 4
    });

    res.status(200).json({
      success: true,
      dcPrefix,
      nextDcNumber
    });
  } catch (error) {
    next(error);
  }
};

export const getDeliveryChallans = async (req, res, next) => {
  try {
    const { dcType, status } = req.query;
    const where = {};
    if (dcType && dcType !== 'ALL') where.dcType = String(dcType).toUpperCase();
    if (status && status !== 'ALL') where.status = String(status).toUpperCase();

    const list = await prisma.storeDeliveryChallan.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });

    res.status(200).json({
      success: true,
      count: list.length,
      challans: list.map(formatDc)
    });
  } catch (error) {
    next(error);
  }
};

export const createDeliveryChallan = async (req, res, next) => {
  try {
    const actorName = getActorName(req.user);
    const {
      dcNumber: requestedDcNumber,
      challanNumber: altChallanNumber,
      dcType = 'RETURNABLE',
      challanDate,
      projectId = '',
      consigneeType = 'VENDOR',
      vendorId = null,
      vendorCode = '',
      vendorName,
      consigneeName,
      vendorGstin = '',
      gstin = '',
      vendorAddress = '',
      consigneeAddress = '',
      purpose = 'EXTERNAL_JOBWORK',
      expectedReturnDate = null,
      transporterName = '',
      vehicleNumber = '',
      eWayBillNumber = '',
      deductFromStock = false,
      notes = '',
      items: rawItems = []
    } = req.body || {};

    const resolvedVendorName = String(vendorName || consigneeName || '').trim();
    if (!resolvedVendorName) {
      return res.status(400).json({
        success: false,
        message: 'Please select a Vendor or Customer before creating a Delivery Challan.'
      });
    }

    const normalizedType = String(dcType).toUpperCase() === 'NON_RETURNABLE' ? 'NON_RETURNABLE' : 'RETURNABLE';
    const shouldDeductStock = Boolean(deductFromStock);

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please add at least one item to the Delivery Challan.'
      });
    }

    const normalizedItems = rawItems
      .map((it, idx) => {
        const qty = Number(it.qty ?? it.quantity ?? 0);
        const unitValueINR = Number(it.unitValueINR ?? it.rate ?? 0);
        const itemName = String(it.itemName || it.name || it.itemCode || '').trim();
        const itemCode = String(it.itemCode || itemName || `ITEM-${idx + 1}`).trim().toUpperCase();
        const description = String(it.description || '').trim();
        return {
          inventoryItemId: it.inventoryItemId || null,
          itemCode,
          itemName: itemName || itemCode,
          description:
            description &&
            description.toLowerCase() !== itemCode.toLowerCase() &&
            description.toLowerCase() !== itemName.toLowerCase()
              ? description
              : '',
          hsn: String(it.hsn || it.hsnCode || '8479').trim(),
          uom: String(it.uom || it.baseUom || 'Nos').trim(),
          qty,
          returnedQty: 0,
          unitValueINR: isNaN(unitValueINR) ? 0 : unitValueINR,
          lineTotalINR: Math.round((isNaN(qty) ? 0 : qty) * (isNaN(unitValueINR) ? 0 : unitValueINR) * 100) / 100,
          remarks: String(it.remarks || '').trim()
        };
      })
      .filter((it) => it.qty > 0 && (it.itemName || it.itemCode));

    if (normalizedItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Every line item needs an item name and a quantity greater than 0.'
      });
    }

    // Layer 1 & 2: Collision-free DC number generation + explicit duplicate check
    let dcNumber = String(requestedDcNumber || altChallanNumber || '').trim().toUpperCase();
    if (!dcNumber) {
      const dcPrefix = await getDcPrefix();
      dcNumber = await generateUniqueSequenceCode({
        model: 'storeDeliveryChallan',
        field: 'dcNumber',
        prefix: `${dcPrefix}-${new Date().getFullYear()}-`,
        startSeq: 1,
        padLength: 4
      });
    } else {
      const existing = await prisma.storeDeliveryChallan.findUnique({ where: { dcNumber } });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `Delivery Challan "${dcNumber}" already exists. Please use a different challan number.`
        });
      }
    }

    const totalValueINR =
      Math.round(normalizedItems.reduce((sum, it) => sum + (Number(it.lineTotalINR) || 0), 0) * 100) / 100;

    const parsedChallanDate = challanDate ? new Date(challanDate) : new Date();
    const parsedExpectedReturn =
      normalizedType === 'RETURNABLE' && expectedReturnDate ? new Date(expectedReturnDate) : null;

    // Atomic creation + optional stock check & deduction
    const created = await prisma.$transaction(async (tx) => {
      if (shouldDeductStock) {
        // Aggregate required quantities per item so duplicate rows are checked accurately
        const requiredByKey = new Map();
        for (const it of normalizedItems) {
          const key = it.inventoryItemId || it.itemCode;
          const prev = requiredByKey.get(key) || {
            inventoryItemId: it.inventoryItemId,
            itemCode: it.itemCode,
            itemName: it.itemName,
            uom: it.uom,
            qty: 0
          };
          prev.qty += Number(it.qty || 0);
          requiredByKey.set(key, prev);
        }

        const shortfalls = [];
        const matchedInventory = [];

        for (const reqItem of requiredByKey.values()) {
          let inv = null;
          if (reqItem.inventoryItemId) {
            inv = await tx.inventoryItem.findUnique({ where: { id: reqItem.inventoryItemId } }).catch(() => null);
          }
          if (!inv && reqItem.itemCode) {
            inv = await findInventoryItem(tx, reqItem.itemCode, reqItem.revision).catch(() => null);
          }

          if (!inv) {
            shortfalls.push(`${reqItem.itemName} (Not found in Store Inventory)`);
            continue;
          }

          const avail = Number(inv.acceptedQty || 0);
          if (avail < reqItem.qty) {
            shortfalls.push(`${inv.itemName} (Requested: ${reqItem.qty} ${reqItem.uom}, Available: ${avail} ${inv.baseUom || reqItem.uom})`);
            continue;
          }

          matchedInventory.push({ inv, deductQty: reqItem.qty });
        }

        if (shortfalls.length > 0) {
          const err = new Error(`Not enough Store stock to create this Delivery Challan: ${shortfalls.join('; ')}.`);
          err.statusCode = 400;
          err.isOperational = true;
          throw err;
        }

        // Deduct from Store stock
        for (const entry of matchedInventory) {
          await tx.inventoryItem.update({
            where: { id: entry.inv.id },
            data: {
              acceptedQty: Math.max(0, Number(entry.inv.acceptedQty || 0) - entry.deductQty),
              issuedQty: Number(entry.inv.issuedQty || 0) + entry.deductQty,
              updatedById: req.user?.id || null,
              updatedByName: actorName
            }
          });
        }
      }

      const safeVendorId =
        vendorId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(vendorId))
          ? String(vendorId)
          : null;

      return tx.storeDeliveryChallan.create({
        data: {
          dcNumber,
          dcType: normalizedType,
          challanDate: isNaN(parsedChallanDate.getTime()) ? new Date() : parsedChallanDate,
          projectId: String(projectId || '').trim(),
          consigneeType: String(consigneeType || 'VENDOR').toUpperCase() === 'CUSTOMER' ? 'CUSTOMER' : 'VENDOR',
          vendorId: safeVendorId,
          vendorCode: String(vendorCode || '').trim(),
          vendorName: resolvedVendorName,
          vendorGstin: String(vendorGstin || gstin || '').trim(),
          vendorAddress: String(vendorAddress || consigneeAddress || '').trim(),
          purpose: String(purpose || 'EXTERNAL_JOBWORK').trim(),
          expectedReturnDate:
            parsedExpectedReturn && !isNaN(parsedExpectedReturn.getTime()) ? parsedExpectedReturn : null,
          transporterName: String(transporterName || '').trim(),
          vehicleNumber: String(vehicleNumber || '').trim().toUpperCase(),
          eWayBillNumber: String(eWayBillNumber || '').trim(),
          deductFromStock: shouldDeductStock,
          stockDeducted: shouldDeductStock,
          totalValueINR,
          status: 'DISPATCHED',
          items: normalizedItems,
          returnHistory: [],
          notes: String(notes || '').trim(),
          createdById: req.user?.id || null,
          createdByName: actorName,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
    });

    await logAuditEvent({
      req,
      action: 'DC_CREATED',
      module: 'store',
      entityId: created.id,
      entityType: 'StoreDeliveryChallan',
      notes: `Delivery Challan ${created.dcNumber} (${created.dcType}) created for ${created.vendorName}${
        shouldDeductStock ? ' with Store stock deduction' : ' without stock deduction'
      }.`
    });

    res.status(201).json({
      success: true,
      message: `All set! Delivery Challan ${created.dcNumber} created${shouldDeductStock ? ' and Store stock updated' : ''}.`,
      challan: formatDc(created)
    });
  } catch (error) {
    if (error?.isOperational && error?.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

export const markDcReturned = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { returnNotes = '', returnedItems } = req.body || {};
    const actorName = getActorName(req.user);

    const dc = await prisma.storeDeliveryChallan.findUnique({ where: { id } });
    if (!dc) {
      return res.status(404).json({ success: false, message: 'Delivery Challan not found.' });
    }

    if (dc.dcType !== 'RETURNABLE') {
      return res.status(400).json({
        success: false,
        message: 'Only Returnable Delivery Challans (RDC) can be marked as returned.'
      });
    }

    if (dc.status === 'CLOSED') {
      return res.status(400).json({
        success: false,
        message: `Delivery Challan ${dc.dcNumber} is already closed.`
      });
    }

    const existingItems = Array.isArray(dc.items) ? dc.items : [];
    const existingHistory = Array.isArray(dc.returnHistory) ? dc.returnHistory : [];

    const result = await prisma.$transaction(async (tx) => {
      const returnLogEntries = [];
      let totalReturnedNow = 0;

      const updatedItems = existingItems.map((it, idx) => {
        const dispatchedQty = Number(it.qty || 0);
        const alreadyReturned = Number(it.returnedQty || 0);
        const remaining = Math.max(0, dispatchedQty - alreadyReturned);

        let delta = remaining;
        if (Array.isArray(returnedItems) && returnedItems.length > 0) {
          const match = returnedItems.find(
            (r) =>
              (r.index !== undefined && Number(r.index) === idx) ||
              (r.itemCode && String(r.itemCode).toUpperCase() === String(it.itemCode || '').toUpperCase())
          );
          delta = match ? Math.min(remaining, Math.max(0, Number(match.returnQty ?? match.qty ?? 0))) : 0;
        }

        if (delta > 0) {
          totalReturnedNow += delta;
          returnLogEntries.push({
            itemCode: it.itemCode,
            itemName: it.itemName,
            returnedQty: delta,
            uom: it.uom || 'Nos'
          });
        }

        return {
          ...it,
          returnedQty: alreadyReturned + delta
        };
      });

      if (totalReturnedNow <= 0) {
        const err = new Error('Please enter a return quantity greater than 0 for at least one item.');
        err.statusCode = 400;
        err.isOperational = true;
        throw err;
      }

      // Restore returned quantities back to Store stock if stock was deducted on dispatch
      if (dc.stockDeducted) {
        for (const entry of returnLogEntries) {
          const origItem = existingItems.find((x) => x.itemCode === entry.itemCode);
          let inv = null;
          if (origItem?.inventoryItemId) {
            inv = await tx.inventoryItem.findUnique({ where: { id: origItem.inventoryItemId } }).catch(() => null);
          }
          if (!inv && entry.itemCode) {
            inv = await findInventoryItem(tx, entry.itemCode, origItem?.revision).catch(() => null);
          }
          if (inv) {
            await tx.inventoryItem.update({
              where: { id: inv.id },
              data: {
                acceptedQty: Number(inv.acceptedQty || 0) + entry.returnedQty,
                issuedQty: Math.max(0, Number(inv.issuedQty || 0) - entry.returnedQty),
                updatedById: req.user?.id || null,
                updatedByName: actorName
              }
            });
          }
        }
      }

      const allReturned = updatedItems.every((it) => Number(it.returnedQty || 0) >= Number(it.qty || 0));
      const nextStatus = allReturned ? 'CLOSED' : 'PARTIALLY_RETURNED';

      const nextHistory = [
        ...existingHistory,
        {
          returnedAt: new Date().toISOString(),
          returnedByName: actorName,
          notes: String(returnNotes || '').trim(),
          items: returnLogEntries
        }
      ];

      return tx.storeDeliveryChallan.update({
        where: { id },
        data: {
          items: updatedItems,
          returnHistory: nextHistory,
          returnNotes: String(returnNotes || '').trim() || dc.returnNotes,
          status: nextStatus,
          returnedAt: allReturned ? new Date() : dc.returnedAt,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
    });

    await logAuditEvent({
      req,
      action: 'DC_RETURNED',
      module: 'store',
      entityId: result.id,
      entityType: 'StoreDeliveryChallan',
      notes: `Return inward logged for ${result.dcNumber} (Status: ${result.status})${
        dc.stockDeducted ? ' — returned qty restored to Store stock.' : '.'
      }`
    });

    res.status(200).json({
      success: true,
      message:
        result.status === 'CLOSED'
          ? `All set! ${result.dcNumber} marked fully returned and closed${dc.stockDeducted ? ' (Store stock restored)' : ''}.`
          : `All set! Partial return logged for ${result.dcNumber}${dc.stockDeducted ? ' (Store stock updated)' : ''}.`,
      challan: formatDc(result)
    });
  } catch (error) {
    if (error?.isOperational && error?.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

export const deleteDeliveryChallan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const actorName = getActorName(req.user);

    const dc = await prisma.storeDeliveryChallan.findUnique({ where: { id } });
    if (!dc) {
      return res.status(404).json({ success: false, message: 'Delivery Challan not found.' });
    }

    await prisma.$transaction(async (tx) => {
      // Restore unreturned stock if stock was deducted
      if (dc.stockDeducted && dc.status !== 'CLOSED') {
        const items = Array.isArray(dc.items) ? dc.items : [];
        for (const it of items) {
          const unreturned = Math.max(0, Number(it.qty || 0) - Number(it.returnedQty || 0));
          if (unreturned <= 0) continue;

          let inv = null;
          if (it.inventoryItemId) {
            inv = await tx.inventoryItem.findUnique({ where: { id: it.inventoryItemId } }).catch(() => null);
          }
          if (!inv && it.itemCode) {
            inv = await findInventoryItem(tx, it.itemCode, it.revision).catch(() => null);
          }
          if (inv) {
            await tx.inventoryItem.update({
              where: { id: inv.id },
              data: {
                acceptedQty: Number(inv.acceptedQty || 0) + unreturned,
                issuedQty: Math.max(0, Number(inv.issuedQty || 0) - unreturned),
                updatedById: req.user?.id || null,
                updatedByName: actorName
              }
            });
          }
        }
      }

      await tx.storeDeliveryChallan.delete({ where: { id } });
    });

    await logAuditEvent({
      req,
      action: 'DC_DELETED',
      module: 'store',
      entityId: dc.id,
      entityType: 'StoreDeliveryChallan',
      notes: `Delivery Challan ${dc.dcNumber} deleted by ${actorName}.`
    });

    res.status(200).json({
      success: true,
      message: `All set! Delivery Challan ${dc.dcNumber} removed.`
    });
  } catch (error) {
    next(error);
  }
};
