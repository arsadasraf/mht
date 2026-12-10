'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  Hash,
  Clock,
  ShieldCheck,
  Save,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  RotateCcw,
  Check,
  X,
  ChevronDown,
  Sliders,
  Loader2,
  Search
} from 'lucide-react';
import {
  useGetModuleGovernanceQuery,
  useUpdateModuleGovernanceMutation,
  useGetUsersQuery
} from '../../modules/admin/api/adminApi';

export type GovernanceSubTab = 'prefix' | 'time-policy' | 'approval';

interface ModuleGovernanceSettingsProps {
  moduleKey: string;
  moduleTitle: string;
  basePath: string;
  activeSubTab: GovernanceSubTab;
}

const EDIT_PRESETS = [0, 12, 24, 48, 72, -1]; // -1 = Unlimited
const DELETE_PRESETS = [0, 6, 12, 24, 48, -1]; // -1 = Strict Lock
const PAD_OPTIONS = [3, 4, 5, 6];

export default function ModuleGovernanceSettings({
  moduleKey,
  moduleTitle,
  basePath,
  activeSubTab
}: ModuleGovernanceSettingsProps) {
  const { data: configData, isLoading } = useGetModuleGovernanceQuery(moduleKey);
  const [updateConfig, { isLoading: isSaving }] = useUpdateModuleGovernanceMutation();
  const { data: userData } = useGetUsersQuery({ limit: 100 });

  const activeUsers = useMemo(() => {
    const list = userData?.users || userData?.data || [];
    return Array.isArray(list) ? list.filter((u: any) => u.isActive !== false) : [];
  }, [userData]);

  const [prefixPolicy, setPrefixPolicy] = useState<Record<string, any>>({});
  const [timePolicy, setTimePolicy] = useState<Record<string, any>>({});
  const [approvalPolicy, setApprovalPolicy] = useState<Record<string, any>>({});

  const [approverDropdownOpen, setApproverDropdownOpen] = useState<string | null>(null);
  const [userSearchText, setUserSearchText] = useState('');
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Close approver dropdown on outside click or Escape
  useEffect(() => {
    if (!approverDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setApproverDropdownOpen(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setApproverDropdownOpen(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [approverDropdownOpen]);

  // Sync state from server
  useEffect(() => {
    if (configData) {
      if (configData.prefixPolicy) setPrefixPolicy({ ...configData.prefixPolicy });
      if (configData.timePolicy) setTimePolicy({ ...configData.timePolicy });
      if (configData.approvalPolicy) setApprovalPolicy({ ...configData.approvalPolicy });
    }
  }, [configData]);

  const handleSave = async () => {
    try {
      await updateConfig({
        moduleKey,
        data: { prefixPolicy, timePolicy, approvalPolicy }
      }).unwrap();
      showToast(`All set! ${moduleTitle} settings saved.`);
    } catch (err: any) {
      showToast(err?.data?.message || 'We could not save settings right now. Please try again.', 'error');
    }
  };

  const handleEditHoursChange = (docKey: string, hours: number) => {
    setTimePolicy((prev) => ({
      ...prev,
      [docKey]: { ...(prev[docKey] || {}), editHours: hours }
    }));
  };

  const handleDeleteHoursChange = (docKey: string, hours: number) => {
    setTimePolicy((prev) => ({
      ...prev,
      [docKey]: { ...(prev[docKey] || {}), deleteHours: hours }
    }));
  };

  const handleResetTimeTo24h = () => {
    const updated = { ...timePolicy };
    Object.keys(updated).forEach((k) => {
      updated[k] = { ...updated[k], editHours: 24, deleteHours: 12 };
    });
    setTimePolicy(updated);
    showToast('Reset edit windows to 24h and delete windows to 12h.');
  };

  const handleToggleApproval = (docKey: string, enabled: boolean) => {
    setApprovalPolicy((prev) => ({
      ...prev,
      [docKey]: {
        ...(prev[docKey] || {}),
        enabled,
        mode: prev[docKey]?.mode || 'ALL_USERS',
        approverIds: prev[docKey]?.approverIds || []
      }
    }));
  };

  const handleApprovalModeChange = (docKey: string, mode: 'ALL_USERS' | 'SPECIFIC') => {
    setApprovalPolicy((prev) => ({
      ...prev,
      [docKey]: { ...(prev[docKey] || {}), mode }
    }));
  };

  const handleAddApprover = (docKey: string, userId: string) => {
    setApprovalPolicy((prev) => {
      const cur = prev[docKey] || {};
      const existing = Array.isArray(cur.approverIds) ? cur.approverIds : [];
      if (existing.includes(userId)) return prev;
      return {
        ...prev,
        [docKey]: { ...cur, approverIds: [...existing, userId] }
      };
    });
    setApproverDropdownOpen(null);
    setUserSearchText('');
  };

  const handleRemoveApprover = (docKey: string, userId: string) => {
    setApprovalPolicy((prev) => {
      const cur = prev[docKey] || {};
      const existing = Array.isArray(cur.approverIds) ? cur.approverIds : [];
      return {
        ...prev,
        [docKey]: { ...cur, approverIds: existing.filter((id: string) => id !== userId) }
      };
    });
  };

  const currentYear = new Date().getFullYear();
  const padLength = Number(prefixPolicy.padLength) || 4;
  const includeYear = prefixPolicy.includeYear !== false;

  const prefixKeys = useMemo(
    () =>
      Object.keys(prefixPolicy).filter(
        (k) => k !== 'padLength' && k !== 'includeYear' && k !== 'orderTypePrefixes' && typeof prefixPolicy[k] !== 'object'
      ),
    [prefixPolicy]
  );

  const PROJECT_ORDER_TYPES: Array<{ key: string; defaultPrefix: string }> = [
    { key: 'POWER SECTOR', defaultPrefix: 'A' },
    { key: 'AUTOMOTIVE SECTOR', defaultPrefix: 'B' },
    { key: 'ELECTRICAL SECTOR', defaultPrefix: 'C' },
    { key: 'TABLE TOP SECTOR', defaultPrefix: 'D' },
    { key: 'MODIFICATION', defaultPrefix: 'SP' },
    { key: 'SPARES', defaultPrefix: 'Z' }
  ];

  const filteredUsers = useMemo(() => {
    if (!userSearchText.trim()) return activeUsers;
    const q = userSearchText.toLowerCase();
    return activeUsers.filter((u: any) => {
      const name = `${u.firstName || ''} ${u.lastName || ''} ${u.email || ''}`.toLowerCase();
      return name.includes(q);
    });
  }, [activeUsers, userSearchText]);

  const userNameMap = useMemo(() => {
    const map = new Map<string, string>();
    activeUsers.forEach((u: any) => {
      const full = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || 'User';
      map.set(u.id, full);
    });
    return map;
  }, [activeUsers]);

  if (isLoading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500 font-medium shadow-xs">
        Loading {moduleTitle} settings...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Floating Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-2xl text-xs font-bold animate-in fade-in slide-in-from-bottom-3 duration-200 ${
            toastMessage.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
          }`}
        >
          {toastMessage.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* SINGLE UNIFIED TOP BAR: Title + URL Sub-Tabs + Contextual Actions + Save CTA */}
      <div className="bg-white px-4 sm:px-5 py-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left: Module Settings Title */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
            <Sliders size={15} />
          </div>
          <span className="font-extrabold text-slate-900 text-sm tracking-tight">
            {moduleTitle} Settings
          </span>
        </div>

        {/* Center: URL-Based Button-Type Segmented Sub-Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto border border-slate-200/70">
          <Link
            href={`${basePath}/prefix`}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
              activeSubTab === 'prefix'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <Hash size={13} />
            <span>Code Prefixes</span>
          </Link>

          <Link
            href={`${basePath}/time-policy`}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
              activeSubTab === 'time-policy'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <Clock size={13} />
            <span>Time Policies</span>
          </Link>

          <Link
            href={`${basePath}/approval`}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
              activeSubTab === 'approval'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <ShieldCheck size={13} />
            <span>Approval Workflow</span>
          </Link>
        </div>

        {/* Right: Contextual Quick Utility + Save CTA */}
        <div className="flex items-center gap-2 justify-end shrink-0">
          {activeSubTab === 'time-policy' && (
            <button
              type="button"
              onClick={handleResetTimeTo24h}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>Reset 24h</span>
            </button>
          )}

          {activeSubTab === 'approval' && (
            <Link
              href="/admin/users"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
            >
              <ExternalLink size={13} />
              <span>Manage Users</span>
            </Link>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-xs shadow-orange-500/20 transition-all disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* SUB-TAB 1: CODE PREFIXES (12-Column Balanced Grid)            */}
      {/* ============================================================ */}
      {activeSubTab === 'prefix' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 4 cols: Sequence Format Rules (Hidden for Project Setup — pure PREFIX-N auto-increment) */}
          {moduleKey !== 'project-setup' && (
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 border-t-4 border-t-amber-400 p-5 shadow-xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Hash size={15} />
                </div>
                <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                  Sequence Format
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-orange-50 text-orange-700 border border-orange-200">
                {`PFX-${includeYear ? `${currentYear}-` : ''}${'1'.padStart(padLength, '0')}`}
              </span>
            </div>

            {/* Zero-Padding Pill Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Sequence Digits
              </label>
              <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/70">
                {PAD_OPTIONS.map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => setPrefixPolicy((prev) => ({ ...prev, padLength: len }))}
                    className={`py-2 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                      padLength === len
                        ? 'bg-orange-500 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                    }`}
                  >
                    {len}d
                  </button>
                ))}
              </div>
            </div>

            {/* Include Year Toggle */}
            <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <span className="block text-xs font-bold text-slate-800">Include Year</span>
                <span className="text-[11px] font-mono text-slate-500">{currentYear}-</span>
              </div>
              <button
                type="button"
                onClick={() => setPrefixPolicy((prev) => ({ ...prev, includeYear: !includeYear }))}
                className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                  includeYear ? 'bg-orange-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition duration-200 ${
                    includeYear ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
          )}

          {/* Right 8 cols (Full 12 cols for Project Setup): Document Prefixes Grid */}
          <div className={`${moduleKey === 'project-setup' ? 'lg:col-span-12' : 'lg:col-span-8'} bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4`}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
                  <Hash size={15} />
                </div>
                <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                  Document Prefixes
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-slate-100 text-slate-600">
                {prefixKeys.length} Codes
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {prefixKeys.map((key) => {
                const val = String(prefixPolicy[key] || '');
                const cleanKeyName = key
                  .replace(/Prefix$/, '')
                  .replace(/([A-Z])/g, ' $1')
                  .replace(/^./, (str) => str.toUpperCase());
                const sampleNum = moduleKey === 'project-setup' ? '1' : '1'.padStart(padLength, '0');
                const preview =
                  moduleKey === 'project-setup'
                    ? `${val.trim().toUpperCase() || 'CODE'}-${sampleNum}`
                    : `${val.trim().toUpperCase() || 'CODE'}-${
                        includeYear ? `${currentYear}-` : ''
                      }${sampleNum}`;

                return (
                  <div
                    key={key}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-orange-300 transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-800 truncate">
                        {cleanKeyName}
                      </label>
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 shrink-0">
                        {preview}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={val}
                      onChange={(e) =>
                        setPrefixPolicy((prev) => ({
                          ...prev,
                          [key]: e.target.value.toUpperCase()
                        }))
                      }
                      placeholder="PREFIX"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 uppercase focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none transition-all"
                    />
                  </div>
                );
              })}
            </div>

            {/* Project Setup Specific: Order Type Work Order Prefixes */}
            {moduleKey === 'project-setup' && (
              <div className="pt-4 mt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      Order Type Work Order Prefixes
                    </h4>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500">
                    Used automatically when selecting Order Type in New Project form
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {PROJECT_ORDER_TYPES.map((ot) => {
                    const currentMap =
                      prefixPolicy.orderTypePrefixes && typeof prefixPolicy.orderTypePrefixes === 'object'
                        ? prefixPolicy.orderTypePrefixes
                        : {};
                    const val = String(currentMap[ot.key] ?? ot.defaultPrefix);
                    const preview = `${val.trim().toUpperCase() || ot.defaultPrefix}-1`;
                    return (
                      <div
                        key={ot.key}
                        className="p-3.5 rounded-xl border border-slate-200 bg-orange-50/40 hover:border-orange-300 transition-colors space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-slate-800 truncate">{ot.key}</span>
                          <span className="font-mono text-[10px] font-bold text-orange-700 bg-white border border-orange-200 px-2 py-0.5 rounded-md shrink-0">
                            {preview}
                          </span>
                        </div>
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => {
                            const nextVal = e.target.value.toUpperCase();
                            setPrefixPolicy((prev) => ({
                              ...prev,
                              orderTypePrefixes: {
                                ...(prev.orderTypePrefixes && typeof prev.orderTypePrefixes === 'object'
                                  ? prev.orderTypePrefixes
                                  : {
                                      'POWER SECTOR': 'A',
                                      'AUTOMOTIVE SECTOR': 'B',
                                      'ELECTRICAL SECTOR': 'C',
                                      'TABLE TOP SECTOR': 'D',
                                      'MODIFICATION': 'SP',
                                      'SPARES': 'Z'
                                    }),
                                [ot.key]: nextVal
                              }
                            }));
                          }}
                          placeholder={ot.defaultPrefix}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 uppercase focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 focus:outline-none transition-all"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SUB-TAB 2: TIME POLICIES (High-Density 3-Col Grid)            */}
      {/* ============================================================ */}
      {activeSubTab === 'time-policy' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Object.keys(timePolicy).map((docKey) => {
            const item = timePolicy[docKey] || {};
            const editHours = item.editHours !== undefined ? Number(item.editHours) : 24;
            const deleteHours = item.deleteHours !== undefined ? Number(item.deleteHours) : 12;

            const editBadge = editHours === 0 ? '0h' : editHours === -1 ? '∞' : `${editHours}h`;
            const delBadge = deleteHours === 0 ? '0h' : deleteHours === -1 ? 'Lock' : `${deleteHours}h`;

            return (
              <div
                key={docKey}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3.5 hover:border-slate-300 transition-colors"
              >
                {/* Compact Header */}
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <h4 className="text-xs font-extrabold text-slate-900 truncate">
                    {item.label || docKey}
                  </h4>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                        editHours === -1
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : editHours === 0
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-slate-100 text-slate-800 border-slate-200'
                      }`}
                    >
                      E: {editBadge}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                        deleteHours === -1 || deleteHours === 0
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-orange-50 text-orange-700 border-orange-200'
                      }`}
                    >
                      D: {delBadge}
                    </span>
                  </div>
                </div>

                {/* Edit Window */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-600 block">Edit Window</span>
                  <div className="flex items-center gap-1 flex-wrap">
                    {EDIT_PRESETS.map((hrs) => {
                      const isSelected = editHours === hrs;
                      return (
                        <button
                          key={hrs}
                          type="button"
                          onClick={() => handleEditHoursChange(docKey, hrs)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 text-white shadow-2xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                          }`}
                        >
                          {hrs === -1 ? '∞' : `${hrs}h`}
                        </button>
                      );
                    })}
                    <div className="flex items-center gap-1 ml-auto">
                      <input
                        type="number"
                        min={-1}
                        max={720}
                        value={editHours}
                        onChange={(e) => handleEditHoursChange(docKey, Number(e.target.value))}
                        className="w-12 px-1.5 py-1 text-center bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono font-bold text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none"
                      />
                      <span className="text-[10px] font-semibold text-slate-400">h</span>
                    </div>
                  </div>
                </div>

                {/* Delete Window */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-slate-600 block">Delete Window</span>
                  <div className="flex items-center gap-1 flex-wrap">
                    {DELETE_PRESETS.map((hrs) => {
                      const isSelected = deleteHours === hrs;
                      return (
                        <button
                          key={hrs}
                          type="button"
                          onClick={() => handleDeleteHoursChange(docKey, hrs)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-orange-500 text-white shadow-2xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                          }`}
                        >
                          {hrs === -1 ? 'Lock' : `${hrs}h`}
                        </button>
                      );
                    })}
                    <div className="flex items-center gap-1 ml-auto">
                      <input
                        type="number"
                        min={-1}
                        max={720}
                        value={deleteHours}
                        onChange={(e) => handleDeleteHoursChange(docKey, Number(e.target.value))}
                        className="w-12 px-1.5 py-1 text-center bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono font-bold text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none"
                      />
                      <span className="text-[10px] font-semibold text-slate-400">h</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ============================================================ */}
      {/* SUB-TAB 3: APPROVAL WORKFLOW (Clean 2-Col Grid, Brand Orange) */}
      {/* ============================================================ */}
      {activeSubTab === 'approval' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          {Object.keys(approvalPolicy).map((docKey) => {
            const rule = approvalPolicy[docKey] || {};
            const enabled = Boolean(rule.enabled);
            const mode = rule.mode || 'ALL_USERS';
            const approverIds: string[] = Array.isArray(rule.approverIds) ? rule.approverIds : [];

            return (
              <div
                key={docKey}
                className={`bg-white rounded-2xl border p-4 sm:p-5 shadow-xs transition-all space-y-3.5 ${
                  enabled ? 'border-orange-200 border-t-4 border-t-amber-400' : 'border-slate-200'
                }`}
              >
                {/* Card Header with Status Pill & Safety Orange Toggle */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-xs font-extrabold text-slate-900">
                      {rule.title || docKey}
                    </h4>
                    {rule.subtitle && (
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        {rule.subtitle}
                      </p>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                        enabled
                          ? 'bg-orange-50 text-orange-700 border-orange-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {enabled ? 'Approval Required' : 'Direct Release'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleApproval(docKey, !enabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                      enabled ? 'bg-orange-500' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${
                        enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Expanded Controls Only When Enabled */}
                {enabled && (
                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    {/* Compact Segmented Mode Switch */}
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/70">
                      <button
                        type="button"
                        onClick={() => handleApprovalModeChange(docKey, 'ALL_USERS')}
                        className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          mode === 'ALL_USERS'
                            ? 'bg-orange-500 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        All Users
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprovalModeChange(docKey, 'SPECIFIC')}
                        className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          mode === 'SPECIFIC'
                            ? 'bg-orange-500 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Specific Approvers
                      </button>
                    </div>

                    {/* Specific Approvers Picker */}
                    {mode === 'SPECIFIC' && (
                      <div className="space-y-2.5" ref={approverDropdownOpen === docKey ? dropdownRef : undefined}>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setApproverDropdownOpen(approverDropdownOpen === docKey ? null : docKey);
                              setUserSearchText('');
                            }}
                            className="w-full flex items-center justify-between px-3 py-2 bg-slate-50 hover:bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                          >
                            <span>+ Add approver...</span>
                            <ChevronDown
                              size={14}
                              className={`text-slate-400 transition-transform ${
                                approverDropdownOpen === docKey ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {approverDropdownOpen === docKey && (
                            <div className="absolute top-full left-0 right-0 mt-1.5 bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 p-2 max-h-56 overflow-y-auto">
                              <div className="relative mb-2">
                                <Search
                                  size={13}
                                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                                />
                                <input
                                  type="text"
                                  autoFocus
                                  placeholder="Search user..."
                                  value={userSearchText}
                                  onChange={(e) => setUserSearchText(e.target.value)}
                                  className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:border-orange-500 focus:outline-none"
                                />
                              </div>

                              {filteredUsers.length === 0 ? (
                                <div className="p-3 text-center text-xs text-slate-400">
                                  No users found
                                </div>
                              ) : (
                                filteredUsers.map((u: any) => {
                                  const isAdded = approverIds.includes(u.id);
                                  const fullName =
                                    `${u.firstName || ''} ${u.lastName || ''}`.trim() ||
                                    u.email ||
                                    'User';
                                  return (
                                    <button
                                      key={u.id}
                                      type="button"
                                      disabled={isAdded}
                                      onClick={() => handleAddApprover(docKey, u.id)}
                                      className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between transition-colors ${
                                        isAdded
                                          ? 'opacity-40 cursor-not-allowed bg-slate-50'
                                          : 'hover:bg-orange-50 hover:text-orange-900 font-semibold text-slate-800 cursor-pointer'
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <span className="block truncate">{fullName}</span>
                                        <span className="block text-[10px] text-slate-400 font-normal truncate">
                                          {u.email}
                                        </span>
                                      </div>
                                      {isAdded && <Check size={14} className="text-orange-600 shrink-0" />}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>

                        {/* Selected Approver Pills */}
                        {approverIds.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {approverIds.map((userId) => (
                              <span
                                key={userId}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 text-orange-900 text-xs font-bold border border-orange-200"
                              >
                                <span>{userNameMap.get(userId) || 'Approver'}</span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveApprover(docKey, userId)}
                                  className="p-0.5 hover:bg-orange-200/70 rounded text-orange-700 cursor-pointer"
                                >
                                  <X size={12} />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Compact Status Pill */}
                        <div
                          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 ${
                            approverIds.length > 0
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}
                        >
                          <CheckCircle2
                            size={13}
                            className={
                              approverIds.length > 0
                                ? 'text-emerald-600 shrink-0'
                                : 'text-amber-600 shrink-0'
                            }
                          />
                          <span>
                            {approverIds.length > 0
                              ? `Strict Gate Active • ${approverIds.length} Approver${approverIds.length > 1 ? 's' : ''}`
                              : 'Select at least one approver'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
