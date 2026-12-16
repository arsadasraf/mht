'use client';

import React, { useState, useMemo } from 'react';
import {
  FolderKanban,
  Search,
  Plus,
  RotateCcw,
  Eye,
  Edit3,
  Trash2,
  X,
  Save,
  CheckCircle2,
  AlertCircle,
  Clock,
  UserCheck
} from 'lucide-react';
import {
  useGetDesignComponentCategoriesQuery,
  useCreateDesignComponentCategoryMutation,
  useUpdateDesignComponentCategoryMutation,
  useDeleteDesignComponentCategoryMutation
} from '../api/designApi';
import ExcelColumnFilter, { DistinctValueItem } from '../../../components/ui/ExcelColumnFilter';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import { smartMatch } from '../../../utils/smartSearch';

interface ComponentCategory {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
  createdByName?: string;
  updatedByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface DesignComponentCategorySubTabProps {
  onToast?: (text: string, type?: 'success' | 'error' | 'info') => void;
}

const formatTimestamp = (iso?: string) => {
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

export default function DesignComponentCategorySubTab({ onToast }: DesignComponentCategorySubTabProps) {
  const { data, isLoading, refetch } = useGetDesignComponentCategoriesQuery({ includeInactive: true });
  const [createCategory, { isLoading: isCreating }] = useCreateDesignComponentCategoryMutation();
  const [updateCategory, { isLoading: isUpdating }] = useUpdateDesignComponentCategoryMutation();
  const [deleteCategory, { isLoading: isDeleting }] = useDeleteDesignComponentCategoryMutation();

  const categories: ComponentCategory[] = useMemo(() => data?.categories || [], [data]);

  const [search, setSearch] = useState('');
  const [excelFilters, setExcelFilters] = useState<{
    name: string[] | null;
    status: string[] | null;
  }>({ name: null, status: null });
  const [sortField, setSortField] = useState<'name' | 'status'>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const [formModal, setFormModal] = useState<{
    mode: 'CREATE' | 'EDIT';
    item?: ComponentCategory;
  } | null>(null);
  const [formState, setFormState] = useState({
    name: '',
    description: '',
    isActive: true
  });
  const [formError, setFormError] = useState('');

  const [previewItem, setPreviewItem] = useState<ComponentCategory | null>(null);
  const [deletingItem, setDeletingItem] = useState<ComponentCategory | null>(null);

  const notify = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    if (onToast) onToast(text, type);
  };

  // Distinct values for Excel column filters
  const distinctNames = useMemo<DistinctValueItem[]>(() => {
    const map = new Map<string, number>();
    categories.forEach((c) => {
      const val = c.name?.trim() || '—';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [categories]);

  const distinctStatuses = useMemo<DistinctValueItem[]>(() => {
    let active = 0;
    let inactive = 0;
    categories.forEach((c) => {
      if (c.isActive) active++;
      else inactive++;
    });
    const out: DistinctValueItem[] = [];
    if (active > 0) out.push({ value: 'Active', count: active });
    if (inactive > 0) out.push({ value: 'Inactive', count: inactive });
    return out;
  }, [categories]);

  const filteredCategories = useMemo(() => {
    let list = [...categories];

    if (search.trim()) {
      const q = search.trim();
      list = list.filter((c) => smartMatch(q, c.name, c.description));
    }
    if (excelFilters.name && excelFilters.name.length > 0) {
      list = list.filter((c) => excelFilters.name!.includes(c.name?.trim() || '—'));
    }
    if (excelFilters.status && excelFilters.status.length > 0) {
      list = list.filter((c) => excelFilters.status!.includes(c.isActive ? 'Active' : 'Inactive'));
    }

    list.sort((a, b) => {
      const valA = sortField === 'status' ? (a.isActive ? 'Active' : 'Inactive') : a.name.toLowerCase();
      const valB = sortField === 'status' ? (b.isActive ? 'Active' : 'Inactive') : b.name.toLowerCase();
      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return list;
  }, [categories, search, excelFilters, sortField, sortDirection]);

  const hasActiveFilters = Boolean(search.trim() || excelFilters.name || excelFilters.status);

  const handleResetFilters = () => {
    setSearch('');
    setExcelFilters({ name: null, status: null });
    setSortField('name');
    setSortDirection('asc');
  };

  // Layer 3 real-time duplicate detection
  const isDuplicateName = useMemo(() => {
    const clean = formState.name.trim().toLowerCase();
    if (!clean) return false;
    return categories.some(
      (c) =>
        c.name.trim().toLowerCase() === clean &&
        (!formModal?.item || c.id !== formModal.item.id)
    );
  }, [formState.name, categories, formModal]);

  const handleOpenCreate = () => {
    setFormError('');
    setFormState({ name: '', description: '', isActive: true });
    setFormModal({ mode: 'CREATE' });
  };

  const handleOpenEdit = (item: ComponentCategory) => {
    setFormError('');
    setFormState({
      name: item.name || '',
      description: item.description || '',
      isActive: item.isActive !== false
    });
    setFormModal({ mode: 'EDIT', item });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formState.name.trim();
    if (!cleanName) {
      setFormError('Please enter a category name.');
      return;
    }
    if (isDuplicateName) {
      setFormError(`"${cleanName}" already exists. Please enter a unique category name.`);
      return;
    }

    try {
      if (formModal?.mode === 'EDIT' && formModal.item) {
        const res = await updateCategory({
          id: formModal.item.id,
          name: cleanName,
          description: formState.description.trim(),
          isActive: formState.isActive
        }).unwrap();
        notify(res?.message || `Great! Category "${cleanName}" updated.`, 'success');
      } else {
        const res = await createCategory({
          name: cleanName,
          description: formState.description.trim(),
          isActive: formState.isActive
        }).unwrap();
        notify(res?.message || `All set! Category "${cleanName}" created.`, 'success');
      }
      setFormModal(null);
      refetch();
    } catch (err: any) {
      setFormError(err?.data?.message || "We couldn't save this category right now. Please try again.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    try {
      const res = await deleteCategory(deletingItem.id).unwrap();
      notify(res?.message || `Category "${deletingItem.name}" deleted.`, 'success');
      setDeletingItem(null);
      if (previewItem?.id === deletingItem.id) setPreviewItem(null);
      refetch();
    } catch (err: any) {
      notify(err?.data?.message || "We couldn't delete this category right now.", 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Dedicated In-Line Table Toolbar */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories..."
            className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-medium transition-all"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-all cursor-pointer shadow-2xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-all"
          >
            <Plus size={14} />
            <span>Add Category</span>
          </button>
        </div>
      </div>

      {/* Category Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-600">
              <tr>
                <th className="py-3 px-4 w-12 text-center">#</th>
                <th className="py-3 px-4 min-w-[240px]">
                  <ExcelColumnFilter
                    title="Category Name"
                    columnKey="name"
                    distinctValues={distinctNames}
                    selectedValues={excelFilters.name}
                    onFilterChange={(selected) => setExcelFilters((prev) => ({ ...prev, name: selected }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(field, dir) => {
                      setSortField(field as 'name' | 'status');
                      setSortDirection(dir);
                    }}
                  />
                </th>
                <th className="py-3 px-4 min-w-[260px]">Description</th>
                <th className="py-3 px-4 text-center min-w-[120px]">
                  <ExcelColumnFilter
                    title="Status"
                    columnKey="status"
                    distinctValues={distinctStatuses}
                    selectedValues={excelFilters.status}
                    onFilterChange={(selected) => setExcelFilters((prev) => ({ ...prev, status: selected }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(field, dir) => {
                      setSortField(field as 'name' | 'status');
                      setSortDirection(dir);
                    }}
                    align="right"
                  />
                </th>
                <th className="py-3 px-4 text-center min-w-[130px]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400 font-medium">
                    Loading categories...
                  </td>
                </tr>
              ) : filteredCategories.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center text-slate-400 space-y-2">
                      <FolderKanban size={30} className="text-slate-300" />
                      <span className="text-xs font-semibold text-slate-600">
                        {hasActiveFilters ? 'No categories match your filters' : 'No categories added yet'}
                      </span>
                      {!hasActiveFilters && (
                        <button
                          type="button"
                          onClick={handleOpenCreate}
                          className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold cursor-pointer shadow-xs"
                        >
                          <Plus size={13} />
                          <span>Add Category</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredCategories.map((cat, idx) => (
                  <tr
                    key={cat.id}
                    onDoubleClick={() => setPreviewItem(cat)}
                    title="Double-click to preview category & audit trail"
                    className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(cat)}
                        className="font-extrabold text-slate-900 hover:text-orange-600 transition-colors text-left cursor-pointer underline decoration-slate-300 hover:decoration-orange-500 underline-offset-2"
                      >
                        {cat.name}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{cat.description || '—'}</td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          cat.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {cat.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewItem(cat)}
                          title="Preview"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-orange-600 hover:bg-orange-50 transition-colors cursor-pointer"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(cat)}
                          title="Edit"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 transition-colors cursor-pointer"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingItem(cat)}
                          title="Delete"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Category Modal */}
      {formModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg lg:max-w-xl overflow-hidden flex flex-col">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <FolderKanban size={18} />
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                    {formModal.mode === 'EDIT' ? 'Edit Category' : 'Add Category'}
                  </h3>
                  <span className="text-[10px] font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
                    * Required fields
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFormModal(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Category Name<span className="text-red-500 font-bold ml-0.5">*</span>
                </label>
                <input
                  type="text"
                  autoFocus
                  value={formState.name}
                  onChange={(e) => {
                    setFormState((prev) => ({ ...prev, name: e.target.value }));
                    setFormError('');
                  }}
                  placeholder="Category name"
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-900 border transition-colors focus:outline-none ${
                    isDuplicateName
                      ? 'border-red-400 bg-red-50/60 focus:border-red-500'
                      : !formState.name.trim()
                      ? 'border-slate-200 border-l-2 border-l-red-400 bg-slate-50 focus:bg-white focus:border-orange-500'
                      : 'border-slate-200 bg-white focus:border-orange-500'
                  }`}
                  required
                />
                {isDuplicateName && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">
                    This category name already exists. Please use a unique name.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">Description</label>
                <textarea
                  rows={3}
                  value={formState.description}
                  onChange={(e) => setFormState((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Optional description"
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 focus:bg-white focus:border-orange-500 focus:outline-none resize-none"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.isActive}
                  onChange={(e) => setFormState((prev) => ({ ...prev, isActive: e.target.checked }))}
                  className="w-4 h-4 rounded border-slate-300 text-orange-500 focus:ring-orange-400"
                />
                <span>Active (visible in Design Drawing dropdown)</span>
              </label>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setFormModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating || isUpdating || isDuplicateName || !formState.name.trim()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save size={14} />
                  <span>{isCreating || isUpdating ? 'Saving...' : formModal.mode === 'EDIT' ? 'Save Changes' : 'Create Category'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Dossier Modal with Audit Trail */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl lg:max-w-3xl overflow-hidden flex flex-col">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <FolderKanban size={18} />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">{previewItem.name}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = previewItem;
                    setPreviewItem(null);
                    handleOpenEdit(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold cursor-pointer"
                >
                  <Edit3 size={13} />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Category Name</span>
                  <span className="text-sm font-extrabold text-slate-900 mt-1 block">{previewItem.name}</span>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Status</span>
                  <span
                    className={`mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                      previewItem.isActive
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    <CheckCircle2 size={12} />
                    <span>{previewItem.isActive ? 'Active' : 'Inactive'}</span>
                  </span>
                </div>
                <div className="sm:col-span-2 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Description</span>
                  <span className="text-xs font-medium text-slate-700 mt-1 block">
                    {previewItem.description || '—'}
                  </span>
                </div>
              </div>

              {/* Dual-Card Universal Audit Trail */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-400">
                    <UserCheck size={12} className="text-emerald-600" />
                    <span>Created By</span>
                  </div>
                  <div className="text-xs font-bold text-slate-900">{previewItem.createdByName || 'System'}</div>
                  <div className="flex items-center gap-1 text-[11px] font-mono text-slate-500">
                    <Clock size={11} />
                    <span>{formatTimestamp(previewItem.createdAt)}</span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-400">
                    <UserCheck size={12} className="text-orange-600" />
                    <span>Last Updated By</span>
                  </div>
                  <div className="text-xs font-bold text-slate-900">{previewItem.updatedByName || 'System'}</div>
                  <div className="flex items-center gap-1 text-[11px] font-mono text-slate-500">
                    <Clock size={11} />
                    <span>{formatTimestamp(previewItem.updatedAt)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Friendly Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(deletingItem)}
        title="Delete this category?"
        message={`Delete "${deletingItem?.name || ''}"? Once removed, you won't be able to recover this category.`}
        confirmText="Yes, delete"
        cancelText="Keep it"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeletingItem(null)}
      />
    </div>
  );
}
