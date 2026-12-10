import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';
import { generateUniqueSequenceCode } from '../../../utils/sequenceGenerator.js';

const getActorName = (user) => {
  if (!user) return 'System';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'System';
};

const addMonths = (dateInput, months) => {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return new Date();
  const next = new Date(d);
  next.setMonth(next.getMonth() + (Number(months) || 12));
  return next;
};

const computeWarrantyStatus = (warrantyEndDate, amcStatus = 'NONE') => {
  const now = new Date();
  const end = new Date(warrantyEndDate);
  const diffMs = end.getTime() - now.getTime();
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  let status = 'ACTIVE';
  if (daysRemaining < 0) status = amcStatus === 'ACTIVE' ? 'AMC_COVERED' : 'EXPIRED';
  else if (daysRemaining <= 30) status = 'EXPIRING_SOON';
  return { status, daysRemaining };
};

// =========================================================================
// MACHINE WARRANTIES (POST-COMMISSIONING PER WORK ORDER)
// =========================================================================

export const getWarranties = async (req, res, next) => {
  try {
    const { projectId, search } = req.query;
    const where = {};
    if (projectId) where.projectId = String(projectId).trim().toUpperCase();
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { warrantyNumber: { contains: q, mode: 'insensitive' } },
        { projectId: { contains: q, mode: 'insensitive' } },
        { customerCode: { contains: q, mode: 'insensitive' } },
        { customerName: { contains: q, mode: 'insensitive' } },
        { machineModel: { contains: q, mode: 'insensitive' } },
        { machineSerialNo: { contains: q, mode: 'insensitive' } }
      ];
    }

    const [warranties, tickets] = await Promise.all([
      prisma.machineWarranty.findMany({
        where,
        orderBy: { commissioningDate: 'desc' }
      }),
      prisma.serviceTicket.findMany({
        select: { id: true, projectId: true, capaStatus: true, status: true }
      })
    ]);

    const capaByProject = {};
    tickets.forEach((t) => {
      const key = String(t.projectId || '').toUpperCase();
      if (!capaByProject[key]) capaByProject[key] = { total: 0, open: 0 };
      capaByProject[key].total += 1;
      const closed = t.capaStatus === 'VERIFIED_CLOSED' || t.status === 'RESOLVED_CLOSED';
      if (!closed) capaByProject[key].open += 1;
    });

    const enriched = warranties.map((w) => {
      const { status, daysRemaining } = computeWarrantyStatus(w.warrantyEndDate, w.amcStatus);
      const counts = capaByProject[String(w.projectId || '').toUpperCase()] || { total: 0, open: 0 };
      return {
        ...w,
        _id: w.id,
        computedStatus: status,
        daysRemaining,
        totalCapas: counts.total,
        openCapas: counts.open
      };
    });

    res.status(200).json({
      success: true,
      count: enriched.length,
      warranties: enriched
    });
  } catch (error) {
    next(error);
  }
};

const normalizeMachines = (machines, fallback = {}) => {
  if (Array.isArray(machines) && machines.length > 0) {
    return machines
      .map((m) => {
        const commDate = m?.commissioningDate ? new Date(m.commissioningDate) : new Date(fallback.commissioningDate || Date.now());
        const months = Math.max(1, Number(m?.warrantyMonths || fallback.warrantyMonths) || 12);
        const endDate = m?.warrantyEndDate ? new Date(m.warrantyEndDate) : addMonths(commDate, months);
        return {
          machineModel: String(m?.machineModel || '').trim(),
          machineSerialNo: String(m?.machineSerialNo || '').trim(),
          commissioningDate: commDate.toISOString(),
          warrantyMonths: months,
          warrantyEndDate: endDate.toISOString(),
          remarks: String(m?.remarks || '').trim()
        };
      })
      .filter((m) => m.machineModel || m.machineSerialNo);
  }
  if (fallback.machineModel || fallback.machineSerialNo) {
    const commDate = fallback.commissioningDate ? new Date(fallback.commissioningDate) : new Date();
    const months = Math.max(1, Number(fallback.warrantyMonths) || 12);
    return [
      {
        machineModel: String(fallback.machineModel || '').trim(),
        machineSerialNo: String(fallback.machineSerialNo || '').trim(),
        commissioningDate: commDate.toISOString(),
        warrantyMonths: months,
        warrantyEndDate: addMonths(commDate, months).toISOString(),
        remarks: ''
      }
    ];
  }
  return [];
};

export const createWarranty = async (req, res, next) => {
  try {
    const actorName = getActorName(req.user);
    const {
      projectId,
      customerCode = '',
      customerName = '',
      machineModel = '',
      machineSerialNo = '',
      machines = [],
      commissioningDate,
      warrantyMonths = 12,
      warrantyStartDate,
      warrantyEndDate,
      coverageTerms = '',
      amcStatus = 'NONE',
      notes = ''
    } = req.body;

    const cleanProjectId = String(projectId || '').trim().toUpperCase();
    if (!cleanProjectId) {
      return res.status(400).json({
        success: false,
        message: 'Please select a Work Order to register warranty.'
      });
    }

    const commDate = commissioningDate ? new Date(commissioningDate) : new Date();
    const startDate = warrantyStartDate ? new Date(warrantyStartDate) : commDate;
    const months = Math.max(1, Number(warrantyMonths) || 12);
    const cleanMachines = normalizeMachines(machines, {
      machineModel,
      machineSerialNo,
      commissioningDate: startDate,
      warrantyMonths: months
    });

    const summaryModel =
      cleanMachines.length > 0
        ? cleanMachines.map((m) => m.machineModel).filter(Boolean).join(', ') || String(machineModel).trim()
        : String(machineModel).trim();
    const summarySerial =
      cleanMachines.length > 0
        ? cleanMachines.map((m) => m.machineSerialNo).filter(Boolean).join(', ') || String(machineSerialNo).trim()
        : String(machineSerialNo).trim();

    let endDate = warrantyEndDate ? new Date(warrantyEndDate) : addMonths(startDate, months);
    if (!warrantyEndDate && cleanMachines.length > 0) {
      const latestMs = Math.max(...cleanMachines.map((m) => new Date(m.warrantyEndDate).getTime()));
      if (!Number.isNaN(latestMs)) endDate = new Date(latestMs);
    }

    const warrantyNumber = await generateUniqueSequenceCode({
      model: 'machineWarranty',
      field: 'warrantyNumber',
      prefix: `WRT-${new Date().getFullYear()}-`,
      startSeq: 1,
      padLength: 4
    });

    const warranty = await prisma.machineWarranty.create({
      data: {
        warrantyNumber,
        projectId: cleanProjectId,
        customerCode: String(customerCode).trim().toUpperCase(),
        customerName: String(customerName).trim() || 'Customer',
        machineModel: summaryModel,
        machineSerialNo: summarySerial,
        machines: cleanMachines,
        commissioningDate: commDate,
        warrantyMonths: months,
        warrantyStartDate: startDate,
        warrantyEndDate: endDate,
        coverageTerms: String(coverageTerms).trim(),
        amcStatus: String(amcStatus || 'NONE').toUpperCase(),
        notes: String(notes).trim(),
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'WARRANTY_REGISTERED',
      module: 'after-sales',
      entityId: warranty.id,
      entityType: 'MachineWarranty',
      notes: `Warranty ${warrantyNumber} registered for Work Order ${cleanProjectId} (${cleanMachines.length || 1} machine(s)).`
    });

    res.status(201).json({
      success: true,
      message: `All set! Warranty ${warrantyNumber} registered for ${cleanProjectId}.`,
      warranty: { ...warranty, _id: warranty.id }
    });
  } catch (error) {
    next(error);
  }
};

export const updateWarranty = async (req, res, next) => {
  try {
    const { id } = req.params;
    const actorName = getActorName(req.user);

    const existing = await prisma.machineWarranty.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'We could not find that warranty record.' });
    }

    const {
      customerCode,
      customerName,
      machineModel,
      machineSerialNo,
      machines,
      commissioningDate,
      warrantyMonths,
      warrantyStartDate,
      warrantyEndDate,
      coverageTerms,
      amcStatus,
      notes
    } = req.body;

    const nextStart = warrantyStartDate ? new Date(warrantyStartDate) : existing.warrantyStartDate;
    const nextMonths = warrantyMonths !== undefined ? Math.max(1, Number(warrantyMonths) || 12) : existing.warrantyMonths;
    const cleanMachines =
      Array.isArray(machines)
        ? normalizeMachines(machines, {
            machineModel: machineModel ?? existing.machineModel,
            machineSerialNo: machineSerialNo ?? existing.machineSerialNo,
            commissioningDate: nextStart,
            warrantyMonths: nextMonths
          })
        : existing.machines;

    let nextEnd = warrantyEndDate
      ? new Date(warrantyEndDate)
      : warrantyStartDate || warrantyMonths !== undefined
      ? addMonths(nextStart, nextMonths)
      : existing.warrantyEndDate;

    if (!warrantyEndDate && Array.isArray(cleanMachines) && cleanMachines.length > 0) {
      const latestMs = Math.max(...cleanMachines.map((m) => new Date(m.warrantyEndDate).getTime()));
      if (!Number.isNaN(latestMs)) nextEnd = new Date(latestMs);
    }

    const summaryModel =
      Array.isArray(cleanMachines) && cleanMachines.length > 0
        ? cleanMachines.map((m) => m.machineModel).filter(Boolean).join(', ')
        : machineModel !== undefined
        ? String(machineModel).trim()
        : existing.machineModel;
    const summarySerial =
      Array.isArray(cleanMachines) && cleanMachines.length > 0
        ? cleanMachines.map((m) => m.machineSerialNo).filter(Boolean).join(', ')
        : machineSerialNo !== undefined
        ? String(machineSerialNo).trim()
        : existing.machineSerialNo;

    const updated = await prisma.machineWarranty.update({
      where: { id },
      data: {
        ...(customerCode !== undefined ? { customerCode: String(customerCode).trim().toUpperCase() } : {}),
        ...(customerName !== undefined ? { customerName: String(customerName).trim() } : {}),
        machineModel: summaryModel,
        machineSerialNo: summarySerial,
        machines: cleanMachines || [],
        ...(commissioningDate ? { commissioningDate: new Date(commissioningDate) } : {}),
        warrantyMonths: nextMonths,
        warrantyStartDate: nextStart,
        warrantyEndDate: nextEnd,
        ...(coverageTerms !== undefined ? { coverageTerms: String(coverageTerms).trim() } : {}),
        ...(amcStatus !== undefined ? { amcStatus: String(amcStatus).toUpperCase() } : {}),
        ...(notes !== undefined ? { notes: String(notes).trim() } : {}),
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'WARRANTY_UPDATED',
      module: 'after-sales',
      entityId: updated.id,
      entityType: 'MachineWarranty',
      notes: `Warranty ${updated.warrantyNumber} updated.`
    });

    res.status(200).json({
      success: true,
      message: `Great! Warranty ${updated.warrantyNumber} updated.`,
      warranty: { ...updated, _id: updated.id }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteWarranty = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.machineWarranty.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'We could not find that warranty record.' });
    }

    await prisma.machineWarranty.delete({ where: { id } });

    await logAuditEvent({
      req,
      action: 'WARRANTY_DELETED',
      module: 'after-sales',
      entityId: id,
      entityType: 'MachineWarranty',
      notes: `Warranty ${existing.warrantyNumber} (${existing.projectId}) deleted.`
    });

    res.status(200).json({
      success: true,
      message: `Warranty ${existing.warrantyNumber} removed.`
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// CUSTOMER COMPLAINTS & CAPA REGISTER
// =========================================================================

export const getServiceTickets = async (req, res, next) => {
  try {
    const { projectId, status, capaStatus, serviceType, complaintCategory, severity } = req.query;
    const where = {};
    if (projectId) where.projectId = String(projectId).trim().toUpperCase();
    if (status) where.status = String(status);
    if (capaStatus) where.capaStatus = String(capaStatus);
    if (serviceType) where.serviceType = String(serviceType);
    if (complaintCategory) where.complaintCategory = String(complaintCategory);
    if (severity) where.severity = String(severity);

    const tickets = await prisma.serviceTicket.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });

    res.status(200).json({
      success: true,
      count: tickets.length,
      tickets: tickets.map((t) => ({ ...t, _id: t.id }))
    });
  } catch (error) {
    next(error);
  }
};

export const createServiceTicket = async (req, res, next) => {
  try {
    const actorName = getActorName(req.user);
    const {
      projectId,
      customerCode = '',
      customerName = '',
      machineModel = '',
      machineSerialNo = '',
      serviceType = 'WARRANTY_CLAIM',
      complaintCategory = 'MECHANICAL',
      title,
      description = '',
      severity = 'MEDIUM',
      warrantyStatus,
      fieldEngineerName = '',
      reportedDate,
      containmentAction = '',
      rootCauseAnalysis = '',
      correctiveAction = '',
      preventiveAction = '',
      capaOwnerName = '',
      targetClosureDate,
      verificationNotes = '',
      capaStatus = 'OPEN',
      reportDocuments = []
    } = req.body;

    const cleanProjectId = String(projectId || '').trim().toUpperCase();
    if (!cleanProjectId) {
      return res.status(400).json({
        success: false,
        message: 'Please select a Work Order before logging a complaint & CAPA.'
      });
    }
    if (!title || !String(title).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Complaint title is required.'
      });
    }

    // Auto-resolve warranty status from MachineWarranty if registered
    const linkedWarranty = await prisma.machineWarranty.findFirst({
      where: { projectId: cleanProjectId },
      orderBy: { warrantyEndDate: 'desc' }
    });

    let resolvedWarrantyStatus = warrantyStatus || 'OUT_OF_WARRANTY';
    if (!warrantyStatus && linkedWarranty) {
      const { status } = computeWarrantyStatus(linkedWarranty.warrantyEndDate, linkedWarranty.amcStatus);
      resolvedWarrantyStatus =
        status === 'AMC_COVERED'
          ? 'AMC_COVERED'
          : status === 'EXPIRED'
          ? 'OUT_OF_WARRANTY'
          : 'UNDER_WARRANTY';
    }

    const year = new Date().getFullYear();
    const [ticketNumber, capaNumber] = await Promise.all([
      generateUniqueSequenceCode({
        model: 'serviceTicket',
        field: 'ticketNumber',
        prefix: `TKT-${year}-`,
        startSeq: 1,
        padLength: 4
      }),
      generateUniqueSequenceCode({
        model: 'serviceTicket',
        field: 'capaNumber',
        prefix: `CAPA-${year}-`,
        startSeq: 1,
        padLength: 4
      })
    ]);

    const normalizedCapaStatus = String(capaStatus || 'OPEN').toUpperCase();
    const derivedTicketStatus =
      normalizedCapaStatus === 'VERIFIED_CLOSED'
        ? 'RESOLVED_CLOSED'
        : normalizedCapaStatus === 'OPEN'
        ? 'OPEN'
        : 'IN_PROGRESS';

    const ticket = await prisma.serviceTicket.create({
      data: {
        ticketNumber,
        capaNumber,
        projectId: cleanProjectId,
        customerCode: String(customerCode || linkedWarranty?.customerCode || '').trim().toUpperCase(),
        customerName: String(customerName || linkedWarranty?.customerName || 'Customer').trim(),
        machineModel: String(machineModel || linkedWarranty?.machineModel || '').trim(),
        machineSerialNo: String(machineSerialNo || '').trim(),
        warrantyId: linkedWarranty?.id || null,
        serviceType: String(serviceType || 'WARRANTY_CLAIM').toUpperCase(),
        complaintCategory: String(complaintCategory || 'MECHANICAL').toUpperCase(),
        title: String(title).trim(),
        description: String(description || '').trim(),
        severity: String(severity || 'MEDIUM').toUpperCase(),
        status: derivedTicketStatus,
        warrantyStatus: resolvedWarrantyStatus,
        fieldEngineerName: String(fieldEngineerName || capaOwnerName || '').trim(),
        reportedDate: reportedDate ? new Date(reportedDate) : new Date(),
        containmentAction: String(containmentAction || '').trim(),
        rootCauseAnalysis: String(rootCauseAnalysis || '').trim(),
        correctiveAction: String(correctiveAction || '').trim(),
        preventiveAction: String(preventiveAction || '').trim(),
        capaOwnerName: String(capaOwnerName || fieldEngineerName || '').trim(),
        targetClosureDate: targetClosureDate ? new Date(targetClosureDate) : null,
        verificationNotes: String(verificationNotes || '').trim(),
        capaStatus: normalizedCapaStatus,
        reportDocuments: Array.isArray(reportDocuments) ? reportDocuments : [],
        resolvedAt: normalizedCapaStatus === 'VERIFIED_CLOSED' ? new Date() : null,
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'COMPLAINT_CAPA_CREATED',
      module: 'after-sales',
      entityId: ticket.id,
      entityType: 'ServiceTicket',
      notes: `Complaint & CAPA ${capaNumber} (${ticketNumber}) logged for Work Order ${cleanProjectId}.`
    });

    res.status(201).json({
      success: true,
      message: `All set! Complaint & CAPA ${capaNumber} logged for ${cleanProjectId}.`,
      ticket: { ...ticket, _id: ticket.id }
    });
  } catch (error) {
    next(error);
  }
};

export const updateTicketStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const actorName = getActorName(req.user);

    const existing = await prisma.serviceTicket.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'We could not find that complaint / CAPA record.' });
    }

    const {
      title,
      description,
      machineModel,
      machineSerialNo,
      serviceType,
      complaintCategory,
      severity,
      warrantyStatus,
      status,
      capaStatus,
      resolutionNotes,
      fieldEngineerName,
      reportedDate,
      containmentAction,
      rootCauseAnalysis,
      correctiveAction,
      preventiveAction,
      capaOwnerName,
      targetClosureDate,
      verificationNotes,
      reportDocuments
    } = req.body;

    const nextCapaStatus = capaStatus ? String(capaStatus).toUpperCase() : existing.capaStatus;
    const nextTicketStatus = status
      ? String(status).toUpperCase()
      : nextCapaStatus === 'VERIFIED_CLOSED'
      ? 'RESOLVED_CLOSED'
      : nextCapaStatus === 'OPEN'
      ? 'OPEN'
      : 'IN_PROGRESS';

    const ticket = await prisma.serviceTicket.update({
      where: { id },
      data: {
        ...(title !== undefined ? { title: String(title).trim() } : {}),
        ...(description !== undefined ? { description: String(description).trim() } : {}),
        ...(machineModel !== undefined ? { machineModel: String(machineModel).trim() } : {}),
        ...(machineSerialNo !== undefined ? { machineSerialNo: String(machineSerialNo).trim() } : {}),
        ...(serviceType !== undefined ? { serviceType: String(serviceType).toUpperCase() } : {}),
        ...(complaintCategory !== undefined ? { complaintCategory: String(complaintCategory).toUpperCase() } : {}),
        ...(severity !== undefined ? { severity: String(severity).toUpperCase() } : {}),
        ...(warrantyStatus !== undefined ? { warrantyStatus: String(warrantyStatus).toUpperCase() } : {}),
        status: nextTicketStatus,
        capaStatus: nextCapaStatus,
        ...(resolutionNotes !== undefined ? { resolutionNotes: String(resolutionNotes).trim() } : {}),
        ...(fieldEngineerName !== undefined ? { fieldEngineerName: String(fieldEngineerName).trim() } : {}),
        ...(reportedDate ? { reportedDate: new Date(reportedDate) } : {}),
        ...(containmentAction !== undefined ? { containmentAction: String(containmentAction).trim() } : {}),
        ...(rootCauseAnalysis !== undefined ? { rootCauseAnalysis: String(rootCauseAnalysis).trim() } : {}),
        ...(correctiveAction !== undefined ? { correctiveAction: String(correctiveAction).trim() } : {}),
        ...(preventiveAction !== undefined ? { preventiveAction: String(preventiveAction).trim() } : {}),
        ...(capaOwnerName !== undefined ? { capaOwnerName: String(capaOwnerName).trim() } : {}),
        ...(targetClosureDate !== undefined
          ? { targetClosureDate: targetClosureDate ? new Date(targetClosureDate) : null }
          : {}),
        ...(verificationNotes !== undefined ? { verificationNotes: String(verificationNotes).trim() } : {}),
        ...(Array.isArray(reportDocuments) ? { reportDocuments } : {}),
        ...(nextTicketStatus === 'RESOLVED_CLOSED' || nextCapaStatus === 'VERIFIED_CLOSED'
          ? { resolvedAt: existing.resolvedAt || new Date() }
          : { resolvedAt: null }),
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    await logAuditEvent({
      req,
      action: 'COMPLAINT_CAPA_UPDATED',
      module: 'after-sales',
      entityId: ticket.id,
      entityType: 'ServiceTicket',
      notes: `CAPA ${ticket.capaNumber || ticket.ticketNumber} updated (${nextCapaStatus}).`
    });

    res.status(200).json({
      success: true,
      message: `Great! ${ticket.capaNumber || ticket.ticketNumber} updated successfully.`,
      ticket: { ...ticket, _id: ticket.id }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteServiceTicket = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.serviceTicket.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'We could not find that complaint / CAPA record.' });
    }

    await prisma.serviceTicket.delete({ where: { id } });

    await logAuditEvent({
      req,
      action: 'COMPLAINT_CAPA_DELETED',
      module: 'after-sales',
      entityId: id,
      entityType: 'ServiceTicket',
      notes: `Complaint & CAPA ${existing.capaNumber || existing.ticketNumber} deleted.`
    });

    res.status(200).json({
      success: true,
      message: `${existing.capaNumber || existing.ticketNumber} removed.`
    });
  } catch (error) {
    next(error);
  }
};
