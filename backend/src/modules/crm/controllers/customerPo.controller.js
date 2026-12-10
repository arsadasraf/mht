import { prisma } from '../../../config/db.config.js';
import { logAuditEvent } from '../../../services/audit.service.js';
import { getPresignedDownloadUrl, getS3Client } from '../../../config/s3.config.js';
import { HeadObjectCommand } from '@aws-sdk/client-s3';
import {
  ensureDefaultStageMasters,
  ensureProjectSetupConfig,
  DEFAULT_PROJECT_SETUP_POLICY
} from '../../project-setup/controllers/stageMaster.controller.js';
import { generateNextWorkOrderNumber } from '../../project-setup/controllers/project.controller.js';
import { ensureCrmMasterConfig, DEFAULT_COMPANY_BILLING_INFO } from './crmMaster.controller.js';
import {
  buildCustomerPoExcelBuffer,
  resolvePoStageDates
} from '../services/customerPoExcel.service.js';

const stampStatusHistory = (existingHistory, statusKey, dateVal = new Date()) => {
  const base =
    existingHistory && typeof existingHistory === 'object' && !Array.isArray(existingHistory)
      ? { ...existingHistory }
      : {};
  const normalizedKey = statusKey === 'PROJECT_CONVERTED' ? 'WORK_ORDER_CREATED' : statusKey;
  if (normalizedKey) {
    base[normalizedKey] = new Date(dateVal).toISOString();
  }
  return base;
};

const buildCompanyDefaultsFromMaster = (info = {}) => {
  const merged = { ...DEFAULT_COMPANY_BILLING_INFO, ...(info && typeof info === 'object' ? info : {}) };
  return {
    bankDetails: {
      accountName: merged.companyName || DEFAULT_MH_BANK_DETAILS.accountName,
      bankName: merged.bankName || DEFAULT_MH_BANK_DETAILS.bankName,
      branch: merged.bankBranch || DEFAULT_MH_BANK_DETAILS.branch,
      accountNo: merged.accountNumber || DEFAULT_MH_BANK_DETAILS.accountNo,
      ifscCode: merged.ifscCode || DEFAULT_MH_BANK_DETAILS.ifscCode,
      swiftCode: merged.swiftCode || '',
      gstNo: merged.gstin || DEFAULT_MH_BANK_DETAILS.gstNo,
      pan: merged.pan || ''
    },
    signatory: {
      forCompany: merged.companyName || DEFAULT_MH_SIGNATORY.forCompany,
      tagline: merged.tagline || '',
      signatoryName: merged.authorizedSignatory || DEFAULT_MH_SIGNATORY.signatoryName,
      signatoryPhone: merged.signatoryPhone || merged.phone || DEFAULT_MH_SIGNATORY.signatoryPhone,
      companyAddress: merged.worksAddress || DEFAULT_MH_SIGNATORY.companyAddress,
      companyPhone: merged.phone || DEFAULT_MH_SIGNATORY.companyPhone,
      companyEmail: merged.email || DEFAULT_MH_SIGNATORY.companyEmail,
      companyWebsite: merged.website || DEFAULT_MH_SIGNATORY.companyWebsite,
      logoIconUrl: merged.logoIconUrl || '/branding/mh_icon.png',
      logoPlateUrl: merged.logoPlateUrl || '/branding/mh_logo_plate.png',
      pdfHeaderBannerUrl: merged.pdfHeaderBannerUrl || merged.logoPlateUrl || '/branding/mh_logo_plate.png'
    }
  };
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const DEFAULT_TERMS_AND_CONDITIONS = {
  priceBasis: 'Ex-Works Bangalore',
  tax: 'GST - 18% Extra',
  delivery: '8 weeks from the date of P.O. Along with advance.',
  paymentTerms: '50% Advance along with purchase order\n50% Before dispatch',
  installationAndCommissioning: 'Inclusive',
  freight: 'To buyer',
  packaging: 'Inclusive',
  insurance: 'To buyer',
  validity: '30 Days',
  warranty: '12 Months from the date of installation',
  modeOfPayment: 'Online'
};

export const DEFAULT_MH_BANK_DETAILS = {
  accountName: 'Machine House Technologies',
  bankName: 'HDFC',
  branch: 'Hulimavu Branch',
  accountNo: '50200017432572',
  ifscCode: 'HDFC0004117',
  gstNo: '29AENPR8339C1ZZ'
};

export const DEFAULT_MH_SIGNATORY = {
  forCompany: 'Machine House Technologies',
  signatoryName: 'Roshan M P',
  signatoryPhone: '9845444962',
  companyAddress:
    '#3 Muniyappa Building, Hommadevanahalli, Kempegowda Road, Basavanapura, Gottigere Post, Bangalore – 560083',
  companyPhone: '+91 98454 44962',
  companyEmail: 'marketing@machinehousetechnologies.com',
  companyWebsite: 'www.machinehousewindingtechnologies.com'
};

const getActorName = (user) => {
  if (!user) return 'System';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'System';
};

const customerPoInclude = {
  items: {
    orderBy: { slNo: 'asc' }
  },
  customer: {
    select: {
      id: true,
      customerCode: true,
      companyName: true,
      gstin: true,
      primaryContact: true,
      billingAddress: true,
      shippingAddress: true
    }
  },
  createdBy: {
    select: { id: true, firstName: true, lastName: true, email: true, department: true }
  },
  updatedBy: {
    select: { id: true, firstName: true, lastName: true, email: true, department: true }
  }
};

/**
 * Generates next Order Acceptance Number based on Master prefix + 4-digit date (DDMM) + last 4 digits of PO (e.g. OA-0811-1048)
 */
async function generateNextOrderAcceptanceNumber(poNumber = '') {
  try {
    const config = await prisma.crmMasterConfig.findUnique({
      where: { configKey: 'GLOBAL_CRM_CONFIG' }
    });
    const prefix = (config?.prefixLockPolicy?.orderAcceptancePrefix || 'OA').trim().replace(/-+$/, '');

    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const date4Digits = `${dd}${mm}`;

    const numericOnly = String(poNumber || '').replace(/\D/g, '');
    const po4Digits = (numericOnly.length >= 4 ? numericOnly.slice(-4) : numericOnly.padStart(4, '0')) || '1001';

    const baseOaNumber = `${prefix}-${date4Digits}-${po4Digits}`;

    const existing = await prisma.customerPo.findFirst({
      where: { orderAcceptanceNumber: baseOaNumber }
    });

    if (!existing) {
      return baseOaNumber;
    }

    let counter = 1;
    while (counter < 100) {
      const candidate = `${baseOaNumber}-${counter}`;
      const found = await prisma.customerPo.findFirst({
        where: { orderAcceptanceNumber: candidate }
      });
      if (!found) return candidate;
      counter++;
    }
    return `${baseOaNumber}-${Date.now().toString().slice(-4)}`;
  } catch (err) {
    const now = new Date();
    const ddmm = `${String(now.getDate()).padStart(2, '0')}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const digits = String(poNumber || '').replace(/\D/g, '').slice(-4).padStart(4, '0') || '1001';
    return `OA-${ddmm}-${digits}`;
  }
}

/**
 * Formats a Prisma CustomerPo record for 1:1 frontend compatibility
 */
const formatCustomerPo = async (po, { resolveS3 = true } = {}) => {
  if (!po) return null;

  const createdByName = po.createdBy
    ? `${po.createdBy.firstName} ${po.createdBy.lastName}`.trim()
    : po.createdByName || 'System';
  const updatedByName = po.updatedBy
    ? `${po.updatedBy.firstName} ${po.updatedBy.lastName}`.trim()
    : po.updatedByName || createdByName;

  let presignedDownloadUrl = po.pdfUrl && !po.pdfUrl.startsWith('blob:') ? po.pdfUrl : '';
  if (resolveS3 && po.s3DocumentKey) {
    try {
      const client = getS3Client();
      if (client) {
        // Validate object actually exists in S3 before dispensing signed URL to avoid NoSuchKey XML errors
        const headCmd = new HeadObjectCommand({
          Bucket: process.env.AWS_S3_BUCKET_NAME || 'aws-mht',
          Key: po.s3DocumentKey
        });
        await client.send(headCmd);
        presignedDownloadUrl = await getPresignedDownloadUrl(po.s3DocumentKey, 900);
      } else {
        presignedDownloadUrl = po.pdfUrl && !po.pdfUrl.startsWith('blob:') ? po.pdfUrl : '';
      }
    } catch {
      // If object does not exist in S3 (e.g. upload never finished or was deleted), safely fallback to po.pdfUrl
      presignedDownloadUrl = po.pdfUrl && !po.pdfUrl.startsWith('blob:') ? po.pdfUrl : '';
    }
  }

  return {
    ...po,
    _id: po.id,
    customerCode: po.customer?.customerCode || '',
    customerPoNumber: po.poNumber,
    presignedDownloadUrl,
    createdByName,
    updatedByName,
    termsAndConditions: {
      ...DEFAULT_TERMS_AND_CONDITIONS,
      ...(typeof po.termsAndConditions === 'object' && po.termsAndConditions ? po.termsAndConditions : {})
    },
    bankDetails: {
      ...DEFAULT_MH_BANK_DETAILS,
      ...(typeof po.bankDetails === 'object' && po.bankDetails ? po.bankDetails : {})
    },
    signatory: {
      ...DEFAULT_MH_SIGNATORY,
      ...(typeof po.signatory === 'object' && po.signatory ? po.signatory : {})
    },
    items: (po.items || []).map((it) => ({
      ...it,
      _id: it.id,
      lineTotal: it.totalAmount
    })),
    createdBy: po.createdBy
      ? {
          _id: po.createdBy.id,
          id: po.createdBy.id,
          name: `${po.createdBy.firstName} ${po.createdBy.lastName}`.trim(),
          email: po.createdBy.email,
          department: po.createdBy.department
        }
      : { _id: po.createdById || '', id: po.createdById || '', name: createdByName, email: '' },
    updatedBy: po.updatedBy
      ? {
          _id: po.updatedBy.id,
          id: po.updatedBy.id,
          name: `${po.updatedBy.firstName} ${po.updatedBy.lastName}`.trim(),
          email: po.updatedBy.email,
          department: po.updatedBy.department
        }
      : { _id: po.updatedById || '', id: po.updatedById || '', name: updatedByName, email: '' }
  };
};

/**
 * Normalizes line items and computes financials
 */
const normalizeItemsAndTotals = (body) => {
  const currency = body.currency || body.totalAmount?.currency || 'INR';
  const exchangeRate = Number(body.exchangeRate || body.totalAmount?.exchangeRate || 1.0);
  const isLumpSumTotal = Boolean(body.isLumpSumTotal);

  let calculatedSubtotal = 0;
  let calculatedTax = 0;

  const formattedItems = (body.items || []).map((it, idx) => {
    const qtyType = ['NUMERIC', 'EXTRA', 'INCLUDED'].includes(it.qtyType)
      ? it.qtyType
      : String(it.qtyLabel || '').toUpperCase() === 'EXTRA'
      ? 'EXTRA'
      : 'NUMERIC';

    const quantity = qtyType === 'EXTRA' ? 0 : Math.max(0, Number(it.quantity ?? 1));
    const qtyLabel =
      qtyType === 'EXTRA'
        ? 'Extra'
        : qtyType === 'INCLUDED'
        ? 'Included'
        : String(it.qtyLabel || quantity || '1');

    const uom = qtyType === 'EXTRA' ? it.uom || '' : it.uom || 'No.';

    const rawUnitPrice =
      typeof it.unitPrice === 'object' && it.unitPrice !== null
        ? Number(it.unitPrice.amount || 0)
        : Number(it.unitPrice || 0);

    const taxRate = Number(it.taxRate !== undefined ? it.taxRate : 18);

    const rawTotalAmount =
      typeof it.totalAmount === 'object' && it.totalAmount !== null
        ? Number(it.totalAmount.amount || 0)
        : typeof it.lineTotal === 'object' && it.lineTotal !== null
        ? Number(it.lineTotal.amount || 0)
        : Number(it.totalAmount ?? it.lineTotal ?? 0);

    const baseLinePrice = qtyType === 'NUMERIC' ? Math.round(quantity * rawUnitPrice) : 0;
    const taxAmount =
      typeof it.taxAmount === 'object' && it.taxAmount !== null
        ? Number(it.taxAmount.amount || 0)
        : Math.round((baseLinePrice * taxRate) / 100);

    // Line item totalAmount is always the clean pre-tax line amount (Qty * Unit Rate)
    // so it matches Items Subtotal and never double-counts GST.
    const totalAmount =
      qtyType === 'NUMERIC'
        ? baseLinePrice > 0
          ? baseLinePrice
          : rawTotalAmount
        : 0;

    if (qtyType === 'NUMERIC') {
      calculatedSubtotal += totalAmount;
      calculatedTax += taxAmount;
    }

    return {
      slNo: Number(it.slNo || idx + 1),
      itemCode: (it.itemCode || `ITEM-${idx + 1}`).trim(),
      modelCode: (it.modelCode || '').trim(),
      description: (it.description || 'Machine / Part').trim(),
      specifications: (it.specifications || '').trim(),
      hsnCode: (it.hsnCode || '8479').trim(),
      qtyType,
      quantity,
      qtyLabel,
      uom,
      unitPrice: rawUnitPrice,
      taxRate,
      taxAmount,
      totalAmount
    };
  });

  const hasExplicitSubtotal =
    body.subtotalAmount !== undefined &&
    body.subtotalAmount !== null &&
    (typeof body.subtotalAmount !== 'object' || body.subtotalAmount.amount !== undefined);

  const hasExplicitTax =
    body.totalTaxAmount !== undefined &&
    body.totalTaxAmount !== null &&
    (typeof body.totalTaxAmount !== 'object' || body.totalTaxAmount.amount !== undefined);

  const hasExplicitGrandTotal =
    body.totalAmount !== undefined &&
    body.totalAmount !== null &&
    (typeof body.totalAmount !== 'object' || body.totalAmount.amount !== undefined);

  const rawSubtotal =
    typeof body.subtotalAmount === 'object' && body.subtotalAmount !== null
      ? Number(body.subtotalAmount.amount ?? calculatedSubtotal)
      : Number(body.subtotalAmount ?? calculatedSubtotal);

  const rawTax =
    typeof body.totalTaxAmount === 'object' && body.totalTaxAmount !== null
      ? Number(body.totalTaxAmount.amount ?? calculatedTax)
      : Number(body.totalTaxAmount ?? calculatedTax);

  const rawGrandTotal =
    typeof body.totalAmount === 'object' && body.totalAmount !== null
      ? Number(body.totalAmount.amount ?? rawSubtotal + rawTax)
      : Number(body.totalAmount ?? rawSubtotal + rawTax);

  // Respect explicit frontend financials (which include Packing, Freight, GST Inclusive/Extra & PO-level taxRate),
  // falling back to item-summed calculations only when omitted.
  const finalSubtotal = hasExplicitSubtotal ? Math.max(0, Math.round(rawSubtotal)) : calculatedSubtotal;
  const finalTax = hasExplicitTax ? Math.max(0, Math.round(rawTax)) : calculatedTax;
  const finalGrandTotal = hasExplicitGrandTotal
    ? Math.max(0, Math.round(rawGrandTotal))
    : finalSubtotal + finalTax;

  return {
    currency,
    exchangeRate,
    isLumpSumTotal,
    formattedItems,
    subtotalAmount: {
      currency,
      amount: finalSubtotal,
      exchangeRate,
      baseAmountINR: Math.round(finalSubtotal * exchangeRate)
    },
    totalTaxAmount: {
      currency,
      amount: finalTax,
      exchangeRate,
      baseAmountINR: Math.round(finalTax * exchangeRate)
    },
    totalAmount: {
      currency,
      amount: finalGrandTotal,
      exchangeRate,
      baseAmountINR: Math.round(finalGrandTotal * exchangeRate)
    }
  };
};

/**
 * GET /api/v1/crm/customer-pos
 */
export const getCustomerPos = async (req, res, next) => {
  try {
    const { status, oaStatus, search, fromDate, toDate, page = 1, limit = 50 } = req.query;
    const where = {};

    if (status && status !== 'ALL') {
      if (status === 'WORK_ORDER_CREATED') {
        where.status = { in: ['WORK_ORDER_CREATED', 'PROJECT_CONVERTED'] };
      } else {
        where.status = status;
      }
    }
    if (oaStatus && oaStatus !== 'ALL') {
      where.oaStatus = oaStatus;
    }
    if (fromDate && toDate) {
      where.poDate = {
        gte: new Date(fromDate),
        lte: new Date(toDate)
      };
    }

    if (search && search.trim()) {
      const s = search.trim();
      where.OR = [
        { poNumber: { contains: s, mode: 'insensitive' } },
        { orderAcceptanceNumber: { contains: s, mode: 'insensitive' } },
        { companyName: { contains: s, mode: 'insensitive' } },
        { customerName: { contains: s, mode: 'insensitive' } },
        { billingAddress: { contains: s, mode: 'insensitive' } },
        { gstin: { contains: s, mode: 'insensitive' } },
        { convertedProjectId: { contains: s, mode: 'insensitive' } }
      ];
    }

    const p = Math.max(1, Number(page) || 1);
    const l = Math.max(1, Number(limit) || 50);

    const [total, rawPos] = await Promise.all([
      prisma.customerPo.count({ where }),
      prisma.customerPo.findMany({
        where,
        include: customerPoInclude,
        orderBy: [{ poDate: 'desc' }, { createdAt: 'desc' }],
        skip: (p - 1) * l,
        take: l
      })
    ]);

    const poIds = rawPos.map((p) => p.id);
    const convertedIds = rawPos.map((p) => p.convertedProjectId).filter(Boolean);
    const linkedProjects =
      poIds.length > 0
        ? await prisma.project.findMany({
            where: {
              OR: [
                { customerPoId: { in: poIds } },
                ...(convertedIds.length > 0
                  ? [{ projectId: { in: convertedIds } }, { workOrderNumber: { in: convertedIds } }]
                  : [])
              ]
            },
            select: {
              id: true,
              projectId: true,
              workOrderNumber: true,
              customerPoId: true,
              status: true,
              progressPercent: true,
              startDate: true,
              targetDispatchDate: true,
              actualDispatchDate: true,
              createdAt: true
            }
          })
        : [];

    const projectMap = new Map();
    for (const proj of linkedProjects) {
      if (proj.customerPoId) projectMap.set(proj.customerPoId, proj);
      if (proj.projectId) projectMap.set(proj.projectId, proj);
      if (proj.workOrderNumber) projectMap.set(proj.workOrderNumber, proj);
    }

    const customerPos = await Promise.all(
      rawPos.map(async (po) => {
        const formatted = await formatCustomerPo(po, { resolveS3: false });
        const linked =
          projectMap.get(po.id) ||
          (po.convertedProjectId ? projectMap.get(po.convertedProjectId) : null) ||
          null;
        return {
          ...formatted,
          statusHistory: po.statusHistory && typeof po.statusHistory === 'object' ? po.statusHistory : {},
          stageDates: resolvePoStageDates(po, linked),
          linkedProject: linked
        };
      })
    );

    const timePolicy = await getCustomerPoAndOaTimePolicies();

    res.status(200).json({
      success: true,
      total,
      page: p,
      timePolicy,
      customerPos
    });
  } catch (error) {
    next(error);
  }
};

async function getCustomerPoAndOaTimePolicies() {
  const gov = await prisma.moduleGovernanceConfig
    .findUnique({ where: { moduleKey: 'crm' } })
    .catch(() => null);
  const tp = gov?.timePolicy && typeof gov.timePolicy === 'object' ? gov.timePolicy : {};
  const poRule = tp.customerPo && typeof tp.customerPo === 'object' ? tp.customerPo : null;
  const oaRule = tp.orderAcceptance && typeof tp.orderAcceptance === 'object' ? tp.orderAcceptance : null;
  return {
    customerPo: {
      editHours: typeof poRule?.editHours === 'number' ? poRule.editHours : 24,
      deleteHours: typeof poRule?.deleteHours === 'number' ? poRule.deleteHours : 12
    },
    orderAcceptance: {
      editHours: typeof oaRule?.editHours === 'number' ? oaRule.editHours : 24,
      deleteHours: typeof oaRule?.deleteHours === 'number' ? oaRule.deleteHours : 12
    }
  };
}

/**
 * GET /api/v1/crm/customer-pos/:id
 */
export const getCustomerPoById = async (req, res, next) => {
  try {
    const { id } = req.params;
    let po = null;

    if (UUID_REGEX.test(id)) {
      po = await prisma.customerPo.findUnique({
        where: { id },
        include: customerPoInclude
      });
    } else {
      po = await prisma.customerPo.findFirst({
        where: {
          OR: [
            { poNumber: { equals: id, mode: 'insensitive' } },
            { orderAcceptanceNumber: { equals: id, mode: 'insensitive' } }
          ]
        },
        include: customerPoInclude
      });
    }

    if (!po) {
      return res.status(404).json({
        success: false,
        message: 'Customer Purchase Order not found.'
      });
    }

    res.status(200).json({
      success: true,
      customerPo: await formatCustomerPo(po)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/crm/customer-pos
 */
export const createCustomerPo = async (req, res, next) => {
  try {
    const body = req.body;
    const cleanPoNumber = body.poNumber.trim().toUpperCase();

    const existingPo = await prisma.customerPo.findUnique({
      where: { poNumber: cleanPoNumber }
    });
    if (existingPo) {
      return res.status(400).json({
        success: false,
        message: `Purchase Order "${cleanPoNumber}" is already recorded in the system.`
      });
    }

    let orderAcceptanceNumber = null;
    let orderAcceptanceDate = null;
    if (body.orderAcceptanceNumber?.trim()) {
      orderAcceptanceNumber = body.orderAcceptanceNumber.trim().toUpperCase();
      const existingOa = await prisma.customerPo.findUnique({
        where: { orderAcceptanceNumber }
      });
      if (existingOa) {
        orderAcceptanceNumber = await generateNextOrderAcceptanceNumber();
      }
      orderAcceptanceDate = body.orderAcceptanceDate ? new Date(body.orderAcceptanceDate) : new Date();
    }

    const {
      currency,
      exchangeRate,
      isLumpSumTotal,
      formattedItems,
      subtotalAmount,
      totalTaxAmount,
      totalAmount
    } = normalizeItemsAndTotals(body);

    const termsAndConditions = {
      ...DEFAULT_TERMS_AND_CONDITIONS,
      ...(body.termsAndConditions || {})
    };
    if (body.paymentTerms && !body.termsAndConditions?.paymentTerms) {
      termsAndConditions.paymentTerms = body.paymentTerms;
    }

    const masterCfg = await ensureCrmMasterConfig(req.user);
    const masterDefaults = buildCompanyDefaultsFromMaster(masterCfg?.companyBillingInfo);

    const bankDetails = {
      ...masterDefaults.bankDetails,
      ...(body.bankDetails || {})
    };

    const signatory = {
      ...masterDefaults.signatory,
      ...(body.signatory || {})
    };

    const actorName = getActorName(req.user);

    const initialStatus = body.status || (orderAcceptanceNumber ? 'OA_ISSUED' : 'RECEIVED');
    const nowIso = new Date().toISOString();
    const initialStatusHistory = {
      RECEIVED: nowIso,
      ...(orderAcceptanceNumber ? { OA_ISSUED: (orderAcceptanceDate || new Date()).toISOString() } : {}),
      ...(initialStatus !== 'RECEIVED' && initialStatus !== 'OA_ISSUED' ? { [initialStatus]: nowIso } : {})
    };

    const newPo = await prisma.customerPo.create({
      data: {
        poNumber: cleanPoNumber,
        poDate: new Date(body.poDate),
        orderAcceptanceNumber,
        orderAcceptanceDate,
        deliveryCommitmentDate: body.deliveryCommitmentDate ? new Date(body.deliveryCommitmentDate) : null,
        status: initialStatus,
        statusHistory: initialStatusHistory,
        customerId: body.customerId && UUID_REGEX.test(body.customerId) ? body.customerId : null,
        quotationId: body.quotationId || null,
        quotationNumber: (body.quotationNumber || '').trim(),
        leadId: body.leadId || null,
        companyName: body.companyName.trim(),
        customerName: (body.customerName || body.companyName).trim(),
        contactEmail: (body.contactEmail || '').trim(),
        contactPhone: (body.contactPhone || '').trim(),
        gstin: (body.gstin || '').trim().toUpperCase(),
        billingAddress: (body.billingAddress || '').trim(),
        shippingAddress: (body.shippingAddress || body.billingAddress || '').trim(),
        currency,
        exchangeRate,
        isLumpSumTotal,
        subtotalAmount,
        totalTaxAmount,
        totalAmount,
        technicalSpecifications: (body.technicalSpecifications || '').trim(),
        termsAndConditions,
        bankDetails,
        signatory,
        paymentTerms: termsAndConditions.paymentTerms || body.paymentTerms || '',
        s3DocumentKey: body.s3DocumentKey || '',
        pdfUrl: body.pdfUrl || '',
        photos: Array.isArray(body.photos) ? body.photos.filter(Boolean) : [],
        notes: (body.notes || '').trim(),
        oaStatus: body.oaStatus || 'DRAFT',
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName,
        items: {
          create: formattedItems
        }
      },
      include: customerPoInclude
    });

    const formatted = await formatCustomerPo(newPo);

    await logAuditEvent({
      req,
      action: 'CUSTOMER_PO_CREATED',
      module: 'crm',
      entityId: newPo.id,
      entityType: 'CustomerPo',
      afterData: {
        poNumber: newPo.poNumber,
        orderAcceptanceNumber: newPo.orderAcceptanceNumber,
        companyName: newPo.companyName,
        totalAmount: newPo.totalAmount
      },
      notes: `Customer PO ${newPo.poNumber} (${newPo.orderAcceptanceNumber}) created for ${newPo.companyName}.`
    });

    res.status(201).json({
      success: true,
      message: `All set! Customer PO "${newPo.poNumber}" and Order Acceptance "${newPo.orderAcceptanceNumber}" saved successfully.`,
      customerPo: formatted
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/v1/crm/customer-pos/:id
 */
export const updateCustomerPo = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existingPo = await prisma.customerPo.findUnique({
      where: { id },
      include: customerPoInclude
    });

    if (!existingPo) {
      return res.status(404).json({
        success: false,
        message: 'Customer Purchase Order not found.'
      });
    }

    const isOnlyStatusUpdate = Object.keys(req.body).every((k) => k === 'status' || k === 'id');

    if (
      !isOnlyStatusUpdate &&
      (existingPo.status === 'PROJECT_CONVERTED' ||
        existingPo.status === 'WORK_ORDER_CREATED' ||
        existingPo.status === 'IN_PROGRESS' ||
        existingPo.status === 'DISPATCHED' ||
        existingPo.status === 'COMMISSIONED' ||
        Boolean(existingPo.convertedProjectId))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Just a heads up: this Customer PO has already been converted into a live Project and cannot be modified.'
      });
    }

    // Check Time Lock Window from CRM Module Governance Time Policies
    if (!isOnlyStatusUpdate) {
      const timePolicies = await getCustomerPoAndOaTimePolicies();
      const editHours = timePolicies.customerPo.editHours;
      if (editHours === 0) {
        return res.status(403).json({
          success: false,
          message: 'Editing Customer POs is currently locked in CRM Master Time Policies. Update the Edit Window to Unlimited or a positive hour limit if you need to edit this PO.'
        });
      }
      if (editHours > 0) {
        const createdAtTime = new Date(existingPo.createdAt).getTime();
        if (Date.now() - createdAtTime > editHours * 60 * 60 * 1000) {
          return res.status(403).json({
            success: false,
            message: `Just a heads up: the ${editHours}-hour edit window for this Customer PO has expired as per CRM Master Time Policies.`
          });
        }
      }
    }

    const body = req.body;
    const mergedBody = {
      ...existingPo,
      ...body,
      items: body.items ?? existingPo.items
    };

    if (body.poNumber && body.poNumber.trim().toUpperCase() !== existingPo.poNumber) {
      const cleanPo = body.poNumber.trim().toUpperCase();
      const dup = await prisma.customerPo.findFirst({
        where: { poNumber: cleanPo, id: { not: id } }
      });
      if (dup) {
        return res.status(400).json({
          success: false,
          message: `Purchase Order "${cleanPo}" is already used by another order.`
        });
      }
      mergedBody.poNumber = cleanPo;
    }

    const {
      currency,
      exchangeRate,
      isLumpSumTotal,
      formattedItems,
      subtotalAmount,
      totalTaxAmount,
      totalAmount
    } = normalizeItemsAndTotals(mergedBody);

    const termsAndConditions = {
      ...DEFAULT_TERMS_AND_CONDITIONS,
      ...(typeof existingPo.termsAndConditions === 'object' ? existingPo.termsAndConditions : {}),
      ...(body.termsAndConditions || {})
    };

    const bankDetails = {
      ...DEFAULT_MH_BANK_DETAILS,
      ...(typeof existingPo.bankDetails === 'object' ? existingPo.bankDetails : {}),
      ...(body.bankDetails || {})
    };

    const signatory = {
      ...DEFAULT_MH_SIGNATORY,
      ...(typeof existingPo.signatory === 'object' ? existingPo.signatory : {}),
      ...(body.signatory || {})
    };

    const actorName = getActorName(req.user);

    const updatedPo = await prisma.customerPo.update({
      where: { id },
      data: {
        poNumber: mergedBody.poNumber,
        poDate: body.poDate ? new Date(body.poDate) : existingPo.poDate,
        orderAcceptanceDate: body.orderAcceptanceDate
          ? new Date(body.orderAcceptanceDate)
          : existingPo.orderAcceptanceDate,
        deliveryCommitmentDate:
          body.deliveryCommitmentDate !== undefined
            ? body.deliveryCommitmentDate
              ? new Date(body.deliveryCommitmentDate)
              : null
            : existingPo.deliveryCommitmentDate,
        customerId:
          body.customerId !== undefined
            ? body.customerId && UUID_REGEX.test(body.customerId)
              ? body.customerId
              : null
            : existingPo.customerId,
        quotationId:
          body.quotationId !== undefined ? body.quotationId || null : existingPo.quotationId,
        quotationNumber:
          body.quotationNumber !== undefined
            ? String(body.quotationNumber || '').trim()
            : existingPo.quotationNumber,
        companyName: body.companyName ? body.companyName.trim() : existingPo.companyName,
        customerName:
          body.customerName !== undefined ? body.customerName.trim() : existingPo.customerName,
        contactEmail:
          body.contactEmail !== undefined ? body.contactEmail.trim() : existingPo.contactEmail,
        contactPhone:
          body.contactPhone !== undefined ? body.contactPhone.trim() : existingPo.contactPhone,
        gstin: body.gstin !== undefined ? body.gstin.trim().toUpperCase() : existingPo.gstin,
        billingAddress:
          body.billingAddress !== undefined ? body.billingAddress.trim() : existingPo.billingAddress,
        shippingAddress:
          body.shippingAddress !== undefined
            ? body.shippingAddress.trim()
            : existingPo.shippingAddress,
        currency,
        exchangeRate,
        isLumpSumTotal,
        subtotalAmount,
        totalTaxAmount,
        totalAmount,
        technicalSpecifications:
          body.technicalSpecifications !== undefined
            ? body.technicalSpecifications.trim()
            : existingPo.technicalSpecifications,
        termsAndConditions,
        bankDetails,
        signatory,
        paymentTerms: termsAndConditions.paymentTerms || existingPo.paymentTerms,
        s3DocumentKey: body.s3DocumentKey ?? existingPo.s3DocumentKey,
        pdfUrl: body.pdfUrl ?? existingPo.pdfUrl,
        photos: Array.isArray(body.photos) ? body.photos.filter(Boolean) : existingPo.photos,
        notes: body.notes !== undefined ? body.notes.trim() : existingPo.notes,
        orderAcceptanceNumber:
          body.orderAcceptanceNumber !== undefined
            ? body.orderAcceptanceNumber
              ? body.orderAcceptanceNumber.trim().toUpperCase()
              : null
            : existingPo.orderAcceptanceNumber,
        status: body.status ?? existingPo.status,
        statusHistory:
          body.status && body.status !== existingPo.status
            ? stampStatusHistory(existingPo.statusHistory, body.status)
            : existingPo.statusHistory || {},
        oaStatus: body.oaStatus ?? existingPo.oaStatus,
        updatedById: req.user?.id || null,
        updatedByName: actorName,
        ...(Array.isArray(body.items)
          ? {
              items: {
                deleteMany: {},
                create: formattedItems
              }
            }
          : {})
      },
      include: customerPoInclude
    });

    const formatted = await formatCustomerPo(updatedPo);

    await logAuditEvent({
      req,
      action: 'CUSTOMER_PO_UPDATED',
      module: 'crm',
      entityId: updatedPo.id,
      entityType: 'CustomerPo',
      beforeData: { poNumber: existingPo.poNumber, companyName: existingPo.companyName },
      afterData: { poNumber: updatedPo.poNumber, companyName: updatedPo.companyName },
      notes: `Customer PO ${updatedPo.poNumber} (${updatedPo.orderAcceptanceNumber}) updated.`
    });

    res.status(200).json({
      success: true,
      message: `Great! Customer PO "${updatedPo.poNumber}" and Order Acceptance updated successfully.`,
      customerPo: formatted
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/crm/customer-pos/:id/order-acceptance
 * Updates Order Acceptance Status (DRAFT -> OA_SENT -> OA_ACKNOWLEDGED)
 */
export const updateOrderAcceptanceStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { oaStatus, oaSentToEmail, notes } = req.body;

    const existingPo = await prisma.customerPo.findUnique({
      where: { id },
      include: customerPoInclude
    });

    if (!existingPo) {
      return res.status(404).json({
        success: false,
        message: 'Customer Purchase Order not found.'
      });
    }

    const actorName = getActorName(req.user);
    const now = new Date();

    const updateData = {
      oaStatus,
      updatedById: req.user?.id || null,
      updatedByName: actorName
    };

    if (oaStatus === 'OA_SENT') {
      updateData.oaSentAt = now;
      updateData.oaSentToEmail = (oaSentToEmail || existingPo.contactEmail || '').trim();
      if (existingPo.status === 'RECEIVED') {
        updateData.status = 'OA_ISSUED';
      }
    } else if (oaStatus === 'OA_ACKNOWLEDGED') {
      updateData.oaAcknowledgedAt = now;
      if (!existingPo.oaSentAt) updateData.oaSentAt = now;
      if (existingPo.status === 'RECEIVED') {
        updateData.status = 'OA_ISSUED';
      }
    }

    if (notes) {
      updateData.notes = existingPo.notes ? `${existingPo.notes}\n${notes}` : notes;
    }

    const updatedPo = await prisma.customerPo.update({
      where: { id },
      data: updateData,
      include: customerPoInclude
    });

    const formatted = await formatCustomerPo(updatedPo);

    await logAuditEvent({
      req,
      action: `ORDER_ACCEPTANCE_${oaStatus}`,
      module: 'crm',
      entityId: updatedPo.id,
      entityType: 'CustomerPo',
      beforeData: { oaStatus: existingPo.oaStatus },
      afterData: { oaStatus: updatedPo.oaStatus, oaSentToEmail: updatedPo.oaSentToEmail },
      notes: `Order Acceptance ${updatedPo.orderAcceptanceNumber} marked as ${oaStatus}.`
    });

    const friendlyMsg =
      oaStatus === 'OA_SENT'
        ? `All set! Order Acceptance "${updatedPo.orderAcceptanceNumber}" marked as sent${
            updatedPo.oaSentToEmail ? ` to ${updatedPo.oaSentToEmail}` : ''
          }.`
        : oaStatus === 'OA_ACKNOWLEDGED'
        ? `Great! Order Acceptance "${updatedPo.orderAcceptanceNumber}" marked as acknowledged by the customer.`
        : `Order Acceptance "${updatedPo.orderAcceptanceNumber}" status updated to Draft.`;

    res.status(200).json({
      success: true,
      message: friendlyMsg,
      customerPo: formatted
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/crm/customer-pos/:id/generate-oa
 * Generate formal Order Acceptance with committed delivery date & OA number
 */
export const generateOrderAcceptance = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      deliveryCommitmentDate,
      orderAcceptanceDate,
      orderAcceptanceNumber,
      notes,
      subject,
      billingAddress,
      shippingAddress,
      termsAndConditions,
      bankDetails,
      signatory
    } = req.body;

    const existingPo = await prisma.customerPo.findUnique({
      where: { id },
      include: customerPoInclude
    });

    if (!existingPo) {
      return res.status(404).json({
        success: false,
        message: 'Customer Purchase Order not found.'
      });
    }

    // Enforce Order Acceptance (OA) Edit Time Policy when editing an already-generated OA
    if (existingPo.orderAcceptanceNumber) {
      const timePolicies = await getCustomerPoAndOaTimePolicies();
      const oaEditHours = timePolicies.orderAcceptance.editHours;
      if (oaEditHours === 0) {
        return res.status(403).json({
          success: false,
          message: 'Editing Order Acceptances (OA) is currently locked in CRM Master Time Policies. Update the OA Edit Window in CRM Masters → Settings → Time Policies if you need to edit this OA.'
        });
      }
      if (oaEditHours > 0) {
        const oaBaseTime = new Date(
          existingPo.orderAcceptanceDate || existingPo.updatedAt || existingPo.createdAt
        ).getTime();
        if (Date.now() - oaBaseTime > oaEditHours * 60 * 60 * 1000) {
          return res.status(403).json({
            success: false,
            message: `Just a heads up: the ${oaEditHours}-hour edit window for this Order Acceptance (OA) has expired as per CRM Master Time Policies.`
          });
        }
      }
    }

    let finalOaNumber = orderAcceptanceNumber?.trim().toUpperCase();
    if (!finalOaNumber) {
      finalOaNumber =
        existingPo.orderAcceptanceNumber || (await generateNextOrderAcceptanceNumber(existingPo.poNumber));
    } else if (finalOaNumber !== existingPo.orderAcceptanceNumber) {
      const dup = await prisma.customerPo.findFirst({
        where: { orderAcceptanceNumber: finalOaNumber, id: { not: id } }
      });
      if (dup) {
        finalOaNumber = await generateNextOrderAcceptanceNumber(existingPo.poNumber);
      }
    }

    const updatedPo = await prisma.customerPo.update({
      where: { id },
      data: {
        orderAcceptanceNumber: finalOaNumber,
        orderAcceptanceDate: orderAcceptanceDate ? new Date(orderAcceptanceDate) : new Date(),
        deliveryCommitmentDate: deliveryCommitmentDate
          ? new Date(deliveryCommitmentDate)
          : existingPo.deliveryCommitmentDate,
        notes: typeof notes === 'string' ? notes : existingPo.notes,
        ...(typeof billingAddress === 'string' ? { billingAddress: billingAddress.trim() } : {}),
        ...((termsAndConditions && typeof termsAndConditions === 'object') || typeof subject === 'string'
          ? {
              termsAndConditions:
                termsAndConditions &&
                typeof termsAndConditions === 'object' &&
                Object.prototype.hasOwnProperty.call(termsAndConditions, 'customText')
                  ? {
                      customText: String(termsAndConditions.customText || ''),
                      ...(typeof subject === 'string'
                        ? { subject: subject.trim() }
                        : typeof termsAndConditions.subject === 'string'
                          ? { subject: termsAndConditions.subject.trim() }
                          : {})
                    }
                  : {
                      ...(typeof existingPo.termsAndConditions === 'object' && existingPo.termsAndConditions !== null
                        ? existingPo.termsAndConditions
                        : {}),
                      ...(termsAndConditions && typeof termsAndConditions === 'object' ? termsAndConditions : {}),
                      ...(typeof subject === 'string' ? { subject: subject.trim() } : {})
                    }
            }
          : {}),
        ...(bankDetails && typeof bankDetails === 'object'
          ? {
              bankDetails: Object.prototype.hasOwnProperty.call(bankDetails, 'customText')
                ? { customText: String(bankDetails.customText || '') }
                : {
                    ...(typeof existingPo.bankDetails === 'object' && existingPo.bankDetails !== null
                      ? existingPo.bankDetails
                      : {}),
                    ...bankDetails
                  }
            }
          : {}),
        ...(signatory && typeof signatory === 'object'
          ? {
              signatory: {
                ...(typeof existingPo.signatory === 'object' && existingPo.signatory !== null
                  ? existingPo.signatory
                  : {}),
                ...signatory
              }
            }
          : {}),
        status: existingPo.convertedProjectId ? existingPo.status : 'OA_ISSUED',
        statusHistory: stampStatusHistory(
          existingPo.statusHistory,
          'OA_ISSUED',
          orderAcceptanceDate ? new Date(orderAcceptanceDate) : new Date()
        ),
        updatedById: req.user?.id || null,
        updatedByName: getActorName(req.user)
      },
      include: customerPoInclude
    });

    await logAuditEvent({
      req,
      action: 'ORDER_ACCEPTANCE_GENERATED',
      module: 'crm',
      entityId: updatedPo.id,
      entityType: 'CustomerPo',
      afterData: {
        poNumber: updatedPo.poNumber,
        orderAcceptanceNumber: updatedPo.orderAcceptanceNumber,
        deliveryCommitmentDate: updatedPo.deliveryCommitmentDate,
        status: updatedPo.status
      }
    });

    res.status(200).json({
      success: true,
      message: `All set! Order Acceptance "${finalOaNumber}" generated successfully.`,
      customerPo: await formatCustomerPo(updatedPo)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/v1/crm/customer-pos/:id
 */
export const deleteCustomerPo = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existingPo = await prisma.customerPo.findUnique({ where: { id } });

    if (!existingPo) {
      return res.status(404).json({
        success: false,
        message: 'Customer Purchase Order not found.'
      });
    }

    if (existingPo.status === 'PROJECT_CONVERTED' || existingPo.status === 'WORK_ORDER_CREATED') {
      return res.status(400).json({
        success: false,
        message: 'Just a heads up: converted Project POs cannot be deleted.'
      });
    }

    // Check Delete Time Lock Window from CRM Module Governance Time Policies (PO & OA)
    const timePolicies = await getCustomerPoAndOaTimePolicies();
    const poDeleteHours = timePolicies.customerPo.deleteHours;
    if (poDeleteHours === 0) {
      return res.status(403).json({
        success: false,
        message: 'Deleting Customer POs is currently locked in CRM Master Time Policies.'
      });
    }
    if (poDeleteHours > 0) {
      const createdAtTime = new Date(existingPo.createdAt).getTime();
      if (Date.now() - createdAtTime > poDeleteHours * 60 * 60 * 1000) {
        return res.status(403).json({
          success: false,
          message: `Just a heads up: the ${poDeleteHours}-hour delete window for this Customer PO has expired as per CRM Master Time Policies.`
        });
      }
    }
    if (existingPo.orderAcceptanceNumber) {
      const oaDeleteHours = timePolicies.orderAcceptance.deleteHours;
      if (oaDeleteHours === 0) {
        return res.status(403).json({
          success: false,
          message: 'Deleting records with an Order Acceptance (OA) is currently locked in CRM Master Time Policies.'
        });
      }
      if (oaDeleteHours > 0) {
        const oaBaseTime = new Date(
          existingPo.orderAcceptanceDate || existingPo.createdAt
        ).getTime();
        if (Date.now() - oaBaseTime > oaDeleteHours * 60 * 60 * 1000) {
          return res.status(403).json({
            success: false,
            message: `Just a heads up: the ${oaDeleteHours}-hour delete window for this Order Acceptance (OA) has expired as per CRM Master Time Policies.`
          });
        }
      }
    }

    await prisma.customerPo.delete({ where: { id } });

    await logAuditEvent({
      req,
      action: 'CUSTOMER_PO_DELETED',
      module: 'crm',
      entityId: id,
      entityType: 'CustomerPo',
      beforeData: {
        poNumber: existingPo.poNumber,
        orderAcceptanceNumber: existingPo.orderAcceptanceNumber,
        companyName: existingPo.companyName
      },
      notes: `Customer PO ${existingPo.poNumber} (${existingPo.orderAcceptanceNumber}) deleted.`
    });

    res.status(200).json({
      success: true,
      message: `Customer PO "${existingPo.poNumber}" removed successfully.`
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/crm/customer-pos/:id/convert-project
 * 1-Click Handover: Convert Customer PO to Master Project Setup (PRJ-YYYY-XXXX / WO-YYYY-XXXX)
 */
export const convertCustomerPoToProject = async (req, res, next) => {
  try {
    const { id } = req.params;
    const customerPo = await prisma.customerPo.findUnique({
      where: { id },
      include: customerPoInclude
    });

    if (!customerPo) {
      return res.status(404).json({
        success: false,
        message: 'Customer Purchase Order not found.'
      });
    }

    if (!customerPo.orderAcceptanceNumber || !String(customerPo.orderAcceptanceNumber).trim() || customerPo.status === 'RECEIVED') {
      return res.status(400).json({
        success: false,
        message: `Just a heads up: please generate the Order Acceptance (OA) for Customer PO "${customerPo.poNumber}" before creating a Project.`
      });
    }

    if ((customerPo.status === 'PROJECT_CONVERTED' || customerPo.status === 'WORK_ORDER_CREATED') && customerPo.convertedProjectId) {
      return res.status(400).json({
        success: false,
        message: `This PO is already assigned to Work Order "${customerPo.convertedProjectId}".`
      });
    }

    await ensureDefaultStageMasters(req.user);
    const config = await ensureProjectSetupConfig(req.user);
    const policy = {
      ...DEFAULT_PROJECT_SETUP_POLICY,
      ...(typeof config.prefixLockPolicy === 'object' ? config.prefixLockPolicy : {})
    };

    const workOrderNumber = await generateNextWorkOrderNumber(policy);
    const projectId = workOrderNumber;

    const actorName = getActorName(req.user);
    const actorRole = req.user?.role?.name || 'Project Manager';

    const poModels = (customerPo.items || [])
      .filter((it) => it.qtyType !== 'EXTRA')
      .map((it) => it.description || it.modelCode)
      .filter(Boolean)
      .join(', ');
    const machineModel = poModels || 'Precision Winding Machine';
    const startDate = new Date();
    const targetDispatchDate = customerPo.deliveryCommitmentDate
      ? new Date(customerPo.deliveryCommitmentDate)
      : new Date(startDate.getTime() + 56 * 24 * 60 * 60 * 1000);

    const createdProject = await prisma.project.create({
      data: {
        projectId,
        workOrderNumber,
        projectName: `${customerPo.companyName} — ${machineModel}`,
        customerName: customerPo.companyName || customerPo.customerName,
        machineModel,
        customerPoId: customerPo.id,
        customerPoNumber: customerPo.poNumber,
        quotationRef: customerPo.quotationNumber || customerPo.quotationId || '',
        contractValue: customerPo.totalAmount || { currency: 'INR', amount: 0, exchangeRate: 1, baseAmountINR: 0 },
        startDate,
        targetDispatchDate,
        plantLocation: 'Main Works - Unit 1',
        projectManagerId: req.user?.id || null,
        projectManagerName: actorName,
        createdById: req.user?.id || null,
        createdByName: actorName,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    const stageTemplates = await prisma.stageMaster.findMany({
      where: { isActive: true },
      orderBy: { defaultOrder: 'asc' }
    });
    const allSubStageMasters = await prisma.departmentSubStageMaster.findMany({
      where: { isActive: true },
      orderBy: { defaultOrder: 'asc' }
    });

    for (let idx = 0; idx < stageTemplates.length; idx++) {
      const s = stageTemplates[idx];
      const offsetDays = Number(s.standardDaysOffset ?? (idx + 1) * 10);
      const targetDate = new Date(startDate.getTime() + offsetDays * 24 * 60 * 60 * 1000);
      const matchingSubs = allSubStageMasters.filter((ssm) => ssm.parentStageCode === s.stageCode);

      await prisma.milestone.create({
        data: {
          projectRefId: createdProject.id,
          projectId: createdProject.projectId,
          title: s.stageName,
          stage: s.stageCode,
          stageCode: s.stageCode,
          departmentModule: s.departmentModule || 'project-setup',
          order: s.defaultOrder || idx + 1,
          leadRole: s.leadRole || 'Project Manager',
          weightPercent: s.weightPercent || 10,
          completionPercent: 0,
          baselineDate: targetDate,
          projectedDate: targetDate,
          status: idx === 0 ? 'IN_PROGRESS' : 'NOT_STARTED',
          remarks: [
            {
              text: `Stage initialized from Customer PO ${customerPo.poNumber} (${customerPo.orderAcceptanceNumber}).`,
              authorName: actorName,
              authorRole: actorRole,
              authorId: req.user?.id || null,
              createdAt: new Date().toISOString()
            }
          ],
          createdById: req.user?.id || null,
          createdByName: actorName,
          updatedById: req.user?.id || null,
          updatedByName: actorName,
          subStages:
            matchingSubs.length > 0
              ? {
                  create: matchingSubs.map((ssm, sIdx) => ({
                    projectId: createdProject.projectId,
                    departmentModule: ssm.departmentModule,
                    subStageCode: ssm.subStageCode,
                    title: ssm.subStageName,
                    order: ssm.defaultOrder || sIdx + 1,
                    baselineStartDate: startDate,
                    targetEndDate: targetDate,
                    status: 'NOT_STARTED',
                    completionPercent: 0,
                    remarks: [],
                    createdById: req.user?.id || null,
                    createdByName: actorName,
                    updatedById: req.user?.id || null,
                    updatedByName: actorName
                  }))
                }
              : undefined
        }
      });
    }

    const updatedPo = await prisma.customerPo.update({
      where: { id },
      data: {
        status: 'WORK_ORDER_CREATED',
        statusHistory: stampStatusHistory(customerPo.statusHistory, 'WORK_ORDER_CREATED'),
        convertedProjectId: projectId,
        convertedAt: new Date(),
        updatedById: req.user?.id || null,
        updatedByName: actorName
      },
      include: customerPoInclude
    });

    await logAuditEvent({
      req,
      action: 'CUSTOMER_PO_CONVERTED_TO_PROJECT',
      module: 'crm',
      entityId: updatedPo.id,
      entityType: 'CustomerPo',
      afterData: { projectId: workOrderNumber, workOrderNumber },
      notes: `Customer PO ${updatedPo.poNumber} converted to Work Order ${workOrderNumber} for ${updatedPo.companyName}.`
    });

    res.status(200).json({
      success: true,
      message: `All set! Customer PO converted to Work Order: ${workOrderNumber}.`,
      projectId: workOrderNumber,
      workOrderNumber,
      project: createdProject,
      customerPo: await formatCustomerPo(updatedPo)
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/crm/customer-pos/export-excel
 * Exports filtered Customer POs to a single-sheet styled Excel (.xlsx) workbook
 * with all 6 PO lifecycle stage dates.
 */
export const exportCustomerPosExcel = async (req, res, next) => {
  try {
    const { poIds, filterSummary = '' } = req.body || {};

    const where = {};
    if (Array.isArray(poIds)) {
      const validIds = poIds.filter((id) => typeof id === 'string' && UUID_REGEX.test(id));
      where.id = { in: validIds };
    }

    const pos = await prisma.customerPo.findMany({
      where,
      include: customerPoInclude,
      orderBy: [{ poDate: 'desc' }, { createdAt: 'desc' }]
    });

    const ids = pos.map((p) => p.id);
    const convertedIds = pos.map((p) => p.convertedProjectId).filter(Boolean);
    const linkedProjects =
      ids.length > 0
        ? await prisma.project.findMany({
            where: {
              OR: [
                { customerPoId: { in: ids } },
                ...(convertedIds.length > 0
                  ? [{ projectId: { in: convertedIds } }, { workOrderNumber: { in: convertedIds } }]
                  : [])
              ]
            },
            select: {
              id: true,
              projectId: true,
              workOrderNumber: true,
              customerPoId: true,
              status: true,
              startDate: true,
              actualDispatchDate: true,
              createdAt: true
            }
          })
        : [];

    const projectMap = new Map();
    for (const proj of linkedProjects) {
      if (proj.customerPoId) projectMap.set(proj.customerPoId, proj);
      if (proj.projectId) projectMap.set(proj.projectId, proj);
      if (proj.workOrderNumber) projectMap.set(proj.workOrderNumber, proj);
    }

    const crmMaster = await prisma.crmMasterConfig.findFirst({ orderBy: { createdAt: 'asc' } }).catch(() => null);
    const companyInfo = crmMaster?.companyBillingInfo && typeof crmMaster.companyBillingInfo === 'object'
      ? {
          legalName: crmMaster.companyBillingInfo.companyName,
          logoUrl: crmMaster.companyBillingInfo.pdfHeaderBannerUrl || crmMaster.companyBillingInfo.logoPlateUrl,
          address: crmMaster.companyBillingInfo.worksAddress,
          gstin: crmMaster.companyBillingInfo.gstin,
          phone: crmMaster.companyBillingInfo.phone,
          email: crmMaster.companyBillingInfo.email
        }
      : {};

    const buffer = await buildCustomerPoExcelBuffer(pos, projectMap, String(filterSummary || ''), companyInfo);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `MH_Customer_PO_Register_${dateStamp}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
};

// ============================================================================
// CUSTOMER PO FINANCE & PAYMENT / ADVANCE LEDGER (MASTER TIME-POLICY GOVERNED)
// ============================================================================

const DEFAULT_PO_PAYMENT_TIME_POLICY = {
  editHours: 24,
  deleteHours: 12,
  label: 'Customer PO Payment / Advance'
};

/**
 * Fetches live Edit/Delete time window for Customer PO Payment transactions
 * from CRM Module Governance Settings (`module_governance_configs` where moduleKey='crm').
 */
async function getPoPaymentTimePolicy() {
  const gov = await prisma.moduleGovernanceConfig
    .findUnique({ where: { moduleKey: 'crm' } })
    .catch(() => null);
  const rawPolicy =
    gov?.timePolicy && typeof gov.timePolicy === 'object' ? gov.timePolicy.poPaymentTransaction : null;

  const editHours =
    rawPolicy && rawPolicy.editHours !== undefined && rawPolicy.editHours !== null
      ? Number(rawPolicy.editHours)
      : DEFAULT_PO_PAYMENT_TIME_POLICY.editHours;

  const deleteHours =
    rawPolicy && rawPolicy.deleteHours !== undefined && rawPolicy.deleteHours !== null
      ? Number(rawPolicy.deleteHours)
      : DEFAULT_PO_PAYMENT_TIME_POLICY.deleteHours;

  return {
    editHours: Number.isNaN(editHours) ? 24 : editHours,
    deleteHours: Number.isNaN(deleteHours) ? 12 : deleteHours,
    label: rawPolicy?.label || DEFAULT_PO_PAYMENT_TIME_POLICY.label
  };
}

function computePoPaymentSummary(po, payments) {
  const poGrandTotal = Number(po?.totalAmount?.baseAmountINR ?? po?.totalAmount?.amount ?? 0);
  const totalReceived = Math.round(
    (payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0) * 100
  ) / 100;
  const balancePending = Math.round((poGrandTotal - totalReceived) * 100) / 100;
  const receivedPercent =
    poGrandTotal > 0 ? Math.round((totalReceived / poGrandTotal) * 1000) / 10 : 0;

  return {
    poGrandTotal,
    totalReceived,
    balancePending,
    receivedPercent,
    paymentCount: (payments || []).length
  };
}

/**
 * GET /api/v1/crm/customer-pos/:id/payments
 */
export const getCustomerPoPayments = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ success: false, message: 'Invalid Customer PO ID.' });
    }

    const [po, payments, timePolicy] = await Promise.all([
      prisma.customerPo.findUnique({ where: { id } }),
      prisma.customerPoPayment.findMany({
        where: { customerPoId: id },
        orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }]
      }),
      getPoPaymentTimePolicy()
    ]);

    if (!po) {
      return res.status(404).json({ success: false, message: 'Customer PO not found.' });
    }

    const formattedPayments = payments.map((p) => ({ ...p, _id: p.id }));
    const summary = computePoPaymentSummary(po, formattedPayments);

    res.status(200).json({
      success: true,
      payments: formattedPayments,
      summary,
      timePolicy
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/crm/customer-pos/:id/payments
 */
export const addCustomerPoPayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ success: false, message: 'Invalid Customer PO ID.' });
    }

    const po = await prisma.customerPo.findUnique({ where: { id } });
    if (!po) {
      return res.status(404).json({ success: false, message: 'Customer PO not found.' });
    }

    const {
      paymentType = 'ADVANCE',
      amount,
      paymentDate,
      paymentMode = 'NEFT',
      transactionId = '',
      bankName = '',
      receiptUrl = '',
      receiptName = '',
      remarks = ''
    } = req.body || {};

    const numericAmount = Number(amount);
    if (!numericAmount || Number.isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid payment amount greater than 0.'
      });
    }

    if (!paymentDate) {
      return res.status(400).json({
        success: false,
        message: 'Please select the payment date.'
      });
    }

    const actorName = getActorName(req.user);

    const created = await prisma.customerPoPayment.create({
      data: {
        customerPoId: id,
        paymentType: String(paymentType || 'ADVANCE').trim().toUpperCase(),
        amount: Math.round(numericAmount * 100) / 100,
        currency: po.currency || 'INR',
        paymentDate: new Date(paymentDate),
        paymentMode: String(paymentMode || 'NEFT').trim().toUpperCase(),
        transactionId: String(transactionId || '').trim(),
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

    const allPayments = await prisma.customerPoPayment.findMany({
      where: { customerPoId: id },
      orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }]
    });
    const summary = computePoPaymentSummary(po, allPayments);

    await logAuditEvent({
      req,
      action: 'CUSTOMER_PO_PAYMENT_CREATED',
      module: 'crm',
      entityId: created.id,
      entityType: 'CustomerPoPayment',
      afterData: {
        poNumber: po.poNumber,
        paymentType: created.paymentType,
        amount: created.amount,
        paymentMode: created.paymentMode,
        transactionId: created.transactionId
      },
      notes: `Recorded ${created.paymentType} payment of ₹${created.amount} against PO ${po.poNumber} (Ref: ${created.transactionId || 'N/A'}).`
    });

    res.status(201).json({
      success: true,
      message: 'All set! Payment transaction recorded.',
      payment: { ...created, _id: created.id },
      summary
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/v1/crm/customer-pos/:id/payments/:paymentId
 */
export const updateCustomerPoPayment = async (req, res, next) => {
  try {
    const { id, paymentId } = req.params;
    if (!UUID_REGEX.test(id) || !UUID_REGEX.test(paymentId)) {
      return res.status(400).json({ success: false, message: 'Invalid PO or Payment ID.' });
    }

    const [po, existing, timePolicy] = await Promise.all([
      prisma.customerPo.findUnique({ where: { id } }),
      prisma.customerPoPayment.findFirst({ where: { id: paymentId, customerPoId: id } }),
      getPoPaymentTimePolicy()
    ]);

    if (!po || !existing) {
      return res.status(404).json({ success: false, message: 'Payment transaction not found.' });
    }

    // Strict Master Time Policy enforcement (no role bypass; change CRM Time Policy to Unlimited if needed)
    const editHours = timePolicy.editHours;
    if (editHours === 0) {
      return res.status(403).json({
        success: false,
        message:
          'Editing payment transactions is currently locked in CRM Master Time Policies. Update the Edit Window in CRM Masters → Settings → Time Policies to Unlimited if you need to edit this entry.'
      });
    }
    if (editHours > 0) {
      const elapsedHours = (Date.now() - new Date(existing.createdAt).getTime()) / (1000 * 60 * 60);
      if (elapsedHours > editHours) {
        return res.status(403).json({
          success: false,
          message: `The ${editHours}h edit window for this payment transaction has expired. To edit it, change the Edit Window in CRM Masters → Settings → Time Policies to Unlimited.`
        });
      }
    }

    const body = req.body || {};
    const numericAmount =
      body.amount !== undefined ? Number(body.amount) : Number(existing.amount);
    if (!numericAmount || Number.isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid payment amount greater than 0.'
      });
    }

    const actorName = getActorName(req.user);

    const updated = await prisma.customerPoPayment.update({
      where: { id: paymentId },
      data: {
        paymentType:
          body.paymentType !== undefined
            ? String(body.paymentType).trim().toUpperCase()
            : existing.paymentType,
        amount: Math.round(numericAmount * 100) / 100,
        paymentDate: body.paymentDate ? new Date(body.paymentDate) : existing.paymentDate,
        paymentMode:
          body.paymentMode !== undefined
            ? String(body.paymentMode).trim().toUpperCase()
            : existing.paymentMode,
        transactionId:
          body.transactionId !== undefined
            ? String(body.transactionId).trim()
            : existing.transactionId,
        bankName:
          body.bankName !== undefined ? String(body.bankName).trim() : existing.bankName,
        receiptUrl:
          body.receiptUrl !== undefined ? String(body.receiptUrl).trim() : existing.receiptUrl,
        receiptName:
          body.receiptName !== undefined ? String(body.receiptName).trim() : existing.receiptName,
        remarks: body.remarks !== undefined ? String(body.remarks).trim() : existing.remarks,
        updatedById: req.user?.id || null,
        updatedByName: actorName
      }
    });

    const allPayments = await prisma.customerPoPayment.findMany({
      where: { customerPoId: id },
      orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }]
    });
    const summary = computePoPaymentSummary(po, allPayments);

    await logAuditEvent({
      req,
      action: 'CUSTOMER_PO_PAYMENT_UPDATED',
      module: 'crm',
      entityId: updated.id,
      entityType: 'CustomerPoPayment',
      beforeData: {
        amount: existing.amount,
        paymentMode: existing.paymentMode,
        transactionId: existing.transactionId
      },
      afterData: {
        amount: updated.amount,
        paymentMode: updated.paymentMode,
        transactionId: updated.transactionId
      },
      notes: `Updated payment transaction (${updated.transactionId || updated.id}) for PO ${po.poNumber}.`
    });

    res.status(200).json({
      success: true,
      message: 'Great! Payment transaction updated.',
      payment: { ...updated, _id: updated.id },
      summary
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/v1/crm/customer-pos/:id/payments/:paymentId
 */
export const deleteCustomerPoPayment = async (req, res, next) => {
  try {
    const { id, paymentId } = req.params;
    if (!UUID_REGEX.test(id) || !UUID_REGEX.test(paymentId)) {
      return res.status(400).json({ success: false, message: 'Invalid PO or Payment ID.' });
    }

    const [po, existing, timePolicy] = await Promise.all([
      prisma.customerPo.findUnique({ where: { id } }),
      prisma.customerPoPayment.findFirst({ where: { id: paymentId, customerPoId: id } }),
      getPoPaymentTimePolicy()
    ]);

    if (!po || !existing) {
      return res.status(404).json({ success: false, message: 'Payment transaction not found.' });
    }

    // Strict Master Time Policy enforcement (-1 or 0 = Strict Lock; >0 = allowed within deleteHours)
    const deleteHours = timePolicy.deleteHours;
    if (deleteHours <= 0) {
      return res.status(403).json({
        success: false,
        message:
          'Deleting payment transactions is locked in CRM Master Time Policies. Update the Delete Window in CRM Masters → Settings → Time Policies if you need to remove this entry.'
      });
    }
    const elapsedHours = (Date.now() - new Date(existing.createdAt).getTime()) / (1000 * 60 * 60);
    if (elapsedHours > deleteHours) {
      return res.status(403).json({
        success: false,
        message: `The ${deleteHours}h delete window for this payment transaction has expired. Update the Delete Window in CRM Masters → Settings → Time Policies if you need to remove it.`
      });
    }

    await prisma.customerPoPayment.delete({ where: { id: paymentId } });

    const remainingPayments = await prisma.customerPoPayment.findMany({
      where: { customerPoId: id },
      orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }]
    });
    const summary = computePoPaymentSummary(po, remainingPayments);

    await logAuditEvent({
      req,
      action: 'CUSTOMER_PO_PAYMENT_DELETED',
      module: 'crm',
      entityId: existing.id,
      entityType: 'CustomerPoPayment',
      beforeData: {
        poNumber: po.poNumber,
        amount: existing.amount,
        paymentMode: existing.paymentMode,
        transactionId: existing.transactionId
      },
      notes: `Deleted payment transaction of ₹${existing.amount} (Ref: ${existing.transactionId || 'N/A'}) from PO ${po.poNumber}.`
    });

    res.status(200).json({
      success: true,
      message: 'Payment transaction deleted.',
      summary
    });
  } catch (error) {
    next(error);
  }
};
