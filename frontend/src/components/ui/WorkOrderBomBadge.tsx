'use client';

import React from 'react';
import { Lock, ShieldCheck, FileCode2, AlertCircle } from 'lucide-react';

export interface DisciplineBomInfo {
  id?: string;
  bomNumber?: string;
  discipline?: string;
  revision?: string;
  approvalStatus?: string;
  isFrozen?: boolean;
  attachedDrawingsCount?: number;
}

export interface WorkOrderBomBadgeProps {
  isBomLocked?: boolean;
  bomStatus?: string | null;
  bomAttached?: boolean;
  attachedDrawingsCount?: number;
  bomsByDiscipline?: {
    MECHANICAL?: DisciplineBomInfo | null;
    ELECTRICAL?: DisciplineBomInfo | null;
    AUTOMATION?: DisciplineBomInfo | null;
  } | null;
  showAllDisciplines?: boolean;
  onSelectDiscipline?: (discipline: 'MECHANICAL' | 'ELECTRICAL' | 'AUTOMATION') => void;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const resolveDisciplineVisual = (bom?: DisciplineBomInfo | null) => {
  if (!bom) {
    return {
      shortStatus: '—',
      fullStatus: 'No BOM attached',
      style: 'bg-slate-50 text-slate-400 border-slate-200'
    };
  }
  const st = String(bom.approvalStatus || '').toUpperCase();
  const isLocked = Boolean(bom.isFrozen) || st === 'LOCKED_FREEZE' || st === 'FROZEN';
  const isPending = st === 'PENDING_APPROVAL';
  const isAttached = isLocked || isPending || st === 'DRAFT' || Number(bom.attachedDrawingsCount || 0) > 0;

  if (isLocked) {
    return {
      shortStatus: 'Live',
      fullStatus: `BOM Live (${bom.bomNumber || 'Approved'})`,
      style: 'bg-emerald-50 text-emerald-800 border-emerald-300 font-extrabold'
    };
  }
  if (isPending) {
    return {
      shortStatus: 'Pending',
      fullStatus: `BOM Pending Approval (${bom.bomNumber || 'Pending'})`,
      style: 'bg-amber-50 text-amber-800 border-amber-300 font-bold'
    };
  }
  if (isAttached) {
    return {
      shortStatus: 'Draft',
      fullStatus: `BOM Attached / Draft (${bom.bomNumber || 'Draft'})`,
      style: 'bg-sky-50 text-sky-800 border-sky-300 font-bold'
    };
  }
  return {
    shortStatus: '—',
    fullStatus: 'No BOM attached',
    style: 'bg-slate-50 text-slate-400 border-slate-200'
  };
};

export default function WorkOrderBomBadge({
  isBomLocked = false,
  bomStatus = 'NOT_ATTACHED',
  bomAttached = false,
  attachedDrawingsCount = 0,
  bomsByDiscipline = null,
  showAllDisciplines = true,
  onSelectDiscipline,
  size = 'xs',
  className = ''
}: WorkOrderBomBadgeProps) {
  const hasMultiDiscipline = Boolean(bomsByDiscipline && showAllDisciplines);

  if (hasMultiDiscipline && bomsByDiscipline) {
    const entries: Array<{ key: 'MECHANICAL' | 'ELECTRICAL' | 'AUTOMATION'; code: string; name: string }> = [
      { key: 'MECHANICAL', code: 'Mech', name: 'Mechanical Design' },
      { key: 'ELECTRICAL', code: 'Elec', name: 'Electrical Design' },
      { key: 'AUTOMATION', code: 'Auto', name: 'Automation Design' }
    ];
    return (
      <div className={`inline-flex items-center gap-1 flex-wrap ${className}`}>
        {entries.map((ent) => {
          const bom = bomsByDiscipline[ent.key];
          const vis = resolveDisciplineVisual(bom);
          if (onSelectDiscipline) {
            return (
              <button
                key={ent.key}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectDiscipline(ent.key);
                }}
                title={`${ent.name}: ${vis.fullStatus} — Click to plan procurement`}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9.5px] uppercase tracking-wide shrink-0 cursor-pointer hover:ring-1 hover:ring-orange-400 transition-all ${vis.style}`}
              >
                <span className="font-extrabold">{ent.code}:</span>
                <span>{vis.shortStatus}</span>
              </button>
            );
          }
          return (
            <span
              key={ent.key}
              title={`${ent.name}: ${vis.fullStatus}`}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9.5px] uppercase tracking-wide shrink-0 ${vis.style}`}
            >
              <span className="font-extrabold">{ent.code}:</span>
              <span>{vis.shortStatus}</span>
            </span>
          );
        })}
      </div>
    );
  }

  const normStatus = String(bomStatus || '').toUpperCase();
  const isLocked = isBomLocked || normStatus === 'LOCKED_FREEZE' || normStatus === 'FROZEN';
  const isPending = normStatus === 'PENDING_APPROVAL';
  const isAttached = bomAttached || isLocked || isPending || normStatus === 'DRAFT' || attachedDrawingsCount > 0;

  let badgeStyle = 'bg-slate-100 text-slate-500 border-slate-200';
  let label = 'No BOM';
  let IconComponent = AlertCircle;

  if (isLocked) {
    badgeStyle = 'bg-emerald-50 text-emerald-800 border-emerald-300 font-extrabold shadow-2xs';
    label = 'BOM Live';
    IconComponent = Lock;
  } else if (isPending) {
    badgeStyle = 'bg-amber-50 text-amber-800 border-amber-300 font-bold';
    label = 'BOM Pending';
    IconComponent = ShieldCheck;
  } else if (isAttached) {
    badgeStyle = 'bg-sky-50 text-sky-800 border-sky-300 font-bold';
    label = 'BOM Attached';
    IconComponent = FileCode2;
  }

  const sizeClasses =
    size === 'xs'
      ? 'px-2 py-0.5 text-[10px] gap-1'
      : size === 'sm'
      ? 'px-2.5 py-1 text-xs gap-1.5'
      : 'px-3 py-1.5 text-xs gap-2 font-bold';

  const iconSize = size === 'xs' ? 11 : size === 'sm' ? 13 : 14;

  return (
    <span
      className={`inline-flex items-center rounded-lg border uppercase tracking-wider shrink-0 transition-colors ${sizeClasses} ${badgeStyle} ${className}`}
      title={
        isLocked
          ? 'BOM is approved and live across production'
          : isPending
          ? 'BOM is attached and awaiting manager approval'
          : isAttached
          ? 'BOM and drawings are attached'
          : 'No drawing or BOM attached yet'
      }
    >
      <IconComponent size={iconSize} className="shrink-0" />
      <span>{label}</span>
    </span>
  );
}
