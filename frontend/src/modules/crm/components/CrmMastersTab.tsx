'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  Save,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  FileText,
  X,
  Sparkles,
  Upload,
  Trash2,
  Image as ImageIcon,
  Users,
  Sliders,
  Clock,
  Tag
} from 'lucide-react';
import CustomerMasterSubTab from './CustomerMasterSubTab';
import CategoriesMasterSubTab from './CategoriesMasterSubTab';
import ModuleGovernanceSettings, { GovernanceSubTab } from '../../../components/ui/ModuleGovernanceSettings';
import {
  useGetCrmMastersQuery,
  useUpdateCrmMastersMutation
} from '../api/crmApi';
import { useUploadDirectToS3Mutation } from '../../purchase/api/purchaseApi';

export default function CrmMastersTab({
  initialSubTab,
  settingsSubTab = 'prefix'
}: {
  initialSubTab?: 'customers' | 'categories' | 'companyInfo' | 'prefixPolicy' | 'settings';
  settingsSubTab?: GovernanceSubTab;
} = {}) {
  const pathname = usePathname();

  const isSettingsRoute =
    pathname?.includes('/crm/masters/settings') ||
    pathname?.endsWith('/prefix-policy');

  const resolvedSettingsSubTab: GovernanceSubTab =
    settingsSubTab ||
    (pathname?.endsWith('/approval')
      ? 'approval'
      : pathname?.endsWith('/time-policy')
      ? 'time-policy'
      : 'prefix');

  const resolvedSubTab: 'customers' | 'categories' | 'companyInfo' | 'settings' =
    initialSubTab === 'settings' || initialSubTab === 'prefixPolicy' || isSettingsRoute
      ? 'settings'
      : initialSubTab === 'companyInfo' || pathname?.endsWith('/company-info')
      ? 'companyInfo'
      : initialSubTab === 'categories' || pathname?.endsWith('/categories')
      ? 'categories'
      : 'customers';

  const activeSubTab = resolvedSubTab;

  const { data, isLoading, refetch } = useGetCrmMastersQuery(undefined, {
    skip: activeSubTab === 'customers' || activeSubTab === 'categories'
  });
  const [updateCrmMasters, { isLoading: isSaving }] = useUpdateCrmMastersMutation();
  const [uploadDirectToS3] = useUploadDirectToS3Mutation();

  const [isUploadingLogoS3, setIsUploadingLogoS3] = useState<string | null>(null);
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState('success');

  const showToast = (msg: string, type = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(''), 4500);
  };

  // Local Editable State
  const [masters, setMasters] = useState<any>({
    prefixLockPolicy: {
      customerPrefix: 'CUST',
      customerStartSeq: 1001,
      enquiryPrefix: 'ENQ',
      enquiryStartSeq: 1001,
      quotationPrefix: 'QT',
      quotationStartSeq: 1001,
      orderAcceptancePrefix: 'OA',
      orderAcceptanceStartSeq: 1001,
      requireNoteOnStageChange: true,
      lockEnquiryOnPoReceived: true,
      lockQuotationOnPoReceived: true,
      lockCustomerPoOnProjectConverted: true,
      poEditDeleteTimeLimitMinutes: 120,
      allowEditSentQuotationWithoutRevision: false
    },
    companyBillingInfo: {
      companyName: '',
      tagline: '',
      worksAddress: '',
      phone: '',
      email: '',
      website: '',
      gstin: '',
      pan: '',
      bankName: '',
      bankBranch: '',
      accountNumber: '',
      ifscCode: '',
      swiftCode: '',
      authorizedSignatory: '',
      signatoryPhone: '',
      standardTerms: '',
      logoIconUrl: '/branding/mh_icon.png',
      logoPlateUrl: '/branding/mh_logo_plate.png',
      pdfHeaderBannerUrl: '/branding/mh_logo_plate.png',
      pdfPhotos: []
    }
  });

  useEffect(() => {
    if (data?.masters) {
      const cbi: any = data.masters.companyBillingInfo || {};
      setMasters({
        prefixLockPolicy: {
          customerPrefix: data.masters.prefixLockPolicy?.customerPrefix || 'CUST',
          customerStartSeq: data.masters.prefixLockPolicy?.customerStartSeq ?? 1001,
          enquiryPrefix: data.masters.prefixLockPolicy?.enquiryPrefix || 'ENQ',
          enquiryStartSeq: data.masters.prefixLockPolicy?.enquiryStartSeq ?? 1001,
          quotationPrefix: data.masters.prefixLockPolicy?.quotationPrefix || 'QT',
          quotationStartSeq: data.masters.prefixLockPolicy?.quotationStartSeq ?? 1001,
          orderAcceptancePrefix: data.masters.prefixLockPolicy?.orderAcceptancePrefix || 'OA',
          orderAcceptanceStartSeq: data.masters.prefixLockPolicy?.orderAcceptanceStartSeq ?? 1001,
          requireNoteOnStageChange: data.masters.prefixLockPolicy?.requireNoteOnStageChange ?? true,
          lockEnquiryOnPoReceived: data.masters.prefixLockPolicy?.lockEnquiryOnPoReceived ?? true,
          lockQuotationOnPoReceived: data.masters.prefixLockPolicy?.lockQuotationOnPoReceived ?? true,
          lockCustomerPoOnProjectConverted: data.masters.prefixLockPolicy?.lockCustomerPoOnProjectConverted ?? true,
          poEditDeleteTimeLimitMinutes: data.masters.prefixLockPolicy?.poEditDeleteTimeLimitMinutes ?? 120,
          allowEditSentQuotationWithoutRevision: data.masters.prefixLockPolicy?.allowEditSentQuotationWithoutRevision ?? false
        },
        companyBillingInfo: {
          companyName: cbi.companyName ?? '',
          tagline: cbi.tagline ?? '',
          worksAddress: cbi.worksAddress ?? '',
          phone: cbi.phone ?? '',
          email: cbi.email ?? '',
          website: cbi.website ?? '',
          gstin: cbi.gstin ?? '',
          pan: cbi.pan ?? '',
          bankName: cbi.bankName ?? '',
          bankBranch: cbi.bankBranch ?? '',
          accountNumber: cbi.accountNumber ?? '',
          ifscCode: cbi.ifscCode ?? '',
          swiftCode: cbi.swiftCode ?? '',
          authorizedSignatory: cbi.authorizedSignatory ?? '',
          signatoryPhone: cbi.signatoryPhone ?? cbi.phone ?? '',
          standardTerms: cbi.standardTerms ?? '',
          logoIconUrl: cbi.logoIconUrl !== undefined ? cbi.logoIconUrl : '',
          logoPlateUrl: cbi.logoPlateUrl !== undefined ? cbi.logoPlateUrl : '',
          pdfHeaderBannerUrl: cbi.pdfHeaderBannerUrl !== undefined ? cbi.pdfHeaderBannerUrl : (cbi.logoPlateUrl ?? ''),
          pdfPhotos: Array.isArray(cbi.pdfPhotos)
            ? cbi.pdfPhotos
            : Array.isArray(cbi.pdfBannerPhotos)
            ? cbi.pdfBannerPhotos
            : []
        }
      });
    }
  }, [data]);

  const handleSaveCompanyInfo = async () => {
    try {
      await updateCrmMasters({
        companyBillingInfo: masters.companyBillingInfo,
        prefixLockPolicy: masters.prefixLockPolicy
      }).unwrap();
      showToast('All set! Company info and prefix & lock policies saved!');
      refetch();
    } catch (err: any) {
      showToast(err.data?.message || 'Failed to save company settings', 'error');
    }
  };

  const handlePrefixPolicyChange = (field: string, value: any) => {
    setMasters((prev: any) => ({
      ...prev,
      prefixLockPolicy: {
        ...prev.prefixLockPolicy,
        [field]: value
      }
    }));
  };

  const handleCompanyBillingChange = (field: string, value: any) => {
    setMasters((prev: any) => ({
      ...prev,
      companyBillingInfo: {
        ...prev.companyBillingInfo,
        [field]: value
      }
    }));
  };

  // Helper to read file as Data URL with canvas compression
  const readFileAsDataURL = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        if (typeof window !== 'undefined' && file.type.startsWith('image/')) {
          const img = new Image();
          img.onload = () => {
            const maxDim = 1200;
            let width = img.width;
            let height = img.height;
            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, width, height);
              resolve(canvas.toDataURL('image/jpeg', 0.85));
            } else {
              resolve(result);
            }
          };
          img.onerror = () => resolve(result);
          img.src = result;
        } else {
          resolve(result);
        }
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  };

  // Upload Company Logo / Branding Strictly to S3 Bucket & Auto-Persist
  const handleUploadCompanyLogo = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoPlateUrl' | 'logoIconUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (PNG, JPG, SVG, WebP).', 'error');
      e.target.value = '';
      return;
    }

    setIsUploadingLogoS3(field);
    try {
      const base64Data = await readFileAsDataURL(file);
      const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const folder = field === 'logoPlateUrl' ? 'logos' : 'icons';
      const s3Key = `crm/company/branding/${folder}/${Date.now()}_${sanitizedName}`;

      const uploadRes = await uploadDirectToS3({
        key: s3Key,
        contentType: file.type || 'image/png',
        base64Data
      }).unwrap();

      const finalUrl = uploadRes?.permanentUrl || uploadRes?.url || uploadRes?.s3Url;
      if (!finalUrl) {
        throw new Error('S3 upload did not return a valid file URL.');
      }

      const nextCompanyBillingInfo = {
        ...masters.companyBillingInfo,
        [field]: finalUrl,
        ...(field === 'logoPlateUrl' ? { pdfHeaderBannerUrl: finalUrl } : {})
      };

      setMasters((prev: any) => ({
        ...prev,
        companyBillingInfo: nextCompanyBillingInfo
      }));

      await updateCrmMasters({
        companyBillingInfo: nextCompanyBillingInfo,
        prefixLockPolicy: masters.prefixLockPolicy
      }).unwrap();

      showToast(
        `All set! ${field === 'logoPlateUrl' ? 'Company Logo' : 'Circular Emblem'} uploaded to S3 and saved.`,
        'success'
      );
      refetch();
    } catch (err: any) {
      showToast(err?.data?.message || err?.message || "We couldn't upload that image to S3 right now. Please try again.", 'error');
    } finally {
      setIsUploadingLogoS3(null);
      e.target.value = '';
    }
  };

  // Delete Company Logo / Emblem & Auto-Persist
  const handleDeleteCompanyLogo = async (field: 'logoPlateUrl' | 'logoIconUrl') => {
    setIsUploadingLogoS3(field);
    try {
      const nextCompanyBillingInfo = {
        ...masters.companyBillingInfo,
        [field]: '',
        ...(field === 'logoPlateUrl' ? { pdfHeaderBannerUrl: '' } : {})
      };

      setMasters((prev: any) => ({
        ...prev,
        companyBillingInfo: nextCompanyBillingInfo
      }));

      await updateCrmMasters({
        companyBillingInfo: nextCompanyBillingInfo,
        prefixLockPolicy: masters.prefixLockPolicy
      }).unwrap();

      showToast(
        `All set! ${field === 'logoPlateUrl' ? 'Company Logo' : 'Circular Emblem'} removed.`,
        'success'
      );
      refetch();
    } catch (err: any) {
      showToast(err?.data?.message || "We couldn't remove that image right now. Please try again.", 'error');
    } finally {
      setIsUploadingLogoS3(null);
    }
  };

  if (isLoading && activeSubTab !== 'customers' && activeSubTab !== 'categories') {
    return (
      <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
        <Loader2 className="w-8 h-8 animate-spin text-orange-500 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-700">Loading CRM Masters...</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toast Alert */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 p-4 rounded-xl text-white text-xs sm:text-sm font-semibold shadow-2xl flex items-center space-x-2.5 animate-in fade-in slide-in-from-bottom-3 ${
            toastType === 'error'
              ? 'bg-red-600'
              : toastType === 'info'
              ? 'bg-slate-900'
              : 'bg-emerald-600'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-white" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* URL-Based Sub-Tabs Selector (Mandatory Button-Type Pill Tabs) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <Link
          href="/crm/masters/customers"
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
            activeSubTab === 'customers'
              ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
              : 'bg-slate-100/80 text-slate-600 hover:text-slate-900 hover:bg-slate-200/80'
          }`}
        >
          <Users className={`w-4 h-4 ${activeSubTab === 'customers' ? 'text-white' : 'text-slate-500'}`} />
          <span>Customer Master</span>
        </Link>

        <Link
          href="/crm/masters/categories"
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
            activeSubTab === 'categories'
              ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
              : 'bg-slate-100/80 text-slate-600 hover:text-slate-900 hover:bg-slate-200/80'
          }`}
        >
          <Tag className={`w-4 h-4 ${activeSubTab === 'categories' ? 'text-white' : 'text-slate-500'}`} />
          <span>Categories</span>
        </Link>

        <Link
          href="/crm/masters/settings/prefix"
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
            activeSubTab === 'settings'
              ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
              : 'bg-slate-100/80 text-slate-600 hover:text-slate-900 hover:bg-slate-200/80'
          }`}
        >
          <Sliders className={`w-4 h-4 ${activeSubTab === 'settings' ? 'text-white' : 'text-slate-500'}`} />
          <span>Settings</span>
        </Link>

        <Link
          href="/crm/masters/company-info"
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
            activeSubTab === 'companyInfo'
              ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
              : 'bg-slate-100/80 text-slate-600 hover:text-slate-900 hover:bg-slate-200/80'
          }`}
        >
          <Building2 className={`w-4 h-4 ${activeSubTab === 'companyInfo' ? 'text-white' : 'text-slate-500'}`} />
          <span>Company Info</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
              activeSubTab === 'companyInfo' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            Branding &amp; Bank
          </span>
        </Link>
      </div>

      {/* ========================================================================= */}
      {/* SUB-TAB 1: CUSTOMER MASTER                                                */}
      {/* ========================================================================= */}
      {activeSubTab === 'customers' && <CustomerMasterSubTab />}
      {activeSubTab === 'categories' && <CategoriesMasterSubTab />}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: SETTINGS & GOVERNANCE                                          */}
      {/* ========================================================================= */}
      {activeSubTab === 'settings' && (
        <ModuleGovernanceSettings
          moduleKey="crm"
          moduleTitle="CRM & Sales"
          basePath="/crm/masters/settings"
          activeSubTab={resolvedSettingsSubTab}
        />
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 3: COMPANY INFO                                                   */}
      {/* ========================================================================= */}
      {activeSubTab === 'companyInfo' && (
        <div className="space-y-4">
          <div className="bg-white px-5 py-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-orange-500" />
              <span className="font-bold text-slate-900 text-sm">Company Info</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPdfPreviewOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
              >
                <FileText size={13} className="text-orange-500" />
                <span>Preview Quotation PDF</span>
              </button>

              <button
                type="button"
                onClick={handleSaveCompanyInfo}
                disabled={isSaving}
                className="flex items-center justify-center space-x-1.5 px-4 py-2 bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving Info...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Company Info</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* ROW 1: Company Identity (8 cols) + Compact Photo-Only Logos (4 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* CARD 1: Company Identity & Contact */}
            <div className="lg:col-span-8 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                    Company Identity &amp; Tax
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Company Name *
                  </label>
                  <input
                    type="text"
                    value={masters.companyBillingInfo?.companyName || ''}
                    onChange={(e) => handleCompanyBillingChange('companyName', e.target.value)}
                    placeholder="Company name"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tagline
                  </label>
                  <input
                    type="text"
                    value={masters.companyBillingInfo?.tagline || ''}
                    onChange={(e) => handleCompanyBillingChange('tagline', e.target.value)}
                    placeholder="Tagline"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-orange-600 focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Works &amp; Factory Address *
                  </label>
                  <textarea
                    rows={2}
                    value={masters.companyBillingInfo?.worksAddress || ''}
                    onChange={(e) => handleCompanyBillingChange('worksAddress', e.target.value)}
                    placeholder="Factory / registered address"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    value={masters.companyBillingInfo?.email || ''}
                    onChange={(e) => handleCompanyBillingChange('email', e.target.value)}
                    placeholder="sales@company.com"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone *
                  </label>
                  <input
                    type="text"
                    value={masters.companyBillingInfo?.phone || ''}
                    onChange={(e) => handleCompanyBillingChange('phone', e.target.value)}
                    placeholder="+91 ..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-medium text-slate-800 focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Website
                  </label>
                  <input
                    type="text"
                    value={masters.companyBillingInfo?.website || ''}
                    onChange={(e) => handleCompanyBillingChange('website', e.target.value)}
                    placeholder="www.company.com"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      GSTIN *
                    </label>
                    <input
                      type="text"
                      value={masters.companyBillingInfo?.gstin || ''}
                      onChange={(e) => handleCompanyBillingChange('gstin', e.target.value.toUpperCase())}
                      placeholder="GSTIN"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 uppercase focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      PAN
                    </label>
                    <input
                      type="text"
                      value={masters.companyBillingInfo?.pan || ''}
                      onChange={(e) => handleCompanyBillingChange('pan', e.target.value.toUpperCase())}
                      placeholder="PAN"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 uppercase focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* CARD 2: Compact Photo-Only Logos & Branding (Zero S3 URLs, Zero Text Bloat) */}
            <div className="lg:col-span-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between gap-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                  <ImageIcon className="w-4 h-4" />
                </div>
                <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                  Logos &amp; Branding
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5 flex-1">
                {/* Tile 1: Nameplate Logo */}
                <div className="group relative rounded-2xl bg-slate-50 border border-slate-200 p-3 flex flex-col justify-between gap-2 hover:border-orange-300 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700">Nameplate</span>
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-orange-500 text-slate-700 hover:text-white border border-slate-200 hover:border-orange-500 text-[11px] font-bold cursor-pointer transition-all shadow-2xs">
                        {isUploadingLogoS3 === 'logoPlateUrl' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Upload className="w-3 h-3" />
                        )}
                        <span>
                          {isUploadingLogoS3 === 'logoPlateUrl'
                            ? 'Saving...'
                            : masters.companyBillingInfo?.logoPlateUrl
                            ? 'Edit'
                            : 'Upload'}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/svg+xml,image/webp"
                          disabled={isUploadingLogoS3 !== null}
                          onChange={(e) => handleUploadCompanyLogo(e, 'logoPlateUrl')}
                          className="hidden"
                        />
                      </label>
                      {masters.companyBillingInfo?.logoPlateUrl && (
                        <button
                          type="button"
                          disabled={isUploadingLogoS3 !== null}
                          onClick={() => handleDeleteCompanyLogo('logoPlateUrl')}
                          title="Delete Nameplate Logo"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-red-50 text-red-600 border border-slate-200 hover:border-red-300 text-[11px] font-bold cursor-pointer transition-all shadow-2xs disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="h-24 rounded-xl bg-white border border-slate-200/80 p-2 flex items-center justify-center overflow-hidden">
                    {masters.companyBillingInfo?.logoPlateUrl ? (
                      <img
                        src={masters.companyBillingInfo.logoPlateUrl}
                        alt="Nameplate Logo"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-slate-400">
                        <ImageIcon className="w-5 h-5" />
                        <span className="text-[10px] font-semibold">No logo uploaded</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Tile 2: Emblem / Icon */}
                <div className="group relative rounded-2xl bg-slate-50 border border-slate-200 p-3 flex flex-col justify-between gap-2 hover:border-orange-300 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700">Emblem</span>
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-orange-500 text-slate-700 hover:text-white border border-slate-200 hover:border-orange-500 text-[11px] font-bold cursor-pointer transition-all shadow-2xs">
                        {isUploadingLogoS3 === 'logoIconUrl' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Upload className="w-3 h-3" />
                        )}
                        <span>
                          {isUploadingLogoS3 === 'logoIconUrl'
                            ? 'Saving...'
                            : masters.companyBillingInfo?.logoIconUrl
                            ? 'Edit'
                            : 'Upload'}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/svg+xml,image/webp"
                          disabled={isUploadingLogoS3 !== null}
                          onChange={(e) => handleUploadCompanyLogo(e, 'logoIconUrl')}
                          className="hidden"
                        />
                      </label>
                      {masters.companyBillingInfo?.logoIconUrl && (
                        <button
                          type="button"
                          disabled={isUploadingLogoS3 !== null}
                          onClick={() => handleDeleteCompanyLogo('logoIconUrl')}
                          title="Delete Emblem Icon"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-red-50 text-red-600 border border-slate-200 hover:border-red-300 text-[11px] font-bold cursor-pointer transition-all shadow-2xs disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="h-24 rounded-xl bg-white border border-slate-200/80 p-2 flex items-center justify-center overflow-hidden">
                    {masters.companyBillingInfo?.logoIconUrl ? (
                      <div className="w-16 h-16 rounded-full bg-slate-50 border border-slate-200 p-1 flex items-center justify-center">
                        <img
                          src={masters.companyBillingInfo.logoIconUrl}
                          alt="Emblem"
                          className="w-full h-full object-contain rounded-full"
                        />
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-slate-400">
                        <ImageIcon className="w-5 h-5" />
                        <span className="text-[10px] font-semibold">No icon uploaded</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ROW 2: Bank & Signatory (5 cols) + Prominent Terms & Conditions (7 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* CARD 3: Bank & Signatory */}
            <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                    Bank &amp; Signatory
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name</label>
                    <input
                      type="text"
                      value={masters.companyBillingInfo?.bankName || ''}
                      onChange={(e) => handleCompanyBillingChange('bankName', e.target.value)}
                      placeholder="Bank name"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Branch</label>
                    <input
                      type="text"
                      value={masters.companyBillingInfo?.bankBranch || ''}
                      onChange={(e) => handleCompanyBillingChange('bankBranch', e.target.value)}
                      placeholder="Branch"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Account Number</label>
                    <input
                      type="text"
                      value={masters.companyBillingInfo?.accountNumber || ''}
                      onChange={(e) => handleCompanyBillingChange('accountNumber', e.target.value)}
                      placeholder="Account number"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">IFSC Code</label>
                    <input
                      type="text"
                      value={masters.companyBillingInfo?.ifscCode || ''}
                      onChange={(e) => handleCompanyBillingChange('ifscCode', e.target.value.toUpperCase())}
                      placeholder="IFSC"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 uppercase focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">SWIFT / BIC Code</label>
                    <input
                      type="text"
                      value={masters.companyBillingInfo?.swiftCode || ''}
                      onChange={(e) => handleCompanyBillingChange('swiftCode', e.target.value.toUpperCase())}
                      placeholder="SWIFT code"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-900 uppercase focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Authorized Signatory</label>
                    <input
                      type="text"
                      value={masters.companyBillingInfo?.authorizedSignatory || ''}
                      onChange={(e) => handleCompanyBillingChange('authorizedSignatory', e.target.value)}
                      placeholder="Signatory name"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Signatory Phone</label>
                    <input
                      type="text"
                      value={masters.companyBillingInfo?.signatoryPhone || ''}
                      onChange={(e) => handleCompanyBillingChange('signatoryPhone', e.target.value)}
                      placeholder="+91 ..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-medium text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none transition-colors"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* CARD 4: High-Visibility Terms & Conditions Card */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 border-t-4 border-t-amber-400 shadow-xs flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                    Terms &amp; Conditions
                  </h3>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-orange-50 text-orange-700 border border-orange-200">
                  {
                    String(masters.companyBillingInfo?.standardTerms || '')
                      .split('\n')
                      .filter((line) => line.trim() !== '').length
                  }{' '}
                  Clauses
                </span>
              </div>

              <div className="p-5 flex-1 flex flex-col">
                <textarea
                  rows={12}
                  value={masters.companyBillingInfo?.standardTerms || ''}
                  onChange={(e) => handleCompanyBillingChange('standardTerms', e.target.value)}
                  placeholder="Enter standard Quotation & Order Acceptance terms (one clause per line)..."
                  className="w-full flex-1 min-h-[280px] p-4 bg-slate-50/70 border border-slate-200 rounded-xl text-[13px] font-medium text-slate-800 leading-7 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none transition-all resize-y"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* QUOTATION SPECIMEN PDF MODAL                                              */}
      {/* ========================================================================= */}
      {isPdfPreviewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => setIsPdfPreviewOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full overflow-hidden animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Ribbon Header */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <h2 className="text-slate-900 text-base font-extrabold tracking-tight">
                  PDF Branding Preview
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPdfPreviewOpen(false)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Quotation Sheet Body */}
            <div className="p-8 space-y-6 bg-white font-sans text-slate-900 max-h-[80vh] overflow-y-auto">
              {/* Quotation Letterhead Header */}
              <div className="flex items-start justify-between pb-6 border-b-2 border-slate-900 gap-4">
                <div className="flex items-start gap-4">
                  <img
                    src={
                      masters.companyBillingInfo?.logoPlateUrl ||
                      masters.companyBillingInfo?.logoIconUrl ||
                      '/branding/mh_logo_plate.png'
                    }
                    alt={masters.companyBillingInfo?.companyName || 'Company Logo'}
                    className="h-14 max-w-[200px] object-contain shrink-0"
                  />
                  <div>
                    <h1 className="text-lg font-black text-slate-900 tracking-tight leading-none uppercase">
                      {masters.companyBillingInfo?.companyName || 'Machine House - Winding Technologies'}
                    </h1>
                    {masters.companyBillingInfo?.tagline && (
                      <div className="text-xs font-bold text-orange-600 uppercase tracking-widest mt-1">
                        {masters.companyBillingInfo.tagline}
                      </div>
                    )}
                    <p className="text-[11px] text-slate-500 mt-1 max-w-md leading-snug whitespace-pre-line">
                      {masters.companyBillingInfo?.worksAddress}
                    </p>
                  </div>
                </div>

                <div className="text-right text-[11px] text-slate-600 space-y-0.5 font-mono shrink-0">
                  {masters.companyBillingInfo?.phone && (
                    <div><strong>Phone:</strong> {masters.companyBillingInfo.phone}</div>
                  )}
                  {masters.companyBillingInfo?.email && (
                    <div><strong>Email:</strong> {masters.companyBillingInfo.email}</div>
                  )}
                  {masters.companyBillingInfo?.website && (
                    <div><strong>Web:</strong> {masters.companyBillingInfo.website}</div>
                  )}
                  {masters.companyBillingInfo?.gstin && (
                    <div><strong>GSTIN:</strong> {masters.companyBillingInfo.gstin}</div>
                  )}
                  {masters.companyBillingInfo?.pan && (
                    <div><strong>PAN:</strong> {masters.companyBillingInfo.pan}</div>
                  )}
                </div>
              </div>

              {/* Document Title Banner */}
              <div className="flex items-center justify-between bg-slate-100 p-3 rounded-xl">
                <div>
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Document Type</span>
                  <span className="text-base font-extrabold text-slate-900">COMMERCIAL &amp; TECHNICAL QUOTATION</span>
                </div>
                <div className="text-right font-mono text-xs">
                  <div><strong>Quote Ref:</strong> QT-2026-SPECIMEN</div>
                  <div><strong>Date:</strong> {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
                </div>
              </div>

              {/* Sample Quotation Note */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                Machine details, bill of materials, and engineering line items are configured and dynamically populated from confirmed project specifications and the Design &amp; BOM module.
              </div>

              {/* Banking & Remittance Details */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <h4 className="font-extrabold text-slate-900 uppercase text-[11px] mb-1">
                    Bank Account Details for Wire Transfer / Advance
                  </h4>
                  <div className="space-y-0.5 text-slate-600">
                    <div><strong>Bank:</strong> {masters.companyBillingInfo?.bankName} ({masters.companyBillingInfo?.bankBranch})</div>
                    <div><strong>A/C No:</strong> <span className="font-mono font-bold">{masters.companyBillingInfo?.accountNumber}</span></div>
                    <div><strong>IFSC Code:</strong> <span className="font-mono font-bold">{masters.companyBillingInfo?.ifscCode}</span></div>
                    <div><strong>SWIFT:</strong> <span className="font-mono font-bold">{masters.companyBillingInfo?.swiftCode}</span></div>
                  </div>
                </div>

                <div className="text-right flex flex-col justify-end items-end">
                  <div className="text-xs font-bold text-slate-700">{masters.companyBillingInfo?.authorizedSignatory}</div>
                  <div className="text-[10px] text-slate-400 mt-4">Authorized Signature &amp; Digital Seal</div>
                </div>
              </div>

              {/* Standard Terms */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
                <span className="font-extrabold text-slate-900 uppercase text-[10px] block">Standard Terms &amp; Conditions</span>
                <p className="whitespace-pre-line leading-relaxed">{masters.companyBillingInfo?.standardTerms}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
