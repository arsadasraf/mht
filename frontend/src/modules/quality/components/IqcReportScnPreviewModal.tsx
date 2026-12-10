'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  FileSpreadsheet,
  Printer,
  ShieldCheck,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  Building2,
  Eye
} from 'lucide-react';
import { printMhHtmlDocument, sanitizeUploadedAssetUrl } from '../../../utils/mhPdfEngine';

const formatDate = (d?: string | Date | null) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (d?: string | Date | null) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const extractQty = (val: any): number => {
  if (val && typeof val === 'object') return Number(val.baseQty ?? val.qty ?? 0);
  return Number(val ?? 0);
};

const extractUom = (val: any, fallback = 'Nos'): string => {
  if (val && typeof val === 'object') return String(val.baseUom || val.uom || fallback);
  return fallback;
};

const authHeaders = (): Record<string, string> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('mht_access_token') : null;
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
};

/* ============================================================================
 * 1. Branded IQC Quality Inspection Report Preview Modal
 * ========================================================================== */
interface IqcReportPreviewModalProps {
  grnNumber: string | null;
  onClose: () => void;
  onDownloadExcel: (grnNumber: string) => Promise<void> | void;
  onOpenScnPreview?: (scn: any) => void;
}

export const IqcReportPreviewModal: React.FC<IqcReportPreviewModalProps> = ({
  grnNumber,
  onClose,
  onDownloadExcel,
  onOpenScnPreview
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    grn: any;
    inspections: any[];
    scns: any[];
    companyInfo: any;
  } | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!grnNumber) {
      setData(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/v1/quality/inspections/grn/${encodeURIComponent(grnNumber)}/report`, {
      method: 'GET',
      credentials: 'include',
      headers: authHeaders()
    })
      .then(async (resp) => {
        const json = await resp.json().catch(() => ({}));
        if (!resp.ok || !json.success) {
          throw new Error(json.message || 'We could not load the IQC report preview.');
        }
        if (!cancelled) setData(json);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'We could not load the IQC report preview.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [grnNumber]);

  if (!grnNumber) return null;

  const grn = data?.grn;
  const inspections = data?.inspections || [];
  const scns = data?.scns || [];
  const info = data?.companyInfo || {};
  const companyName = info.companyName || info.legalEntityName || 'Machine House - Winding Technologies';
  const tagline = info.tagline || 'House of Innovations.....';
  const worksAddress = info.worksAddress || info.registeredOffice || '';
  const logoSrc = sanitizeUploadedAssetUrl(info.logoPlateUrl || info.logoUrl);

  const handlePrintIqcReport = () => {
    const el = document.getElementById('iqc-report-printable-body');
    if (!el) return;
    printMhHtmlDocument({
      documentTitle: `MH_IQC_Report_${grnNumber}`,
      bodyHtml: el.outerHTML,
      orientation: 'portrait',
      marginMm: 8,
      copyParentStyles: true
    });
  };

  const totalReceived = inspections.reduce((s, r) => s + extractQty(r.receivedQty), 0);
  const totalApproved = inspections.reduce((s, r) => s + extractQty(r.acceptedQty), 0);
  const totalRejected = inspections.reduce((s, r) => s + extractQty(r.rejectedQty), 0);
  const firstInsp = inspections[0];
  const qcStatus = grn?.qcStatus || (totalRejected > 0 ? (totalApproved > 0 ? 'PARTIAL_QC_HOLD' : 'QC_REJECTED') : 'QC_ACCEPTED');

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await onDownloadExcel(grnNumber);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl xl:max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Crisp White Header with Amber Top Accent Stripe */}
        <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-5 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0 shadow-xs print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-slate-900 text-base font-extrabold tracking-tight truncate">
                IQC Quality Report Preview — {grnNumber}
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrintIqcReport}
              disabled={loading || !!error}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={loading || !!error || downloading}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold rounded-xl shadow-xs transition-all disabled:opacity-50"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
              Download Excel
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
              <span className="text-xs font-semibold">Loading IQC Quality Report...</span>
            </div>
          ) : error ? (
            <div className="py-16 text-center bg-white rounded-2xl border border-red-200 p-6">
              <AlertTriangle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-800">{error}</p>
            </div>
          ) : (
            <div id="iqc-report-printable-body" className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden max-w-5xl mx-auto">
              {/* Branded Letterhead */}
              <div className="border-t-4 border-t-amber-400 px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  {logoSrc && (
                    <img
                      src={logoSrc}
                      alt={companyName}
                      className="h-12 w-auto object-contain shrink-0"
                    />
                  )}
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight">
                      {companyName}
                    </h2>
                    <p className="text-[11px] font-semibold italic text-orange-600">{tagline}</p>
                    {worksAddress && <p className="text-[11px] text-slate-500 mt-0.5">{worksAddress}</p>}
                  </div>
                </div>
                <div className="text-left sm:text-right text-[11px] text-slate-600 space-y-0.5">
                  {info.gstin && (
                    <p>
                      <span className="font-bold text-slate-800">GSTIN:</span> {info.gstin}
                    </p>
                  )}
                  {info.pan && (
                    <p>
                      <span className="font-bold text-slate-800">PAN:</span> {info.pan}
                    </p>
                  )}
                  {(info.phone || info.email) && (
                    <p className="text-slate-500">
                      {[info.phone, info.email].filter(Boolean).join(' • ')}
                    </p>
                  )}
                </div>
              </div>

              {/* Safety Orange Document Title Ribbon */}
              <div className="bg-orange-500 text-white px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider">
                  Incoming Quality Control (IQC) Inspection Report
                </span>
                <span className="text-[11px] font-mono font-bold bg-white/15 px-2.5 py-0.5 rounded-lg">
                  {grnNumber}
                </span>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {/* Metadata Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">GRN Number</div>
                    <div className="text-xs font-mono font-extrabold text-slate-900 mt-0.5">{grnNumber}</div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Purchase Order</div>
                    <div className="text-xs font-mono font-bold text-slate-800 mt-0.5">
                      {grn?.poNumber || firstInsp?.poNumber || '—'}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Vendor / Supplier</div>
                    <div className="text-xs font-bold text-slate-900 mt-0.5 flex items-center gap-1 truncate">
                      <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{grn?.vendorName || '—'}</span>
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Overall Verdict</div>
                    <div className="mt-0.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                          qcStatus === 'QC_ACCEPTED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : qcStatus === 'QC_REJECTED'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {qcStatus.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Project / WO</div>
                    <div className="text-xs font-mono font-bold text-slate-800 mt-0.5">
                      {grn?.projectId || firstInsp?.projectId || 'GENERAL'}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">GRN Date</div>
                    <div className="text-xs font-semibold text-slate-800 mt-0.5">
                      {formatDate(grn?.receivedDate || grn?.createdAt)}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Inspected By</div>
                    <div className="text-xs font-bold text-slate-900 mt-0.5">
                      {firstInsp?.createdByName || 'QC Inspector'}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Inspected At</div>
                    <div className="text-xs font-semibold text-slate-800 mt-0.5">
                      {formatDateTime(firstInsp?.inspectedAt || firstInsp?.createdAt)}
                    </div>
                  </div>
                </div>

                {/* Line Items Inspection Table */}
                <div className="rounded-xl border border-slate-200 overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-[10px] font-extrabold text-slate-600 uppercase tracking-wider">
                        <th className="py-2.5 px-3 text-center">#</th>
                        <th className="py-2.5 px-3">Inspection No</th>
                        <th className="py-2.5 px-3">Item Code & Description</th>
                        <th className="py-2.5 px-3 text-center">UOM</th>
                        <th className="py-2.5 px-3 text-right">Received</th>
                        <th className="py-2.5 px-3 text-right">Approved</th>
                        <th className="py-2.5 px-3 text-right">Rejected</th>
                        <th className="py-2.5 px-3 text-center">Verdict</th>
                        <th className="py-2.5 px-3">Rejection Reason / Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {inspections.map((insp, idx) => {
                        const rec = extractQty(insp.receivedQty);
                        const acc = extractQty(insp.acceptedQty);
                        const rej = extractQty(insp.rejectedQty);
                        const uom = extractUom(insp.receivedQty);
                        const defectText = Array.isArray(insp.defects)
                          ? insp.defects.map((d: any) => d?.reason).filter(Boolean).join('; ')
                          : '';
                        const notes = [defectText, insp.inspectorRemarks].filter(Boolean).join(' — ');
                        return (
                          <tr key={insp.id || idx} className={rej > 0 ? 'bg-red-50/30' : 'bg-white'}>
                            <td className="py-2.5 px-3 text-center text-slate-400 font-semibold">{idx + 1}</td>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                              {insp.inspectionNumber}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-mono font-bold text-slate-900">{insp.itemCode}</div>
                              <div className="text-[11px] text-slate-500">{insp.itemName}</div>
                            </td>
                            <td className="py-2.5 px-3 text-center text-slate-600 font-semibold">{uom}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-slate-800">{rec}</td>
                            <td className="py-2.5 px-3 text-right font-extrabold text-emerald-700">{acc}</td>
                            <td className={`py-2.5 px-3 text-right font-extrabold ${rej > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                              {rej}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                                  insp.overallVerdict === 'ACCEPTED'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : insp.overallVerdict === 'PARTIALLY_ACCEPTED'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-red-50 text-red-700 border-red-200'
                                }`}
                              >
                                {String(insp.overallVerdict || '').replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-600">{notes || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-orange-50/60 border-t-2 border-orange-200 text-xs font-extrabold">
                        <td colSpan={4} className="py-2.5 px-3 text-right text-slate-800 uppercase">
                          Totals
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-900">{totalReceived}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-700">{totalApproved}</td>
                        <td className={`py-2.5 px-3 text-right ${totalRejected > 0 ? 'text-red-600' : 'text-slate-500'}`}>
                          {totalRejected}
                        </td>
                        <td colSpan={2} className="py-2.5 px-3 text-[11px] text-slate-600">
                          {inspections.length} line item(s) inspected
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Linked SCNs Section */}
                {scns.length > 0 && (
                  <div className="bg-red-50/60 border border-red-200 rounded-xl p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-red-700 uppercase">
                      <AlertTriangle className="w-4 h-4" />
                      Linked Supplier Corrective Notices ({scns.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {scns.map((s: any) => (
                        <button
                          key={s.id || s.scnNumber}
                          type="button"
                          onClick={() => onOpenScnPreview && onOpenScnPreview(s)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-red-700 shadow-xs transition-all"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span className="font-mono">{s.scnNumber}</span>
                          <span className="text-slate-500 font-medium">
                            ({s.itemCode} • Rej: {s.rejectedQty})
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Sign-Off Blocks */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200">
                  <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
                    <div className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                      Inspected & Certified By (QA)
                    </div>
                    <div className="mt-5 border-t border-dashed border-slate-300 pt-2 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800">{firstInsp?.createdByName || 'QA Inspector'}</span>
                      <span className="text-[11px] text-slate-500">{formatDate(firstInsp?.inspectedAt)}</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
                    <div className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                      Store In-Charge Acknowledgement
                    </div>
                    <div className="mt-5 border-t border-dashed border-slate-300 pt-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-500">Signature & Stamp</span>
                      <span className="text-[11px] text-slate-400">Date: ___________</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. Branded Supplier Corrective Notice (SCN) Preview Modal
 * ========================================================================== */
interface ScnPreviewModalProps {
  scnTarget: any | null;
  onClose: () => void;
  onDownloadExcel: (scn: any) => Promise<void> | void;
}

export const ScnPreviewModal: React.FC<ScnPreviewModalProps> = ({
  scnTarget,
  onClose,
  onDownloadExcel
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{ scn: any; companyInfo: any } | null>(null);
  const [downloading, setDownloading] = useState(false);

  const idOrNum = scnTarget?.id || scnTarget?._id || scnTarget?.scnNumber || null;

  useEffect(() => {
    if (!idOrNum) {
      setData(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/v1/quality/scn/${encodeURIComponent(idOrNum)}/preview`, {
      method: 'GET',
      credentials: 'include',
      headers: authHeaders()
    })
      .then(async (resp) => {
        const json = await resp.json().catch(() => ({}));
        if (!resp.ok || !json.success) {
          throw new Error(json.message || 'We could not load the SCN preview.');
        }
        if (!cancelled) setData(json);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'We could not load the SCN preview.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [idOrNum]);

  if (!scnTarget) return null;

  const scn = data?.scn || scnTarget;
  const info = data?.companyInfo || {};
  const companyName = info.companyName || info.legalEntityName || 'Machine House - Winding Technologies';
  const tagline = info.tagline || 'House of Innovations.....';
  const worksAddress = info.worksAddress || info.registeredOffice || '';
  const logoSrc = sanitizeUploadedAssetUrl(info.logoPlateUrl || info.logoUrl);
  const rejectedValue = Number(scn?.rejectedQty || 0) * Number(scn?.unitRate || 0);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await onDownloadExcel(scn);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl lg:max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Crisp White Header with Amber Top Accent Stripe */}
        <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-5 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0 shadow-xs print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-slate-900 text-base font-extrabold tracking-tight truncate">
              SCN Preview — {scn?.scnNumber || 'Supplier Corrective Notice'}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('scn-preview-printable-body');
                if (!el) return;
                printMhHtmlDocument({
                  documentTitle: `MH_SCN_${scn?.scnNumber || 'Notice'}`,
                  bodyHtml: el.outerHTML,
                  orientation: 'portrait',
                  marginMm: 8,
                  copyParentStyles: true
                });
              }}
              disabled={loading || !!error}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={loading || !!error || downloading}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all disabled:opacity-50"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
              Download SCN Excel
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-red-500" />
              <span className="text-xs font-semibold">Loading Supplier Corrective Notice...</span>
            </div>
          ) : error ? (
            <div className="py-16 text-center bg-white rounded-2xl border border-red-200 p-6">
              <AlertTriangle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-800">{error}</p>
            </div>
          ) : (
            <div id="scn-preview-printable-body" className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden max-w-4xl mx-auto">
              {/* Branded Letterhead */}
              <div className="border-t-4 border-t-amber-400 px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  {logoSrc && (
                    <img
                      src={logoSrc}
                      alt={companyName}
                      className="h-12 w-auto object-contain shrink-0"
                    />
                  )}
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight">
                      {companyName}
                    </h2>
                    <p className="text-[11px] font-semibold italic text-orange-600">{tagline}</p>
                    {worksAddress && <p className="text-[11px] text-slate-500 mt-0.5">{worksAddress}</p>}
                  </div>
                </div>
                <div className="text-left sm:text-right text-[11px] text-slate-600 space-y-0.5">
                  {info.gstin && (
                    <p>
                      <span className="font-bold text-slate-800">GSTIN:</span> {info.gstin}
                    </p>
                  )}
                  {info.pan && (
                    <p>
                      <span className="font-bold text-slate-800">PAN:</span> {info.pan}
                    </p>
                  )}
                </div>
              </div>

              {/* Crimson SCN Alert Banner */}
              <div className="bg-red-600 text-white px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider">
                  Supplier Corrective Notice (SCN) — Non-Conformance Report
                </span>
                <span className="text-[11px] font-mono font-bold bg-white/15 px-2.5 py-0.5 rounded-lg">
                  {scn.scnNumber}
                </span>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {/* SCN Metadata Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">SCN Number</div>
                    <div className="text-xs font-mono font-extrabold text-red-700 mt-0.5">{scn.scnNumber}</div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Status</div>
                    <div className="mt-0.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                          scn.status === 'CLOSED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {scn.status === 'CLOSED' && <CheckCircle2 className="w-3 h-3" />}
                        {scn.status === 'CLOSED' ? 'CLOSED' : 'OPEN (HOLD)'}
                      </span>
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">GRN / PO Reference</div>
                    <div className="text-xs font-mono font-bold text-slate-800 mt-0.5">
                      {scn.grnNumber || '—'} / {scn.poNumber || '—'}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Supplier / Vendor</div>
                    <div className="text-xs font-bold text-slate-900 mt-0.5 truncate">{scn.vendorName || '—'}</div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Project / WO</div>
                    <div className="text-xs font-mono font-bold text-slate-800 mt-0.5">{scn.projectId || 'GENERAL'}</div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Corrective Action</div>
                    <div className="text-xs font-bold text-slate-800 mt-0.5">
                      {String(scn.correctiveAction || 'PENDING').replace(/_/g, ' ')}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Linked Document</div>
                    <div className="text-xs font-mono font-bold text-slate-800 mt-0.5">
                      {scn.linkedDocNumber || '—'}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Raised By & Date</div>
                    <div className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                      {scn.createdByName || 'QA'} • {formatDate(scn.createdAt)}
                    </div>
                  </div>
                </div>

                {/* Rejected Item & Value Table */}
                <div className="rounded-xl border border-slate-200 overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-[10px] font-extrabold text-slate-600 uppercase tracking-wider">
                        <th className="py-2.5 px-3">Item Code</th>
                        <th className="py-2.5 px-3">Description</th>
                        <th className="py-2.5 px-3 text-center">UOM</th>
                        <th className="py-2.5 px-3 text-right">Received</th>
                        <th className="py-2.5 px-3 text-right">Approved</th>
                        <th className="py-2.5 px-3 text-right">Rejected</th>
                        <th className="py-2.5 px-3 text-right">Unit Rate (₹)</th>
                        <th className="py-2.5 px-3 text-right">Rejected Value (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="text-xs">
                      <tr className="bg-red-50/30">
                        <td className="py-3 px-3 font-mono font-bold text-slate-900">{scn.itemCode}</td>
                        <td className="py-3 px-3 text-slate-700 font-semibold">{scn.itemName}</td>
                        <td className="py-3 px-3 text-center text-slate-600">{scn.uom || 'Nos'}</td>
                        <td className="py-3 px-3 text-right font-bold text-slate-800">{scn.receivedQty}</td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-700">{scn.approvedQty}</td>
                        <td className="py-3 px-3 text-right font-extrabold text-red-600">{scn.rejectedQty}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-700">
                          {Number(scn.unitRate || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-extrabold text-red-700">
                          ₹{rejectedValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Rejection Reason & Inspector Remarks */}
                <div className="bg-red-50/70 border border-red-200 rounded-xl p-4 space-y-2">
                  <div className="text-[11px] font-extrabold text-red-800 uppercase tracking-wider">
                    Non-Conformance / Rejection Reason
                  </div>
                  <p className="text-sm font-bold text-slate-900">{scn.rejectionReason || '—'}</p>
                  {scn.inspectorRemarks && (
                    <p className="text-xs text-slate-600 pt-1 border-t border-red-200/70">
                      <span className="font-bold text-slate-700">Inspector Remarks:</span> {scn.inspectorRemarks}
                    </p>
                  )}
                  {scn.correctiveActionNotes && (
                    <p className="text-xs text-emerald-800 pt-1 border-t border-red-200/70">
                      <span className="font-bold">Resolution Notes:</span> {scn.correctiveActionNotes}
                    </p>
                  )}
                </div>

                {/* Supplier Action Required Notice */}
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 font-medium">
                  <span className="font-extrabold">Supplier Action Required:</span> Please submit root-cause analysis
                  and corrective action plan (Replacement / Rework / Credit Note) within 48 hours of receiving this
                  notice. Rejected material is held in QA Quarantine until disposition is completed.
                </div>

                {/* Sign-Off Blocks */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-200">
                  <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50">
                    <div className="text-[10px] font-extrabold text-slate-400 uppercase">Issued By (QA)</div>
                    <div className="mt-5 border-t border-dashed border-slate-300 pt-1.5 text-xs font-bold text-slate-800">
                      {scn.createdByName || 'QA Inspector'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50">
                    <div className="text-[10px] font-extrabold text-slate-400 uppercase">Purchase / Sourcing</div>
                    <div className="mt-5 border-t border-dashed border-slate-300 pt-1.5 text-xs text-slate-500">
                      Signature & Date
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50">
                    <div className="text-[10px] font-extrabold text-slate-400 uppercase">Supplier Acknowledgement</div>
                    <div className="mt-5 border-t border-dashed border-slate-300 pt-1.5 text-xs text-slate-500">
                      Signature & Stamp
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
