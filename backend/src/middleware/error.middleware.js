/**
 * Central Error Handling Middleware & Database Error Sanitizer
 * OWASP Top 10 - A05:2021 Security Misconfiguration & Information Disclosure Prevention
 *
 * Guarantees that ZERO raw Prisma, PostgreSQL, SQL, stack trace, or internal SDK/JS error
 * details ever reach the client. Full diagnostics are logged server-side with an opaque referenceId.
 */

import crypto from 'crypto';

const FRIENDLY_FIELD_NAMES = {
  workOrderNumber: 'Work Order Number',
  projectId: 'Work Order Number',
  stageCode: 'Stage Code',
  subStageCode: 'Sub-Stage Code',
  poNumber: 'Purchase Order Number',
  orderAcceptanceNumber: 'Order Acceptance (OA) Number',
  leadNumber: 'Enquiry Number',
  quoteNumber: 'Quotation Number',
  customerCode: 'Customer Code',
  companyName: 'Company Name',
  modelCode: 'Product Model Code',
  itemCode: 'Item Code',
  itemCode_revision: 'Item Code & Revision',
  revision: 'Revision',
  bomNumber: 'BOM Number',
  ecoNumber: 'ECO Number',
  ecnNumber: 'ECN Number',
  rfqNumber: 'RFQ Number',
  billNumber: 'Vendor Bill Number',
  vendorCode: 'Vendor Code',
  gateEntryNumber: 'Gate Entry Number',
  inspectionNumber: 'QC Inspection Number',
  scnNumber: 'SCN Number',
  grnNumber: 'GRN Number',
  mrNumber: 'Material Request Number',
  dcNumber: 'Delivery Challan Number',
  allocationNumber: 'Allocation Number',
  consumptionNumber: 'Consumption Number',
  transactionNumber: 'Transaction Number',
  binCode: 'Bin Code',
  locationName: 'Storage Location Name',
  trialRunNumber: 'Trial Run Number',
  dispatchNumber: 'Dispatch Number',
  packingListNumber: 'Packing List Number',
  warrantyNumber: 'Warranty Number',
  ticketNumber: 'Service Ticket Number',
  memberCode: 'Team Member Code',
  moduleKey: 'Module Setting',
  configKey: 'Configuration Key',
  googleId: 'Google Account',
  email: 'Email Address',
  name: 'Name',
  slug: 'Code / Slug'
};

/**
 * Patterns that indicate an internal, database, or technical message that must NEVER
 * be shown verbatim to an end user.
 */
const TECHNICAL_LEAK_REGEX =
  /(prisma|p20\d{2}|postgres|postgresql|sequelize|sql|select\s+.+\s+from|insert\s+into|update\s+.+\s+set|delete\s+from|relation\s+"|column\s+"|constraint\s+"|unique constraint|foreign key|null value in column|invalid input syntax|econnrefused|etimedout|enotfound|eaddrinuse|typeerror|referenceerror|syntaxerror|rangeerror|cannot read propert|is not a function|is not defined|undefined is not|unexpected token|aws|s3|accessdenied|nosuchbucket|invalidaccesskeyid|signaturedoesnotmatch|google-auth|pem|openssl|node_modules|\.js:\d+|at\s+\w+\s+\()/i;

export const isSafeUserMessage = (msg) => {
  if (typeof msg !== 'string') return false;
  const trimmed = msg.trim();
  if (!trimmed || trimmed.length > 350) return false;
  if (trimmed.includes('\n')) return false;
  return !TECHNICAL_LEAK_REGEX.test(trimmed);
};

/**
 * Maps any Prisma, PostgreSQL, Zod, JWT, body-parser, or unknown exception into a
 * guaranteed-safe HTTP statusCode, friendly human message, and fixHint.
 * Exported so bulk-import row catches can also sanitize per-row DB errors cleanly.
 */
export const sanitizeDbOrInternalError = (err) => {
  const defaultResult = {
    statusCode: 500,
    message: "We couldn't complete this action right now. Please try again.",
    fixHint: 'Please refresh the page or try again in a moment.'
  };

  if (!err || typeof err !== 'object') {
    return defaultResult;
  }

  const code = String(err.code || '').trim();
  const name = String(err.name || '').trim();

  // 1. Prisma Known Request Errors (P2xxx)
  if (code === 'P2002') {
    const rawTargets = Array.isArray(err.meta?.target)
      ? err.meta.target
      : err.meta?.target
      ? [String(err.meta.target)]
      : [];
    const friendlyTargets = rawTargets
      .map((t) => FRIENDLY_FIELD_NAMES[String(t).trim()] || null)
      .filter(Boolean);
    const label = friendlyTargets.length > 0 ? [...new Set(friendlyTargets)].join(' / ') : 'details';
    return {
      statusCode: 409,
      message: `Just a heads up: a record with these ${label} already exists. Duplicate entries are not allowed.`,
      fixHint: friendlyTargets.length > 0
        ? `Please enter a unique ${label} to continue.`
        : 'Please check for duplicate codes or names and try again.'
    };
  }

  if (code === 'P2025' || code === 'P2001' || code === 'P2015' || code === 'P2018') {
    return {
      statusCode: 404,
      message: "We couldn't find that record. It may have already been removed or updated.",
      fixHint: 'Please refresh the list and try again.'
    };
  }

  if (code === 'P2003' || code === 'P2014') {
    return {
      statusCode: 400,
      message: 'This record is linked to other active entries and cannot be modified or removed right now.',
      fixHint: 'Please check the linked references and try again.'
    };
  }

  if (code === 'P2000') {
    return {
      statusCode: 400,
      message: 'One of the text fields is too long. Please shorten it and try again.',
      fixHint: 'Keep text entries concise and within standard field limits.'
    };
  }

  if (code === 'P2011' || code === 'P2012') {
    return {
      statusCode: 400,
      message: 'Some required fields are missing. Please fill in all required details and try again.',
      fixHint: 'Check all fields marked with a red asterisk (*).'
    };
  }

  if (
    code === 'P2023' ||
    code === 'P2005' ||
    code === 'P2006' ||
    code === 'P2007' ||
    code === 'P2020' ||
    code === 'P2033'
  ) {
    return {
      statusCode: 400,
      message: 'Some entered values are not in the right format. Please review your inputs and try again.',
      fixHint: 'Verify dates, numbers, and dropdown selections.'
    };
  }

  if (code === 'P2021' || code === 'P2022') {
    return {
      statusCode: 503,
      message: 'The service is currently updating. Please try again in a moment.',
      fixHint: 'If this continues, please contact your system administrator.'
    };
  }

  if (code === 'P2024' || code === 'P2028' || code === 'P2034') {
    return {
      statusCode: 503,
      message: 'The server is busy right now. Please wait a second and try again.',
      fixHint: 'Retry your last action in a few seconds.'
    };
  }

  // Catch any other Prisma error code (P1xxx / P2xxx / P3xxx / P5xxx / P6xxx)
  if (/^P\d{4}$/.test(code)) {
    return {
      statusCode: 400,
      message: "We couldn't save those changes right now. Please check your inputs and try again.",
      fixHint: 'Verify required fields and try again.'
    };
  }

  // 2. Prisma Error Classes (Validation, Initialization, Unknown, Rust Panic)
  if (name === 'PrismaClientValidationError') {
    return {
      statusCode: 400,
      message: "We couldn't process those details. Please check your inputs and try again.",
      fixHint: 'Verify required fields, dates, and numeric values.'
    };
  }

  if (
    name === 'PrismaClientInitializationError' ||
    name === 'PrismaClientUnknownRequestError' ||
    name === 'PrismaClientRustPanicError'
  ) {
    return {
      statusCode: 503,
      message: "We're having trouble reaching the service right now. Please try again in a moment.",
      fixHint: 'Please wait a few seconds and retry.'
    };
  }

  // 3. Raw PostgreSQL SQLSTATE error codes (defense-in-depth)
  if (code === '23505') {
    return {
      statusCode: 409,
      message: 'Just a heads up: a duplicate record already exists. Duplicate entries are not allowed.',
      fixHint: 'Please enter a unique value to continue.'
    };
  }
  if (code === '23503') {
    return {
      statusCode: 400,
      message: 'This record is linked to another item that does not exist or cannot be removed.',
      fixHint: 'Please select a valid reference and try again.'
    };
  }
  if (code === '23502') {
    return {
      statusCode: 400,
      message: 'Some required details are missing. Please fill in all required fields and try again.',
      fixHint: 'Check all fields marked with a red asterisk (*).'
    };
  }
  if (code === '22P02' || code === '22001' || code === '22003') {
    return {
      statusCode: 400,
      message: 'One of the entered values is invalid or out of range. Please check your inputs.',
      fixHint: 'Verify numbers, dates, and text lengths.'
    };
  }
  if (code === '40P01' || code === '57P01' || code === '53300') {
    return {
      statusCode: 503,
      message: 'The server is temporarily busy. Please try again in a moment.',
      fixHint: 'Retry your action in a few seconds.'
    };
  }

  // 4. Zod Validation Errors (if thrown directly without validate.middleware)
  if (name === 'ZodError' && Array.isArray(err.errors)) {
    const firstIssue = err.errors[0];
    const cleanIssueMsg =
      firstIssue?.message && isSafeUserMessage(firstIssue.message)
        ? firstIssue.message
        : 'Please check the highlighted required fields and try again.';
    return {
      statusCode: 400,
      message: cleanIssueMsg,
      fixHint: 'Please review the form fields and try again.'
    };
  }

  // 5. Express body-parser / payload errors
  if (err.type === 'entity.parse.failed' || (name === 'SyntaxError' && err.status === 400)) {
    return {
      statusCode: 400,
      message: "The request format wasn't valid. Please refresh the page and try again.",
      fixHint: 'Refresh the page and resubmit.'
    };
  }
  if (err.type === 'entity.too.large' || err.status === 413) {
    return {
      statusCode: 413,
      message: 'The file or data you are uploading is too large. Please try a smaller file.',
      fixHint: 'Reduce the file size and try uploading again.'
    };
  }

  // 6. JWT Authentication Errors
  if (name === 'JsonWebTokenError' || name === 'NotBeforeError') {
    return {
      statusCode: 401,
      message: 'Your sign-in session is invalid. Please sign in again.',
      fixHint: 'Please sign in again to continue.'
    };
  }
  if (name === 'TokenExpiredError') {
    return {
      statusCode: 401,
      message: 'Your session has expired. Please sign in again.',
      fixHint: 'Refresh your session or sign in again.'
    };
  }

  // 7. File Upload (Multer) Errors (defense-in-depth)
  if (name === 'MulterError') {
    return {
      statusCode: 400,
      message:
        code === 'LIMIT_FILE_SIZE'
          ? 'The uploaded file is too large. Please choose a smaller file.'
          : "We couldn't process the uploaded file. Please check the file type and try again.",
      fixHint: 'Verify file size and format.'
    };
  }

  // 8. Intentional Operational Errors explicitly marked safe by our own controllers/services
  if (err.isOperational === true) {
    const sc = Number(err.statusCode || err.status || 400);
    const validStatus = sc >= 400 && sc < 600 ? sc : 400;
    const safeMsg = isSafeUserMessage(err.message) ? err.message.trim() : defaultResult.message;
    return {
      statusCode: validStatus,
      message: safeMsg,
      fixHint: isSafeUserMessage(err.fixHint) ? err.fixHint.trim() : defaultResult.fixHint
    };
  }

  // 9. Everything else (unexpected runtime / DB / SDK errors): NEVER expose err.message!
  return defaultResult;
};

/**
 * Helper to create a clean operational error in controllers/services whose message is
 * intentionally safe to show to end users.
 */
export const createAppError = (message, statusCode = 400, fixHint = '') => {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.isOperational = true;
  if (fixHint) err.fixHint = fixHint;
  return err;
};

export const errorHandler = (err, req, res, next) => {
  const referenceId = `ERR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  // Full diagnostic logging stays strictly server-side
  console.error(
    `[API Error][${referenceId}] ${req.method} ${req.originalUrl} ->`,
    err?.name || 'Error',
    err?.code || '',
    err?.message || ''
  );

  const sanitized = sanitizeDbOrInternalError(err);

  if (res.headersSent) {
    return next(err);
  }

  return res.status(sanitized.statusCode).json({
    success: false,
    message: sanitized.message,
    fixHint: sanitized.fixHint,
    referenceId,
    timestamp: new Date().toISOString()
  });
};
