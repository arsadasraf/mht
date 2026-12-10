'use client';

import React, { useState, useMemo } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Search,
  X,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ClipboardCheck,
  FileWarning,
  RotateCcw,
  Printer,
  Wrench,
  Undo2,
  CheckSquare,
  FileSpreadsheet,
  Download,
  Eye
} from 'lucide-react';
import { IqcReportPreviewModal, ScnPreviewModal } from './IqcReportScnPreviewModal';
import { useAppDispatch } from '../../../store/hooks';
import { addToast } from '../../../store/uiSlice';
import {
  useGetPendingGrnsForQcQuery,
  useInspectGrnMutation,
  useGetScnRecordsQuery,
  useResolveScnCorrectiveActionMutation,
  useGetInspectionsQuery
} from '../api/qualityApi';
import SearchableSelect, { SearchableSelectOption } from '../../../components/ui/SearchableSelect';
import { useGetCrmMastersQuery } from '../../crm/api/crmApi';
import {
  buildMhPdfFooterHtml,
  buildMhPdfHeaderHtml,
  escapePdfHtml,
  normalizeCompanyPdfProfile,
  printMhHtmlDocument
} from '../../../utils/mhPdfEngine';

type SubTab = 'pending-grns' | 'scn' | 'history';

const formatDate = (dateStr?: string | null): string => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (dateStr?: string | null): string => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const escapeHtml = (str?: string | null): string =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

interface LineInspectionDraft {
  itemCode: string;
  itemName: string;
  uom: string;
  unitRate: number;
  receivedQty: number;
  approvedQty: number;
  rejectedQty: number;
  rejectionReason: string;
  remarks: string;
}

const ACTION_OPTIONS: SearchableSelectOption[] = [
  { value: 'OPEN_HOLD', label: 'Open (On Hold)' },
  { value: 'CLOSED', label: 'Closed (Resolved)' }
];

export default function IncomingInspectionTab() {
  const dispatch = useAppDispatch();
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('pending-grns');
  const [searchTerm, setSearchTerm] = useState('');
  const [scnStatusFilter, setScnStatusFilter] = useState('ALL');

  // Queries
  const { data: pendingData, isLoading: loadingPending, refetch: refetchPending } =
    useGetPendingGrnsForQcQuery({});
  const { data: scnData, isLoading: loadingScn, refetch: refetchScn } = useGetScnRecordsQuery({});
  const { data: inspectionData, isLoading: loadingHistory, refetch: refetchHistory } =
    useGetInspectionsQuery({}, { skip: activeSubTab !== 'history' });

  const [inspectGrn, { isLoading: isSubmittingQc }] = useInspectGrnMutation();
  const [resolveScn, { isLoading: isResolvingScn }] = useResolveScnCorrectiveActionMutation();

  const pendingGrns = useMemo(() => pendingData?.grns || [], [pendingData]);
  const scns = useMemo(() => scnData?.scns || [], [scnData]);
  const inspections = useMemo(() => inspectionData?.inspections || [], [inspectionData]);

  const openScnCount = useMemo(
    () => scns.filter((s: any) => s.status === 'OPEN_HOLD').length,
    [scns]
  );

  // Inspect GRN Modal State
  const [inspectingGrn, setInspectingGrn] = useState<any | null>(null);
  const [lineDrafts, setLineDrafts] = useState<LineInspectionDraft[]>([]);
  const [globalInspectorRemarks, setGlobalInspectorRemarks] = useState('');

  const handleOpenInspectModal = (grn: any) => {
    const items = Array.isArray(grn.items) ? grn.items : [];
    setLineDrafts(
      items.map((it: any) => {
        const rec = Number(it.receivedQty ?? it.quantity ?? 1);
        return {
          itemCode: String(it.itemCode || it.name || '').toUpperCase().trim(),
          itemName: String(it.itemName || it.description || it.itemCode || '').trim(),
          uom: String(it.baseUom || it.uom || 'Nos'),
          unitRate: Number(it.unitRate ?? it.rate ?? 0),
          receivedQty: rec,
          approvedQty: rec,
          rejectedQty: 0,
          rejectionReason: '',
          remarks: ''
        };
      })
    );
    setGlobalInspectorRemarks('');
    setInspectingGrn(grn);
  };

  const handleUpdateLineApproved = (idx: number, rawVal: string) => {
    setLineDrafts((prev) => {
      const next = [...prev];
      const rec = next[idx].receivedQty;
      const app = Math.max(0, Math.min(rec, Number(rawVal) || 0));
      const rej = Math.round((rec - app) * 1000) / 1000;
      next[idx] = { ...next[idx], approvedQty: app, rejectedQty: rej };
      return next;
    });
  };

  const handleUpdateLineRejected = (idx: number, rawVal: string) => {
    setLineDrafts((prev) => {
      const next = [...prev];
      const rec = next[idx].receivedQty;
      const rej = Math.max(0, Math.min(rec, Number(rawVal) || 0));
      const app = Math.round((rec - rej) * 1000) / 1000;
      next[idx] = { ...next[idx], rejectedQty: rej, approvedQty: app };
      return next;
    });
  };

  const handleSubmitGrnInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectingGrn) return;

    for (const lr of lineDrafts) {
      if (lr.rejectedQty > 0 && !lr.rejectionReason.trim()) {
        dispatch(
          addToast({
            type: 'warning',
            message: `Please enter a rejection reason for ${lr.itemCode || lr.itemName} (rejected: ${lr.rejectedQty}).`
          })
        );
        return;
      }
    }

    try {
      const res: any = await inspectGrn({
        grnId: inspectingGrn.id || inspectingGrn._id,
        grnNumber: inspectingGrn.grnNumber,
        inspectorRemarks: globalInspectorRemarks.trim(),
        lineResults: lineDrafts
      }).unwrap();

      dispatch(addToast({ type: 'success', message: res.message }));
      const completedGrnNo = res.grnNumber || inspectingGrn.grnNumber;
      setPostInspectionResult({
        grnNumber: completedGrnNo,
        poNumber: res.poNumber || inspectingGrn.poNumber || '',
        vendorName: res.vendorName || inspectingGrn.vendorName || '',
        grnQcStatus: res.grnQcStatus || 'QC_ACCEPTED',
        totalApproved: res.totalApproved ?? lineDrafts.reduce((s, l) => s + (Number(l.approvedQty) || 0), 0),
        totalRejected: res.totalRejected ?? lineDrafts.reduce((s, l) => s + (Number(l.rejectedQty) || 0), 0),
        inspections: res.inspections || [],
        scns: res.scns || []
      });
      setInspectingGrn(null);
      if (res.scns && res.scns.length > 0) {
        setActiveSubTab('scn');
      }
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'We could not complete this inspection right now.'
        })
      );
    }
  };

  // Post-Inspection Reports Ready Modal State & Branded ExcelJS Download Helpers
  const [postInspectionResult, setPostInspectionResult] = useState<any | null>(null);
  const [previewIqcGrn, setPreviewIqcGrn] = useState<string | null>(null);
  const [previewScnTarget, setPreviewScnTarget] = useState<any | null>(null);

  const triggerExcelDownload = async (endpoint: string, filename: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('mht_access_token') : null;
    const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const resp = await fetch(`/api/v1${endpoint}`, {
      method: 'GET',
      credentials: 'include',
      headers
    });
    if (!resp.ok) throw new Error('Download failed');
    const blob = await resp.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleDownloadIqcReportExcel = async (grnNumber: string) => {
    if (!grnNumber) return;
    const safeGrn = grnNumber.replace(/[^A-Za-z0-9_-]/g, '_');
    try {
      await triggerExcelDownload(
        `/incoming-quality/inspections/grn/${encodeURIComponent(grnNumber)}/excel`,
        `IQC_Report_${safeGrn}.xlsx`
      );
      dispatch(addToast({ type: 'success', message: `IQC Quality Report downloaded for ${grnNumber}!` }));
    } catch {
      dispatch(addToast({ type: 'error', message: "We couldn't download the IQC Quality Report right now." }));
    }
  };

  const handleDownloadScnExcel = async (scn: any) => {
    const idOrNum = scn?.id || scn?._id || scn?.scnNumber;
    if (!idOrNum) return;
    const safeScn = String(scn.scnNumber || 'SCN').replace(/[^A-Za-z0-9_-]/g, '_');
    const safeGrn = String(scn.grnNumber || 'GRN').replace(/[^A-Za-z0-9_-]/g, '_');
    try {
      await triggerExcelDownload(
        `/incoming-quality/scn/${encodeURIComponent(idOrNum)}/excel`,
        `SCN_${safeScn}_${safeGrn}.xlsx`
      );
      dispatch(addToast({ type: 'success', message: `SCN ${scn.scnNumber || ''} Excel downloaded!` }));
    } catch {
      dispatch(addToast({ type: 'error', message: "We couldn't download the SCN Excel right now." }));
    }
  };

  // SCN Corrective Action Modal State
  const [resolvingScn, setResolvingScn] = useState<any | null>(null);
  const [selectedAction, setSelectedAction] = useState<
    'RETURN_TO_VENDOR' | 'RETURN_FOR_REWORK' | 'DEVIATION'
  >('RETURN_TO_VENDOR');
  const [actionNotes, setActionNotes] = useState('');
  const [autoCreateDoc, setAutoCreateDoc] = useState(true);

  const handleOpenResolveScn = (scn: any) => {
    setResolvingScn(scn);
    setSelectedAction('RETURN_TO_VENDOR');
    setActionNotes('');
    setAutoCreateDoc(true);
  };

  const handleConfirmCorrectiveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingScn) return;
    try {
      const res = await resolveScn({
        id: resolvingScn.id || resolvingScn._id,
        correctiveAction: selectedAction,
        correctiveActionNotes: actionNotes.trim(),
        autoCreateDocument: selectedAction === 'DEVIATION' ? false : autoCreateDoc
      }).unwrap();

      dispatch(addToast({ type: 'success', message: res.message }));
      setResolvingScn(null);
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'We could not apply this corrective action right now.'
        })
      );
    }
  };

  const { data: crmMastersData } = useGetCrmMastersQuery(undefined);
  const qcCompanyProfile = useMemo(() => {
    const c = crmMastersData?.masters?.companyBillingInfo;
    return normalizeCompanyPdfProfile(
      c
        ? {
            legalName: c.companyName,
            tagline: c.tagline,
            logoUrl: c.pdfHeaderBannerUrl || c.logoPlateUrl,
            iconUrl: c.logoIconUrl,
            address: c.worksAddress,
            phone: c.phone,
            email: c.email,
            website: c.website,
            gstin: c.gstin,
            pan: c.pan
          }
        : undefined
    );
  }, [crmMastersData]);

  // Unified Printable SCN PDF (via mhPdfEngine + live CRM Company Info)
  const handlePrintScn = (scn: any) => {
    const bodyHtml = `
      <div class="mh-doc">
        ${buildMhPdfHeaderHtml({
          company: qcCompanyProfile,
          documentTitle: 'SUPPLIER CORRECTIVE NOTICE (SCN)',
          accentColor: '#DC2626',
          metaRightHtml: `
            <div class="mh-mono mh-bold" style="color:#b91c1c;">${escapePdfHtml(scn.scnNumber || 'SCN')}</div>
            <div class="mh-muted">Date: ${escapePdfHtml(formatDate(scn.createdAt))}</div>
          `
        })}
        <div class="mh-body">
          <table class="mh-table">
            <tbody>
              <tr>
                <th style="width:20%;">Vendor</th>
                <td>${escapePdfHtml(scn.vendorName || '—')}</td>
                <th style="width:20%;">GRN Number</th>
                <td class="mh-mono mh-bold">${escapePdfHtml(scn.grnNumber || '—')}</td>
              </tr>
              <tr>
                <th>PO Number</th>
                <td class="mh-mono">${escapePdfHtml(scn.poNumber || '—')}</td>
                <th>Work Order</th>
                <td class="mh-mono">${escapePdfHtml(scn.projectId || '—')}</td>
              </tr>
              <tr>
                <th>Item Code</th>
                <td class="mh-mono mh-bold">${escapePdfHtml(scn.itemCode || '—')}</td>
                <th>Item Name</th>
                <td>${escapePdfHtml(scn.itemName || '—')}</td>
              </tr>
              <tr>
                <th>Received Qty</th>
                <td class="mh-mono mh-bold">${escapePdfHtml(scn.receivedQty)} ${escapePdfHtml(scn.uom || 'Nos')}</td>
                <th>Approved / Rejected</th>
                <td class="mh-mono mh-bold">${escapePdfHtml(scn.approvedQty)} OK / <span style="color:#dc2626;">${escapePdfHtml(scn.rejectedQty)} REJECTED</span></td>
              </tr>
            </tbody>
          </table>
          <div class="mh-note-box" style="background:#fef2f2;border-color:#fecaca;color:#991b1b;">
            <div style="font-weight:800;margin-bottom:3px;">Rejection Reason</div>
            <div>${escapePdfHtml(scn.rejectionReason || '—')}</div>
            ${scn.inspectorRemarks ? `<div style="margin-top:4px;color:#475569;"><b>Inspector Remarks:</b> ${escapePdfHtml(scn.inspectorRemarks)}</div>` : ''}
          </div>
          <table class="mh-table">
            <tbody>
              <tr><th style="width:24%;">Corrective Action</th><td class="mh-bold">${escapePdfHtml(String(scn.correctiveAction || 'PENDING').replace(/_/g, ' '))}</td></tr>
              <tr><th>Linked Document</th><td class="mh-mono">${escapePdfHtml(scn.linkedDocNumber || '—')}</td></tr>
              <tr><th>Action Notes</th><td>${escapePdfHtml(scn.correctiveActionNotes || '—')}</td></tr>
              <tr><th>Inspected / Resolved By</th><td>${escapePdfHtml(scn.createdByName || 'QC')} / ${escapePdfHtml(scn.resolvedByName || 'Pending')}</td></tr>
            </tbody>
          </table>
        </div>
        ${buildMhPdfFooterHtml({
          company: qcCompanyProfile,
          documentNumber: scn.scnNumber,
          leftSignatoryLabel: 'Quality Inspector',
          rightSignatoryLabel: 'Authorized QC Head'
        })}
      </div>
    `;
    printMhHtmlDocument({
      documentTitle: `MH_SCN_${scn.scnNumber || 'Notice'}`,
      bodyHtml,
      orientation: 'portrait',
      marginMm: 9
    });
  };

  // Filtered Lists
  const qLower = searchTerm.trim().toLowerCase();

  const filteredPendingGrns = useMemo(
    () =>
      pendingGrns.filter((g: any) => {
        if (!qLower) return true;
        return (
          String(g.grnNumber || '').toLowerCase().includes(qLower) ||
          String(g.poNumber || '').toLowerCase().includes(qLower) ||
          String(g.vendorName || '').toLowerCase().includes(qLower) ||
          String(g.projectId || '').toLowerCase().includes(qLower)
        );
      }),
    [pendingGrns, qLower]
  );

  const filteredScns = useMemo(
    () =>
      scns.filter((s: any) => {
        if (scnStatusFilter !== 'ALL' && s.status !== scnStatusFilter) return false;
        if (!qLower) return true;
        return (
          String(s.scnNumber || '').toLowerCase().includes(qLower) ||
          String(s.grnNumber || '').toLowerCase().includes(qLower) ||
          String(s.vendorName || '').toLowerCase().includes(qLower) ||
          String(s.itemCode || '').toLowerCase().includes(qLower) ||
          String(s.itemName || '').toLowerCase().includes(qLower) ||
          String(s.rejectionReason || '').toLowerCase().includes(qLower)
        );
      }),
    [scns, scnStatusFilter, qLower]
  );

  const filteredHistory = useMemo(
    () =>
      inspections.filter((i: any) => {
        if (!qLower) return true;
        return (
          String(i.inspectionNumber || '').toLowerCase().includes(qLower) ||
          String(i.grnNumber || '').toLowerCase().includes(qLower) ||
          String(i.poNumber || '').toLowerCase().includes(qLower) ||
          String(i.itemCode || '').toLowerCase().includes(qLower) ||
          String(i.itemName || '').toLowerCase().includes(qLower)
        );
      }),
    [inspections, qLower]
  );

  return (
    <div className="space-y-5">
      {/* Top Button-Type Sub-Tabs + Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSubTab('pending-grns')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'pending-grns'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Clock size={14} />
            <span>Pending GRN Inspection</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                activeSubTab === 'pending-grns'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {pendingGrns.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('scn')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'scn'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <FileWarning size={14} />
            <span>SCN &amp; Corrective Actions</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                activeSubTab === 'scn'
                  ? 'bg-white/20 text-white'
                  : openScnCount > 0
                  ? 'bg-red-100 text-red-700'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {openScnCount} Hold
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('history')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'history'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <CheckSquare size={14} />
            <span>Inspection History</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search GRN, SCN, item, vendor..."
              className="w-full pl-8 pr-7 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {activeSubTab === 'scn' && (
            <div className="w-44">
              <SearchableSelect
                label="Status"
                value={scnStatusFilter}
                onChange={(val) => setScnStatusFilter(val || 'ALL')}
                options={ACTION_OPTIONS}
                allOptionLabel="All SCNs"
                placeholder="Filter status..."
                align="right"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              refetchPending();
              refetchScn();
              if (activeSubTab === 'history') refetchHistory();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <RotateCcw size={13} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* TAB 1: PENDING GRN INSPECTION QUEUE */}
      {activeSubTab === 'pending-grns' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4 w-10 text-center">#</th>
                  <th className="py-3 px-4">GRN Number</th>
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-4">PO / Work Order</th>
                  <th className="py-3 px-4 text-center">Items</th>
                  <th className="py-3 px-4">Received Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loadingPending ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      Loading pending GRNs...
                    </td>
                  </tr>
                ) : filteredPendingGrns.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                      No GRNs pending incoming quality inspection.
                    </td>
                  </tr>
                ) : (
                  filteredPendingGrns.map((grn: any, idx: number) => (
                    <tr key={grn.id || idx} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 text-center font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-4 font-mono font-bold text-orange-600">
                        {grn.grnNumber}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">{grn.vendorName || '—'}</td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        <div>{grn.poNumber || 'Direct GRN'}</div>
                        {grn.projectId && (
                          <div className="text-[10px] text-slate-400">{grn.projectId}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-slate-900">
                        {Array.isArray(grn.items) ? grn.items.length : 0}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {formatDate(grn.receivedDate)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200">
                          <Clock size={11} />
                          <span>Pending IQC</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenInspectModal(grn)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs shadow-orange-500/20 cursor-pointer transition-all"
                        >
                          <ClipboardCheck size={13} />
                          <span>Inspect GRN</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: SCN & CORRECTIVE ACTIONS */}
      {activeSubTab === 'scn' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-3.5">SCN No.</th>
                  <th className="py-3 px-3.5">GRN / Vendor</th>
                  <th className="py-3 px-3.5">Item</th>
                  <th className="py-3 px-3.5 text-center">Rejected Hold Qty</th>
                  <th className="py-3 px-3.5">Rejection Reason</th>
                  <th className="py-3 px-3.5">Corrective Action</th>
                  <th className="py-3 px-3.5">Linked Doc</th>
                  <th className="py-3 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loadingScn ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      Loading SCN records...
                    </td>
                  </tr>
                ) : filteredScns.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                      No Supplier Corrective Notices (SCNs) found.
                    </td>
                  </tr>
                ) : (
                  filteredScns.map((scn: any) => {
                    const isOpen = scn.status === 'OPEN_HOLD';
                    return (
                      <tr key={scn.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-3.5 font-mono font-extrabold text-red-700">
                          <button
                            type="button"
                            onClick={() => setPreviewScnTarget(scn)}
                            className="hover:underline text-left cursor-pointer"
                            title={`Preview SCN (${scn.scnNumber})`}
                          >
                            {scn.scnNumber}
                          </button>
                          <div className="text-[10px] font-normal text-slate-400">
                            {formatDate(scn.createdAt)}
                          </div>
                        </td>
                        <td className="py-3 px-3.5">
                          <div className="font-bold text-slate-900">{scn.vendorName || '—'}</div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {scn.grnNumber} {scn.poNumber ? `• ${scn.poNumber}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3.5">
                          <div className="font-mono font-bold text-slate-900">{scn.itemCode}</div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                            {scn.itemName}
                          </div>
                        </td>
                        <td className="py-3 px-3.5 text-center">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono font-extrabold text-[11px] bg-red-50 text-red-700 border border-red-200">
                            {scn.rejectedQty} {scn.uom}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-slate-700 max-w-xs">
                          <div className="line-clamp-2">{scn.rejectionReason || '—'}</div>
                        </td>
                        <td className="py-3 px-3.5">
                          {isOpen ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200">
                              <AlertTriangle size={11} />
                              <span>On Hold</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 size={11} />
                              <span>{String(scn.correctiveAction || '').replace(/_/g, ' ')}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 font-mono text-[11px] font-bold text-slate-700">
                          {scn.linkedDocNumber || (scn.correctiveAction === 'DEVIATION' ? 'Stock Released' : '—')}
                        </td>
                        <td className="py-3 px-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewScnTarget(scn)}
                              title={`Preview SCN (${scn.scnNumber})`}
                              className="p-1.5 rounded-lg border border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100 cursor-pointer"
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadScnExcel(scn)}
                              title={`Download Branded SCN Excel (${scn.scnNumber})`}
                              className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              <FileSpreadsheet size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrintScn(scn)}
                              title="Print / Download SCN PDF"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Printer size={14} />
                            </button>
                            {isOpen && (
                              <button
                                type="button"
                                onClick={() => handleOpenResolveScn(scn)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs cursor-pointer"
                              >
                                <Wrench size={12} />
                                <span>Corrective Action</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: INSPECTION HISTORY */}
      {activeSubTab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4">QC No.</th>
                  <th className="py-3 px-4">GRN / PO</th>
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4 text-center">Received</th>
                  <th className="py-3 px-4 text-center">Approved</th>
                  <th className="py-3 px-4 text-center">Rejected</th>
                  <th className="py-3 px-4">Verdict</th>
                  <th className="py-3 px-4">Inspected By</th>
                  <th className="py-3 px-4 text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loadingHistory ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      Loading inspection history...
                    </td>
                  </tr>
                ) : filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      No completed inspections yet.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((ins: any) => {
                    const rec = ins.receivedQty?.baseQty ?? ins.receivedQty ?? 0;
                    const acc = ins.acceptedQty?.baseQty ?? ins.acceptedQty ?? 0;
                    const rej = ins.rejectedQty?.baseQty ?? ins.rejectedQty ?? 0;
                    const uom = ins.receivedQty?.baseUom || 'Nos';
                    return (
                      <tr key={ins.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          {ins.grnNumber ? (
                            <button
                              type="button"
                              onClick={() => setPreviewIqcGrn(ins.grnNumber)}
                              className="hover:text-orange-600 hover:underline text-left cursor-pointer"
                              title={`Preview IQC Quality Report (${ins.grnNumber})`}
                            >
                              {ins.inspectionNumber}
                            </button>
                          ) : (
                            ins.inspectionNumber
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          <div>{ins.grnNumber || '—'}</div>
                          <div className="text-[10px] text-slate-400">{ins.poNumber}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-slate-900">{ins.itemCode}</div>
                          <div className="text-[11px] text-slate-500">{ins.itemName}</div>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold">
                          {rec} {uom}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-emerald-700">
                          {acc}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-red-700">
                          {rej}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              ins.overallVerdict === 'ACCEPTED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : ins.overallVerdict === 'PARTIALLY_ACCEPTED'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                            }`}
                          >
                            {String(ins.overallVerdict || '').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800">{ins.createdByName || 'QC'}</div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {formatDateTime(ins.inspectedAt)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {ins.grnNumber && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewIqcGrn(ins.grnNumber)}
                                title={`Preview IQC Quality Report (${ins.grnNumber})`}
                                className="inline-flex items-center gap-1 p-1.5 rounded-lg border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-700 transition-colors cursor-pointer"
                              >
                                <Eye size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadIqcReportExcel(ins.grnNumber)}
                                title={`Download IQC Quality Report Excel (${ins.grnNumber})`}
                                className="inline-flex items-center gap-1 p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-colors cursor-pointer"
                              >
                                <FileSpreadsheet size={14} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: LINE-BY-LINE GRN INSPECTION MODAL */}
      {inspectingGrn && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitGrnInspection}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            {/* Crisp White Header with Amber Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                    Incoming Quality Inspection — {inspectingGrn.grnNumber}
                  </h3>
                  <div className="text-[11px] text-slate-500 font-medium">
                    {inspectingGrn.vendorName} • {inspectingGrn.poNumber || 'Direct GRN'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectingGrn(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase">
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3 text-center w-24">Received</th>
                      <th className="py-2.5 px-3 text-center w-28">Approved (Stock)</th>
                      <th className="py-2.5 px-3 text-center w-28">Rejected (Hold)</th>
                      <th className="py-2.5 px-3">Rejection Reason (Required if Rejected &gt; 0)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lineDrafts.map((lr, idx) => (
                      <tr key={idx} className={lr.rejectedQty > 0 ? 'bg-red-50/30' : ''}>
                        <td className="py-3 px-3">
                          <div className="font-mono font-bold text-slate-900">{lr.itemCode}</div>
                          <div className="text-[11px] text-slate-500">{lr.itemName}</div>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-slate-900">
                          {lr.receivedQty} {lr.uom}
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="number"
                            min={0}
                            max={lr.receivedQty}
                            step="any"
                            value={lr.approvedQty}
                            onChange={(e) => handleUpdateLineApproved(idx, e.target.value)}
                            className="w-full px-2 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50/40 text-center font-mono font-bold text-emerald-800 focus:bg-white focus:border-emerald-500 focus:outline-none"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="number"
                            min={0}
                            max={lr.receivedQty}
                            step="any"
                            value={lr.rejectedQty}
                            onChange={(e) => handleUpdateLineRejected(idx, e.target.value)}
                            className="w-full px-2 py-1.5 rounded-xl border border-red-300 bg-red-50/40 text-center font-mono font-bold text-red-800 focus:bg-white focus:border-red-500 focus:outline-none"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="text"
                            disabled={lr.rejectedQty <= 0}
                            required={lr.rejectedQty > 0}
                            value={lr.rejectionReason}
                            onChange={(e) => {
                              const val = e.target.value;
                              setLineDrafts((prev) => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], rejectionReason: val };
                                return next;
                              });
                            }}
                            placeholder={
                              lr.rejectedQty > 0
                                ? 'Enter defect / rejection reason (generates SCN)...'
                                : 'No rejection'
                            }
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:border-orange-500 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Inspector Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={globalInspectorRemarks}
                  onChange={(e) => setGlobalInspectorRemarks(e.target.value)}
                  placeholder="Inspection notes..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-orange-500 focus:outline-none text-xs"
                />
              </div>
            </div>

            <div className="bg-white border-t border-slate-200 px-6 py-4 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setInspectingGrn(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingQc}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck size={14} />
                <span>{isSubmittingQc ? 'Saving Inspection...' : 'Complete QC Inspection'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: SCN CORRECTIVE ACTION MODAL */}
      {resolvingScn && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmCorrectiveAction}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl flex flex-col overflow-hidden"
          >
            {/* Crisp White Header with Amber Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <ShieldAlert size={18} />
                </div>
                <div>
                  <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                    Corrective Action — {resolvingScn.scnNumber}
                  </h3>
                  <div className="text-[11px] font-mono text-slate-500">
                    {resolvingScn.itemCode} • {resolvingScn.rejectedQty} {resolvingScn.uom} On Hold
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResolvingScn(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900">
                <span className="font-bold">Rejection Reason: </span>
                <span>{resolvingScn.rejectionReason}</span>
              </div>

              <div className="space-y-2">
                <label className="block font-bold text-slate-800">Select Corrective Action *</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'RETURN_TO_VENDOR', label: 'Return to Vendor', icon: Undo2 },
                    { id: 'RETURN_FOR_REWORK', label: 'Return for Rework', icon: Wrench },
                    { id: 'DEVIATION', label: 'Accept Deviation', icon: CheckCircle2 }
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = selectedAction === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedAction(opt.id as any)}
                        className={`p-3 rounded-xl border text-left font-bold flex items-center gap-2 transition-all cursor-pointer ${
                          active
                            ? 'bg-orange-500 text-white border-orange-500 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <Icon size={15} className="shrink-0" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedAction !== 'DEVIATION' && (
                <label className="flex items-center gap-2 p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-900 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCreateDoc}
                    onChange={(e) => setAutoCreateDoc(e.target.checked)}
                    className="rounded border-amber-400 text-orange-600 focus:ring-orange-500"
                  />
                  <span>
                    {selectedAction === 'RETURN_FOR_REWORK'
                      ? 'Auto-create Returnable Rework DC in Store'
                      : 'Auto-create Vendor Return Bill / Debit Note in Purchase'}
                  </span>
                </label>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Corrective Action Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  placeholder="Enter approval/deviation note, rework instruction, or return reference..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-orange-500 focus:outline-none text-xs"
                />
              </div>
            </div>

            <div className="bg-white border-t border-slate-200 px-6 py-4 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setResolvingScn(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isResolvingScn}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 size={14} />
                <span>{isResolvingScn ? 'Applying...' : 'Confirm Corrective Action'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: POST-INSPECTION REPORTS READY (IQC REPORT + SCN EXCEL) */}
      {postInspectionResult && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <ShieldCheck size={18} />
                </div>
                <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                  Inspection Complete — {postInspectionResult.grnNumber}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPostInspectionResult(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs">
              {/* Summary Chips */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Vendor / PO</div>
                  <div className="font-bold text-slate-900 mt-0.5 truncate">{postInspectionResult.vendorName || '—'}</div>
                  <div className="text-[10px] font-mono text-slate-500">{postInspectionResult.poNumber || 'Direct GRN'}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Approved to Stock</div>
                  <div className="text-lg font-extrabold font-mono text-emerald-800 mt-0.5">
                    {postInspectionResult.totalApproved}
                  </div>
                </div>
                <div
                  className={`p-3.5 rounded-xl border ${
                    postInspectionResult.totalRejected > 0
                      ? 'bg-red-50 border-red-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div
                    className={`text-[10px] font-bold uppercase ${
                      postInspectionResult.totalRejected > 0 ? 'text-red-700' : 'text-slate-400'
                    }`}
                  >
                    Rejected (SCN Hold)
                  </div>
                  <div
                    className={`text-lg font-extrabold font-mono mt-0.5 ${
                      postInspectionResult.totalRejected > 0 ? 'text-red-800' : 'text-slate-700'
                    }`}
                  >
                    {postInspectionResult.totalRejected}
                  </div>
                </div>
              </div>

              {/* IQC Quality Report Download Card */}
              <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <FileSpreadsheet size={18} />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">
                      Incoming Quality (IQC) Inspection Report
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      IQC_Report_{postInspectionResult.grnNumber}.xlsx
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewIqcGrn(postInspectionResult.grnNumber)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-orange-50 border border-orange-200 text-orange-700 text-xs font-bold shadow-xs cursor-pointer"
                  >
                    <Eye size={14} />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadIqcReportExcel(postInspectionResult.grnNumber)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                  >
                    <Download size={14} />
                    <span>Download Excel</span>
                  </button>
                </div>
              </div>

              {/* Generated SCNs (if any rejections occurred) */}
              {Array.isArray(postInspectionResult.scns) && postInspectionResult.scns.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-black uppercase tracking-wider text-red-700">
                    Generated Supplier Corrective Notices ({postInspectionResult.scns.length})
                  </div>
                  <div className="space-y-2">
                    {postInspectionResult.scns.map((scn: any) => (
                      <div
                        key={scn.id || scn.scnNumber}
                        className="p-3.5 rounded-xl bg-red-50/60 border border-red-200 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-mono font-extrabold text-red-800">{scn.scnNumber}</div>
                          <div className="text-[11px] text-slate-700">
                            {scn.itemCode} — Rejected: <span className="font-bold text-red-700">{scn.rejectedQty}</span>{' '}
                            {scn.uom || 'Nos'} ({scn.rejectionReason || 'Non-conformance'})
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewScnTarget(scn)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-red-50 border border-red-200 text-red-700 text-xs font-bold shadow-xs cursor-pointer"
                          >
                            <Eye size={13} />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadScnExcel(scn)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                          >
                            <Download size={13} />
                            <span>SCN Excel</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex justify-end">
              <button
                type="button"
                onClick={() => setPostInspectionResult(null)}
                className="px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      {/* BRANDED IQC QUALITY REPORT PREVIEW MODAL */}
      <IqcReportPreviewModal
        grnNumber={previewIqcGrn}
        onClose={() => setPreviewIqcGrn(null)}
        onDownloadExcel={handleDownloadIqcReportExcel}
        onOpenScnPreview={(scn) => setPreviewScnTarget(scn)}
      />

      {/* BRANDED SCN PREVIEW MODAL */}
      <ScnPreviewModal
        scnTarget={previewScnTarget}
        onClose={() => setPreviewScnTarget(null)}
        onDownloadExcel={handleDownloadScnExcel}
      />
    </div>
  );
}
