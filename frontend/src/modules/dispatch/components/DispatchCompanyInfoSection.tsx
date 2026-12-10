'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Building2,
  Save,
  Image as ImageIcon,
  Loader2,
  UploadCloud,
  MapPin,
  Mail,
  CreditCard,
  Plus,
  Trash2,
  FileText,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';
import {
  useGetDispatchCompanyInfoQuery,
  useUpdateDispatchCompanyInfoMutation
} from '../api/dispatchApi';
import { useUploadDirectToS3Mutation } from '../../purchase/api/purchaseApi';
import { useAppDispatch } from '../../../store/hooks';
import { addToast } from '../../../store/uiSlice';

export default function DispatchCompanyInfoSection() {
  const dispatch = useAppDispatch();
  const { data, isLoading } = useGetDispatchCompanyInfoQuery({});
  const [updateCompanyInfo, { isLoading: isSaving }] = useUpdateDispatchCompanyInfoMutation();
  const [uploadDirectToS3] = useUploadDirectToS3Mutation();

  const [form, setForm] = useState<any>({
    companyName: '',
    tagline: '',
    logoPlateUrl: '/branding/mh_logo_plate.png',
    logoIconUrl: '/branding/mh_icon.png',
    worksAddress: '',
    phone: '',
    email: '',
    website: '',
    gstin: '',
    pan: '',
    cin: '',
    bankName: '',
    bankBranch: '',
    accountNumber: '',
    ifscCode: '',
    swiftCode: '',
    authorizedSignatory: '',
    signatoryDesignation: '',
    signatoryPhone: '',
    dispatchTerms: [] as string[]
  });

  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingIcon, setIsUploadingIcon] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const iconInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (data?.companyInfo) {
      setForm((prev: any) => ({
        ...prev,
        ...data.companyInfo,
        dispatchTerms: Array.isArray(data.companyInfo.dispatchTerms)
          ? data.companyInfo.dispatchTerms
          : prev.dispatchTerms
      }));
    }
  }, [data]);

  const handleUploadBrandingImage = async (file: File, type: 'logo' | 'icon') => {
    try {
      if (type === 'logo') setIsUploadingLogo(true);
      else setIsUploadingIcon(true);

      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
      });
      reader.readAsDataURL(file);
      const base64Data = await base64Promise;

      const cleanName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const folder = type === 'logo' ? 'logos' : 'icons';
      const key = `dispatch/company/branding/${folder}/${Date.now()}_${cleanName}`;

      const res = await uploadDirectToS3({
        key,
        contentType: file.type || 'image/png',
        base64Data
      }).unwrap();

      const uploadedUrl = res.permanentUrl || res.url || res.s3Url;
      if (!uploadedUrl) {
        throw new Error('S3 upload did not return a valid file URL.');
      }

      const nextForm = {
        ...form,
        [type === 'logo' ? 'logoPlateUrl' : 'logoIconUrl']: uploadedUrl
      };
      setForm(nextForm);
      await updateCompanyInfo({ companyInfo: nextForm }).unwrap();

      dispatch(
        addToast({
          type: 'success',
          message: `All set! ${type === 'logo' ? 'Corporate Logo' : 'Brand Icon'} uploaded to S3 and saved.`
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || err?.message || "We couldn't upload that image to S3 right now. Please try again."
        })
      );
    } finally {
      if (type === 'logo') setIsUploadingLogo(false);
      else setIsUploadingIcon(false);
    }
  };

  const handleDeleteBrandingImage = async (type: 'logo' | 'icon') => {
    try {
      if (type === 'logo') setIsUploadingLogo(true);
      else setIsUploadingIcon(true);

      const nextForm = {
        ...form,
        [type === 'logo' ? 'logoPlateUrl' : 'logoIconUrl']: ''
      };
      setForm(nextForm);
      await updateCompanyInfo({ companyInfo: nextForm }).unwrap();

      dispatch(
        addToast({
          type: 'success',
          message: `All set! ${type === 'logo' ? 'Corporate Logo' : 'Brand Icon'} removed.`
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || "We couldn't remove that image right now. Please try again."
        })
      );
    } finally {
      if (type === 'logo') setIsUploadingLogo(false);
      else setIsUploadingIcon(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateCompanyInfo({ companyInfo: form }).unwrap();
      dispatch(
        addToast({
          type: 'success',
          message: 'All set! Company Info saved for Inspection Reports & Packing Lists.'
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || "We couldn't save Company Info right now. Please try again."
        })
      );
    }
  };

  const handleAddTerm = () => {
    setForm((prev: any) => ({
      ...prev,
      dispatchTerms: [
        ...(Array.isArray(prev.dispatchTerms) ? prev.dispatchTerms : []),
        `${(prev.dispatchTerms?.length || 0) + 1}. `
      ]
    }));
  };

  const handleUpdateTerm = (idx: number, val: string) => {
    setForm((prev: any) => {
      const next = [...(Array.isArray(prev.dispatchTerms) ? prev.dispatchTerms : [])];
      next[idx] = val;
      return { ...prev, dispatchTerms: next };
    });
  };

  const handleRemoveTerm = (idx: number) => {
    setForm((prev: any) => ({
      ...prev,
      dispatchTerms: (Array.isArray(prev.dispatchTerms) ? prev.dispatchTerms : []).filter(
        (_: any, i: number) => i !== idx
      )
    }));
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
        <Loader2 size={16} className="animate-spin text-orange-500" />
        <span>Loading Company Info...</span>
      </div>
    );
  }

  const source = data?.source || 'empty';

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Top Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-amber-400 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
            <Building2 size={20} />
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
              Company Info &amp; Excel Letterhead Master
            </h3>
            {source === 'dispatch' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 size={11} />
                <span>Saved in Dispatch</span>
              </span>
            )}
            {(source === 'crm' || source === 'store') && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                <span>Loaded from {source.toUpperCase()} Master</span>
              </span>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-bold text-xs shadow-xs shadow-orange-500/20 cursor-pointer transition-all flex items-center gap-2 disabled:opacity-50 shrink-0"
        >
          <Save size={14} />
          <span>{isSaving ? 'Saving...' : 'Save Company Info'}</span>
        </button>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* CARD 1: BRAND IDENTITY & LOGOS */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <h4 className="text-xs font-black uppercase text-slate-900 tracking-wider flex items-center gap-2">
              <ImageIcon size={15} className="text-orange-600" />
              <span>Brand Identity &amp; Logos</span>
            </h4>
            <span className="text-[10px] font-bold text-orange-700 bg-orange-50 px-2.5 py-0.5 rounded-full border border-orange-200">
              Inspection &amp; Packing Excel
            </span>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row items-center justify-around gap-6">
            {/* Corporate Nameplate */}
            <div className="text-center flex flex-col items-center">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                Corporate Logo
              </span>
              <div className="h-20 min-w-[200px] px-4 py-2 bg-white rounded-xl border border-slate-200 flex items-center justify-center shadow-2xs">
                {isUploadingLogo ? (
                  <div className="flex flex-col items-center gap-1 text-orange-600">
                    <Loader2 size={22} className="animate-spin" />
                    <span className="text-[10px] font-bold">Saving...</span>
                  </div>
                ) : form.logoPlateUrl ? (
                  <img
                    src={form.logoPlateUrl}
                    alt="Corporate Logo"
                    className="max-h-16 w-auto object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-slate-400">
                    <ImageIcon size={20} />
                    <span className="text-[10px] font-semibold">No logo uploaded</span>
                  </div>
                )}
              </div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadBrandingImage(f, 'logo');
                  e.target.value = '';
                }}
              />
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={isUploadingLogo}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-orange-50 text-orange-600 hover:bg-orange-100 border border-orange-200 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                >
                  {isUploadingLogo ? <Loader2 size={13} className="animate-spin" /> : <UploadCloud size={13} />}
                  <span>{isUploadingLogo ? 'Saving...' : form.logoPlateUrl ? 'Edit Logo' : 'Upload Logo'}</span>
                </button>
                {form.logoPlateUrl && (
                  <button
                    type="button"
                    onClick={() => handleDeleteBrandingImage('logo')}
                    disabled={isUploadingLogo}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white text-red-600 hover:bg-red-50 border border-slate-200 hover:border-red-300 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                    title="Delete Corporate Logo"
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>

            {/* Circular Icon */}
            <div className="text-center flex flex-col items-center">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                Brand Icon
              </span>
              <div className="w-20 h-20 p-2 bg-white rounded-xl border border-slate-200 flex items-center justify-center shadow-2xs">
                {isUploadingIcon ? (
                  <Loader2 size={20} className="animate-spin text-orange-600" />
                ) : form.logoIconUrl ? (
                  <img
                    src={form.logoIconUrl}
                    alt="Brand Icon"
                    className="max-h-14 w-auto object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-slate-400">
                    <ImageIcon size={18} />
                    <span className="text-[9px] font-semibold">No icon</span>
                  </div>
                )}
              </div>
              <input
                ref={iconInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadBrandingImage(f, 'icon');
                  e.target.value = '';
                }}
              />
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => iconInputRef.current?.click()}
                  disabled={isUploadingIcon}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-orange-50 text-orange-600 hover:bg-orange-100 border border-orange-200 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                >
                  {isUploadingIcon ? <Loader2 size={13} className="animate-spin" /> : <UploadCloud size={13} />}
                  <span>{isUploadingIcon ? 'Saving...' : form.logoIconUrl ? 'Edit Icon' : 'Upload Icon'}</span>
                </button>
                {form.logoIconUrl && (
                  <button
                    type="button"
                    onClick={() => handleDeleteBrandingImage('icon')}
                    disabled={isUploadingIcon}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white text-red-600 hover:bg-red-50 border border-slate-200 hover:border-red-300 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                    title="Delete Brand Icon"
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Company Name</label>
              <input
                type="text"
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                placeholder="Company legal name"
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Tagline</label>
              <input
                type="text"
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                placeholder="Tagline"
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">GSTIN</label>
              <input
                type="text"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                placeholder="GSTIN"
                className="w-full px-3 py-2 text-xs font-mono font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">PAN</label>
              <input
                type="text"
                value={form.pan}
                onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                placeholder="PAN"
                className="w-full px-3 py-2 text-xs font-mono font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">CIN</label>
              <input
                type="text"
                value={form.cin}
                onChange={(e) => setForm({ ...form, cin: e.target.value.toUpperCase() })}
                placeholder="CIN"
                className="w-full px-3 py-2 text-xs font-mono font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* CARD 2: ADDRESS & CONTACT DETAILS */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center gap-2">
            <MapPin size={15} className="text-orange-600" />
            <h4 className="text-xs font-black uppercase text-slate-900 tracking-wider">
              Works Address &amp; Contact
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Works / Dispatch Address</label>
              <textarea
                rows={3}
                value={form.worksAddress}
                onChange={(e) => setForm({ ...form, worksAddress: e.target.value })}
                placeholder="Full works address"
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 ..."
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="dispatch@company.com"
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Website</label>
              <input
                type="text"
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                placeholder="www.company.com"
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Authorized Signatory */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck size={15} className="text-orange-600" />
              <h5 className="text-xs font-black uppercase text-slate-900 tracking-wider">Authorized Signatory</h5>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Signatory Name</label>
                <input
                  type="text"
                  value={form.authorizedSignatory}
                  onChange={(e) => setForm({ ...form, authorizedSignatory: e.target.value })}
                  placeholder="Full name"
                  className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Designation</label>
                <input
                  type="text"
                  value={form.signatoryDesignation}
                  onChange={(e) => setForm({ ...form, signatoryDesignation: e.target.value })}
                  placeholder="Designation"
                  className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Signatory Phone</label>
                <input
                  type="text"
                  value={form.signatoryPhone}
                  onChange={(e) => setForm({ ...form, signatoryPhone: e.target.value })}
                  placeholder="Phone number"
                  className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* CARD 3: BANK DETAILS */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center gap-2">
            <CreditCard size={15} className="text-orange-600" />
            <h4 className="text-xs font-black uppercase text-slate-900 tracking-wider">Bank Details</h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Bank Name</label>
              <input
                type="text"
                value={form.bankName}
                onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                placeholder="Bank name"
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Branch</label>
              <input
                type="text"
                value={form.bankBranch}
                onChange={(e) => setForm({ ...form, bankBranch: e.target.value })}
                placeholder="Branch"
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Account Number</label>
              <input
                type="text"
                value={form.accountNumber}
                onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                placeholder="Account number"
                className="w-full px-3 py-2 text-xs font-mono font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">IFSC Code</label>
              <input
                type="text"
                value={form.ifscCode}
                onChange={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })}
                placeholder="IFSC"
                className="w-full px-3 py-2 text-xs font-mono font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">SWIFT Code</label>
              <input
                type="text"
                value={form.swiftCode}
                onChange={(e) => setForm({ ...form, swiftCode: e.target.value.toUpperCase() })}
                placeholder="SWIFT"
                className="w-full px-3 py-2 text-xs font-mono font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* CARD 4: STANDARD DISPATCH & PACKING TERMS */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <h4 className="text-xs font-black uppercase text-slate-900 tracking-wider flex items-center gap-2">
              <FileText size={15} className="text-orange-600" />
              <span>Standard Dispatch &amp; Packing Terms</span>
            </h4>
            <button
              type="button"
              onClick={handleAddTerm}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-[11px] font-bold cursor-pointer"
            >
              <Plus size={12} />
              <span>Add Term</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {(form.dispatchTerms || []).length === 0 ? (
              <div className="p-6 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-400">
                No dispatch terms added yet.
              </div>
            ) : (
              (form.dispatchTerms || []).map((term: string, idx: number) => (
                <div key={idx} className="flex items-start gap-2">
                  <input
                    type="text"
                    value={term}
                    onChange={(e) => handleUpdateTerm(idx, e.target.value)}
                    placeholder="Dispatch / packing term"
                    className="flex-1 px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveTerm(idx)}
                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
