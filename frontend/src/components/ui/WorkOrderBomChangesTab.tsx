'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  MessageSquare,
  XCircle
} from 'lucide-react';
import { useAppDispatch } from '../../store/hooks';
import { addToast } from '../../store/uiSlice';
import {
  useGetBomByProjectQuery,
  useAcknowledgeBomRevisionMutation,
  useApproveFrozenBomChangeMutation,
  useRejectFrozenBomChangeMutation
} from '../../modules/design/api/designApi';

interface WorkOrderBomChangesTabProps {
  projectId?: string;
  moduleKey: string;
  bom?: any;
}

const ALL_OPERATIONAL_DEPARTMENTS = [
  { key: 'project-setup', label: 'Project Setup' },
  { key: 'design', label: 'Design' },
  { key: 'purchase', label: 'Purchase' },
  { key: 'store', label: 'Store' },
  { key: 'quality', label: 'Quality' },
  { key: 'production-trial', label: 'Production & Trial' },
  { key: 'dispatch', label: 'Dispatch' },
  { key: 'after-sales', label: 'After Sales' }
] as const;

const normalizeModuleKey = (raw?: string) => {
  const k = String(raw || '').trim().toLowerCase();
  if (k === 'production') return 'production-trial';
  return k;
};

const formatDateTime = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export default function WorkOrderBomChangesTab({
  projectId,
  moduleKey,
  bom: passedBom
}: WorkOrderBomChangesTabProps) {
  const dispatch = useAppDispatch();
  const cleanProjectId = String(projectId || '').trim();
  const normalizedMod = normalizeModuleKey(moduleKey);

  const { data: bomResponse, isLoading } = useGetBomByProjectQuery(cleanProjectId, {
    skip: !cleanProjectId
  });
  const [acknowledgeBomRevision] = useAcknowledgeBomRevisionMutation();
  const [approveFrozenBomChange, { isLoading: isApproving }] = useApproveFrozenBomChangeMutation();
  const [rejectFrozenBomChange, { isLoading: isRejecting }] = useRejectFrozenBomChangeMutation();

  const [ackingRev, setAckingRev] = useState<string | null>(null);
  const [ackMessages, setAckMessages] = useState<Record<string, string>>({});

  const liveBom = bomResponse?.bom || passedBom || null;

  const { pendingRequests, approvedRevisions, rejectedHistory } = useMemo(() => {
    const summary = liveBom?.summary && typeof liveBom.summary === 'object' ? liveBom.summary : {};
    const pending: any[] = Array.isArray(summary.pendingChangeRequests)
      ? [...summary.pendingChangeRequests]
      : [];
    const revisions: any[] = Array.isArray(summary.bomRevisions) ? [...summary.bomRevisions] : [];
    const history: any[] = Array.isArray(summary.changeRequestHistory)
      ? [...summary.changeRequestHistory]
      : [];

    revisions.sort(
      (a, b) => new Date(b.approvedAt || 0).getTime() - new Date(a.approvedAt || 0).getTime()
    );
    pending.sort(
      (a, b) => new Date(b.requestedAt || 0).getTime() - new Date(a.requestedAt || 0).getTime()
    );
    history.sort(
      (a, b) => new Date(b.rejectedAt || 0).getTime() - new Date(a.rejectedAt || 0).getTime()
    );

    return {
      pendingRequests: pending,
      approvedRevisions: revisions,
      rejectedHistory: history
    };
  }, [liveBom]);

  const handleAcknowledge = async (revisionCode: string) => {
    if (!cleanProjectId) return;
    setAckingRev(revisionCode);
    try {
      const res: any = await acknowledgeBomRevision({
        projectId: cleanProjectId,
        revisionCode,
        moduleKey: normalizedMod,
        message: (ackMessages[revisionCode] || '').trim()
      }).unwrap();
      dispatch(
        addToast({
          type: 'success',
          message: res?.message || `All set! BOM revision ${revisionCode} acknowledged.`
        })
      );
      setAckMessages((prev) => ({ ...prev, [revisionCode]: '' }));
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || "We couldn't acknowledge this BOM revision right now."
        })
      );
    } finally {
      setAckingRev(null);
    }
  };

  const handleApprove = async (requestId: string) => {
    if (!cleanProjectId) return;
    try {
      const res: any = await approveFrozenBomChange({
        projectId: cleanProjectId,
        requestId
      }).unwrap();
      dispatch(
        addToast({
          type: 'success',
          message: res?.message || 'BOM change approved and all departments alerted.'
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || "We couldn't approve this BOM change request."
        })
      );
    }
  };

  const handleReject = async (requestId: string) => {
    if (!cleanProjectId) return;
    try {
      const res: any = await rejectFrozenBomChange({
        projectId: cleanProjectId,
        requestId
      }).unwrap();
      dispatch(
        addToast({
          type: 'info',
          message: res?.message || 'BOM change request rejected.'
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || "We couldn't reject this BOM change request."
        })
      );
    }
  };

  if (isLoading && !liveBom) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
        <Loader2 size={16} className="animate-spin text-orange-500" />
        <span>Loading BOM changes...</span>
      </div>
    );
  }

  if (
    pendingRequests.length === 0 &&
    approvedRevisions.length === 0 &&
    rejectedHistory.length === 0
  ) {
    return (
      <div className="p-10 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 space-y-2">
        <Layers size={28} className="mx-auto text-slate-300" />
        <div className="text-xs font-bold text-slate-700">No BOM Changes Recorded</div>
        <div className="text-[11px] text-slate-400">
          Approved additions or removals on this Work Order BOM and department acknowledgements will appear here.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. Pending Change Requests */}
      {pendingRequests.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
              <AlertTriangle size={14} className="text-amber-600" />
              <span>Pending BOM Change Requests ({pendingRequests.length})</span>
            </h4>
          </div>

          <div className="space-y-2.5">
            {pendingRequests.map((req: any) => (
              <div
                key={req.id}
                className="p-3.5 rounded-xl bg-white border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase border ${
                        req.action === 'REMOVE'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {req.action === 'REMOVE' ? 'Remove Request' : 'Add Request'}
                    </span>
                    <span className="font-mono text-xs font-extrabold text-slate-900">
                      {req.itemCode}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      ({req.classification} • Qty {req.quantity || 1})
                    </span>
                  </div>
                  <div className="text-xs text-slate-700 font-medium">
                    <span className="font-bold text-slate-900">Note:</span> {req.note}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    Requested by {req.requestedByName || 'Design'} • {formatDateTime(req.requestedAt)}
                  </div>
                </div>

                {normalizedMod === 'design' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isApproving || isRejecting}
                      onClick={() => handleApprove(req.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={isApproving || isRejecting}
                      onClick={() => handleReject(req.id)}
                      className="px-3 py-1.5 rounded-xl bg-white hover:bg-red-50 text-red-600 border border-red-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Approved BOM Revisions + Full 8-Department Acknowledgement Matrix */}
      {approvedRevisions.length > 0 && (
        <div className="space-y-4">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
            <Layers size={14} className="text-orange-500" />
            <span>Approved BOM Changes &amp; Department Acknowledgements ({approvedRevisions.length})</span>
          </h4>

          {approvedRevisions.map((rev: any) => {
            const acks: any[] = Array.isArray(rev.acknowledgedModules) ? rev.acknowledgedModules : [];
            const ackMap = new Map<string, any>();
            acks.forEach((a) => {
              ackMap.set(normalizeModuleKey(a?.moduleKey), a);
            });
            const ackCount = ALL_OPERATIONAL_DEPARTMENTS.filter((d) => ackMap.has(d.key)).length;
            const isCurrentModAcked = ackMap.has(normalizedMod);
            const isAcking = ackingRev === rev.revisionCode;

            return (
              <div
                key={rev.revisionCode}
                className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden"
              >
                {/* Revision Header */}
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-extrabold text-orange-700 bg-orange-50 border border-orange-200 px-2.5 py-0.5 rounded-lg">
                      {rev.revisionCode}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase border ${
                        rev.action === 'REMOVE'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {rev.action === 'REMOVE' ? 'Removed' : 'Added'}
                    </span>
                    <span className="font-mono text-xs font-extrabold text-slate-900">
                      {rev.itemCode}
                    </span>
                    {rev.classification && (
                      <span className="text-[10px] font-mono font-bold text-slate-500">
                        ({rev.classification} • Qty {rev.quantity || 1})
                      </span>
                    )}
                  </div>

                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                      ackCount === ALL_OPERATIONAL_DEPARTMENTS.length
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {ackCount} / {ALL_OPERATIONAL_DEPARTMENTS.length} Departments Acknowledged
                  </span>
                </div>

                {/* Change Note & Approval Metadata */}
                <div className="p-4 space-y-4">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Change Note</div>
                    <div className="text-xs font-semibold text-slate-900">{rev.note || '—'}</div>
                    <div className="flex items-center gap-3 flex-wrap text-[10px] font-mono text-slate-500 pt-1">
                      <span>Requested by: {rev.requestedByName || 'Design'}</span>
                      <span>•</span>
                      <span>Approved by: {rev.approvedByName || 'Approver'}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={10} />
                        {formatDateTime(rev.approvedAt)}
                      </span>
                    </div>
                  </div>

                  {/* Current Module Inline Acknowledge Action (if pending) */}
                  {!isCurrentModAcked && (
                    <div className="p-3 rounded-xl bg-orange-50/70 border border-orange-200 flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <div className="flex-1 flex items-center gap-2">
                        <MessageSquare size={14} className="text-orange-600 shrink-0" />
                        <input
                          type="text"
                          value={ackMessages[rev.revisionCode] || ''}
                          onChange={(e) =>
                            setAckMessages((prev) => ({
                              ...prev,
                              [rev.revisionCode]: e.target.value
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAcknowledge(rev.revisionCode);
                            }
                          }}
                          placeholder="Optional acknowledgement message for your department..."
                          className="w-full px-3 py-1.5 rounded-xl bg-white border border-orange-200 text-xs text-slate-900 focus:outline-none focus:border-orange-500"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isAcking}
                        onClick={() => handleAcknowledge(rev.revisionCode)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs cursor-pointer transition-all shrink-0 disabled:opacity-50"
                      >
                        {isAcking ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <CheckCircle2 size={13} />
                        )}
                        <span>{isAcking ? 'Acknowledging...' : 'Acknowledge'}</span>
                      </button>
                    </div>
                  )}

                  {/* All 8 Operational Departments Acknowledgement Grid */}
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                      Department Acknowledgements
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {ALL_OPERATIONAL_DEPARTMENTS.map((dept) => {
                        const ack = ackMap.get(dept.key);
                        const isSelf = dept.key === normalizedMod;
                        return (
                          <div
                            key={dept.key}
                            className={`p-3 rounded-xl border space-y-1 ${
                              ack
                                ? 'bg-emerald-50/60 border-emerald-200'
                                : isSelf
                                ? 'bg-amber-50/70 border-amber-300'
                                : 'bg-slate-50/70 border-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-[11px] font-extrabold text-slate-900 truncate">
                                {dept.label}
                              </span>
                              {ack ? (
                                <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                              ) : (
                                <Clock size={12} className="text-amber-500 shrink-0" />
                              )}
                            </div>

                            {ack ? (
                              <>
                                <div className="text-[10px] font-bold text-emerald-800 truncate">
                                  {ack.acknowledgedByName || 'Acknowledged'}
                                </div>
                                <div className="text-[10px] font-mono text-slate-500">
                                  {formatDateTime(ack.acknowledgedAt)}
                                </div>
                                {ack.message && (
                                  <div className="mt-1 pt-1 border-t border-emerald-200/70 text-[10px] text-slate-700 font-medium">
                                    &ldquo;{ack.message}&rdquo;
                                  </div>
                                )}
                              </>
                            ) : (
                              <div className="text-[10px] font-semibold text-amber-700">
                                Pending Acknowledgement
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Rejected Change Requests History */}
      {rejectedHistory.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <XCircle size={14} className="text-red-500" />
            <span>Rejected Change Requests ({rejectedHistory.length})</span>
          </h4>
          <div className="space-y-2">
            {rejectedHistory.map((item: any, idx: number) => (
              <div
                key={item.id || idx}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase bg-red-50 text-red-700 border border-red-200">
                      Rejected {item.action}
                    </span>
                    <span className="font-mono font-bold text-slate-900">{item.itemCode}</span>
                  </div>
                  <div className="text-[11px] text-slate-600">Note: {item.note}</div>
                </div>
                <div className="text-[10px] font-mono text-slate-500 text-right">
                  Rejected by {item.rejectedByName || 'Approver'} • {formatDateTime(item.rejectedAt)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
