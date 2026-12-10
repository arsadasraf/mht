'use client';

import React, { useMemo } from 'react';
import {
  FileText,
  ExternalLink,
  Download,
  History,
  Cpu
} from 'lucide-react';
import { WorkOrderRevisionDetailsSection } from './WorkOrderRevisionAlertBanner';

interface WorkOrderTechSpecTabProps {
  project: any;
  moduleKey: string;
}

const API_ORIGIN = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1'
).replace(/\/api\/v1\/?$/, '');

export const resolveS3DocumentHref = (doc: any): string => {
  if (!doc) return '';
  const raw = String(doc.permanentUrl || doc.url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || raw.startsWith('/')) return raw;
  return `${API_ORIGIN}/${raw}`;
};

const unwrapProject = (project: any) => {
  if (!project) return null;
  return project.rawProject ? { ...project.rawProject, ...project, ...project.rawProject } : project;
};

const formatDateTimeShort = (dateStr?: string | null) => {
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

export default function WorkOrderTechSpecTab({
  project,
  moduleKey
}: WorkOrderTechSpecTabProps) {
  const p = useMemo(() => unwrapProject(project), [project]);

  if (!p) {
    return (
      <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-400">
        No Work Order details available.
      </div>
    );
  }

  const techSpecCode = p.techSpec || p.contractValue?.techSpec || 'NA';
  const techSpecPdf = p.techSpecPdf || p.contractValue?.techSpecPdf || null;
  const pdfHistory: any[] = Array.isArray(p.techSpecPdfHistory)
    ? [...p.techSpecPdfHistory].reverse()
    : Array.isArray(p.contractValue?.techSpecPdfHistory)
    ? [...p.contractValue.techSpecPdfHistory].reverse()
    : [];
  const activePdfHref = resolveS3DocumentHref(techSpecPdf);
  const currentRevision = p.currentRevision || 'REV-0';

  return (
    <div className="space-y-5">
      {/* 1. Active Technical Specification Sheet (PDF) Card */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-orange-500 shrink-0" />
            <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
              Technical Specification Sheet
            </h4>
            <span className="px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-orange-700 font-mono text-[10px] font-extrabold">
              {currentRevision}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[10px] font-bold uppercase text-slate-400">Tech Spec Ref:</span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono font-bold text-slate-800 text-[11px]">
              {techSpecCode}
            </span>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {techSpecPdf && activePdfHref ? (
            <div className="p-4 rounded-xl bg-orange-50/40 border border-orange-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 truncate">
                    {techSpecPdf.fileName || 'Technical_Specification_Sheet.pdf'}
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Active PDF ({currentRevision})
                    {techSpecPdf.uploadedByName ? ` • Uploaded by ${techSpecPdf.uploadedByName}` : ''}
                    {techSpecPdf.uploadedAt ? ` • ${formatDateTimeShort(techSpecPdf.uploadedAt)}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={activePdfHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold shadow-2xs transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-orange-500" />
                  <span>See PDF</span>
                </a>
                <a
                  href={activePdfHref}
                  download={techSpecPdf.fileName || `${p.workOrderNumber || 'WO'}_Tech_Spec.pdf`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </a>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-1.5">
              <FileText className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-600">No Technical Specification PDF Attached</p>
            </div>
          )}

          {/* Product Technical Description */}
          {p.productDescription && (
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2">
                <Cpu className="w-3.5 h-3.5 text-orange-500" />
                <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider">
                  Machine / Technical Description — {p.machineModel}
                </span>
              </div>
              <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed font-mono">
                {p.productDescription}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 2. Technical Specification Sheet PDF Revision History */}
      {pdfHistory.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-amber-600 shrink-0" />
              <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                Previous Technical Specification Sheet Revisions
              </h4>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-mono font-bold">
              {pdfHistory.length} Archived
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {pdfHistory.map((item: any, idx: number) => {
              const href = resolveS3DocumentHref(item);
              return (
                <div
                  key={`${item.revisionCode || idx}-${item.key || idx}`}
                  className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-mono text-[10px] font-extrabold shrink-0">
                      {item.revisionCode || 'REV-0'}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">
                        {item.fileName || 'Previous_Tech_Spec.pdf'}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {item.supersededBy ? `Superseded by ${item.supersededBy}` : 'Archived'}
                        {item.archivedAt ? ` • ${formatDateTimeShort(item.archivedAt)}` : ''}
                      </p>
                    </div>
                  </div>
                  {href && (
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>See PDF</span>
                      </a>
                      <a
                        href={href}
                        download={item.fileName || `Tech_Spec_${item.revisionCode || 'old'}.pdf`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[11px] font-bold transition-colors"
                      >
                        <Download className="w-3 h-3" />
                        <span>Download</span>
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Work Order Revision Details & Department Acknowledgements */}
      <WorkOrderRevisionDetailsSection project={p} moduleKey={moduleKey} />
    </div>
  );
}
