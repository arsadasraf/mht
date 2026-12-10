'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
  Loader2
} from 'lucide-react';
import { useAppDispatch } from '../../store/hooks';
import { addToast } from '../../store/uiSlice';
import {
  useGetBomsQuery,
  useAcknowledgeBomRevisionMutation
} from '../../modules/design/api/designApi';

interface BomRevisionAlertBannerProps {
  moduleKey: string;
}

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

export default function BomRevisionAlertBanner({ moduleKey }: BomRevisionAlertBannerProps) {
  const dispatch = useAppDispatch();
  const { data: bomsData } = useGetBomsQuery({});
  const [acknowledgeBomRevision] = useAcknowledgeBomRevisionMutation();
  const [ackingKey, setAckingKey] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(true);

  const normalizedMod = normalizeModuleKey(moduleKey);

  const { unackedRevisions, pendingChangeRequests } = useMemo(() => {
    const boms: any[] = Array.isArray(bomsData?.boms) ? bomsData.boms : [];
    const unacked: Array<{ projectId: string; bomNumber: string; rev: any }> = [];
    const pending: Array<{ projectId: string; bomNumber: string; req: any }> = [];

    boms.forEach((b) => {
      const summary = b?.summary && typeof b.summary === 'object' ? b.summary : {};
      const revisions = Array.isArray(summary.bomRevisions) ? summary.bomRevisions : [];
      revisions.forEach((rev: any) => {
        const acks = Array.isArray(rev.acknowledgedModules) ? rev.acknowledgedModules : [];
        const isAcked = acks.some(
          (a: any) => normalizeModuleKey(a?.moduleKey) === normalizedMod
        );
        if (!isAcked) {
          unacked.push({
            projectId: b.projectId,
            bomNumber: b.bomNumber || b.projectId,
            rev
          });
        }
      });

      if (normalizedMod === 'design') {
        const reqs = Array.isArray(summary.pendingChangeRequests)
          ? summary.pendingChangeRequests
          : [];
        reqs.forEach((req: any) => {
          pending.push({
            projectId: b.projectId,
            bomNumber: b.bomNumber || b.projectId,
            req
          });
        });
      }
    });

    // Latest first
    unacked.sort(
      (a, b) =>
        new Date(b.rev.approvedAt || 0).getTime() - new Date(a.rev.approvedAt || 0).getTime()
    );
    pending.sort(
      (a, b) =>
        new Date(b.req.requestedAt || 0).getTime() - new Date(a.req.requestedAt || 0).getTime()
    );

    return { unackedRevisions: unacked, pendingChangeRequests: pending };
  }, [bomsData, normalizedMod]);

  if (unackedRevisions.length === 0 && pendingChangeRequests.length === 0) {
    return null;
  }

  const handleAcknowledge = async (projectId: string, revisionCode: string) => {
    const key = `${projectId}:::${revisionCode}`;
    setAckingKey(key);
    try {
      const res: any = await acknowledgeBomRevision({
        projectId,
        revisionCode,
        moduleKey: normalizedMod
      }).unwrap();
      dispatch(
        addToast({
          type: 'success',
          message: res?.message || `All set! BOM revision ${revisionCode} acknowledged.`
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || "We couldn't acknowledge this BOM revision right now."
        })
      );
    } finally {
      setAckingKey(null);
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Unacknowledged Approved BOM Revisions Alert */}
      {unackedRevisions.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-4 py-3 bg-amber-100/70 border-b border-amber-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <Layers size={16} />
              </div>
              <div>
                <div className="text-xs font-extrabold text-amber-950 flex items-center gap-2 flex-wrap">
                  <span>Approved BOM Change Alert ({unackedRevisions.length})</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-600 text-white">
                    {formatDeptName(normalizedMod)} Action Needed
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="p-1.5 rounded-lg text-amber-800 hover:bg-amber-200/70 transition-colors cursor-pointer"
            >
              {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>

          {expanded && (
            <div className="divide-y divide-amber-200/70">
              {unackedRevisions.map(({ projectId, rev }) => {
                const key = `${projectId}:::${rev.revisionCode}`;
                const isAcking = ackingKey === key;
                const ackedList = Array.isArray(rev.acknowledgedModules) ? rev.acknowledgedModules : [];

                return (
                  <div
                    key={key}
                    className="p-3.5 bg-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md">
                          {projectId}
                        </span>
                        <span className="font-mono text-[10px] font-extrabold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md">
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

                      <div className="text-xs text-slate-800 font-medium">
                        <span className="font-bold text-slate-900">Change Note:</span> {rev.note}
                      </div>

                      <div className="flex items-center gap-3 flex-wrap text-[10px] text-slate-500 font-mono">
                        <span>Requested by: {rev.requestedByName || 'Design'}</span>
                        <span>•</span>
                        <span>Approved by: {rev.approvedByName || 'Approver'}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock size={10} />
                          {formatDateTimeShort(rev.approvedAt)}
                        </span>
                      </div>

                      {ackedList.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap pt-1">
                          <span className="text-[10px] font-bold text-slate-400">Acknowledged:</span>
                          {ackedList.map((a: any, idx: number) => (
                            <span
                              key={`${a.moduleKey}-${idx}`}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold"
                            >
                              <CheckCircle2 size={10} />
                              <span>{formatDeptName(a.moduleKey)}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isAcking}
                      onClick={() => handleAcknowledge(projectId, rev.revisionCode)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs cursor-pointer transition-all shrink-0 disabled:opacity-50"
                    >
                      {isAcking ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <CheckCircle2 size={13} />
                      )}
                      <span>{isAcking ? 'Acknowledging...' : 'Acknowledge BOM Change'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Design-only: Pending BOM Change Requests awaiting approval */}
      {normalizedMod === 'design' && pendingChangeRequests.length > 0 && (
        <div className="bg-orange-50 border border-orange-300 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-orange-950 font-bold">
            <AlertTriangle size={16} className="text-orange-600 shrink-0" />
            <span>
              {pendingChangeRequests.length} Frozen BOM Change{' '}
              {pendingChangeRequests.length === 1 ? 'Request' : 'Requests'} awaiting Design Approver sign-off (
              {Array.from(new Set(pendingChangeRequests.map((p) => p.projectId))).join(', ')})
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
