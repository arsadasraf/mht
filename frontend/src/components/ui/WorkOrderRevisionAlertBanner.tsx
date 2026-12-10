'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  RotateCcw
} from 'lucide-react';
import { useAppDispatch } from '../../store/hooks';
import { addToast } from '../../store/uiSlice';
import { useAcknowledgeProjectRevisionMutation } from '../../modules/project-setup/api/projectApi';

interface WorkOrderRevisionAlertBannerProps {
  moduleKey: string;
  projects: any[];
}

const unwrapProject = (project: any) => {
  if (!project) return null;
  return project.rawProject ? { ...project.rawProject, ...project, ...project.rawProject } : project;
};

const getRevisionsList = (project: any): any[] => {
  const p = unwrapProject(project);
  if (!p) return [];
  if (Array.isArray(p.revisions)) return p.revisions;
  if (Array.isArray(p.contractValue?.revisions)) return p.contractValue.revisions;
  return [];
};

const getPendingRevision = (project: any) => {
  const p = unwrapProject(project);
  if (!p) return null;
  return p.pendingRevision || p.contractValue?.pendingRevision || null;
};

const getLatestApprovedRevision = (project: any) => {
  const p = unwrapProject(project);
  if (!p) return null;
  if (p.latestApprovedRevision) return p.latestApprovedRevision;
  const list = getRevisionsList(p);
  const approved = list.filter((r: any) => !r.status || r.status === 'APPROVED');
  return approved.length > 0 ? approved[approved.length - 1] : null;
};

const normalizeModuleKey = (raw?: string) => {
  const k = String(raw || '').trim().toLowerCase();
  if (k === 'production') return 'production-trial';
  return k;
};

const formatDeptName = (key: string) => {
  const map: Record<string, string> = {
    'project-setup': 'Project Setup',
    design: 'Design',
    purchase: 'Purchase',
    store: 'Store',
    quality: 'Quality',
    production: 'Production & Trial',
    'production-trial': 'Production & Trial',
    dispatch: 'Dispatch',
    'after-sales': 'After Sales'
  };
  const k = normalizeModuleKey(key);
  return map[k] || k.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

const isAcknowledgedForModule = (rev: any, moduleKey: string) => {
  if (!rev) return true;
  const acks = Array.isArray(rev.acknowledgedModules) ? rev.acknowledgedModules : [];
  const key = normalizeModuleKey(moduleKey);
  return acks.some((a: any) => normalizeModuleKey(a?.moduleKey) === key);
};

const formatDateShort = (dateStr?: string | null) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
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

export function WorkOrderRevisionBadge({
  project,
  moduleKey
}: {
  project: any;
  moduleKey: string;
}) {
  const latestRev = getLatestApprovedRevision(project);
  if (!latestRev) return null;
  const isUnacked = !isAcknowledgedForModule(latestRev, moduleKey);
  const revCode = latestRev.revisionCode || 'REV-1';

  return (
    <span
      title={
        isUnacked
          ? `Work Order revised (${revCode}): ${latestRev.description || 'Updated'}`
          : `Revision ${revCode} acknowledged`
      }
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-extrabold border shrink-0 ${
        isUnacked
          ? 'bg-red-50 text-red-700 border-red-300 animate-pulse'
          : 'bg-amber-50 text-amber-800 border-amber-200'
      }`}
    >
      {isUnacked && <AlertTriangle className="w-2.5 h-2.5 shrink-0" />}
      <span>{revCode}</span>
    </span>
  );
}

export function WorkOrderRevisionDetailsSection({
  project,
  moduleKey
}: {
  project: any;
  moduleKey: string;
}) {
  const dispatch = useAppDispatch();
  const [acknowledgeRevision, { isLoading: isAcking }] = useAcknowledgeProjectRevisionMutation();
  const [ackComment, setAckComment] = useState('');

  const p = unwrapProject(project);
  const revisions = useMemo(() => [...getRevisionsList(p)].reverse(), [p]);
  const pendingRev = useMemo(() => getPendingRevision(p), [p]);
  const latestApproved = useMemo(() => getLatestApprovedRevision(p), [p]);

  if (!p || (revisions.length === 0 && !pendingRev)) {
    return null;
  }

  const isLatestUnacked = Boolean(latestApproved && !isAcknowledgedForModule(latestApproved, moduleKey));

  const handleAcknowledge = async () => {
    if (!latestApproved) return;
    const id = p.id || p._id || p.workOrderNumber;
    if (!id) return;
    try {
      await acknowledgeRevision({
        id,
        moduleKey: normalizeModuleKey(moduleKey),
        revisionCode: latestApproved.revisionCode,
        comment: ackComment.trim()
      }).unwrap();
      setAckComment('');
      dispatch(
        addToast({
          type: 'success',
          message: `Got it! ${p.workOrderNumber} (${latestApproved.revisionCode}) revision acknowledged.`
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'We could not acknowledge this revision right now.'
        })
      );
    }
  };

  return (
    <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <RotateCcw className="w-4 h-4 text-orange-600 shrink-0" />
          <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
            Work Order Revisions ({revisions.length})
          </h4>
          {latestApproved && (
            <span className="px-2 py-0.5 rounded-md bg-orange-500 text-white font-mono text-[10px] font-extrabold">
              {latestApproved.revisionCode || 'REV-1'}
            </span>
          )}
        </div>
        {isLatestUnacked && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-[10px] font-bold">
            <AlertTriangle className="w-3 h-3" />
            <span>Action Needed: Acknowledge Revision</span>
          </span>
        )}
      </div>

      {/* Inline Acknowledge Bar for This Module */}
      {isLatestUnacked && latestApproved && (
        <div className="bg-white border border-amber-300 rounded-xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="text"
            value={ackComment}
            onChange={(e) => setAckComment(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAcknowledge();
              }
            }}
            placeholder={`Add ${formatDeptName(moduleKey)} acknowledgement comment (optional)...`}
            className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
          />
          <button
            type="button"
            disabled={isAcking}
            onClick={handleAcknowledge}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50 shrink-0"
          >
            {isAcking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>Acknowledge {latestApproved.revisionCode}</span>
          </button>
        </div>
      )}

      {/* Pending Revision Notice */}
      {pendingRev && (
        <div className="bg-amber-100/70 border border-amber-300 rounded-xl p-3 text-xs space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-1.5 py-0.5 rounded-md bg-amber-200 text-amber-950 font-mono text-[10px] font-extrabold">
              {pendingRev.revisionCode || 'REV'}
            </span>
            <span className="font-extrabold text-amber-950">Pending Revision Approval</span>
          </div>
          <p className="text-amber-900 font-medium">{pendingRev.description}</p>
        </div>
      )}

      {/* Approved Revisions List */}
      <div className="space-y-2.5">
        {revisions.map((rev: any, idx: number) => {
          const acks: any[] = Array.isArray(rev.acknowledgedModules) ? rev.acknowledgedModules : [];
          const changes: any[] = Array.isArray(rev.changes) ? rev.changes : [];
          return (
            <div key={rev.revisionCode || idx} className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 font-mono text-[10px] font-extrabold">
                    {rev.revisionCode || `REV-${revisions.length - idx}`}
                  </span>
                  <span className="text-xs font-bold text-slate-900">{rev.description}</span>
                </div>
                <span className="text-[10px] text-slate-500 font-mono">
                  Approved by <strong className="font-sans text-emerald-700">{rev.approvedByName || '—'}</strong> (
                  {formatDateTimeShort(rev.approvedAt || rev.date)})
                </span>
              </div>

              {changes.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold text-slate-500 uppercase">
                        <th className="py-1 px-2.5">Field</th>
                        <th className="py-1 px-2.5">Previous</th>
                        <th className="py-1 px-2.5">Updated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {changes.map((ch: any, cIdx: number) => (
                        <tr key={cIdx}>
                          <td className="py-1 px-2.5 font-bold text-slate-800">{ch.label || ch.field}</td>
                          <td className="py-1 px-2.5 text-slate-500 line-through">{ch.from || '—'}</td>
                          <td className="py-1 px-2.5 font-bold text-emerald-700">{ch.to || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {acks.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {acks.map((a: any, aIdx: number) => (
                    <span
                      key={aIdx}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-800 font-semibold"
                    >
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span>
                        <strong>{formatDeptName(a.moduleKey)}</strong> ({a.acknowledgedByName})
                        {a.comment ? `: "${a.comment}"` : ''}
                      </span>
                    </span>
                  ))}
                </div>
              )}
              {acks.length === 0 && (
                <div className="inline-flex items-center gap-1 text-[10px] text-amber-700 font-semibold">
                  <Clock className="w-3 h-3" />
                  <span>Awaiting department acknowledgements</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function WorkOrderRevisionAlertBanner({
  moduleKey,
  projects
}: WorkOrderRevisionAlertBannerProps) {
  const dispatch = useAppDispatch();
  const [acknowledgeRevision] = useAcknowledgeProjectRevisionMutation();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [ackOpenKey, setAckOpenKey] = useState<string | null>(null);
  const [ackComment, setAckComment] = useState('');
  const [ackingId, setAckingId] = useState<string | null>(null);

  const unacknowledgedItems = useMemo(() => {
    if (!Array.isArray(projects) || projects.length === 0) return [];
    const items: Array<{ project: any; revision: any }> = [];
    for (const rawItem of projects) {
      const p = unwrapProject(rawItem);
      const latestRev = getLatestApprovedRevision(p);
      if (p && latestRev && !isAcknowledgedForModule(latestRev, moduleKey)) {
        items.push({ project: p, revision: latestRev });
      }
    }
    return items;
  }, [projects, moduleKey]);

  if (unacknowledgedItems.length === 0) return null;

  const handleAcknowledge = async (project: any, revision: any, commentText?: string) => {
    const id = project.id || project._id || project.workOrderNumber;
    if (!id) return;
    setAckingId(id);
    try {
      await acknowledgeRevision({
        id,
        moduleKey: normalizeModuleKey(moduleKey),
        revisionCode: revision.revisionCode,
        comment: commentText?.trim() || ''
      }).unwrap();
      setAckOpenKey(null);
      setAckComment('');
      dispatch(
        addToast({
          type: 'success',
          message: `Got it! ${project.workOrderNumber} (${revision.revisionCode}) revision alert acknowledged.`
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'We could not acknowledge this revision alert right now.'
        })
      );
    } finally {
      setAckingId(null);
    }
  };

  return (
    <div className="bg-amber-50 border border-amber-300 border-l-4 border-l-orange-500 rounded-2xl p-3.5 sm:p-4 shadow-xs space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold text-amber-950">
              Work Order Revision Alert ({unacknowledgedItems.length})
            </h4>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {unacknowledgedItems.map(({ project, revision }) => {
          const itemKey = `${project.id || project.workOrderNumber}-${revision.revisionCode}`;
          const isExpanded = expandedId === itemKey;
          const isAcking = ackingId === (project.id || project._id || project.workOrderNumber);
          const changes: any[] = Array.isArray(revision.changes) ? revision.changes : [];

          return (
            <div
              key={itemKey}
              className="bg-white border border-amber-200 rounded-xl p-3 space-y-2 shadow-2xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-orange-700 font-mono font-extrabold">
                    {project.workOrderNumber}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-red-700 font-mono text-[10px] font-extrabold">
                    {revision.revisionCode || 'REV-1'}
                  </span>
                  <span className="font-bold text-slate-900">
                    {project.customerCode ? `[${project.customerCode}] ` : ''}
                    {project.customerName}
                  </span>
                  <span className="text-slate-600">— {revision.description}</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] font-medium text-slate-500 hidden md:inline">
                    Approved by <strong className="text-slate-700">{revision.approvedByName || 'Approver'}</strong>
                    {revision.approvedAt ? ` (${formatDateShort(revision.approvedAt)})` : ''}
                  </span>

                  {changes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : itemKey)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      <span>{isExpanded ? 'Hide Changes' : 'View Changes'}</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isAcking}
                    onClick={() => {
                      if (ackOpenKey === itemKey) {
                        setAckOpenKey(null);
                        setAckComment('');
                      } else {
                        setAckOpenKey(itemKey);
                        setAckComment('');
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isAcking ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>Acknowledge</span>
                  </button>
                </div>
              </div>

              {ackOpenKey === itemKey && (
                <div className="pt-2 border-t border-amber-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={ackComment}
                    onChange={(e) => setAckComment(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAcknowledge(project, revision, ackComment);
                      }
                    }}
                    placeholder="Add acknowledgement comment (optional, e.g. Updated drawings / PO)..."
                    className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                  />
                  <div className="flex items-center gap-1.5 justify-end shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setAckOpenKey(null);
                        setAckComment('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isAcking}
                      onClick={() => handleAcknowledge(project, revision, ackComment)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isAcking ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Confirm Acknowledge</span>
                    </button>
                  </div>
                </div>
              )}

              {isExpanded && changes.length > 0 && (
                <div className="pt-2 border-t border-slate-100 overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold text-slate-500 uppercase">
                        <th className="py-1.5 px-2.5">Field</th>
                        <th className="py-1.5 px-2.5">Previous</th>
                        <th className="py-1.5 px-2.5">Updated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {changes.map((ch: any, idx: number) => (
                        <tr key={idx}>
                          <td className="py-1.5 px-2.5 font-bold text-slate-800">{ch.label || ch.field}</td>
                          <td className="py-1.5 px-2.5 text-slate-500 line-through">{ch.from || '—'}</td>
                          <td className="py-1.5 px-2.5 font-bold text-emerald-700">{ch.to || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
