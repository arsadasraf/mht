'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  FolderGit2,
  Workflow,
  Search,
  Plus,
  RotateCcw,
  Eye,
  CheckCircle2,
  Clock,
  Layers,
  Wrench,
  AlertCircle,
  X,
  UserCheck,
  ChevronRight,
  Sparkles,
  Calendar,
  Trash2,
  Kanban,
  CalendarCheck,
  Truck,
  ShieldCheck,
  FileSpreadsheet,
  Package,
  Download
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import DispatchKanbanTab from './DispatchKanbanTab';
import DispatchGanttTab from './DispatchGanttTab';
import { useAppDispatch } from '../../../store/hooks';
import { addToast } from '../../../store/uiSlice';
import {
  useGetProjectsQuery,
  useAddSubStageToMilestoneMutation,
  useUpdateSubStageMutation,
  useDeleteSubStageMutation
} from '../../project-setup/api/projectApi';
import {
  useGetDispatchSubStagesQuery,
  useGetDispatchTeamQuery,
  useGetPackingListsQuery,
  useSavePackingListMutation
} from '../api/dispatchApi';
import ExcelColumnFilter, { DistinctValueItem } from '../../../components/ui/ExcelColumnFilter';
import TablePagination from '../../../components/ui/TablePagination';
import WorkOrderRevisionAlertBanner, {
  WorkOrderRevisionBadge
} from '../../../components/ui/WorkOrderRevisionAlertBanner';
import BomRevisionAlertBanner from '../../../components/ui/BomRevisionAlertBanner';
import WorkOrderTechSpecTab from '../../../components/ui/WorkOrderTechSpecTab';
import WorkOrderBomChangesTab from '../../../components/ui/WorkOrderBomChangesTab';
import SmartSelect from '../../../components/ui/SmartSelect';
import { formatCustomerLabel } from '../../../utils/customerDisplay';

export type DispatchProjectsSubTab = 'work-orders' | 'kanban' | 'gantt';

interface DispatchProjectsTabProps {
  initialSubTab?: DispatchProjectsSubTab;
}

export default function DispatchProjectsTab({ initialSubTab }: DispatchProjectsTabProps = {}) {
  const dispatch = useAppDispatch();
  const pathname = usePathname();

  const currentSubTab: DispatchProjectsSubTab =
    initialSubTab ||
    (pathname?.includes('/dispatch/projects/kanban') || pathname?.includes('/dispatch/kanban')
      ? 'kanban'
      : pathname?.includes('/dispatch/projects/gantt') || pathname?.includes('/dispatch/gantt')
      ? 'gantt'
      : 'work-orders');

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [activeFilters, setActiveFilters] = useState<Record<string, string[]>>({});
  const [sortField, setSortField] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Drawer / SubStages Management state
  const [selectedProject, setSelectedProject] = useState<any | null>(null);
  const [modalTab, setModalTab] = useState<'stages' | 'tech-spec' | 'bom-changes'>('stages');

  // Add SubStage Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedMasterSubStageId, setSelectedMasterSubStageId] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [assignedInspectorId, setAssignedInspectorId] = useState('');
  const [targetEndDate, setTargetEndDate] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('12');
  const [formError, setFormError] = useState('');

  // Queries
  const {
    data: projectsData,
    isLoading: isLoadingProjects,
    refetch: refetchProjects
  } = useGetProjectsQuery({ departmentModule: 'dispatch' });

  const { data: subStagesData } = useGetDispatchSubStagesQuery();
  const { data: teamData } = useGetDispatchTeamQuery();
  const { data: packingListsData, refetch: refetchPackingLists } = useGetPackingListsQuery({});

  // Mutations
  const [addSubStageTrigger, { isLoading: isAddingSubStage }] = useAddSubStageToMilestoneMutation();
  const [updateSubStageTrigger, { isLoading: isUpdatingSubStage }] = useUpdateSubStageMutation();
  const [deleteSubStageTrigger, { isLoading: isDeletingSubStage }] = useDeleteSubStageMutation();
  const [savePackingListTrigger, { isLoading: isSavingPackingList }] = useSavePackingListMutation();

  const rawProjects = useMemo(() => projectsData?.projects || [], [projectsData]);
  const masterSubStages = useMemo(() => subStagesData?.subStages || [], [subStagesData]);
  const teamMembers = useMemo(() => teamData?.members || [], [teamData]);
  const packingLists = useMemo(() => packingListsData?.packingLists || [], [packingListsData]);

  // Packing List Builder Modal state
  const [packingModalProject, setPackingModalProject] = useState<any | null>(null);
  const [packingForm, setPackingForm] = useState<{
    packingListNumber: string;
    dispatchDate: string;
    transporterName: string;
    vehicleNumber: string;
    notes: string;
    items: Array<{
      boxNo: string;
      description: string;
      partSerialNo: string;
      qty: number;
      uom: string;
      netWeightKg: number;
      grossWeightKg: number;
      dimensions: string;
      remarks: string;
    }>;
  }>({
    packingListNumber: '',
    dispatchDate: new Date().toISOString().slice(0, 10),
    transporterName: '',
    vehicleNumber: '',
    notes: '',
    items: []
  });

  const findPackingListForProject = (project: any) =>
    packingLists.find(
      (pl: any) =>
        (pl.projectId && project?.id && pl.projectId === project.id) ||
        (pl.workOrderNumber && project?.workOrderNumber && pl.workOrderNumber === project.workOrderNumber)
    ) || null;

  // Helper: Download styled ExcelJS workbook from backend
  const triggerAuthenticatedExcelDownload = async (endpoint: string, fallbackFilename: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('mht_access_token') : null;
    const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const resp = await fetch(`/api/v1${endpoint}`, {
      method: 'GET',
      credentials: 'include',
      headers
    });
    if (!resp.ok) {
      throw new Error('Could not download Excel file');
    }
    const blob = await resp.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fallbackFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  // Download Branded Inspection Report Excel (.xlsx) via ExcelJS
  const handleDownloadInspectionExcel = async (project: any) => {
    if (!project) return;
    const targetId = project.id || project.workOrderNumber || project.projectCode;
    const safeWo = String(project.workOrderNumber || 'WO').replace(/[^A-Za-z0-9_-]/g, '_');
    try {
      await triggerAuthenticatedExcelDownload(
        `/dispatch/inspection-report/${encodeURIComponent(targetId)}/excel`,
        `Inspection_Report_${safeWo}.xlsx`
      );
      dispatch(
        addToast({
          message: `Branded Inspection Report downloaded for ${project.workOrderNumber}!`,
          type: 'success'
        })
      );
    } catch {
      dispatch(
        addToast({
          message: "We couldn't generate the inspection report right now. Please try again.",
          type: 'error'
        })
      );
    }
  };

  // Download Branded Packing List Excel (.xlsx) via ExcelJS
  const downloadPackingListExcel = async (pl: any, project: any) => {
    const targetId = pl.id || pl._id || pl.packingListNumber || project?.workOrderNumber;
    const safeWo = String(pl.workOrderNumber || pl.projectId || project?.workOrderNumber || 'WO').replace(/[^A-Za-z0-9_-]/g, '_');
    const safePl = String(pl.packingListNumber || 'PL').replace(/[^A-Za-z0-9_-]/g, '_');
    await triggerAuthenticatedExcelDownload(
      `/dispatch/packing-lists/${encodeURIComponent(targetId)}/excel`,
      `Packing_List_${safeWo}_${safePl}.xlsx`
    );
  };

  // Open Packing List Builder Modal
  const handleOpenPackingListModal = (project: any) => {
    const existing = findPackingListForProject(project);
    if (existing) {
      setPackingForm({
        packingListNumber: existing.packingListNumber || '',
        dispatchDate: existing.dispatchDate
          ? new Date(existing.dispatchDate).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10),
        transporterName: existing.transporterName || '',
        vehicleNumber: existing.vehicleNumber || '',
        notes: existing.notes || '',
        items:
          Array.isArray(existing.items) && existing.items.length > 0
            ? existing.items
            : [
                {
                  boxNo: 'BOX-01',
                  description: project.machineModel || 'Main Machine Assembly',
                  partSerialNo: project.workOrderNumber || '',
                  qty: 1,
                  uom: 'Set',
                  netWeightKg: 0,
                  grossWeightKg: 0,
                  dimensions: '',
                  remarks: ''
                }
              ]
      });
    } else {
      setPackingForm({
        packingListNumber: '',
        dispatchDate: project.targetDispatchDate
          ? new Date(project.targetDispatchDate).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10),
        transporterName: '',
        vehicleNumber: '',
        notes: '',
        items: [
          {
            boxNo: 'BOX-01',
            description: `${project.machineModel || 'Main Machine'} — Main Assembly`,
            partSerialNo: project.workOrderNumber || '',
            qty: 1,
            uom: 'Set',
            netWeightKg: 0,
            grossWeightKg: 0,
            dimensions: '',
            remarks: 'Inspected & QC Cleared'
          },
          {
            boxNo: 'BOX-02',
            description: 'Control Panel, Tool Kit, Spares & Documentation',
            partSerialNo: `${project.workOrderNumber || 'WO'}-ACC`,
            qty: 1,
            uom: 'Set',
            netWeightKg: 0,
            grossWeightKg: 0,
            dimensions: '',
            remarks: 'Keep Dry'
          }
        ]
      });
    }
    setPackingModalProject(project);
  };

  // Save Packing List to DB & Download Excel
  const handleSaveAndDownloadPackingList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!packingModalProject || packingForm.items.length === 0) return;

    try {
      const existing = findPackingListForProject(packingModalProject);
      const payload = {
        id: existing?.id || existing?._id || undefined,
        projectId: packingModalProject.workOrderNumber || packingModalProject.id,
        workOrderNumber: packingModalProject.workOrderNumber,
        customerCode: packingModalProject.customerCode || '',
        customerName: packingModalProject.customerName || '',
        machineModel: packingModalProject.machineModel || '',
        dispatchDate: packingForm.dispatchDate,
        transporterName: packingForm.transporterName,
        vehicleNumber: packingForm.vehicleNumber,
        notes: packingForm.notes,
        items: packingForm.items
      };
      const res: any = await savePackingListTrigger(payload).unwrap();
      const saved = res?.packingList || { ...payload, packingListNumber: packingForm.packingListNumber || 'PL-DRAFT' };
      await refetchPackingLists();
      await downloadPackingListExcel(saved, packingModalProject);
      dispatch(
        addToast({
          message: `All set! Packing List ${saved.packingListNumber} saved and downloaded.`,
          type: 'success'
        })
      );
      setPackingModalProject(null);
    } catch (err: any) {
      dispatch(
        addToast({
          message: err?.data?.message || "We couldn't save the packing list right now. Please try again.",
          type: 'error'
        })
      );
    }
  };

  // Distinct values helper
  const getDistinctValues = (dataset: any[], field: string): DistinctValueItem[] => {
    const map: Record<string, number> = {};
    dataset.forEach((it: any) => {
      const val = String(it[field] || '');
      if (val) map[val] = (map[val] || 0) + 1;
    });
    return Object.entries(map).map(([value, count]) => ({ value, count }));
  };

  // Enriched Projects with Dispatch Milestone & Sub-Stages
  const projectsList = useMemo(() => {
    return rawProjects.map((p: any) => {
      const milestones = p.milestones || [];
      const dispatchMilestone =
        milestones.find(
          (m: any) =>
            m.departmentModule?.toLowerCase() === 'dispatch' ||
            m.stage?.toLowerCase().includes('dispatch') ||
            m.stage?.toLowerCase().includes('trial') ||
            m.title?.toLowerCase().includes('dispatch')
        ) || milestones[0];

      const attachedSubStages = dispatchMilestone?.subStages || [];
      const completedSubStages = attachedSubStages.filter((s: any) => s.status === 'COMPLETED').length;
      const progressPercent =
        attachedSubStages.length > 0
          ? Math.round((completedSubStages / attachedSubStages.length) * 100)
          : Number(p.progressPercent || 0);

      return {
        ...p,
        workOrderNumber: p.workOrderNumber || p.projectId,
        dispatchMilestone,
        attachedSubStages,
        completedSubStages,
        progressPercent
      };
    });
  }, [rawProjects]);

  // Filtered Projects
  const filteredProjects = useMemo(() => {
    return projectsList
      .filter((p: any) => {
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const wo = (p.workOrderNumber || '').toLowerCase();
          const prj = (p.projectName || '').toLowerCase();
          const cust = (p.customerName || '').toLowerCase();
          const model = (p.machineModel || '').toLowerCase();
          if (!wo.includes(q) && !prj.includes(q) && !cust.includes(q) && !model.includes(q)) {
            return false;
          }
        }
        for (const [key, vals] of Object.entries(activeFilters)) {
          const itemVal = String(p[key] || '');
          if (!vals.includes(itemVal)) return false;
        }
        return true;
      })
      .sort((a: any, b: any) => {
        const valA = a[sortField];
        const valB = b[sortField];
        if (typeof valA === 'string') {
          return sortDir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        return sortDir === 'asc' ? (valA || 0) - (valB || 0) : (valB || 0) - (valA || 0);
      });
  }, [projectsList, searchTerm, activeFilters, sortField, sortDir]);

  // Handle Adding Sub-Stage to Project
  const handleAddSubStage = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!selectedProject) return;
    const targetMilestoneId =
      selectedProject.dispatchMilestone?.id || `auto-dispatch-${selectedProject.id}`;

    const masterMatch = masterSubStages.find((m: any) => m.id === selectedMasterSubStageId);
    const titleToUse = customTitle.trim() || masterMatch?.subStageName || masterMatch?.name;

    if (!titleToUse) {
      setFormError('Please select a master sub-stage or enter a custom title.');
      return;
    }

    const assignedMember = teamMembers.find((m: any) => (m.id || m._id) === assignedInspectorId);

    try {
      await addSubStageTrigger({
        id: targetMilestoneId,
        milestoneId: targetMilestoneId,
        projectId: selectedProject.id,
        departmentModule: 'dispatch',
        subStageCode: masterMatch?.subStageCode || 'DSP-SS',
        title: titleToUse,
        name: titleToUse,
        assignedToUserId: assignedMember ? assignedMember.id || assignedMember._id : undefined,
        assignedToUserName: assignedMember ? assignedMember.fullName : undefined,
        assignedToUserEmail: assignedMember ? assignedMember.email : undefined,
        assignedUserId: assignedMember ? assignedMember.id || assignedMember._id : undefined,
        assignedUserName: assignedMember ? assignedMember.fullName : undefined,
        technicianName: assignedMember ? assignedMember.fullName : undefined,
        standardDays: masterMatch?.standardDays || 3,
        weightPercent: masterMatch?.weightPercent || 10,
        estimatedHours: Number(estimatedHours) || 12,
        targetEndDate: targetEndDate || undefined,
        status: 'NOT_STARTED'
      }).unwrap();

      dispatch(
        addToast({
          title: 'Sub-Stage Attached',
          message: `All set! ${titleToUse} attached to ${selectedProject.workOrderNumber}.`,
          type: 'success'
        })
      );

      setIsAddModalOpen(false);
      setSelectedMasterSubStageId('');
      setCustomTitle('');
      setAssignedInspectorId('');
      setTargetEndDate('');
      refetchProjects();
    } catch (err: any) {
      setFormError(err?.data?.message || 'Could not attach sub-stage. Please try again.');
    }
  };

  // Handle Status Update of an attached sub-stage
  const handleToggleSubStageStatus = async (subStage: any, currentStatus: string) => {
    if (!selectedProject || !selectedProject.dispatchMilestone) return;
    const nextStatus = currentStatus === 'COMPLETED' ? 'IN_PROGRESS' : 'COMPLETED';

    try {
      await updateSubStageTrigger({
        subStageId: subStage.id,
        status: nextStatus,
        completionPercent: nextStatus === 'COMPLETED' ? 100 : 50,
        actualCompletionDate: nextStatus === 'COMPLETED' ? new Date().toISOString() : null
      }).unwrap();

      dispatch(
        addToast({
          title: 'Status Updated',
          message: `Stage updated to ${nextStatus}.`,
          type: 'success'
        })
      );
      refetchProjects();
    } catch (err: any) {
      dispatch(
        addToast({
          title: 'Update Failed',
          message: err?.data?.message || 'Could not update status.',
          type: 'error'
        })
      );
    }
  };

  // Handle Delete attached Sub-Stage
  const handleDeleteSubStage = async (subStageId: string) => {
    if (!selectedProject || !selectedProject.dispatchMilestone) return;

    try {
      await deleteSubStageTrigger(subStageId).unwrap();

      dispatch(
        addToast({
          title: 'Stage Removed',
          message: 'Inspection sub-stage removed from Work Order.',
          type: 'success'
        })
      );
      refetchProjects();
    } catch (err: any) {
      dispatch(
        addToast({
          title: 'Delete Failed',
          message: err?.data?.message || 'Could not delete sub-stage.',
          type: 'error'
        })
      );
    }
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setActiveFilters({});
  };

  const hasActiveFilters = Boolean(searchTerm.trim() || Object.keys(activeFilters).length > 0);

  // Keep open Manage Stages modal synced with live refetched projectsList
  useEffect(() => {
    if (!selectedProject) return;
    const latest = projectsList.find((p: any) => p.id === selectedProject.id);
    if (latest && latest !== selectedProject) {
      setSelectedProject(latest);
    }
  }, [projectsList, selectedProject]);

  return (
    <div className="space-y-6 pb-20">
      <WorkOrderRevisionAlertBanner moduleKey="dispatch" projects={projectsList} />
      <BomRevisionAlertBanner moduleKey="dispatch" />
      {/* Top Sub-Tab Navigation Bar (Left-Aligned Pure Button-Type Tabs — Matching Production) */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
        <div className="inline-flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          <Link
            href="/dispatch/projects/work-orders"
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
              currentSubTab === 'work-orders'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <FolderGit2 className="w-3.5 h-3.5" />
            <span>Work Orders ({projectsList.length})</span>
          </Link>
          <Link
            href="/dispatch/projects/kanban"
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
              currentSubTab === 'kanban'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <Kanban className="w-3.5 h-3.5" />
            <span>Kanban Board</span>
          </Link>
          <Link
            href="/dispatch/projects/gantt"
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
              currentSubTab === 'gantt'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            <span>Gantt Chart</span>
          </Link>
        </div>
      </div>

      {/* SUB-TAB 1: WORK ORDERS & SUB-STAGES LIST */}
      {currentSubTab === 'work-orders' && (
        <div className="space-y-4">
          {/* Table Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search Work Order, Project, Customer or Machine..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-9 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {hasActiveFilters && (
                <button
                  onClick={handleResetFilters}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs">
            <TablePagination
              position="top"
              page={page}
              pageSize={pageSize}
              total={filteredProjects.length}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              itemLabel="work orders"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3.5 w-12 text-center">#</th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Work Order No."
                        columnKey="workOrderNumber"
                        distinctValues={getDistinctValues(projectsList, 'workOrderNumber')}
                        selectedValues={activeFilters['workOrderNumber']}
                        onFilterChange={(vals) =>
                          setActiveFilters((prev) => {
                            const next = { ...prev };
                            if (!vals || vals.length === 0) delete next['workOrderNumber'];
                            else next['workOrderNumber'] = vals;
                            return next;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Project Name"
                        columnKey="projectName"
                        distinctValues={getDistinctValues(projectsList, 'projectName')}
                        selectedValues={activeFilters['projectName']}
                        onFilterChange={(vals) =>
                          setActiveFilters((prev) => {
                            const next = { ...prev };
                            if (!vals || vals.length === 0) delete next['projectName'];
                            else next['projectName'] = vals;
                            return next;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Customer"
                        columnKey="customerName"
                        distinctValues={getDistinctValues(projectsList, 'customerName')}
                        selectedValues={activeFilters['customerName']}
                        onFilterChange={(vals) =>
                          setActiveFilters((prev) => {
                            const next = { ...prev };
                            if (!vals || vals.length === 0) delete next['customerName'];
                            else next['customerName'] = vals;
                            return next;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Machine Model"
                        columnKey="machineModel"
                        distinctValues={getDistinctValues(projectsList, 'machineModel')}
                        selectedValues={activeFilters['machineModel']}
                        onFilterChange={(vals) =>
                          setActiveFilters((prev) => {
                            const next = { ...prev };
                            if (!vals || vals.length === 0) delete next['machineModel'];
                            else next['machineModel'] = vals;
                            return next;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">Attached Stages</th>
                    <th className="px-4 py-3.5 w-36">Progress</th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Status"
                        columnKey="status"
                        distinctValues={getDistinctValues(projectsList, 'status')}
                        selectedValues={activeFilters['status']}
                        onFilterChange={(vals) =>
                          setActiveFilters((prev) => {
                            const next = { ...prev };
                            if (!vals || vals.length === 0) delete next['status'];
                            else next['status'] = vals;
                            return next;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5 text-right w-32">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoadingProjects ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                        Loading inspection projects...
                      </td>
                    </tr>
                  ) : filteredProjects.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-16 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Truck className="w-8 h-8 text-slate-300" />
                          <p className="text-xs font-bold text-slate-700">No projects found</p>
                          <p className="text-[11px] text-slate-400">
                            Approved Work Orders entering trials or dispatch will appear here automatically.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredProjects
                      .slice((page - 1) * pageSize, page * pageSize)
                      .map((p: any, idx: number) => {
                      const stagesCount = p.attachedSubStages.length;
                      const doneCount = p.completedSubStages;

                      return (
                        <tr
                          key={p.id}
                          onDoubleClick={() => setSelectedProject(p)}
                          title="Double-click row to preview Work Order"
                          className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                        >
                          <td className="px-4 py-3.5 text-center text-slate-400 font-mono text-[11px]">
                            {(page - 1) * pageSize + idx + 1}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                onClick={() => setSelectedProject(p)}
                                className="font-mono font-bold text-orange-600 hover:underline bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md text-[11px]"
                              >
                                {p.workOrderNumber}
                              </button>
                              <WorkOrderRevisionBadge project={p} moduleKey="dispatch" />
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="font-bold text-slate-900 block">{p.projectName}</span>
                            {p.customerPoNumber && (
                              <span className="text-[10px] text-slate-400 block mt-0.5">
                                PO: {p.customerPoNumber}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-medium text-slate-700">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {(p as any).customerCode && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold shrink-0">
                                  {(p as any).customerCode}
                                </span>
                              )}
                              <span>{p.customerName}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-medium text-slate-600">{p.machineModel}</td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              <Workflow className="w-3 h-3 text-orange-500" />
                              {doneCount} / {stagesCount} Stages
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    p.progressPercent >= 100
                                      ? 'bg-emerald-500'
                                      : p.progressPercent > 0
                                      ? 'bg-orange-500'
                                      : 'bg-slate-300'
                                  }`}
                                  style={{ width: `${p.progressPercent}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-bold text-slate-700 w-8 text-right">
                                {p.progressPercent}%
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              {p.status}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                            {(() => {
                              const isInspectionComplete =
                                p.attachedSubStages.length > 0 && p.progressPercent >= 100;
                              const existingPl = findPackingListForProject(p);
                              return (
                                <div className="inline-flex items-center justify-end gap-1.5 flex-nowrap whitespace-nowrap">
                                  <Link
                                    href={`/dispatch/projects/kanban?projectId=${encodeURIComponent(
                                      p.id || p.workOrderNumber || p.projectId
                                    )}`}
                                    className="p-1.5 rounded-xl border border-sky-200 bg-sky-50/70 hover:bg-sky-100 text-sky-700 transition-colors shadow-2xs shrink-0"
                                    title={`Open Kanban Board (${p.workOrderNumber || p.projectId})`}
                                  >
                                    <Kanban size={14} />
                                  </Link>
                                  <Link
                                    href={`/dispatch/projects/gantt?projectId=${encodeURIComponent(
                                      p.id || p.workOrderNumber || p.projectId
                                    )}`}
                                    className="p-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 transition-colors shadow-2xs shrink-0"
                                    title={`Open Gantt Chart (${p.workOrderNumber || p.projectId})`}
                                  >
                                    <CalendarCheck size={14} />
                                  </Link>
                                  <button
                                    type="button"
                                    disabled={!isInspectionComplete}
                                    onClick={() => handleDownloadInspectionExcel(p)}
                                    className={`p-1.5 rounded-xl border transition-colors shadow-2xs shrink-0 ${
                                      isInspectionComplete
                                        ? 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 cursor-pointer'
                                        : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                                    }`}
                                    title={
                                      isInspectionComplete
                                        ? `Download Inspection Report Excel (${p.workOrderNumber})`
                                        : 'Complete 100% of inspection sub-stages to download Inspection Report Excel'
                                    }
                                  >
                                    <FileSpreadsheet size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!isInspectionComplete}
                                    onClick={() => handleOpenPackingListModal(p)}
                                    className={`p-1.5 rounded-xl border transition-colors shadow-2xs shrink-0 ${
                                      isInspectionComplete
                                        ? existingPl
                                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 cursor-pointer'
                                          : 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200 cursor-pointer'
                                        : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                                    }`}
                                    title={
                                      isInspectionComplete
                                        ? existingPl
                                          ? `Open / Download Packing List (${existingPl.packingListNumber})`
                                          : 'Generate Packing List & Download Excel'
                                        : 'Complete 100% of inspection sub-stages to generate Packing List'
                                    }
                                  >
                                    <Package size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedProject(p)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-orange-600 hover:text-white bg-orange-50 hover:bg-orange-500 border border-orange-200 rounded-xl transition-all shadow-2xs cursor-pointer"
                                  >
                                    <Workflow className="w-3.5 h-3.5" />
                                    <span>Manage Stages</span>
                                  </button>
                                </div>
                              );
                            })()}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              position="bottom"
              page={page}
              pageSize={pageSize}
              total={filteredProjects.length}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              itemLabel="work orders"
            />
          </div>
        </div>
      )}

      {/* SUB-TAB 2: KANBAN BOARD */}
      {currentSubTab === 'kanban' && <DispatchKanbanTab />}

      {/* SUB-TAB 3: GANTT CHART */}
      {currentSubTab === 'gantt' && <DispatchGanttTab />}

      {/* DRAWER / MODAL: MANAGE WORK ORDER SUB-STAGES */}
      {selectedProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col">
            {/* Crisp White Header with Amber Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Workflow className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                    Inspection Sub-Stages — {selectedProject.workOrderNumber}
                  </h2>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {selectedProject.attachedSubStages.length > 0 && selectedProject.progressPercent >= 100 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleDownloadInspectionExcel(selectedProject)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl shadow-2xs transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Inspection Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenPackingListModal(selectedProject)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl shadow-2xs transition-colors cursor-pointer"
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>Generate Packing List</span>
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    setIsAddModalOpen(true);
                    setFormError('');
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Attach Sub-Stage</span>
                </button>
                <button
                  onClick={() => setSelectedProject(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Sub-Tab Bar */}
            <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setModalTab('stages')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  modalTab === 'stages'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                Inspection Sub-Stages
              </button>
              <button
                type="button"
                onClick={() => setModalTab('tech-spec')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  modalTab === 'tech-spec'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <span>Technical Specification</span>
                {(selectedProject.revisions?.length || 0) > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      modalTab === 'tech-spec' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {selectedProject.currentRevision || 'REV'}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setModalTab('bom-changes')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  modalTab === 'bom-changes'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <span>BOM Changes</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {modalTab === 'tech-spec' ? (
                <WorkOrderTechSpecTab project={selectedProject} moduleKey="dispatch" />
              ) : modalTab === 'bom-changes' ? (
                <WorkOrderBomChangesTab
                  projectId={selectedProject.projectId || selectedProject.workOrderNumber}
                  moduleKey="dispatch"
                />
              ) : (
                <>
              {/* Project Metadata Banner */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Work Order</p>
                  <p className="font-mono font-bold text-orange-600 mt-0.5">{selectedProject.workOrderNumber}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Customer</p>
                  <p className="font-semibold text-slate-800 mt-0.5">{selectedProject.customerName}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Machine Model</p>
                  <p className="font-semibold text-slate-800 mt-0.5">{selectedProject.machineModel}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Target Dispatch</p>
                  <p className="font-semibold text-slate-800 mt-0.5">
                    {selectedProject.targetDispatchDate
                      ? new Date(selectedProject.targetDispatchDate).toLocaleDateString()
                      : '—'}
                  </p>
                </div>
              </div>

              {/* Sub-Stages Checklist Table */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Attached Inspection Sub-Stages ({selectedProject.attachedSubStages.length})
                  </h3>
                  <span className="text-xs font-bold text-orange-600">
                    {selectedProject.completedSubStages} of {selectedProject.attachedSubStages.length} Completed
                  </span>
                </div>

                {selectedProject.attachedSubStages.length === 0 ? (
                  <div className="p-12 text-center border-2 border-dashed border-slate-200 rounded-xl space-y-3">
                    <Workflow className="w-8 h-8 text-slate-300 mx-auto" />
                    <div>
                      <h4 className="text-xs font-bold text-slate-800">No sub-stages attached to this Work Order</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Click "Attach Sub-Stage" to select inspection checkpoints (e.g. Dry Run, Electrical Safety, PDI, Gate Pass).
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setIsAddModalOpen(true);
                        setFormError('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Attach Sub-Stage</span>
                    </button>
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase border-b border-slate-200">
                        <tr>
                          <th className="px-3.5 py-2.5 w-10 text-center">#</th>
                          <th className="px-3.5 py-2.5">Code</th>
                          <th className="px-3.5 py-2.5">Sub-Stage Name</th>
                          <th className="px-3.5 py-2.5">Inspector Assigned</th>
                          <th className="px-3.5 py-2.5">Days</th>
                          <th className="px-3.5 py-2.5">Status</th>
                          <th className="px-3.5 py-2.5 text-right w-24">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedProject.attachedSubStages.map((s: any, sIdx: number) => {
                          const isDone = s.status === 'COMPLETED';

                          return (
                            <tr key={s.id || sIdx} className="hover:bg-slate-50/70 transition-colors">
                              <td className="px-3.5 py-2.5 text-center text-slate-400 font-mono text-[11px]">
                                {sIdx + 1}
                              </td>
                              <td className="px-3.5 py-2.5">
                                <span className="font-mono font-bold text-orange-600 bg-orange-50 border border-orange-200 px-1.5 py-0.5 rounded-md text-[10px]">
                                  {s.subStageCode || 'DSP-SS'}
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5">
                                <span className={`font-bold block ${isDone ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                                  {s.title || s.subStageName}
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 font-medium text-slate-700">
                                {s.assignedToUserName || s.technicianName || '—'}
                              </td>
                              <td className="px-3.5 py-2.5 font-semibold text-slate-600">
                                {s.standardDays || 3} days
                              </td>
                              <td className="px-3.5 py-2.5">
                                <button
                                  onClick={() => handleToggleSubStageStatus(s, s.status)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                                    isDone
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                      : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                                  }`}
                                >
                                  <CheckCircle2 className={`w-3 h-3 ${isDone ? 'text-emerald-600' : 'text-slate-400'}`} />
                                  <span>{isDone ? 'Completed' : 'Mark Done'}</span>
                                </button>
                              </td>
                              <td className="px-3.5 py-2.5 text-right">
                                <button
                                  onClick={() => handleDeleteSubStage(s.id)}
                                  title="Remove Sub-Stage"
                                  className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ATTACH SUB-STAGE TO WORK ORDER */}
      {isAddModalOpen && selectedProject && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Header Ribbon */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Workflow className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 tracking-tight">Attach Inspection Sub-Stage</h2>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleAddSubStage} className="p-6 pb-28 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Select Master Sub-Stage
                </label>
                <SmartSelect
                  value={selectedMasterSubStageId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedMasterSubStageId(id);
                    const match = masterSubStages.find((m: any) => m.id === id);
                    if (match) {
                      setCustomTitle(match.subStageName || match.name);
                    }
                  }}
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                >
                  <option value="">-- Choose from Master Sub-Stages --</option>
                  {masterSubStages.map((m: any) => (
                    <option key={m.id} value={m.id}>
                      {m.subStageCode} — {m.subStageName || m.name} ({m.standardDays} days)
                    </option>
                  ))}
                </SmartSelect>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Sub-Stage Title / Checkpoint <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Electrical Safety & Insulation Test"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Assign Inspector / Lead
                </label>
                <SmartSelect
                  value={assignedInspectorId}
                  onChange={(e) => setAssignedInspectorId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                >
                  <option value="">-- Unassigned --</option>
                  {teamMembers.map((m: any) => (
                    <option key={m.id || m._id} value={m.id || m._id}>
                      {m.fullName} ({m.designation})
                    </option>
                  ))}
                </SmartSelect>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Estimated Hours
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Target End Date
                  </label>
                  <input
                    type="date"
                    value={targetEndDate}
                    onChange={(e) => setTargetEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:border-orange-500"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingSubStage}
                  className="px-5 py-2 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs transition-colors disabled:opacity-50"
                >
                  {isAddingSubStage ? 'Attaching...' : 'Attach Sub-Stage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* MODAL: PACKING LIST BUILDER & EXCEL GENERATOR */}
      {packingModalProject && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl xl:max-w-6xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" />
                </div>
                <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                  {packingForm.packingListNumber
                    ? `Packing List — ${packingForm.packingListNumber} (${packingModalProject.workOrderNumber})`
                    : `Generate Packing List — ${packingModalProject.workOrderNumber}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPackingModalProject(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAndDownloadPackingList} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
                {/* Work Order & Transport Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">Customer</div>
                    <div className="font-bold text-slate-900 mt-1">
                      {formatCustomerLabel(packingModalProject.customerCode, packingModalProject.customerName) ||
                        packingModalProject.customerName}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">Machine Model</div>
                    <div className="font-bold text-slate-900 mt-1">{packingModalProject.machineModel || '—'}</div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Dispatch Date</label>
                    <input
                      type="date"
                      value={packingForm.dispatchDate}
                      onChange={(e) => setPackingForm({ ...packingForm, dispatchDate: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Transporter</label>
                    <input
                      type="text"
                      placeholder="Transporter name"
                      value={packingForm.transporterName}
                      onChange={(e) => setPackingForm({ ...packingForm, transporterName: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Vehicle No.</label>
                    <input
                      type="text"
                      placeholder="MH-12-XX-0000"
                      value={packingForm.vehicleNumber}
                      onChange={(e) => setPackingForm({ ...packingForm, vehicleNumber: e.target.value.toUpperCase() })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
                    />
                  </div>
                </div>

                {/* Crate / Package Line Items */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      Packed Crates &amp; Items ({packingForm.items.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPackingForm((prev) => ({
                          ...prev,
                          items: [
                            ...prev.items,
                            {
                              boxNo: `BOX-0${prev.items.length + 1}`,
                              description: '',
                              partSerialNo: '',
                              qty: 1,
                              uom: 'Nos',
                              netWeightKg: 0,
                              grossWeightKg: 0,
                              dimensions: '',
                              remarks: ''
                            }
                          ]
                        }))
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-xs font-bold cursor-pointer"
                    >
                      <Plus size={13} />
                      <span>Add Crate / Item</span>
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500">
                        <tr>
                          <th className="py-2 px-2.5 w-28">Crate / Box</th>
                          <th className="py-2 px-2.5 min-w-[210px]">Item Description</th>
                          <th className="py-2 px-2.5 w-32">Part / Serial No.</th>
                          <th className="py-2 px-2.5 w-16 text-right">Qty</th>
                          <th className="py-2 px-2.5 w-16">UOM</th>
                          <th className="py-2 px-2.5 w-24 text-right">Net Wt (kg)</th>
                          <th className="py-2 px-2.5 w-24 text-right">Gross Wt (kg)</th>
                          <th className="py-2 px-2.5 w-32">Dimensions</th>
                          <th className="py-2 px-2.5 w-32">Remarks</th>
                          <th className="py-2 px-2 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {packingForm.items.map((it, idx) => (
                          <tr key={idx}>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={it.boxNo}
                                onChange={(e) =>
                                  setPackingForm((prev) => ({
                                    ...prev,
                                    items: prev.items.map((x, i) => (i === idx ? { ...x, boxNo: e.target.value } : x))
                                  }))
                                }
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 font-mono font-bold text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                required
                                value={it.description}
                                onChange={(e) =>
                                  setPackingForm((prev) => ({
                                    ...prev,
                                    items: prev.items.map((x, i) =>
                                      i === idx ? { ...x, description: e.target.value } : x
                                    )
                                  }))
                                }
                                placeholder="Item description"
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={it.partSerialNo}
                                onChange={(e) =>
                                  setPackingForm((prev) => ({
                                    ...prev,
                                    items: prev.items.map((x, i) =>
                                      i === idx ? { ...x, partSerialNo: e.target.value } : x
                                    )
                                  }))
                                }
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 font-mono text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="1"
                                value={it.qty}
                                onChange={(e) =>
                                  setPackingForm((prev) => ({
                                    ...prev,
                                    items: prev.items.map((x, i) =>
                                      i === idx ? { ...x, qty: Number(e.target.value) || 1 } : x
                                    )
                                  }))
                                }
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 text-right font-mono font-bold text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={it.uom}
                                onChange={(e) =>
                                  setPackingForm((prev) => ({
                                    ...prev,
                                    items: prev.items.map((x, i) => (i === idx ? { ...x, uom: e.target.value } : x))
                                  }))
                                }
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 font-mono text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={it.netWeightKg}
                                onChange={(e) =>
                                  setPackingForm((prev) => ({
                                    ...prev,
                                    items: prev.items.map((x, i) =>
                                      i === idx ? { ...x, netWeightKg: Number(e.target.value) || 0 } : x
                                    )
                                  }))
                                }
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 text-right font-mono text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={it.grossWeightKg}
                                onChange={(e) =>
                                  setPackingForm((prev) => ({
                                    ...prev,
                                    items: prev.items.map((x, i) =>
                                      i === idx ? { ...x, grossWeightKg: Number(e.target.value) || 0 } : x
                                    )
                                  }))
                                }
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 text-right font-mono text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                placeholder="L×W×H cm"
                                value={it.dimensions}
                                onChange={(e) =>
                                  setPackingForm((prev) => ({
                                    ...prev,
                                    items: prev.items.map((x, i) =>
                                      i === idx ? { ...x, dimensions: e.target.value } : x
                                    )
                                  }))
                                }
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={it.remarks}
                                onChange={(e) =>
                                  setPackingForm((prev) => ({
                                    ...prev,
                                    items: prev.items.map((x, i) => (i === idx ? { ...x, remarks: e.target.value } : x))
                                  }))
                                }
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 text-xs"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setPackingForm((prev) => ({
                                    ...prev,
                                    items: prev.items.filter((_, i) => i !== idx)
                                  }))
                                }
                                className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Live Totals & Notes */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Dispatch &amp; Handling Notes
                    </label>
                    <textarea
                      rows={2}
                      value={packingForm.notes}
                      onChange={(e) => setPackingForm({ ...packingForm, notes: e.target.value })}
                      placeholder="Fragile / Keep Dry / Crane lifting instructions..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Packages</div>
                      <div className="text-base font-extrabold font-mono text-slate-900 mt-0.5">
                        {Math.max(
                          1,
                          new Set(packingForm.items.map((i) => i.boxNo).filter(Boolean)).size ||
                            packingForm.items.length
                        )}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Net Wt (kg)</div>
                      <div className="text-base font-extrabold font-mono text-slate-900 mt-0.5">
                        {packingForm.items.reduce((s, i) => s + (Number(i.netWeightKg) || 0), 0)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                      <div className="text-[10px] font-bold uppercase text-emerald-700">Gross Wt (kg)</div>
                      <div className="text-base font-extrabold font-mono text-emerald-800 mt-0.5">
                        {packingForm.items.reduce((s, i) => s + (Number(i.grossWeightKg) || 0), 0)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPackingModalProject(null)}
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPackingList || packingForm.items.length === 0}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-xs shadow-orange-500/20 cursor-pointer disabled:opacity-50"
                >
                  <Download size={14} />
                  <span>{isSavingPackingList ? 'Saving...' : 'Save & Download Packing List Excel'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
