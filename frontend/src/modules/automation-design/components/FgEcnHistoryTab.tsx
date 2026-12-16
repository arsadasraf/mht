'use client';

import React, { useMemo } from 'react';
import {
  GitBranch,
  Printer,
  CheckCircle2,
  Clock,
  PlusCircle,
  MinusCircle,
  RefreshCw,
  FileText
} from 'lucide-react';
import { useGetFgRevisionsQuery } from '../api/designApi';
import { useGetCrmMastersQuery } from '../../crm/api/crmApi';
import {
  buildMhPdfFooterHtml,
  buildMhPdfHeaderHtml,
  escapePdfHtml,
  normalizeCompanyPdfProfile,
  printMhHtmlDocument
} from '../../../utils/mhPdfEngine';

interface FgEcnHistoryTabProps {
  item: any;
  onSelectRevision?: (revItem: any) => void;
}

const CHANGE_CATEGORY_LABELS: Record<string, string> = {
  DIMENSIONAL_CHANGE: 'Dimensional / Tolerance',
  MATERIAL_CHANGE: 'Material / Make Change',
  BOM_UPDATE: 'BOM Update',
  CUSTOMER_REQUEST: 'Customer Request',
  MANUFACTURABILITY_DFM: 'DFM / Manufacturing',
  COST_OPTIMIZATION: 'Cost Optimization',
  DEFECT_CORRECTION: 'Defect / QC Correction'
};

const IMPACT_LABELS: Record<string, string> = {
  INTERCHANGEABLE: 'Interchangeable (Use Existing Stock)',
  DRAWING_ONLY: 'Drawing Update Only',
  STOCK_REWORK: 'Rework Existing Stock',
  NEW_PROCUREMENT: 'Scrap Old & Procure New'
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

export default function FgEcnHistoryTab({ item, onSelectRevision }: FgEcnHistoryTabProps) {
  const itemId = item?.id || item?._id || '';
  const { data: revData, isLoading } = useGetFgRevisionsQuery(itemId, { skip: !itemId });

  const allRevisions = useMemo(() => revData?.revisions || [], [revData]);

  // Combine cumulative revisionHistory from current item + any ECN fields on peer revisions
  const ecnTimeline = useMemo(() => {
    const entries: any[] = [];
    const seen = new Set<string>();

    const itemHistory = Array.isArray(item?.revisionHistory) ? item.revisionHistory : [];
    itemHistory.forEach((h: any) => {
      const k = `${h.ecnNumber || ''}-${h.toRev || ''}-${h.changedAt || ''}`;
      if (!seen.has(k)) {
        seen.add(k);
        entries.push(h);
      }
    });

    allRevisions.forEach((r: any) => {
      if (r.ecnNumber || r.revisionChangeNotes) {
        const k = `${r.ecnNumber || ''}-${r.revision || ''}-${r.createdAt || ''}`;
        const alreadyHasEcn = r.ecnNumber && entries.some((e) => e.ecnNumber === r.ecnNumber);
        if (!seen.has(k) && !alreadyHasEcn) {
          seen.add(k);
          entries.push({
            ecnNumber: r.ecnNumber || 'ECN',
            fromRev: r.previousRevision || 'Initial',
            toRev: r.revision,
            changeCategory: r.changeCategory || 'BOM_UPDATE',
            impactScope: r.impactScope || 'INTERCHANGEABLE',
            changeNotes: r.revisionChangeNotes || '',
            bomDiff: null,
            changedByName: r.createdByName || r.updatedByName || 'Engineer',
            changedAt: r.createdAt
          });
        }
      }
    });

    entries.sort((a, b) => new Date(b.changedAt || 0).getTime() - new Date(a.changedAt || 0).getTime());
    return entries;
  }, [item, allRevisions]);

  const { data: crmMastersData } = useGetCrmMastersQuery(undefined);
  const companyProfile = useMemo(() => {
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

  const handlePrintEcnPdf = (entry: any) => {
    const bomDiff = entry.bomDiff || {};
    const added: string[] = Array.isArray(bomDiff.added) ? bomDiff.added : [];
    const removed: string[] = Array.isArray(bomDiff.removed) ? bomDiff.removed : [];
    const qtyChanged: string[] = Array.isArray(bomDiff.qtyChanged) ? bomDiff.qtyChanged : [];

    const diffHtml =
      added.length + removed.length + qtyChanged.length > 0
        ? `
          <div style="margin-top:8px;">
            <div class="mh-card-title" style="margin-bottom:4px;">Automatic BOM Changes</div>
            <table class="mh-table">
              <tbody>
                ${added.length > 0 ? `<tr><th style="width:22%;color:#047857;">Added</th><td>${added.map(escapePdfHtml).join('<br/>')}</td></tr>` : ''}
                ${removed.length > 0 ? `<tr><th style="width:22%;color:#b91c1c;">Removed</th><td>${removed.map(escapePdfHtml).join('<br/>')}</td></tr>` : ''}
                ${qtyChanged.length > 0 ? `<tr><th style="width:22%;color:#b45309;">Qty Updated</th><td>${qtyChanged.map(escapePdfHtml).join('<br/>')}</td></tr>` : ''}
              </tbody>
            </table>
          </div>
        `
        : '';

    const bodyHtml = `
      <div class="mh-doc">
        ${buildMhPdfHeaderHtml({
          company: companyProfile,
          documentTitle: 'ENGINEERING CHANGE NOTICE (ECN)',
          metaRightHtml: `
            <div class="mh-mono mh-bold" style="color:#ea580c;">${escapePdfHtml(entry.ecnNumber || 'ECN')}</div>
            <div class="mh-muted">${escapePdfHtml(formatDateTime(entry.changedAt))}</div>
          `
        })}
        <div class="mh-body">
          <table class="mh-table">
            <tbody>
              <tr>
                <th style="width:20%;">Part / Drawing No.</th>
                <td class="mh-mono mh-bold">${escapePdfHtml(item?.name || '—')}</td>
                <th style="width:20%;">Classification</th>
                <td>${escapePdfHtml(item?.classification || '—')}</td>
              </tr>
              <tr>
                <th>Revision Change</th>
                <td class="mh-mono mh-bold">${escapePdfHtml(entry.fromRev || 'Initial')} &rarr; ${escapePdfHtml(entry.toRev || '—')}</td>
                <th>Change Category</th>
                <td>${escapePdfHtml(CHANGE_CATEGORY_LABELS[entry.changeCategory] || entry.changeCategory || '—')}</td>
              </tr>
              <tr>
                <th>Stock / Impact</th>
                <td colspan="3">${escapePdfHtml(IMPACT_LABELS[entry.impactScope] || entry.impactScope || '—')}</td>
              </tr>
              <tr>
                <th>Released By</th>
                <td>${escapePdfHtml(entry.changedByName || 'Engineer')}</td>
                <th>Timestamp</th>
                <td class="mh-mono">${escapePdfHtml(formatDateTime(entry.changedAt))}</td>
              </tr>
            </tbody>
          </table>
          <div class="mh-note-box">
            <div style="font-weight:800;margin-bottom:3px;">Revision Change Notes</div>
            <div>${escapePdfHtml(entry.changeNotes || '—')}</div>
          </div>
          ${diffHtml}
        </div>
        ${buildMhPdfFooterHtml({
          company: companyProfile,
          documentNumber: entry.ecnNumber || item?.name,
          leftSignatoryLabel: 'Prepared By (Design)',
          rightSignatoryLabel: 'Approved By (Engineering)'
        })}
      </div>
    `;

    printMhHtmlDocument({
      documentTitle: `MH_ECN_${entry.ecnNumber || 'Notice'}_${item?.name || ''}`,
      bodyHtml,
      orientation: 'portrait',
      marginMm: 9
    });
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* All Revisions of This Part */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
            <GitBranch size={14} className="text-orange-500" />
            <span>All Revisions ({allRevisions.length})</span>
          </h4>
        </div>

        {isLoading ? (
          <div className="py-6 text-center text-xs text-slate-400">Loading revisions...</div>
        ) : allRevisions.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">Only current revision exists.</div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {allRevisions.map((rev: any) => {
              const isCurrent = (rev.id || rev._id) === itemId;
              return (
                <button
                  key={rev.id || rev._id}
                  type="button"
                  onClick={() => onSelectRevision && onSelectRevision(rev)}
                  className={`px-3 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer flex items-center gap-2 ${
                    isCurrent
                      ? 'bg-orange-50 border-orange-300 text-orange-950 shadow-xs'
                      : 'bg-slate-50 hover:bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="font-mono font-extrabold">{rev.revision}</span>
                  {rev.ecnNumber && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                      {rev.ecnNumber}
                    </span>
                  )}
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      rev.isActive
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {rev.isActive ? 'Active' : 'Superseded'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Chronological ECN & Revision Change Notes Timeline */}
      <div className="space-y-3">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
          <FileText size={14} className="text-orange-500" />
          <span>Engineering Change Notice (ECN) Log</span>
        </h4>

        {ecnTimeline.length === 0 ? (
          <div className="py-10 text-center bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-xs text-slate-500">
            No revision changes recorded yet for this drawing. Use &ldquo;New Revision&rdquo; to branch a revision with ECN notes.
          </div>
        ) : (
          <div className="space-y-3">
            {ecnTimeline.map((entry: any, idx: number) => {
              const bomDiff = entry.bomDiff || {};
              const added: string[] = Array.isArray(bomDiff.added) ? bomDiff.added : [];
              const removed: string[] = Array.isArray(bomDiff.removed) ? bomDiff.removed : [];
              const qtyChanged: string[] = Array.isArray(bomDiff.qtyChanged) ? bomDiff.qtyChanged : [];
              const hasDiff = added.length + removed.length + qtyChanged.length > 0;

              return (
                <div
                  key={`${entry.ecnNumber}-${idx}`}
                  className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-extrabold px-2.5 py-0.5 rounded-lg bg-orange-50 text-orange-700 border border-orange-200">
                        {entry.ecnNumber || 'ECN'}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {entry.fromRev || 'Initial'} → {entry.toRev}
                      </span>
                      {entry.changeCategory && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                          {CHANGE_CATEGORY_LABELS[entry.changeCategory] || entry.changeCategory}
                        </span>
                      )}
                      {entry.impactScope && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                          {IMPACT_LABELS[entry.impactScope] || entry.impactScope}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handlePrintEcnPdf(entry)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                    >
                      <Printer size={12} />
                      <span>Print ECN PDF</span>
                    </button>
                  </div>

                  <div className="text-slate-800 leading-relaxed whitespace-pre-wrap">
                    {entry.changeNotes || '—'}
                  </div>

                  {hasDiff && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {added.map((txt, i) => (
                        <span
                          key={`add-${i}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-mono font-semibold"
                        >
                          <PlusCircle size={11} />
                          <span>{txt}</span>
                        </span>
                      ))}
                      {removed.map((txt, i) => (
                        <span
                          key={`rem-${i}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-[11px] font-mono font-semibold"
                        >
                          <MinusCircle size={11} />
                          <span>{txt}</span>
                        </span>
                      ))}
                      {qtyChanged.map((txt, i) => (
                        <span
                          key={`qty-${i}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-mono font-semibold"
                        >
                          <RefreshCw size={11} />
                          <span>{txt}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                      <CheckCircle2 size={12} className="text-emerald-600" />
                      <span>Released by {entry.changedByName || 'Engineer'}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Clock size={11} />
                      <span>{formatDateTime(entry.changedAt)}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
