import { prisma } from '../../../config/db.config.js';
import { buildWorkOrdersExcelBuffer } from '../services/projectExcelExport.service.js';

const fetchExportContextForProjects = async (projects) => {
  if (!projects || projects.length === 0) {
    return {
      customerPoMap: new Map(),
      bomMap: new Map(),
      ecoMap: new Map(),
      purchaseOrderMap: new Map(),
      serviceTicketMap: new Map()
    };
  }

  const projectIdKeys = Array.from(
    new Set(projects.flatMap((p) => [p.projectId, p.workOrderNumber]).filter(Boolean))
  );
  const customerPoIds = Array.from(new Set(projects.map((p) => p.customerPoId).filter(Boolean)));

  const [customerPos, boms, ecos, purchaseOrders, serviceTickets] = await Promise.all([
    customerPoIds.length > 0
      ? prisma.customerPo.findMany({ where: { id: { in: customerPoIds } } })
      : Promise.resolve([]),
    prisma.bom.findMany({ where: { projectId: { in: projectIdKeys } } }),
    prisma.eco.findMany({
      where: { projectId: { in: projectIdKeys } },
      orderBy: { createdAt: 'desc' }
    }),
    prisma.purchaseOrder.findMany({ where: { projectId: { in: projectIdKeys } } }),
    prisma.serviceTicket.findMany({
      where: { projectId: { in: projectIdKeys } },
      orderBy: { createdAt: 'desc' }
    })
  ]);

  const customerPoMap = new Map(customerPos.map((po) => [po.id, po]));
  const bomMap = new Map(boms.map((b) => [b.projectId, b]));

  const ecoMap = new Map();
  for (const e of ecos) {
    if (!ecoMap.has(e.projectId)) ecoMap.set(e.projectId, []);
    ecoMap.get(e.projectId).push(e);
  }

  const purchaseOrderMap = new Map();
  for (const po of purchaseOrders) {
    if (!purchaseOrderMap.has(po.projectId)) purchaseOrderMap.set(po.projectId, []);
    purchaseOrderMap.get(po.projectId).push(po);
  }

  const serviceTicketMap = new Map();
  for (const t of serviceTickets) {
    if (!serviceTicketMap.has(t.projectId)) serviceTicketMap.set(t.projectId, []);
    serviceTicketMap.get(t.projectId).push(t);
  }

  return { customerPoMap, bomMap, ecoMap, purchaseOrderMap, serviceTicketMap };
};

export const exportSingleProjectExcel = async (req, res, next) => {
  try {
    const { id } = req.params;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

    const project = await prisma.project.findFirst({
      where: isUuid
        ? { OR: [{ id }, { projectId: id }, { workOrderNumber: id }] }
        : { OR: [{ projectId: id }, { workOrderNumber: id }] },
      include: {
        milestones: {
          orderBy: { order: 'asc' },
          include: {
            subStages: { orderBy: { order: 'asc' } }
          }
        }
      }
    });

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'We could not find that Work Order for Excel export.'
      });
    }

    const context = await fetchExportContextForProjects([project]);
    const buffer = await buildWorkOrdersExcelBuffer([project], context);

    const safeFileName = `${(project.workOrderNumber || project.projectId || 'WorkOrder').replace(/[^a-zA-Z0-9_-]/g, '_')}_Tracker.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    return res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
};

export const exportMultipleProjectsExcel = async (req, res, next) => {
  try {
    const { projectId, status, search } = req.query;

    const where = {};
    if (projectId && projectId !== 'ALL') {
      where.OR = [{ id: projectId }, { projectId }, { workOrderNumber: projectId }];
    }
    if (status && status !== 'ALL') {
      where.status = status;
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { workOrderNumber: { contains: q, mode: 'insensitive' } },
            { projectId: { contains: q, mode: 'insensitive' } },
            { projectName: { contains: q, mode: 'insensitive' } },
            { customerName: { contains: q, mode: 'insensitive' } },
            { machineModel: { contains: q, mode: 'insensitive' } }
          ]
        }
      ];
    }

    const projects = await prisma.project.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        milestones: {
          orderBy: { order: 'asc' },
          include: {
            subStages: { orderBy: { order: 'asc' } }
          }
        }
      }
    });

    const context = await fetchExportContextForProjects(projects);
    const buffer = await buildWorkOrdersExcelBuffer(projects, context);

    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName =
      projects.length === 1
        ? `${(projects[0].workOrderNumber || projects[0].projectId).replace(/[^a-zA-Z0-9_-]/g, '_')}_Tracker.xlsx`
        : `WorkOrders_Tracker_${dateStamp}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
};
