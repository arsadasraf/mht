import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';

const getActorName = (user) => {
  if (!user) return 'System';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'System';
};

// Default configurations per module with realistic, zero-dummy presets
export const MODULE_DEFAULTS = {
  store: {
    prefixPolicy: {
      grnPrefix: 'GRN',
      mrPrefix: 'MR',
      dcPrefix: 'DC',
      stPrefix: 'ST',
      binPrefix: 'BIN',
      issPrefix: 'ISS',
      padLength: 4,
      includeYear: true
    },
    timePolicy: {
      grn: { editHours: 48, deleteHours: 24, label: 'Goods Receipt Note (GRN)', category: 'Store & Inward Material Receipts' },
      customerPo: { editHours: 24, deleteHours: 12, label: 'Customer Purchase Order', category: 'Sales & Incoming Orders' },
      dc: { editHours: 12, deleteHours: 6, label: 'Delivery Challan (DC)', category: 'Store & Dispatch Shipments' },
      taxInvoice: { editHours: 12, deleteHours: 6, label: 'Tax Invoice & Billing', category: 'Finance & Sales Invoices' },
      purchasePo: { editHours: 24, deleteHours: 12, label: 'Purchase PO (Outward)', category: 'Procurement & Vendor Orders' },
      jobWorkChallan: { editHours: -1, deleteHours: -1, label: 'Job Work Challan', category: 'Subcontracting & Outward Work' },
      jobWorkReturn: { editHours: -1, deleteHours: -1, label: 'Job Work Return / Inward', category: 'Work Return & Receipts' },
      jobWorkPo: { editHours: 24, deleteHours: 12, label: 'Job Work Outward PO', category: 'WIP Subcontracting Orders' },
      jobWorkBill: { editHours: 24, deleteHours: 12, label: 'Job Work Service Bill', category: 'Subcontracting Invoices & Billing' },
      rfqQuote: { editHours: 12, deleteHours: 6, label: 'RFQ & Quotation', category: 'Inward & Outward Sales Quotes' },
      mrbQuality: { editHours: 12, deleteHours: 6, label: 'MRB Quality Disposition', category: 'QA/QC Material Rejection Board' },
      mrpDemand: { editHours: -1, deleteHours: -1, label: 'MRP Demand Plan', category: 'Demand Planning & Material Explosion' },
      materialRequest: { editHours: -1, deleteHours: -1, label: 'Material Request (Indent)', category: 'Store & Shop Floor Requisitions' },
      materialIssue: { editHours: -1, deleteHours: -1, label: 'Material Issue & Outward', category: 'Store Outward & Consumption' }
    },
    approvalPolicy: {
      materialRequest: { enabled: false, mode: 'ALL_USERS', approverIds: [], title: 'Material Request Requisition', subtitle: 'Store material requisition & issuing slips' },
      purchasePo: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'Outward Purchase Order (PO)', subtitle: 'Procurement purchase orders sent to vendors' },
      jobWorkPo: { enabled: false, mode: 'ALL_USERS', approverIds: [], title: 'Job Work Outward PO', subtitle: 'Subcontracting purchase orders linked to challans' },
      jobWorkChallan: { enabled: false, mode: 'ALL_USERS', approverIds: [], title: 'Job Work Challan', subtitle: 'Subcontracting outward & returnable delivery challans' },
      jobWorkBill: { enabled: false, mode: 'ALL_USERS', approverIds: [], title: 'Job Work Service Bill', subtitle: 'Subcontracting invoices & service bills' }
    }
  },

  purchase: {
    prefixPolicy: {
      poPrefix: 'PO',
      rfqPrefix: 'RFQ-OUT',
      quotePrefix: 'QT-IN',
      vendorPrefix: 'VEND',
      billPrefix: 'BILL',
      padLength: 4,
      includeYear: true
    },
    timePolicy: {
      purchasePo: { editHours: 24, deleteHours: 12, label: 'Purchase PO (Outward)', category: 'Procurement & Vendor Orders' },
      rfqQuote: { editHours: 12, deleteHours: 6, label: 'RFQ & Quotation', category: 'Procurement Inquiries' },
      inwardQuote: { editHours: 24, deleteHours: 12, label: 'Inward Vendor Quotation', category: 'Vendor Price Submissions' },
      purchaseBill: { editHours: 24, deleteHours: 12, label: 'Purchase Bill & Expense', category: 'Vendor Invoices & Audits' },
      vendorPriceAgreement: { editHours: 48, deleteHours: 24, label: 'Vendor Price Agreement', category: 'Master Contract Rates' }
    },
    approvalPolicy: {
      purchasePo: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'Outward Purchase Order (PO)', subtitle: 'Procurement orders sent to suppliers' },
      rfqRelease: { enabled: false, mode: 'ALL_USERS', approverIds: [], title: 'Outward RFQ Request', subtitle: 'Procurement quotation requests sent to vendors' },
      purchaseBill: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'Purchase Bill Sign-Off', subtitle: 'Vendor invoice acceptance & three-way matching' }
    }
  },

  crm: {
    prefixPolicy: {
      leadPrefix: 'LEAD',
      quotePrefix: 'QT',
      customerPoPrefix: 'CUS-PO',
      oaPrefix: 'OA',
      customerPrefix: 'CUS',
      productPrefix: 'PROD',
      padLength: 4,
      includeYear: true
    },
    timePolicy: {
      customerQuote: { editHours: 12, deleteHours: 6, label: 'Customer Quotation', category: 'Sales Proposals & Costings' },
      customerPo: { editHours: 24, deleteHours: 12, label: 'Customer Purchase Order', category: 'Sales & Incoming Orders' },
      poPaymentTransaction: { editHours: 24, deleteHours: 12, label: 'Customer PO Payment / Advance', category: 'Finance & Payment Receipts' },
      orderAcceptance: { editHours: 24, deleteHours: 12, label: 'Order Acceptance (OA)', category: 'Confirmed Sales Commitments' },
      leadRecord: { editHours: 48, deleteHours: 24, label: 'Enquiry / Lead Record', category: 'Pipeline & Opportunities' }
    },
    approvalPolicy: {
      orderAcceptance: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'Order Acceptance (OA)', subtitle: 'Order verification & technical sign-off' }
    }
  },

  'project-setup': {
    prefixPolicy: {
      projectPrefix: 'PRJ',
      workOrderPrefix: 'WO',
      stagePrefix: 'STG',
      milestonePrefix: 'MS',
      subStagePrefix: 'SUB',
      padLength: 1,
      includeYear: false,
      orderTypePrefixes: {
        'POWER SECTOR': 'A',
        'AUTOMOTIVE SECTOR': 'B',
        'ELECTRICAL SECTOR': 'C',
        'TABLE TOP SECTOR': 'D',
        'MODIFICATION': 'SP',
        'SPARES': 'Z'
      }
    },
    timePolicy: {
      projectMaster: { editHours: 48, deleteHours: 24, label: 'Project Master', category: 'Spine Lifecycle Reference' },
      workOrder: { editHours: 24, deleteHours: 12, label: 'Work Order Execution Reference', category: 'ETO Shop Floor Orders' },
      stageConfig: { editHours: 48, deleteHours: 24, label: 'Stage Master Workflow', category: 'Department Lifecycle Stages' },
      milestonePlan: { editHours: 24, deleteHours: 12, label: 'Milestone Timeline', category: 'Gantt & Target Delivery Dates' }
    },
    approvalPolicy: {
      workOrderKickoff: {
        enabled: true,
        mode: 'SPECIFIC',
        approverIds: [],
        title: 'Work Order Approval',
        subtitle: 'First-time Work Order approval required before releasing to assigned department stages'
      },
      workOrderRevision: {
        enabled: true,
        mode: 'SPECIFIC',
        approverIds: [],
        title: 'Work Order Revision Approval',
        subtitle: 'Approval required whenever an already-approved Work Order is revised before alerting attached modules'
      },
      milestoneCompletion: { enabled: false, mode: 'ALL_USERS', approverIds: [], title: 'Milestone Stage Sign-Off', subtitle: 'Department handover & stage sign-off' }
    }
  },

  design: {
    prefixPolicy: {
      bomPrefix: 'BOM',
      drawingPrefix: 'DRW',
      ecoPrefix: 'ECO',
      rmPrefix: 'RM',
      boPrefix: 'BO',
      fgPrefix: 'FG',
      padLength: 4,
      includeYear: true
    },
    timePolicy: {
      bomMaster: { editHours: 24, deleteHours: 12, label: 'Bill of Materials (BOM)', category: 'Engineering Costing & Indents' },
      drawingRevision: { editHours: 24, deleteHours: 12, label: 'CAD Drawing Revision', category: '2D & 3D Engineering Drawings' },
      ecoChange: { editHours: 48, deleteHours: 24, label: 'Engineering Change Order (ECO)', category: 'Design Revisions & Freezes' },
      designItem: { editHours: 48, deleteHours: 24, label: 'Item Master Specifications', category: 'Components & Assemblies' }
    },
    approvalPolicy: {
      bomRelease: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'BOM Engineering Release', subtitle: 'BOM sign-off for procurement & production' },
      drawingStamp: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'CAD Drawing Release & Stamp', subtitle: 'Authorized PDF/CAD drawing stamp' },
      ecoGate: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'ECO Engineering Freeze', subtitle: 'Engineering Change Order verification' }
    }
  },

  quality: {
    prefixPolicy: {
      gateEntryPrefix: 'GE',
      iqcPrefix: 'IQC',
      pdiPrefix: 'PDI',
      mrbPrefix: 'MRB',
      calibrationPrefix: 'CAL',
      padLength: 4,
      includeYear: true
    },
    timePolicy: {
      gateEntry: { editHours: 24, deleteHours: 12, label: 'Gate Inward Log', category: 'Physical Security & Gate Entry' },
      iqcReport: { editHours: 12, deleteHours: 6, label: 'Inward QC Inspection', category: 'Raw Material & BO Quality Checks' },
      inProcessQc: { editHours: 12, deleteHours: 6, label: 'In-Process Line QC', category: 'Shop Floor Quality Verification' },
      mrbDisposition: { editHours: 24, deleteHours: 12, label: 'MRB Material Rejection Board', category: 'Defect & Rejection Rework' }
    },
    approvalPolicy: {
      iqcSignOff: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'IQC Acceptance Gate', subtitle: 'Material release from quarantine to active store' },
      mrbDisposition: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'MRB Rejection Disposition', subtitle: 'Scrap, rework or return-to-vendor sign-off' },
      pdiClearance: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'PDI Quality Clearance', subtitle: 'Final machine quality clearance before dispatch' }
    }
  },

  'production-trial': {
    prefixPolicy: {
      jobCardPrefix: 'JC',
      batchPrefix: 'BAT',
      stageCardPrefix: 'SCC',
      trialPrefix: 'TRL',
      shiftPrefix: 'SFT',
      padLength: 4,
      includeYear: true
    },
    timePolicy: {
      jobCard: { editHours: 24, deleteHours: 12, label: 'Production Job Card', category: 'Shop Floor Assembly Routes' },
      trialRunLog: { editHours: 24, deleteHours: 12, label: 'Machine Trial Run Log', category: 'Testing & Parameter Tuning' },
      stageCompletion: { editHours: 12, deleteHours: 6, label: 'Line Stage Completion', category: 'Parallel Line Sub-Stage Progress' },
      shiftLog: { editHours: 12, deleteHours: 6, label: 'Operator Shift Log', category: 'Manpower & Station Hours' }
    },
    approvalPolicy: {
      stageSignOff: { enabled: false, mode: 'ALL_USERS', approverIds: [], title: 'Line Stage Sign-Off', subtitle: 'Parallel line handover verification' },
      trialAcceptance: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'Trial Run Acceptance', subtitle: 'Machine speed & sample winding approval' },
      shiftHandover: { enabled: false, mode: 'ALL_USERS', approverIds: [], title: 'Shift Handover Gate', subtitle: 'Daily production supervisor sign-off' }
    }
  },

  dispatch: {
    prefixPolicy: {
      pdiPrefix: 'PDI',
      daPrefix: 'DA',
      pkgPrefix: 'PKG',
      invPrefix: 'INV',
      gpPrefix: 'GP',
      padLength: 4,
      includeYear: true
    },
    timePolicy: {
      pdiInspection: { editHours: 12, deleteHours: 6, label: 'Pre-Dispatch Inspection (PDI)', category: 'Zero-Snag Customer Audit' },
      dispatchAdvice: { editHours: 24, deleteHours: 12, label: 'Dispatch Advice (DA)', category: 'Shipping & Logistics Authorizations' },
      packingSlip: { editHours: 12, deleteHours: 6, label: 'Packing Slip & Tooling List', category: 'Crate Verification & Spares' },
      gatePass: { editHours: 6, deleteHours: 6, label: 'Outward Gate Pass', category: 'Vehicle & Security Gate Clearance' }
    },
    approvalPolicy: {
      snagFreeSignOff: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'Pre-Dispatch Zero-Snag Sign-Off', subtitle: 'Mandatory QC clearance to unlock dispatch' },
      commercialInvoice: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'Commercial Invoice Generation', subtitle: 'Commercial billing & e-way bill release' },
      gatePassRelease: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'Outward Gate Pass Release', subtitle: 'Factory exit authorization for transport vehicle' }
    }
  },

  'after-sales': {
    prefixPolicy: {
      ticketPrefix: 'SRV',
      visitPrefix: 'FVR',
      warrantyPrefix: 'WAR',
      amcPrefix: 'AMC',
      commPrefix: 'CMR',
      padLength: 4,
      includeYear: true
    },
    timePolicy: {
      serviceTicket: { editHours: 24, deleteHours: 12, label: 'Service Ticket Log', category: 'Customer Breakdown & Maintenance' },
      fieldVisit: { editHours: 24, deleteHours: 12, label: 'Field Service Visit Report', category: 'Engineer Site Interventions' },
      warrantyClaim: { editHours: 48, deleteHours: 24, label: 'Warranty Claim Audit', category: 'Replacement Parts & Free Issue' },
      commissioning: { editHours: 48, deleteHours: 24, label: 'Commissioning & Handover', category: 'Site Installation & Sign-Off' }
    },
    approvalPolicy: {
      ticketClosure: { enabled: false, mode: 'ALL_USERS', approverIds: [], title: 'Service Ticket Closure Sign-Off', subtitle: 'Customer issue sign-off & customer feedback' },
      warrantyApproval: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'Warranty Part Replacement Gate', subtitle: 'Free-of-cost component dispatch authorization' },
      commissioningSignOff: { enabled: true, mode: 'SPECIFIC', approverIds: [], title: 'Commissioning Handover Sign-Off', subtitle: 'Final client acceptance certificate' }
    }
  }
};

export const getModuleGovernance = async (req, res, next) => {
  try {
    const rawModule = (req.params.moduleKey || '').toLowerCase().trim();
    const defaults = MODULE_DEFAULTS[rawModule] || {
      prefixPolicy: {},
      timePolicy: {},
      approvalPolicy: {}
    };

    let record = await prisma.moduleGovernanceConfig.findUnique({
      where: { moduleKey: rawModule }
    });

    // If store module and no moduleGovernance record yet, also check StoreConfig
    if (!record && rawModule === 'store') {
      const storeCfg = await prisma.storeConfig.findUnique({
        where: { configKey: 'GLOBAL_STORE_CONFIG' }
      });
      if (storeCfg) {
        record = {
          prefixPolicy: storeCfg.prefixLockPolicy || {},
          timePolicy: storeCfg.timePolicy || {},
          approvalPolicy: {}
        };
      }
    }

    const prefixPolicy = {
      ...defaults.prefixPolicy,
      ...(record?.prefixPolicy && typeof record.prefixPolicy === 'object' ? record.prefixPolicy : {})
    };

    const timePolicy = {
      ...defaults.timePolicy,
      ...(record?.timePolicy && typeof record.timePolicy === 'object' ? record.timePolicy : {})
    };

    const approvalPolicy = {
      ...defaults.approvalPolicy,
      ...(record?.approvalPolicy && typeof record.approvalPolicy === 'object' ? record.approvalPolicy : {})
    };

    // CRM approval workflow applies exclusively to Order Acceptance (OA)
    if (rawModule === 'crm') {
      const oaRule = approvalPolicy.orderAcceptance || defaults.approvalPolicy.orderAcceptance;
      Object.keys(approvalPolicy).forEach((k) => {
        if (k !== 'orderAcceptance') delete approvalPolicy[k];
      });
      approvalPolicy.orderAcceptance = {
        ...defaults.approvalPolicy.orderAcceptance,
        ...oaRule
      };
    }

    // Ensure clear display labels for Project Setup Work Order & Revision Approval cards
    if (rawModule === 'project-setup') {
      delete approvalPolicy.projectFreeze;
      if (approvalPolicy.workOrderKickoff) {
        approvalPolicy.workOrderKickoff = {
          ...defaults.approvalPolicy.workOrderKickoff,
          ...approvalPolicy.workOrderKickoff,
          title: 'Work Order Approval',
          subtitle: 'First-time Work Order approval required before releasing to assigned department stages'
        };
      }
      if (approvalPolicy.workOrderRevision) {
        approvalPolicy.workOrderRevision = {
          ...defaults.approvalPolicy.workOrderRevision,
          ...approvalPolicy.workOrderRevision,
          title: 'Work Order Revision Approval',
          subtitle: 'Approval required whenever an already-approved Work Order is revised before alerting attached modules'
        };
      }
    }

    res.status(200).json({
      success: true,
      moduleKey: rawModule,
      prefixPolicy,
      timePolicy,
      approvalPolicy
    });
  } catch (error) {
    next(error);
  }
};

export const updateModuleGovernance = async (req, res, next) => {
  try {
    const rawModule = (req.params.moduleKey || '').toLowerCase().trim();
    const { prefixPolicy, timePolicy, approvalPolicy } = req.body;
    const actorName = getActorName(req.user);

    let sanitizedApprovalPolicy = approvalPolicy || {};
    if (rawModule === 'crm' && approvalPolicy && typeof approvalPolicy === 'object') {
      sanitizedApprovalPolicy = {
        orderAcceptance:
          approvalPolicy.orderAcceptance || MODULE_DEFAULTS.crm.approvalPolicy.orderAcceptance
      };
    } else if (rawModule === 'project-setup' && approvalPolicy && typeof approvalPolicy === 'object') {
      const { projectFreeze: _removedFreeze, ...restProjectApprovals } = approvalPolicy;
      sanitizedApprovalPolicy = restProjectApprovals;
    }

    const updated = await prisma.moduleGovernanceConfig.upsert({
      where: { moduleKey: rawModule },
      create: {
        moduleKey: rawModule,
        prefixPolicy: prefixPolicy || {},
        timePolicy: timePolicy || {},
        approvalPolicy: sanitizedApprovalPolicy,
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      },
      update: {
        prefixPolicy: prefixPolicy || {},
        timePolicy: timePolicy || {},
        approvalPolicy: sanitizedApprovalPolicy,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    // Synchronize to storeConfig if module is 'store'
    if (rawModule === 'store') {
      await prisma.storeConfig.upsert({
        where: { configKey: 'GLOBAL_STORE_CONFIG' },
        create: {
          configKey: 'GLOBAL_STORE_CONFIG',
          prefixLockPolicy: prefixPolicy || {},
          timePolicy: timePolicy || {},
          createdById: req.user?.id || null,
          createdByName: actorName,
          updatedById: req.user?.id || null,
          updatedByName: actorName
        },
        update: {
          prefixLockPolicy: prefixPolicy || {},
          timePolicy: timePolicy || {},
          updatedById: req.user?.id || null,
          updatedByName: actorName
        }
      });
    }

    await logAuditEvent({
      userId: req.user?.id,
      userName: actorName,
      action: 'UPDATE_MODULE_GOVERNANCE',
      entity: 'ModuleGovernanceConfig',
      entityId: updated.id,
      details: { moduleKey: rawModule }
    });

    res.status(200).json({
      success: true,
      message: 'All set! Module settings and governance rules saved successfully.',
      data: updated
    });
  } catch (error) {
    next(error);
  }
};
