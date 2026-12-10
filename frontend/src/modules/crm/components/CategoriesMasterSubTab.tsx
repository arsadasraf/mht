'use client';

import React, { useMemo, useState } from 'react';
import {
  Tag,
  Plus,
  Search,
  X,
  RotateCcw,
  Edit2,
  Trash2,
  Eye,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  User as UserIcon
} from 'lucide-react';
import {
  useGetCrmMastersQuery,
  useAddCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation
} from '../api/crmApi';
import ExcelColumnFilter from '../../../components/ui/ExcelColumnFilter';
import { useAppDispatch } from '../../../store/hooks';
import { addToast } from '../../../store/uiSlice';

interface CategoryItem {
  id: string;
  _id?: string;
  code?: string;
  name: string;
  slug?: string;
  description?: string;
  isActive?: boolean;
  createdByName?: string;
  updatedByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

const formatDateTime = (d?: string) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export default function CategoriesMasterSubTab() {
  const dispatch = useAppDispatch();
  const { data, isLoading } = useGetCrmMastersQuery();
  const [addCategory, { isLoading: isAdding }] = useAddCategoryMutation();
  const [updateCategory, { isLoading: isUpdating }] = useUpdateCategoryMutation();
  const [deleteCategory, { isLoading: isDeleting }] = useDeleteCategoryMutation();

  const categories: CategoryItem[] = useMemo(() => {
    const raw = (data as any)?.masters?.categories || (data as any)?.categories || [];
    return Array.isArray(raw) ? raw : [];
  }, [data]);

  const [searchTerm, setSearchTerm] = useState('');
  const [columnFilters, setColumnFilters] = useState<{
    code: string[] | null;
    name: string[] | null;
    status: string[] | null;
  }>({ code: null, name: null, status: null });
  const [sortField, setSortField] = useState<string>('code');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Add / Edit Modal State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryItem | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [submittedOnce, setSubmittedOnce] = useState(false);

  // Preview & Delete Confirm Modals
  const [previewCat, setPreviewCat] = useState<CategoryItem | null>(null);
  const [catToDelete, setCatToDelete] = useState<CategoryItem | null>(null);

  const suggestNextCode = () => {
    const existing = new Set(categories.map((c) => String(c.code || '').toUpperCase()));
    let maxSeq = 0;
    for (const c of categories) {
      const m = String(c.code || '').toUpperCase().match(/^CAT-(\d+)$/);
      if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10));
    }
    let next = maxSeq + 1;
    let candidate = `CAT-${String(next).padStart(3, '0')}`;
    while (existing.has(candidate)) {
      next += 1;
      candidate = `CAT-${String(next).padStart(3, '0')}`;
    }
    return candidate;
  };

  const openAddModal = () => {
    setEditingCat(null);
    setFormCode(suggestNextCode());
    setFormName('');
    setFormDesc('');
    setFormActive(true);
    setSubmittedOnce(false);
    setIsFormOpen(true);
  };

  const openEditModal = (cat: CategoryItem) => {
    setEditingCat(cat);
    setFormCode(cat.code || '');
    setFormName(cat.name || '');
    setFormDesc(cat.description || '');
    setFormActive(cat.isActive !== false);
    setSubmittedOnce(false);
    setIsFormOpen(true);
  };

  // Real-Time Duplicate Check (Layer 3)
  const isDuplicateCode = useMemo(() => {
    const clean = formCode.trim().toUpperCase();
    if (!clean) return false;
    return categories.some(
      (c) =>
        (!editingCat || c.id !== editingCat.id) &&
        String(c.code || '').trim().toUpperCase() === clean
    );
  }, [formCode, categories, editingCat]);

  const isDuplicateName = useMemo(() => {
    const clean = formName.trim().toLowerCase();
    if (!clean) return false;
    return categories.some(
      (c) =>
        (!editingCat || c.id !== editingCat.id) &&
        String(c.name || '').trim().toLowerCase() === clean
    );
  }, [formName, categories, editingCat]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedOnce(true);

    if (!formCode.trim() || !formName.trim()) {
      dispatch(addToast({ type: 'warning', message: 'Please fill in both Category Code and Category Name.' }));
      return;
    }
    if (isDuplicateCode || isDuplicateName) {
      dispatch(addToast({ type: 'error', message: 'That Category Code or Name is already in use.' }));
      return;
    }

    try {
      if (editingCat) {
        await updateCategory({
          id: editingCat.id,
          code: formCode.trim().toUpperCase(),
          name: formName.trim(),
          description: formDesc.trim(),
          isActive: formActive
        }).unwrap();
        dispatch(addToast({ type: 'success', message: `Great! Category [${formCode.trim().toUpperCase()}] updated.` }));
      } else {
        await addCategory({
          code: formCode.trim().toUpperCase(),
          name: formName.trim(),
          description: formDesc.trim(),
          isActive: formActive
        }).unwrap();
        dispatch(addToast({ type: 'success', message: `All set! Category [${formCode.trim().toUpperCase()}] added.` }));
      }
      setIsFormOpen(false);
    } catch (err: any) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'We could not save this category right now.' }));
    }
  };

  const handleConfirmDelete = async () => {
    if (!catToDelete) return;
    try {
      await deleteCategory(catToDelete.id).unwrap();
      dispatch(addToast({ type: 'success', message: `Category "${catToDelete.name}" removed.` }));
      setCatToDelete(null);
    } catch (err: any) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'We could not delete this category right now.' }));
    }
  };

  const buildDistinct = (vals: string[]) => {
    const counts = new Map<string, number>();
    vals.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
    return Array.from(counts.entries()).map(([value, count]) => ({ value, count }));
  };

  const distinctCodes = useMemo(() => buildDistinct(categories.map((c) => c.code || '—')), [categories]);
  const distinctNames = useMemo(() => buildDistinct(categories.map((c) => c.name)), [categories]);
  const distinctStatuses = useMemo(
    () => buildDistinct(categories.map((c) => (c.isActive !== false ? 'Active' : 'Inactive'))),
    [categories]
  );

  const hasActiveFilters = Boolean(
    searchTerm.trim() || columnFilters.code || columnFilters.name || columnFilters.status
  );

  const filteredCategories = useMemo(() => {
    return categories
      .filter((c) => {
        const statusLabel = c.isActive !== false ? 'Active' : 'Inactive';
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const hit =
            String(c.code || '').toLowerCase().includes(q) ||
            String(c.name || '').toLowerCase().includes(q) ||
            String(c.description || '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        if (columnFilters.code && !columnFilters.code.includes(c.code || '—')) return false;
        if (columnFilters.name && !columnFilters.name.includes(c.name)) return false;
        if (columnFilters.status && !columnFilters.status.includes(statusLabel)) return false;
        return true;
      })
      .sort((a, b) => {
        const va = String((a as any)[sortField] || '').toLowerCase();
        const vb = String((b as any)[sortField] || '').toLowerCase();
        return sortDirection === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      });
  }, [categories, searchTerm, columnFilters, sortField, sortDirection]);

  return (
    <div className="space-y-4">
      {/* Dedicated Table Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search category code, name, or description..."
            className="w-full pl-10 pr-9 py-2 text-xs font-medium rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-orange-500 focus:outline-hidden"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setColumnFilters({ code: null, name: null, status: null });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Category</span>
          </button>
        </div>
      </div>

      {/* Categories Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
              <th className="py-3 px-4 w-12 text-center">#</th>
              <th className="py-3 px-4 w-40">
                <ExcelColumnFilter
                  title="Category Code"
                  columnKey="code"
                  distinctValues={distinctCodes}
                  selectedValues={columnFilters.code}
                  onFilterChange={(vals) => setColumnFilters((p) => ({ ...p, code: vals }))}
                  currentSortField={sortField}
                  currentSortDirection={sortDirection}
                  onSortChange={(f, d) => {
                    setSortField(f);
                    setSortDirection(d);
                  }}
                />
              </th>
              <th className="py-3 px-4 min-w-[220px]">
                <ExcelColumnFilter
                  title="Category Name"
                  columnKey="name"
                  distinctValues={distinctNames}
                  selectedValues={columnFilters.name}
                  onFilterChange={(vals) => setColumnFilters((p) => ({ ...p, name: vals }))}
                  currentSortField={sortField}
                  currentSortDirection={sortDirection}
                  onSortChange={(f, d) => {
                    setSortField(f);
                    setSortDirection(d);
                  }}
                />
              </th>
              <th className="py-3 px-4">Description</th>
              <th className="py-3 px-4 w-32 text-center">
                <ExcelColumnFilter
                  title="Status"
                  columnKey="status"
                  distinctValues={distinctStatuses}
                  selectedValues={columnFilters.status}
                  onFilterChange={(vals) => setColumnFilters((p) => ({ ...p, status: vals }))}
                  currentSortField={sortField}
                  currentSortDirection={sortDirection}
                  onSortChange={(f, d) => {
                    setSortField(f);
                    setSortDirection(d);
                  }}
                  align="right"
                />
              </th>
              <th className="py-3 px-4 w-32 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin text-orange-500 mx-auto mb-1.5" />
                  Loading categories...
                </td>
              </tr>
            ) : filteredCategories.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-14 text-center text-slate-400">
                  <Tag className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                  <div className="font-bold text-slate-600">No categories yet</div>
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add First Category</span>
                  </button>
                </td>
              </tr>
            ) : (
              filteredCategories.map((cat, idx) => (
                <tr key={cat.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 text-center font-mono text-slate-400">{idx + 1}</td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => setPreviewCat(cat)}
                      className="px-2 py-0.5 rounded-lg bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[11px] font-extrabold hover:bg-orange-100 cursor-pointer"
                    >
                      {cat.code || '—'}
                    </button>
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => setPreviewCat(cat)}
                      className="font-bold text-slate-900 hover:text-orange-600 hover:underline text-left cursor-pointer"
                    >
                      {cat.name}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-slate-500">{cat.description || '—'}</td>
                  <td className="py-3 px-4 text-center">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        cat.isActive !== false
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {cat.isActive !== false ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewCat(cat)}
                        title="Preview"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-orange-600 hover:bg-orange-50 cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(cat)}
                        title="Edit"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 cursor-pointer"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCatToDelete(cat)}
                        title="Delete"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Category Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg lg:max-w-xl overflow-hidden flex flex-col"
          >
            {/* Crisp White Header with Amber Top Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Tag className="w-4 h-4" />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                  {editingCat ? `Edit Category — ${editingCat.code || editingCat.name}` : 'Add Category'}
                </h3>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-semibold text-slate-500">
                  <span className="text-red-500 font-bold">*</span> Required fields
                </span>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Category Code <span className="text-red-500 font-bold ml-0.5">*</span>
                  </label>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                    placeholder="e.g. CAT-001"
                    className={`w-full px-3.5 py-2.5 text-xs font-mono font-bold rounded-xl border transition-all focus:outline-hidden ${
                      isDuplicateCode || (submittedOnce && !formCode.trim())
                        ? 'border-red-400 bg-red-50/60 text-red-900'
                        : !formCode.trim()
                        ? 'border-slate-200 border-l-2 border-l-red-400 bg-white focus:border-orange-500'
                        : 'border-slate-200 bg-white focus:border-orange-500'
                    }`}
                  />
                  {isDuplicateCode && (
                    <p className="mt-1 text-[11px] font-semibold text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" /> Code already exists
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Category Name <span className="text-red-500 font-bold ml-0.5">*</span>
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Coil Winding Machines"
                    className={`w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border transition-all focus:outline-hidden ${
                      isDuplicateName || (submittedOnce && !formName.trim())
                        ? 'border-red-400 bg-red-50/60 text-red-900'
                        : !formName.trim()
                        ? 'border-slate-200 border-l-2 border-l-red-400 bg-white focus:border-orange-500'
                        : 'border-slate-200 bg-white focus:border-orange-500'
                    }`}
                  />
                  {isDuplicateName && (
                    <p className="mt-1 text-[11px] font-semibold text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" /> Category name already exists
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Description</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Optional short notes..."
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-orange-500"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="rounded text-orange-500 focus:ring-0"
                />
                <span>Active (available in Enquiry &amp; Requirement dropdowns)</span>
              </label>
            </div>

            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isAdding || isUpdating || isDuplicateCode || isDuplicateName}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {(isAdding || isUpdating) ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{editingCat ? 'Save Changes' : 'Create Category'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Clickable Preview Dossier Modal with Audit Trail */}
      {previewCat && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Tag className="w-4 h-4" />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                  {previewCat.name}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const c = previewCat;
                    setPreviewCat(null);
                    openEditModal(c);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewCat(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Category Code</div>
                  <div className="font-mono font-extrabold text-orange-700 text-sm mt-0.5">
                    {previewCat.code || '—'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Status</div>
                  <div className="font-bold text-emerald-700 mt-0.5">
                    {previewCat.isActive !== false ? 'Active' : 'Inactive'}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-400">Description</div>
                <div className="text-slate-700 mt-1">{previewCat.description || '—'}</div>
              </div>

              {/* Dual-Card Audit Trail */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                    <UserIcon className="w-3 h-3" /> Created By
                  </div>
                  <div className="font-bold text-slate-900">{previewCat.createdByName || 'System'}</div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {formatDateTime(previewCat.createdAt)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                    <UserIcon className="w-3 h-3" /> Last Updated By
                  </div>
                  <div className="font-bold text-slate-900">{previewCat.updatedByName || previewCat.createdByName || 'System'}</div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {formatDateTime(previewCat.updatedAt)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Friendly Delete Confirmation Modal */}
      {catToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between">
              <h3 className="text-slate-900 text-base font-extrabold">Delete this category?</h3>
              <button
                type="button"
                onClick={() => setCatToDelete(null)}
                className="text-slate-400 hover:text-slate-800 p-1 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-xs text-slate-600 leading-relaxed">
              Delete <strong className="text-slate-900">{catToDelete.code ? `[${catToDelete.code}] ` : ''}{catToDelete.name}</strong>? Once removed, you won&apos;t be able to recover this record.
            </div>
            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCatToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                Keep it
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Yes, delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
