/**
 * Machine House (MH) ERP — Unified Corporate PDF Print Engine
 *
 * Single source of truth for all browser-generated PDF documents across all 10 modules.
 * - Uses an isolated hidden <iframe> (zero popup blockers, zero raw window.print() UI chrome).
 * - Waits for all <img> tags (including S3 logos & icons) to finish loading before printing.
 * - Strict S3 Logo/Icon Rule: Renders logo/icon ONLY when a real uploaded URL exists (zero /branding/ fallback).
 * - Compact, crisp corporate layout with Industrial Safety Orange (#FF6A00) identity.
 */

export interface MhPdfCompanyInfo {
  legalName?: string;
  companyName?: string;
  tagline?: string;
  logoUrl?: string;
  iconUrl?: string;
  address?: string;
  registeredAddress?: string;
  factoryAddress?: string;
  phone?: string;
  email?: string;
  website?: string;
  gstin?: string;
  pan?: string;
  cin?: string;
  msmeNo?: string;
  iecCode?: string;
  bankDetails?: {
    bankName?: string;
    accountName?: string;
    accountNumber?: string;
    ifscCode?: string;
    branchName?: string;
    branch?: string;
    swiftCode?: string;
  };
}

export interface PrintMhPdfOptions {
  documentTitle: string;
  bodyHtml: string;
  orientation?: 'portrait' | 'landscape';
  marginMm?: number;
  extraCss?: string;
  copyParentStyles?: boolean;
}

export const escapePdfHtml = (val: unknown): string =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Returns a clean uploaded URL only if it is a real S3/HTTP/data image URL,
 * strictly ignoring legacy static `/branding/` fallback paths.
 */
export const sanitizeUploadedAssetUrl = (url?: string | null): string => {
  const clean = String(url || '').trim();
  if (!clean) return '';
  if (clean.includes('/branding/mh_logo_plate.png') || clean.includes('/branding/mh_icon.png')) {
    return '';
  }
  return clean;
};

/**
 * Normalizes company profile objects from CRM Masters, Purchase Masters, Store Config,
 * or Dispatch Masters into one unified MhPdfCompanyInfo shape.
 */
export const normalizeCompanyPdfProfile = (raw?: any): MhPdfCompanyInfo => {
  if (!raw || typeof raw !== 'object') {
    return { legalName: 'Machine House - Winding Technologies' };
  }
  const legalName = String(raw.legalName || raw.companyName || raw.name || 'Machine House - Winding Technologies').trim();
  const address = String(
    raw.registeredAddress || raw.address || raw.factoryAddress || ''
  ).trim();
  const factoryAddress = String(raw.factoryAddress || '').trim();
  return {
    legalName,
    companyName: legalName,
    tagline: String(raw.tagline || '').trim(),
    logoUrl: sanitizeUploadedAssetUrl(raw.logoUrl),
    iconUrl: sanitizeUploadedAssetUrl(raw.iconUrl),
    address,
    registeredAddress: String(raw.registeredAddress || raw.address || '').trim(),
    factoryAddress: factoryAddress && factoryAddress !== address ? factoryAddress : '',
    phone: String(raw.phone || raw.contactPhone || '').trim(),
    email: String(raw.email || raw.contactEmail || '').trim(),
    website: String(raw.website || '').trim(),
    gstin: String(raw.gstin || raw.gstNumber || '').trim(),
    pan: String(raw.pan || raw.panNumber || '').trim(),
    cin: String(raw.cin || raw.cinNumber || '').trim(),
    msmeNo: String(raw.msmeNo || raw.udyamNo || '').trim(),
    iecCode: String(raw.iecCode || '').trim(),
    bankDetails: raw.bankDetails && typeof raw.bankDetails === 'object' ? raw.bankDetails : undefined
  };
};

/**
 * Builds the unified compact corporate letterhead + centered Safety Orange document title banner.
 */
export const buildMhPdfHeaderHtml = (params: {
  company: MhPdfCompanyInfo;
  documentTitle: string;
  accentColor?: string;
  metaRightHtml?: string;
}): string => {
  const company = normalizeCompanyPdfProfile(params.company);
  const accent = params.accentColor || '#FF6A00';

  const contactBits = [
    company.phone ? `Ph: ${escapePdfHtml(company.phone)}` : '',
    company.email ? `Email: ${escapePdfHtml(company.email)}` : '',
    company.website ? `Web: ${escapePdfHtml(company.website)}` : ''
  ].filter(Boolean);

  const taxBits = [
    company.gstin ? `GSTIN: ${escapePdfHtml(company.gstin)}` : '',
    company.pan ? `PAN: ${escapePdfHtml(company.pan)}` : '',
    company.cin ? `CIN: ${escapePdfHtml(company.cin)}` : '',
    company.msmeNo ? `MSME: ${escapePdfHtml(company.msmeNo)}` : ''
  ].filter(Boolean);

  return `
    <div class="mh-letterhead" style="border-top: 3.5px solid ${accent};">
      <div class="mh-lh-left">
        ${
          company.logoUrl
            ? `<img src="${escapePdfHtml(company.logoUrl)}" alt="${escapePdfHtml(company.legalName)}" class="mh-lh-logo" />`
            : ''
        }
        <div class="mh-lh-info">
          <div class="mh-lh-name">${escapePdfHtml(company.legalName)}</div>
          ${company.tagline ? `<div class="mh-lh-tagline">${escapePdfHtml(company.tagline)}</div>` : ''}
          ${company.address ? `<div class="mh-lh-line">${escapePdfHtml(company.address)}</div>` : ''}
          ${company.factoryAddress ? `<div class="mh-lh-line">Works: ${escapePdfHtml(company.factoryAddress)}</div>` : ''}
          ${contactBits.length ? `<div class="mh-lh-line">${contactBits.join(' &nbsp;|&nbsp; ')}</div>` : ''}
          ${taxBits.length ? `<div class="mh-lh-tax">${taxBits.join(' &nbsp;|&nbsp; ')}</div>` : ''}
        </div>
      </div>
      <div class="mh-lh-right">
        ${
          company.iconUrl
            ? `<img src="${escapePdfHtml(company.iconUrl)}" alt="" class="mh-lh-icon" />`
            : ''
        }
        ${params.metaRightHtml ? `<div class="mh-lh-meta">${params.metaRightHtml}</div>` : ''}
      </div>
    </div>
    <div class="mh-title-banner" style="background: ${accent};">
      ${escapePdfHtml(params.documentTitle)}
    </div>
  `;
};

/**
 * Builds the unified compact signatory & computer-generated document footer.
 */
export const buildMhPdfFooterHtml = (params: {
  company: MhPdfCompanyInfo;
  documentNumber?: string;
  leftSignatoryLabel?: string;
  rightSignatoryLabel?: string;
  disclaimer?: string;
}): string => {
  const company = normalizeCompanyPdfProfile(params.company);
  const generatedOn = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  return `
    <div class="mh-footer">
      <div class="mh-sign-row">
        <div class="mh-sign-box">
          ${params.leftSignatoryLabel ? `<div class="mh-sign-label">${escapePdfHtml(params.leftSignatoryLabel)}</div><div class="mh-sign-line"></div>` : ''}
        </div>
        <div class="mh-sign-box mh-sign-right">
          <div class="mh-sign-company">For ${escapePdfHtml(company.legalName)}</div>
          <div class="mh-sign-line"></div>
          <div class="mh-sign-label">${escapePdfHtml(params.rightSignatoryLabel || 'Authorized Signatory')}</div>
        </div>
      </div>
      <div class="mh-foot-meta">
        <span>${escapePdfHtml(params.disclaimer || 'System-generated document from Machine House ERP.')}</span>
        <span>${params.documentNumber ? `Ref: ${escapePdfHtml(params.documentNumber)} • ` : ''}Generated: ${escapePdfHtml(generatedOn)}</span>
      </div>
    </div>
  `;
};

export const buildMhPdfBaseCss = (orientation: 'portrait' | 'landscape' = 'portrait', marginMm = 8): string => `
  @page {
    size: A4 ${orientation};
    margin: ${marginMm}mm;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #0f172a;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
    font-size: 10.5px;
    line-height: 1.4;
  }
  .mh-doc {
    width: 100%;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    overflow: hidden;
    background: #ffffff;
  }
  .mh-letterhead {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    padding: 10px 14px;
    background: #ffffff;
    border-bottom: 1px solid #e2e8f0;
  }
  .mh-lh-left {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    flex: 1;
    min-width: 0;
  }
  .mh-lh-logo {
    max-height: 44px;
    max-width: 150px;
    object-fit: contain;
    flex-shrink: 0;
  }
  .mh-lh-info {
    flex: 1;
    min-width: 0;
  }
  .mh-lh-name {
    font-size: 13.5px;
    font-weight: 800;
    color: #0f172a;
    letter-spacing: -0.01em;
  }
  .mh-lh-tagline {
    font-size: 9px;
    font-weight: 600;
    color: #ea580c;
    margin-top: 1px;
  }
  .mh-lh-line {
    font-size: 9px;
    color: #475569;
    margin-top: 2px;
  }
  .mh-lh-tax {
    font-size: 9px;
    font-weight: 700;
    color: #1e293b;
    margin-top: 3px;
  }
  .mh-lh-right {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    flex-shrink: 0;
  }
  .mh-lh-icon {
    width: 40px;
    height: 40px;
    object-fit: contain;
  }
  .mh-lh-meta {
    text-align: right;
    font-size: 9px;
    color: #334155;
  }
  .mh-title-banner {
    text-align: center;
    color: #ffffff;
    font-size: 11.5px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    padding: 5px 12px;
  }
  .mh-body {
    padding: 10px 14px;
  }
  .mh-grid-2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-bottom: 10px;
  }
  .mh-grid-3 {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-bottom: 10px;
  }
  .mh-grid-4 {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-bottom: 10px;
  }
  .mh-card {
    border: 1px solid #e2e8f0;
    border-radius: 5px;
    padding: 8px 10px;
    background: #f8fafc;
    break-inside: avoid;
  }
  .mh-card-title {
    font-size: 8.5px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #64748b;
    margin-bottom: 4px;
  }
  .mh-kv-row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-size: 9.5px;
    padding: 1.5px 0;
  }
  .mh-kv-k {
    color: #64748b;
    font-weight: 600;
  }
  .mh-kv-v {
    color: #0f172a;
    font-weight: 700;
    text-align: right;
  }
  table.mh-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 10px;
    font-size: 9.5px;
  }
  table.mh-table th {
    background: #f1f5f9;
    color: #334155;
    font-weight: 800;
    text-transform: uppercase;
    font-size: 8.5px;
    letter-spacing: 0.04em;
    padding: 5px 6px;
    border: 1px solid #cbd5e1;
    text-align: left;
  }
  table.mh-table td {
    padding: 5px 6px;
    border: 1px solid #cbd5e1;
    vertical-align: top;
    color: #0f172a;
  }
  table.mh-table tr {
    break-inside: avoid;
  }
  .mh-right { text-align: right !important; }
  .mh-center { text-align: center !important; }
  .mh-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .mh-bold { font-weight: 700; }
  .mh-muted { color: #64748b; font-size: 8.5px; }
  .mh-badge {
    display: inline-block;
    padding: 1.5px 6px;
    border-radius: 4px;
    font-size: 8.5px;
    font-weight: 700;
    border: 1px solid #cbd5e1;
    background: #f8fafc;
    color: #0f172a;
  }
  .mh-badge-orange { background: #fff7ed; color: #c2410c; border-color: #fed7aa; }
  .mh-badge-green { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
  .mh-badge-red { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }
  .mh-badge-amber { background: #fffbeb; color: #b45309; border-color: #fde68a; }
  .mh-note-box {
    border: 1px solid #fde68a;
    background: #fffbeb;
    border-radius: 5px;
    padding: 7px 10px;
    font-size: 9.5px;
    color: #78350f;
    margin-bottom: 10px;
    break-inside: avoid;
  }
  .mh-footer {
    border-top: 1px solid #e2e8f0;
    padding: 10px 14px 8px;
    background: #ffffff;
    break-inside: avoid;
  }
  .mh-sign-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 20px;
    margin-bottom: 8px;
  }
  .mh-sign-box {
    min-width: 180px;
  }
  .mh-sign-right {
    text-align: right;
  }
  .mh-sign-company {
    font-size: 9.5px;
    font-weight: 800;
    color: #0f172a;
    margin-bottom: 24px;
  }
  .mh-sign-line {
    border-bottom: 1px solid #94a3b8;
    margin-bottom: 3px;
    min-height: 20px;
  }
  .mh-sign-label {
    font-size: 8.5px;
    font-weight: 600;
    color: #64748b;
  }
  .mh-foot-meta {
    display: flex;
    justify-content: space-between;
    font-size: 8px;
    color: #94a3b8;
    border-top: 1px dashed #e2e8f0;
    padding-top: 4px;
  }
`;

/**
 * Prints an HTML document cleanly via an isolated hidden <iframe>, waiting for all images
 * (including S3 logos/icons) to finish loading before invoking the browser print dialog.
 */
export const printMhHtmlDocument = ({
  documentTitle,
  bodyHtml,
  orientation = 'portrait',
  marginMm = 8,
  extraCss = '',
  copyParentStyles = false
}: PrintMhPdfOptions): void => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const existing = document.getElementById('mh-unified-print-frame');
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'mh-unified-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!iframeDoc) {
    document.body.removeChild(iframe);
    return;
  }

  let copiedStyles = '';
  if (copyParentStyles) {
    document.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
      copiedStyles += node.outerHTML;
    });
  }

  iframeDoc.open();
  iframeDoc.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapePdfHtml(documentTitle)}</title>
  ${copiedStyles}
  <style>
    ${buildMhPdfBaseCss(orientation, marginMm)}
    ${extraCss}
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`);
  iframeDoc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 2500);
    }
  };

  const imgs = Array.from(iframeDoc.images || []);
  if (imgs.length === 0) {
    setTimeout(triggerPrint, 200);
    return;
  }

  let settled = false;
  const finishOnce = () => {
    if (settled) return;
    settled = true;
    setTimeout(triggerPrint, 120);
  };

  const fallbackTimer = setTimeout(finishOnce, 2000);
  let remaining = imgs.length;
  const onDone = () => {
    remaining -= 1;
    if (remaining <= 0) {
      clearTimeout(fallbackTimer);
      finishOnce();
    }
  };

  imgs.forEach((img) => {
    if (img.complete) {
      onDone();
    } else {
      img.addEventListener('load', onDone, { once: true });
      img.addEventListener('error', onDone, { once: true });
    }
  });
};
