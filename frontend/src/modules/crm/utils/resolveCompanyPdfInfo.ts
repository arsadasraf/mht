import { CompanyBillingInfo } from '../../../types/crm';

export type PdfCompanyInfoMode = 'LATEST' | 'SNAPSHOT';

export interface ResolvedPdfCompanyInfo {
  companyName: string;
  tagline: string;
  worksAddress: string;
  phone: string;
  email: string;
  website: string;
  gstin: string;
  pan: string;
  bankName: string;
  bankBranch: string;
  accountNumber: string;
  ifscCode: string;
  swiftCode: string;
  authorizedSignatory: string;
  signatoryPhone: string;
  logoIconUrl: string;
  logoPlateUrl: string;
  pdfHeaderBannerUrl: string;
  /** Preferred corporate nameplate / banner logo for PDF headers */
  headerLogoUrl: string;
}

const pick = (...vals: Array<string | undefined | null>): string => {
  for (const v of vals) {
    if (typeof v === 'string' && v.trim() !== '') return v.trim();
  }
  return '';
};

/**
 * Resolves all CRM > Masters > Company Info fields for Quotation & Order Acceptance PDFs.
 * - mode === 'LATEST': prioritizes live CRM Master Company Info (falls back to saved doc snapshot).
 * - mode === 'SNAPSHOT': prioritizes historical snapshot saved on the Quotation/OA (falls back to live master).
 */
export function resolveCompanyPdfInfo(params: {
  mode: PdfCompanyInfoMode;
  master?: Partial<CompanyBillingInfo> | null;
  snapshot?: Record<string, any> | null;
  bankDetails?: Record<string, any> | null;
  signatory?: Record<string, any> | null;
}): ResolvedPdfCompanyInfo {
  const { mode, master, snapshot, bankDetails, signatory } = params;
  const m = master || {};
  const s = snapshot || {};
  const b = bankDetails || {};
  const sig = signatory || {};

  const choose = (liveVal?: string, snapVal?: string, fallback = '') =>
    mode === 'LATEST' ? pick(liveVal, snapVal, fallback) : pick(snapVal, liveVal, fallback);

  const stripLegacyBranding = (url: string) => {
    const clean = String(url || '').trim();
    if (!clean || clean.includes('/branding/mh_logo_plate.png') || clean.includes('/branding/mh_icon.png')) {
      return '';
    }
    return clean;
  };

  const logoIconUrl = stripLegacyBranding(choose(m.logoIconUrl, s.logoIconUrl || sig.logoIconUrl, ''));
  const logoPlateUrl = stripLegacyBranding(choose(m.logoPlateUrl, s.logoPlateUrl || sig.logoPlateUrl, ''));
  const pdfHeaderBannerUrl = stripLegacyBranding(
    choose(m.pdfHeaderBannerUrl, s.pdfHeaderBannerUrl || sig.pdfHeaderBannerUrl, logoPlateUrl)
  );

  const headerLogoUrl = pick(pdfHeaderBannerUrl, logoPlateUrl, logoIconUrl);

  const phone = choose(m.phone, s.phone || sig.companyPhone);
  const signatoryPhone = choose(m.signatoryPhone, s.signatoryPhone || sig.signatoryPhone, phone);

  return {
    companyName: choose(m.companyName, s.companyName || sig.forCompany || b.accountName, 'Machine House - Winding Technologies'),
    tagline: choose(m.tagline, s.tagline || sig.tagline),
    worksAddress: choose(m.worksAddress, s.worksAddress || sig.companyAddress),
    phone,
    email: choose(m.email, s.email || sig.companyEmail),
    website: choose(m.website, s.website || sig.companyWebsite),
    gstin: choose(m.gstin, s.gstin || b.gstNo),
    pan: choose(m.pan, s.pan || b.pan),
    bankName: choose(m.bankName, s.bankName || b.bankName),
    bankBranch: choose(m.bankBranch, s.bankBranch || b.branch),
    accountNumber: choose(m.accountNumber, s.accountNumber || b.accountNo),
    ifscCode: choose(m.ifscCode, s.ifscCode || b.ifscCode),
    swiftCode: choose(m.swiftCode, s.swiftCode || b.swiftCode),
    authorizedSignatory: choose(m.authorizedSignatory, s.authorizedSignatory || sig.signatoryName),
    signatoryPhone,
    logoIconUrl,
    logoPlateUrl,
    pdfHeaderBannerUrl,
    headerLogoUrl
  };
}
