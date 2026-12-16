'use client';

import React, { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Search,
  X,
  RotateCcw,
  Edit,
  Trash2,
  Eye,
  Mail,
  Phone,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Lock,
  Briefcase,
  Loader2,
  UserCheck,
  UserX,
  BarChart3
} from 'lucide-react';
import {
  useGetDesignTeamUsersQuery,
  useCreateDesignTeamMemberMutation,
  useUpdateDesignTeamMemberMutation,
  useDeleteDesignTeamMemberMutation
} from '../api/designApi';
import ExcelColumnFilter from '../../../components/ui/ExcelColumnFilter';

export default function DesignTeamSubTab() {
  const { data: teamData, isLoading, refetch } = useGetDesignTeamUsersQuery();
  const [createMember, { isLoading: isCreating }] = useCreateDesignTeamMemberMutation();
  const [updateMember, { isLoading: isUpdating }] = useUpdateDesignTeamMemberMutation();
  const [deleteMember, { isLoading: isDeleting }] = useDeleteDesignTeamMemberMutation();

  const members: any[] = useMemo(
    () => teamData?.members || teamData?.users || [],
    [teamData]
  );

  // Top summary dashboard hidden by default
  const [showSummary, setShowSummary] = useState(false);

  // Toast state
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4500);
  };

  // Search, Excel Column Filters & Sort
  const [searchTerm, setSearchTerm] = useState('');
  const [columnFilters, setColumnFilters] = useState<{
    memberCode: string[] | null;
    fullName: string[] | null;
    designation: string[] | null;
    status: string[] | null;
  }>({
    memberCode: null,
    fullName: null,
    designation: null,
    status: null
  });
  const [sortField, setSortField] = useState<string>('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<any | null>(null);
  const [previewMember, setPreviewMember] = useState<any | null>(null);
  const [deletingMember, setDeletingMember] = useState<any | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    memberCode: '',
    fullName: '',
    designation: '',
    phone: '',
    email: '',
    isActive: true,
    notes: ''
  });

  // Collision-free auto-suggested code (DES-TM-101, DES-TM-102, ...)
  const nextSuggestedCode = useMemo(() => {
    const used = new Set(members.map((m) => String(m.memberCode || '').trim().toUpperCase()));
    let maxSeq = 100;
    members.forEach((m) => {
      const code = String(m.memberCode || '').trim().toUpperCase();
      if (code.startsWith('DES-TM-')) {
        const num = parseInt(code.slice(7), 10);
        if (!isNaN(num) && num > maxSeq) maxSeq = num;
      }
    });
    let seq = maxSeq + 1;
    let candidate = `DES-TM-${String(seq).padStart(3, '0')}`;
    while (used.has(candidate)) {
      seq += 1;
      candidate = `DES-TM-${String(seq).padStart(3, '0')}`;
    }
    return candidate;
  }, [members]);

  // Real-time live duplicate code check
  const isDuplicateCode = useMemo(() => {
    const clean = form.memberCode.trim().toUpperCase();
    if (!clean) return false;
    return members.some(
      (m) =>
        String(m.memberCode || '').trim().toUpperCase() === clean &&
        (!editingMember || m.id !== editingMember.id)
    );
  }, [form.memberCode, members, editingMember]);

  const buildDistinct = (vals: string[]) => {
    const map = new Map<string, number>();
    vals.forEach((v) => {
      const k = v || '—';
      map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map.entries()).map(([value, count]) => ({ value, count }));
  };

  const distinctCodes = useMemo(() => buildDistinct(members.map((m) => m.memberCode || '—')), [members]);
  const distinctNames = useMemo(() => buildDistinct(members.map((m) => m.fullName || m.name || '—')), [members]);
  const distinctDesignations = useMemo(() => buildDistinct(members.map((m) => m.designation || '—')), [members]);
  const distinctStatuses = useMemo(
    () => buildDistinct(members.map((m) => (m.isActive ? 'Active' : 'Inactive'))),
    [members]
  );

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      columnFilters.memberCode ||
      columnFilters.fullName ||
      columnFilters.designation ||
      columnFilters.status
  );

  const resetFilters = () => {
    setSearchTerm('');
    setColumnFilters({
      memberCode: null,
      fullName: null,
      designation: null,
      status: null
    });
    setSortField('createdAt');
    setSortDirection('desc');
  };

  const filteredMembers = useMemo(() => {
    return members
      .filter((m) => {
        const code = m.memberCode || '—';
        const name = m.fullName || m.name || '—';
        const desig = m.designation || '—';
        const statusLabel = m.isActive ? 'Active' : 'Inactive';

        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const match =
            code.toLowerCase().includes(q) ||
            name.toLowerCase().includes(q) ||
            desig.toLowerCase().includes(q) ||
            String(m.email || '').toLowerCase().includes(q) ||
            String(m.phone || '').toLowerCase().includes(q);
          if (!match) return false;
        }
        if (columnFilters.memberCode && !columnFilters.memberCode.includes(code)) return false;
        if (columnFilters.fullName && !columnFilters.fullName.includes(name)) return false;
        if (columnFilters.designation && !columnFilters.designation.includes(desig)) return false;
        if (columnFilters.status && !columnFilters.status.includes(statusLabel)) return false;
        return true;
      })
      .sort((a, b) => {
        let va = '';
        let vb = '';
        if (sortField === 'memberCode') {
          va = a.memberCode || '';
          vb = b.memberCode || '';
        } else if (sortField === 'fullName') {
          va = a.fullName || '';
          vb = b.fullName || '';
        } else if (sortField === 'designation') {
          va = a.designation || '';
          vb = b.designation || '';
        } else if (sortField === 'status') {
          va = a.isActive ? 'Active' : 'Inactive';
          vb = b.isActive ? 'Active' : 'Inactive';
        } else {
          va = a.createdAt || '';
          vb = b.createdAt || '';
        }
        return sortDirection === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      });
  }, [members, searchTerm, columnFilters, sortField, sortDirection]);

  const metrics = useMemo(() => {
    const active = members.filter((m) => m.isActive).length;
    const inactive = members.length - active;
    const pendingJobs = members.reduce((sum, m) => sum + Number(m.pendingJobsCount || 0), 0);
    return { total: members.length, active, inactive, pendingJobs };
  }, [members]);

  const handleOpenAdd = () => {
    setEditingMember(null);
    setFormError('');
    setForm({
      memberCode: nextSuggestedCode,
      fullName: '',
      designation: '',
      phone: '',
      email: '',
      isActive: true,
      notes: ''
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (m: any) => {
    setEditingMember(m);
    setFormError('');
    setForm({
      memberCode: m.memberCode || '',
      fullName: m.fullName || m.name || '',
      designation: m.designation || '',
      phone: m.phone || '',
      email: m.email || '',
      isActive: Boolean(m.isActive),
      notes: m.notes || ''
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!form.fullName.trim() || !form.designation.trim()) {
      setFormError('Please fill in both Full Name and Designation.');
      return;
    }
    if (isDuplicateCode) {
      setFormError('This Member Code is already in use. Please enter a unique code.');
      return;
    }
    try {
      if (editingMember) {
        const res = await updateMember({
          id: editingMember.id,
          body: {
            ...form,
            memberCode: form.memberCode.trim().toUpperCase(),
            fullName: form.fullName.trim(),
            designation: form.designation.trim()
          }
        }).unwrap();
        showToast(res?.message || 'Great! Team member updated.', 'success');
      } else {
        const res = await createMember({
          ...form,
          memberCode: form.memberCode.trim().toUpperCase(),
          fullName: form.fullName.trim(),
          designation: form.designation.trim()
        }).unwrap();
        showToast(res?.message || 'All set! Design Team member added.', 'success');
      }
      setIsModalOpen(false);
      refetch();
    } catch (err: any) {
      setFormError(err?.data?.message || "We couldn't save this right now. Please try again.");
    }
  };

  const handleToggleActive = async (m: any) => {
    const nextActive = !m.isActive;
    if (!nextActive && !m.canDeactivate) {
      showToast(
        `Just a heads up: ${m.fullName} still has ${m.pendingJobsCount} pending job(s). Complete or reassign them before deactivating.`,
        'error'
      );
      return;
    }
    setTogglingId(m.id);
    try {
      const res = await updateMember({
        id: m.id,
        body: { isActive: nextActive }
      }).unwrap();
      showToast(
        res?.message ||
          (nextActive ? `${m.fullName} is now Active.` : `${m.fullName} has been deactivated.`),
        'success'
      );
      refetch();
    } catch (err: any) {
      showToast(err?.data?.message || "Couldn't update status right now.", 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingMember) return;
    try {
      const res = await deleteMember(deletingMember.id).unwrap();
      showToast(res?.message || `Removed ${deletingMember.fullName} from Design Team.`, 'success');
      setDeletingMember(null);
      refetch();
    } catch (err: any) {
      showToast(err?.data?.message || "Couldn't delete this team member right now.", 'error');
      setDeletingMember(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Collapsible Top Summary Dashboard (Hidden by Default) */}
      {showSummary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Members</div>
            <div className="text-xl font-black font-mono text-slate-900 mt-0.5">{metrics.total}</div>
          </div>
          <div className="bg-white rounded-2xl border border-emerald-200 px-4 py-3 shadow-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Active</div>
            <div className="text-xl font-black font-mono text-emerald-700 mt-0.5">{metrics.active}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Inactive</div>
            <div className="text-xl font-black font-mono text-slate-700 mt-0.5">{metrics.inactive}</div>
          </div>
          <div className="bg-white rounded-2xl border border-orange-200 px-4 py-3 shadow-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-orange-700">Pending Jobs</div>
            <div className="text-xl font-black font-mono text-orange-600 mt-0.5">{metrics.pendingJobs}</div>
          </div>
        </div>
      )}

      {/* Dedicated In-Line Table Toolbar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Left: Search Bar */}
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by code, name, designation..."
            className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-hidden font-medium"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Right: Summary Toggle + Reset Filters + Add Team Member */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSummary((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
              showSummary
                ? 'bg-orange-50 border-orange-200 text-orange-700'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
            }`}
          >
            <BarChart3 size={13} />
            <span>{showSummary ? 'Hide Summary' : 'Summary'}</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>Reset Filters</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-xs shadow-orange-500/20 transition-all cursor-pointer"
          >
            <Plus size={15} />
            <span>Add Team Member</span>
          </button>
        </div>
      </div>

      {/* Design Team Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="py-3 px-4 w-12 text-center">#</th>
                <th className="py-3 px-4">
                  <ExcelColumnFilter
                    title="Code"
                    columnKey="memberCode"
                    distinctValues={distinctCodes}
                    selectedValues={columnFilters.memberCode}
                    onFilterChange={(vals) => setColumnFilters((p) => ({ ...p, memberCode: vals }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                  />
                </th>
                <th className="py-3 px-4">
                  <ExcelColumnFilter
                    title="Engineer Name"
                    columnKey="fullName"
                    distinctValues={distinctNames}
                    selectedValues={columnFilters.fullName}
                    onFilterChange={(vals) => setColumnFilters((p) => ({ ...p, fullName: vals }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                  />
                </th>
                <th className="py-3 px-4">
                  <ExcelColumnFilter
                    title="Designation"
                    columnKey="designation"
                    distinctValues={distinctDesignations}
                    selectedValues={columnFilters.designation}
                    onFilterChange={(vals) => setColumnFilters((p) => ({ ...p, designation: vals }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                  />
                </th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4 text-center">Jobs</th>
                <th className="py-3 px-4 text-center">
                  <ExcelColumnFilter
                    title="Status"
                    columnKey="status"
                    align="right"
                    distinctValues={distinctStatuses}
                    selectedValues={columnFilters.status}
                    onFilterChange={(vals) => setColumnFilters((p) => ({ ...p, status: vals }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                  />
                </th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Loading Design Team...
                  </td>
                </tr>
              ) : filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center text-slate-400 space-y-2">
                      <Users size={30} className="text-slate-300" />
                      <span className="text-xs font-bold text-slate-600">
                        {members.length === 0 ? 'No Design Team members yet' : 'No members match your filters'}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredMembers.map((m, idx) => {
                  const initials = String(m.fullName || 'D')
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join('')
                    .toUpperCase();
                  const isToggling = togglingId === m.id;
                  const totalJobs = Number(m.totalAssignedJobs || 0);
                  const pendingJobs = Number(m.pendingJobsCount || 0);
                  const canDelete = totalJobs === 0;
                  const canDeactivate = pendingJobs === 0;

                  return (
                    <tr
                      key={m.id}
                      onDoubleClick={() => setPreviewMember(m)}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3 px-4 text-center font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setPreviewMember(m)}
                          className="px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[11px] font-bold hover:bg-orange-100 cursor-pointer"
                        >
                          {m.memberCode}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setPreviewMember(m)}
                          className="flex items-center gap-2.5 text-left group cursor-pointer"
                        >
                          <div className="w-8 h-8 rounded-xl bg-orange-100 border border-orange-200 text-orange-700 font-extrabold text-[11px] flex items-center justify-center shrink-0">
                            {initials}
                          </div>
                          <span className="font-extrabold text-slate-900 group-hover:text-orange-600 transition-colors">
                            {m.fullName}
                          </span>
                        </button>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{m.designation}</td>
                      <td className="py-3 px-4 text-[11px] text-slate-600 font-mono">
                        {m.phone && (
                          <div className="flex items-center gap-1">
                            <Phone size={11} className="text-slate-400" />
                            <span>{m.phone}</span>
                          </div>
                        )}
                        {m.email && (
                          <div className="flex items-center gap-1">
                            <Mail size={11} className="text-slate-400" />
                            <span className="truncate max-w-[180px]">{m.email}</span>
                          </div>
                        )}
                        {!m.phone && !m.email && <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {totalJobs > 0 ? (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 font-mono text-[10px] font-bold">
                              {totalJobs} Assigned
                            </span>
                            {pendingJobs > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-mono text-[9px] font-bold">
                                {pendingJobs} Pending
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 font-mono text-[11px]">0</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {m.isActive ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 size={11} />
                            <span>Active</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                            <XCircle size={11} />
                            <span>Inactive</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewMember(m)}
                            title="Preview Member"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-orange-600 hover:bg-orange-50 transition-colors cursor-pointer"
                          >
                            <Eye size={14} />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenEdit(m)}
                            title="Edit Member"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Edit size={14} />
                          </button>

                          <button
                            type="button"
                            disabled={isToggling || (m.isActive && !canDeactivate)}
                            onClick={() => handleToggleActive(m)}
                            title={
                              m.isActive
                                ? canDeactivate
                                  ? 'Deactivate Member'
                                  : `Cannot deactivate: ${pendingJobs} pending job(s) remaining`
                                : 'Activate Member'
                            }
                            className={`p-1.5 rounded-lg transition-colors ${
                              m.isActive
                                ? canDeactivate
                                  ? 'text-amber-600 hover:bg-amber-50 cursor-pointer'
                                  : 'text-slate-300 bg-slate-50 cursor-not-allowed'
                                : 'text-emerald-600 hover:bg-emerald-50 cursor-pointer'
                            }`}
                          >
                            {isToggling ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : m.isActive ? (
                              <UserX size={14} />
                            ) : (
                              <UserCheck size={14} />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={!canDelete}
                            onClick={() => setDeletingMember(m)}
                            title={
                              canDelete
                                ? 'Delete Member'
                                : `Cannot delete: assigned to ${totalJobs} job(s). Deactivate once pending work is complete.`
                            }
                            className={`p-1.5 rounded-lg transition-colors ${
                              canDelete
                                ? 'text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer'
                                : 'text-slate-300 bg-slate-50 cursor-not-allowed'
                            }`}
                          >
                            {canDelete ? <Trash2 size={14} /> : <Lock size={13} />}
                          </button>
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

      {/* MODAL 1: ADD / EDIT DESIGN TEAM MEMBER */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Crisp White Header with Amber Top Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between gap-3 shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Users size={18} />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                  {editingMember ? `Edit Design Member (${editingMember.memberCode})` : 'Add Design Team Member'}
                </h3>
                <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-600 border border-red-200">
                  * Required fields
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 flex flex-col min-h-0">
              <div className="p-6 overflow-y-auto space-y-4 flex-1">
                {formError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2 font-semibold">
                    <AlertCircle size={15} className="shrink-0 text-red-600" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Member Code */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Member Code
                    </label>
                    <input
                      type="text"
                      value={form.memberCode}
                      onChange={(e) => setForm({ ...form, memberCode: e.target.value.toUpperCase() })}
                      placeholder={nextSuggestedCode}
                      className={`w-full px-3.5 py-2.5 text-xs font-mono font-bold uppercase rounded-xl border focus:outline-hidden ${
                        isDuplicateCode
                          ? 'border-red-400 bg-red-50/60 text-red-700'
                          : 'border-slate-200 bg-slate-50 focus:bg-white focus:border-orange-500 text-slate-900'
                      }`}
                    />
                    {isDuplicateCode && (
                      <p className="mt-1 text-[11px] font-semibold text-red-600">
                        This member code is already in use.
                      </p>
                    )}
                  </div>

                  {/* Full Name */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Full Name<span className="text-red-500 font-bold ml-0.5">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="Engineer full name"
                      className={`w-full px-3.5 py-2.5 text-xs font-bold rounded-xl border border-slate-200 bg-white focus:border-orange-500 focus:outline-hidden ${
                        !form.fullName.trim() ? 'border-l-2 border-l-red-400' : ''
                      }`}
                    />
                  </div>

                  {/* Designation */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Designation<span className="text-red-500 font-bold ml-0.5">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={form.designation}
                      onChange={(e) => setForm({ ...form, designation: e.target.value })}
                      placeholder="Designation"
                      className={`w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 bg-white focus:border-orange-500 focus:outline-hidden ${
                        !form.designation.trim() ? 'border-l-2 border-l-red-400' : ''
                      }`}
                    />
                  </div>

                  {/* Phone */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="Phone number"
                      className="w-full px-3.5 py-2.5 text-xs font-mono font-semibold rounded-xl border border-slate-200 bg-white focus:border-orange-500 focus:outline-hidden"
                    />
                  </div>

                  {/* Email */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="Email address"
                      className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border border-slate-200 bg-white focus:border-orange-500 focus:outline-hidden"
                    />
                  </div>

                  {/* Active Status Toggle */}
                  {editingMember && (
                    <div className="sm:col-span-2 p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-slate-900">Active Status</div>
                        {editingMember.pendingJobsCount > 0 && editingMember.isActive && (
                          <div className="text-[11px] font-semibold text-amber-700 mt-0.5">
                            Cannot deactivate while {editingMember.pendingJobsCount} pending job(s) remain.
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={editingMember.isActive && editingMember.pendingJobsCount > 0}
                        onClick={() => setForm((p) => ({ ...p, isActive: !p.isActive }))}
                        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                          editingMember.isActive && editingMember.pendingJobsCount > 0
                            ? 'bg-emerald-300 cursor-not-allowed opacity-70'
                            : form.isActive
                              ? 'bg-emerald-500 cursor-pointer'
                              : 'bg-slate-300 cursor-pointer'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                            form.isActive ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  )}

                  {/* Notes */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Notes</label>
                    <textarea
                      rows={2}
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      placeholder="Additional notes"
                      className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border border-slate-200 bg-white focus:border-orange-500 focus:outline-hidden resize-y"
                    />
                  </div>
                </div>
              </div>

              {/* Sticky Footer */}
              <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating || isUpdating || isDuplicateCode}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {(isCreating || isUpdating) && <Loader2 size={13} className="animate-spin" />}
                  <span>{editingMember ? 'Save Changes' : 'Add Member'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: PREVIEW DOSSIER WITH AUDIT TRAIL */}
      {previewMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between gap-3 shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Users size={18} />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                  {previewMember.fullName} ({previewMember.memberCode})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMember(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Designation</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewMember.designation}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Assigned Workload</div>
                  <div className="font-bold text-slate-900 mt-0.5 flex items-center gap-2">
                    <Briefcase size={13} className="text-orange-500" />
                    <span>
                      {previewMember.totalAssignedJobs || 0} Total • {previewMember.pendingJobsCount || 0} Pending
                    </span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Phone</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">{previewMember.phone || '—'}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Email</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">{previewMember.email || '—'}</div>
                </div>
              </div>

              {previewMember.notes && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Notes</div>
                  <div className="text-slate-800 whitespace-pre-line">{previewMember.notes}</div>
                </div>
              )}

              {/* Dual-Card Audit Trail */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Created By</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewMember.createdByName || 'System'}</div>
                  <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                    {previewMember.createdAt ? new Date(previewMember.createdAt).toLocaleString('en-IN') : '—'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Last Updated By</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewMember.updatedByName || 'System'}</div>
                  <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                    {previewMember.updatedAt ? new Date(previewMember.updatedAt).toLocaleString('en-IN') : '—'}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewMember(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = previewMember;
                  setPreviewMember(null);
                  handleOpenEdit(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
              >
                <Edit size={13} />
                <span>Edit</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: DELETE CONFIRMATION DIALOG */}
      {deletingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between">
              <h3 className="text-slate-900 text-base font-extrabold tracking-tight">Remove Team Member?</h3>
              <button
                type="button"
                onClick={() => setDeletingMember(null)}
                className="text-slate-400 hover:text-slate-800 p-1 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 text-xs text-slate-600 leading-relaxed">
              Delete <strong className="text-slate-900">{deletingMember.fullName}</strong> (
              <span className="font-mono">{deletingMember.memberCode}</span>) from the Design Team? Once removed, you won&apos;t be able to recover this record.
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingMember(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Keep it
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? 'Removing...' : 'Yes, delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2 border ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-700'
              : 'bg-red-600 text-white border-red-700'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
