'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  FolderGit2,
  Kanban,
  CalendarCheck,
  Search,
  RotateCcw,
  Plus,
  X,
  CheckCircle2,
  Clock,
  Layers,
  Trash2,
  UserCheck,
  Calendar,
  ArrowRight,
  FileText
} from 'lucide-react';
import { useAppDispatch } from '../../store/hooks';
import { addToast } from '../../store/uiSlice';
import {
  useGetProjectsQuery,
  useGetDepartmentUsersQuery,
  useGetSubStageMastersQuery,
  useUpdateMilestoneStatusMutation,
  useAddSubStageToMilestoneMutation,
  useUpdateSubStageMutation,
  useDeleteSubStageMutation
} from '../../modules/project-setup/api/projectApi';
import ExcelColumnFilter, { DistinctValueItem } from './ExcelColumnFilter';
import TablePagination from './TablePagination';
import SmartSelect from './SmartSelect';
import WorkOrderRevisionAlertBanner, { WorkOrderRevisionBadge } from './WorkOrderRevisionAlertBanner';
import BomRevisionAlertBanner from './BomRevisionAlertBanner';
import WorkOrderTechSpecTab from './WorkOrderTechSpecTab';
import WorkOrderBomChangesTab from './WorkOrderBomChangesTab';
import { formatCustomerLabel } from '../../utils/customerDisplay';

export type DeptProjectsSubTab = 'work-orders' | 'kanban' | 'gantt';

interface DepartmentStageProjectsTabProps {
  departmentModule: 'store' | 'quality';
  departmentLabel: string;
  basePath: string;
  initialSubTab?: DeptProjectsSubTab;
}

const formatDateShort = (dateStr?: string | null) => {
  if (!dateStr) return 'TBD';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'TBD';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const getStatusBadgeStyle = (status?: string) => {
  const s = String(status || 'NOT_STARTED').toUpperCase();
  if (s === 'COMPLETED') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (s === 'IN_PROGRESS') return 'bg-orange-50 text-orange-700 border-orange-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
};

export default function DepartmentStageProjectsTab({
  departmentModule,
  departmentLabel,
  basePath,
  initialSubTab
}: DepartmentStageProjectsTabProps) {
  const dispatch = useAppDispatch();
  const pathname = usePathname();

  const currentSubTab: DeptProjectsSubTab =
    initialSubTab ||
    (pathname?.endsWith('/kanban')
      ? 'kanban'
      : pathname?.endsWith('/gantt')
      ? 'gantt'
      : 'work-orders');

  // Search, Filter & Default Newest-First Sort
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [activeFilters, setActiveFilters] = useState<Record<string, string[]>>({});
  const [sortField, setSortField] = useState<string>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Kanban Work Order filter
  const [kanbanProjectFilter, setKanbanProjectFilter] = useState('ALL');

  // Selected Work Order Modal
  const [selectedProject, setSelectedProject] = useState<any | null>(null);
  const [modalTab, setModalTab] = useState<'stages' | 'tech-spec' | 'bom-changes'>('stages');

  // Attach Sub-Stage Modal
  const [isAddSubStageOpen, setIsAddSubStageOpen] = useState(false);
  const [selectedMasterSubStageId, setSelectedMasterSubStageId] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [assignedUserId, setAssignedUserId] = useState('');
  const [targetEndDate, setTargetEndDate] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('8');

  // Queries & Mutations
  const {
    data: projectsData,
    isLoading: isLoadingProjects,
    refetch: refetchProjects
  } = useGetProjectsQuery({ departmentModule });
  const { data: deptUsersData } = useGetDepartmentUsersQuery();
  const { data: subStageMastersData } = useGetSubStageMastersQuery({ departmentModule });

  const [updateMilestoneStatus, { isLoading: isUpdatingMilestone }] = useUpdateMilestoneStatusMutation();
  const [addSubStage, { isLoading: isAddingSubStage }] = useAddSubStageToMilestoneMutation();
  const [updateSubStage] = useUpdateSubStageMutation();
  const [deleteSubStage] = useDeleteSubStageMutation();

  const rawProjects = useMemo(() => projectsData?.projects || [], [projectsData]);
  const deptUsers = useMemo(() => deptUsersData?.users || [], [deptUsersData]);
  const masterSubStages = useMemo(() => subStageMastersData?.subStages || [], [subStageMastersData]);

  // Normalize projects with their department milestone & sub-stages
  const projectsList = useMemo(() => {
    return rawProjects.map((proj: any) => {
      const milestones = Array.isArray(proj.milestones) ? proj.milestones : [];
      const deptMilestone =
        milestones.find(
          (m: any) =>
            String(m.departmentModule || '').toLowerCase() === departmentModule ||
            String(m.stageCode || '').toLowerCase().includes(departmentModule) ||
            String(m.title || '').toLowerCase().includes(departmentModule)
        ) || milestones[0] || null;

      const subStages = Array.isArray(deptMilestone?.subStages) ? deptMilestone.subStages : [];
      const completedCount = subStages.filter((s: any) => s.status === 'COMPLETED').length;
      const totalSubStages = subStages.length;
      const progressPercent =
        totalSubStages > 0
          ? Math.round((completedCount / totalSubStages) * 100)
          : deptMilestone?.status === 'COMPLETED'
          ? 100
          : deptMilestone?.status === 'IN_PROGRESS'
          ? 50
          : 0;

      return {
        ...proj,
        deptMilestone,
        deptStageStatus: deptMilestone?.status || 'NOT_STARTED',
        deptStageTitle: deptMilestone?.title || `${departmentLabel} Stage`,
        deptTargetDate: deptMilestone?.projectedDate || deptMilestone?.baselineDate || proj.deliveryCommitmentDate,
        attachedSubStages: subStages,
        completedCount,
        totalSubStages,
        progressPercent
      };
    });
  }, [rawProjects, departmentModule, departmentLabel]);

  // Keep selectedProject synchronized after live updates
  useEffect(() => {
    if (!selectedProject) return;
    const latest = projectsList.find(
      (p: any) => p.id === selectedProject.id || p.workOrderNumber === selectedProject.workOrderNumber
    );
    if (latest && latest !== selectedProject) {
      setSelectedProject(latest);
    }
  }, [projectsList, selectedProject]);

  // Distinct values for ExcelColumnFilter
  const getDistinctValues = (field: string): DistinctValueItem[] => {
    const map: Record<string, number> = {};
    projectsList.forEach((it: any) => {
      const val = String(it[field] || '(Blanks)');
      map[val] = (map[val] || 0) + 1;
    });
    return Object.entries(map)
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  };

  const handleFilterChange = (colKey: string, values: string[] | null) => {
    setActiveFilters((prev) => {
      const next = { ...prev };
      if (!values || values.length === 0) delete next[colKey];
      else next[colKey] = values;
      return next;
    });
  };

  const filteredProjects = useMemo(() => {
    return projectsList
      .filter((p: any) => {
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const match =
            String(p.workOrderNumber || '').toLowerCase().includes(q) ||
            String(p.orderType || '').toLowerCase().includes(q) ||
            String(p.customerCode || '').toLowerCase().includes(q) ||
            String(p.customerName || '').toLowerCase().includes(q) ||
            String(p.machineModel || '').toLowerCase().includes(q) ||
            String(p.deptStageTitle || '').toLowerCase().includes(q);
          if (!match) return false;
        }
        for (const [key, vals] of Object.entries(activeFilters)) {
          const v = String(p[key] || '(Blanks)');
          if (!vals.includes(v)) return false;
        }
        return true;
      })
      .sort((a: any, b: any) => {
        if (sortField === 'createdAt') {
          const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return sortDir === 'asc' ? ta - tb : tb - ta;
        }
        const va = String(a[sortField] || '').toLowerCase();
        const vb = String(b[sortField] || '').toLowerCase();
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      });
  }, [projectsList, searchTerm, activeFilters, sortField, sortDir]);

  const hasActiveFilters = Boolean(searchTerm.trim() || Object.keys(activeFilters).length > 0);

  const handleResetFilters = () => {
    setSearchTerm('');
    setActiveFilters({});
    setSortField('createdAt');
    setSortDir('desc');
  };

  const handleChangeMilestoneStatus = async (milestoneId: string, nextStatus: string) => {
    if (!milestoneId) return;
    try {
      await updateMilestoneStatus({ id: milestoneId, status: nextStatus }).unwrap();
      refetchProjects();
      dispatch(
        addToast({
          type: 'success',
          message: `All set! ${departmentLabel} stage moved to ${nextStatus.replace(/_/g, ' ')}.`
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'We could not update stage status right now.'
        })
      );
    }
  };

  const handleAttachSubStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject?.deptMilestone?.id) {
      dispatch(addToast({ type: 'warning', message: 'No assigned milestone found for this Work Order.' }));
      return;
    }
    const masterMatch = masterSubStages.find((m: any) => m.id === selectedMasterSubStageId);
    const titleToUse = customTitle.trim() || masterMatch?.title || '';
    if (!titleToUse) {
      dispatch(addToast({ type: 'warning', message: 'Please pick a sub-stage or enter a title.' }));
      return;
    }

    const userMatch = deptUsers.find((u: any) => (u.id || u._id) === assignedUserId);
    const userName = userMatch
      ? `${userMatch.firstName || ''} ${userMatch.lastName || ''}`.trim() || userMatch.name || userMatch.email
      : '';

    try {
      await addSubStage({
        id: selectedProject.deptMilestone.id,
        title: titleToUse,
        subStageCode:
          masterMatch?.subStageCode ||
          `${departmentModule.toUpperCase()}-${Date.now().toString().slice(-4)}`,
        assignedToUserId: assignedUserId || undefined,
        assignedToUserName: userName || undefined,
        targetEndDate: targetEndDate || undefined,
        estimatedHours: Number(estimatedHours) || 8
      }).unwrap();

      setIsAddSubStageOpen(false);
      setSelectedMasterSubStageId('');
      setCustomTitle('');
      setAssignedUserId('');
      setTargetEndDate('');
      setEstimatedHours('8');
      refetchProjects();
      dispatch(
        addToast({
          type: 'success',
          message: `All set! "${titleToUse}" attached to ${selectedProject.workOrderNumber}.`
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'We could not attach this sub-stage right now.'
        })
      );
    }
  };

  const handleToggleSubStageStatus = async (subStageId: string, nextStatus: string) => {
    try {
      await updateSubStage({ subStageId, status: nextStatus }).unwrap();
      refetchProjects();
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'We could not update sub-stage status right now.'
        })
      );
    }
  };

  const handleRemoveSubStage = async (subStageId: string) => {
    try {
      await deleteSubStage(subStageId).unwrap();
      refetchProjects();
      dispatch(addToast({ type: 'success', message: 'Sub-stage removed.' }));
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'We could not remove this sub-stage right now.'
        })
      );
    }
  };

  // Kanban cards (all sub-stages if present, else the department stage itself)
  const kanbanCards = useMemo(() => {
    const cards: any[] = [];
    projectsList.forEach((p: any) => {
      if (kanbanProjectFilter !== 'ALL' && p.workOrderNumber !== kanbanProjectFilter) return;
      if (p.attachedSubStages.length > 0) {
        p.attachedSubStages.forEach((ss: any) => {
          cards.push({
            kind: 'SUBSTAGE',
            id: ss.id,
            title: ss.title,
            code: ss.subStageCode,
            status: ss.status || 'NOT_STARTED',
            workOrderNumber: p.workOrderNumber,
            customerCode: p.customerCode,
            customerName: p.customerName,
            assignee: ss.assignedToUserName || 'Unassigned',
            targetDate: ss.targetEndDate || p.deptTargetDate,
            project: p
          });
        });
      } else if (p.deptMilestone?.id) {
        cards.push({
          kind: 'MILESTONE',
          id: p.deptMilestone.id,
          title: p.deptStageTitle,
          code: p.deptMilestone.stageCode,
          status: p.deptStageStatus || 'NOT_STARTED',
          workOrderNumber: p.workOrderNumber,
          customerCode: p.customerCode,
          customerName: p.customerName,
          assignee: p.deptMilestone.leadRole || departmentLabel,
          targetDate: p.deptTargetDate,
          project: p
        });
      }
    });
    return cards;
  }, [projectsList, kanbanProjectFilter, departmentLabel]);

  return (
    <div className="space-y-5 pb-16">
      {/* Work Order Revision Alert Banner */}
      <WorkOrderRevisionAlertBanner moduleKey={departmentModule} projects={projectsList} />
      <BomRevisionAlertBanner moduleKey={departmentModule} />

      {/* Left-Aligned Sub-Tab Pill Bar (URL-Driven) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200/80">
          <Link
            href={`${basePath}/work-orders`}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              currentSubTab === 'work-orders'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <FolderGit2 className="w-3.5 h-3.5" />
            <span>Work Orders ({projectsList.length})</span>
          </Link>
          <Link
            href={`${basePath}/kanban`}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              currentSubTab === 'kanban'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <Kanban className="w-3.5 h-3.5" />
            <span>Kanban Board</span>
          </Link>
          <Link
            href={`${basePath}/gantt`}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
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

      {/* ============================================================ */}
      {/* VIEW 1: WORK ORDERS TABLE                                    */}
      {/* ============================================================ */}
      {currentSubTab === 'work-orders' && (
        <div className="space-y-4">
          {/* Top Dedicated In-Line Table Toolbar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search Work Orders, Customer, Machine..."
                className="w-full pl-9 pr-9 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>

          {/* Universal Data Table */}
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
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-3 text-center w-12">#</th>
                    <th className="py-3 px-4">
                      <ExcelColumnFilter
                        title="Work Order No"
                        columnKey="workOrderNumber"
                        distinctValues={getDistinctValues('workOrderNumber')}
                        selectedValues={activeFilters.workOrderNumber || null}
                        onFilterChange={(vals) => handleFilterChange('workOrderNumber', vals)}
                        currentSortField={sortField}
                        currentSortDirection={sortDir}
                        onSortChange={(f, d) => {
                          setSortField(f);
                          setSortDir(d);
                        }}
                      />
                    </th>
                    <th className="py-3 px-3">
                      <ExcelColumnFilter
                        title="Order Type"
                        columnKey="orderType"
                        distinctValues={getDistinctValues('orderType')}
                        selectedValues={activeFilters.orderType || null}
                        onFilterChange={(vals) => handleFilterChange('orderType', vals)}
                        currentSortField={sortField}
                        currentSortDirection={sortDir}
                        onSortChange={(f, d) => {
                          setSortField(f);
                          setSortDir(d);
                        }}
                      />
                    </th>
                    <th className="py-3 px-4">
                      <ExcelColumnFilter
                        title="Customer"
                        columnKey="customerName"
                        distinctValues={getDistinctValues('customerName')}
                        selectedValues={activeFilters.customerName || null}
                        onFilterChange={(vals) => handleFilterChange('customerName', vals)}
                        currentSortField={sortField}
                        currentSortDirection={sortDir}
                        onSortChange={(f, d) => {
                          setSortField(f);
                          setSortDir(d);
                        }}
                      />
                    </th>
                    <th className="py-3 px-4">
                      <ExcelColumnFilter
                        title="Machine / Product"
                        columnKey="machineModel"
                        distinctValues={getDistinctValues('machineModel')}
                        selectedValues={activeFilters.machineModel || null}
                        onFilterChange={(vals) => handleFilterChange('machineModel', vals)}
                        currentSortField={sortField}
                        currentSortDirection={sortDir}
                        onSortChange={(f, d) => {
                          setSortField(f);
                          setSortDir(d);
                        }}
                      />
                    </th>
                    <th className="py-3 px-3">Target Date</th>
                    <th className="py-3 px-3">Sub-Stages</th>
                    <th className="py-3 px-3">
                      <ExcelColumnFilter
                        title="Stage Status"
                        columnKey="deptStageStatus"
                        distinctValues={getDistinctValues('deptStageStatus')}
                        selectedValues={activeFilters.deptStageStatus || null}
                        onFilterChange={(vals) => handleFilterChange('deptStageStatus', vals)}
                        currentSortField={sortField}
                        currentSortDirection={sortDir}
                        onSortChange={(f, d) => {
                          setSortField(f);
                          setSortDir(d);
                        }}
                        align="right"
                      />
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                  {isLoadingProjects ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        Loading assigned Work Orders...
                      </td>
                    </tr>
                  ) : filteredProjects.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        No Work Orders currently assigned to {departmentLabel}.
                      </td>
                    </tr>
                  ) : (
                    filteredProjects
                      .slice((page - 1) * pageSize, page * pageSize)
                      .map((row: any, idx: number) => (
                      <tr
                        key={row.id || idx}
                        onDoubleClick={() => {
                          setSelectedProject(row);
                          setModalTab('stages');
                        }}
                        title="Double-click row to preview Work Order"
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-3 text-center font-mono text-[11px] text-slate-400">
                          {(page - 1) * pageSize + idx + 1}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-lg bg-orange-50 border border-orange-200 text-orange-700 font-mono font-extrabold text-xs">
                              {row.workOrderNumber}
                            </span>
                            <WorkOrderRevisionBadge project={row} moduleKey={departmentModule} />
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          {row.orderType ? (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-bold whitespace-nowrap">
                              {row.orderType}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {row.customerCode && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold shrink-0">
                                {row.customerCode}
                              </span>
                            )}
                            <span>{row.customerName}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800">
                          {row.machineModel || '—'}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                          {formatDateShort(row.deptTargetDate)}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-slate-700">
                              {row.completedCount}/{row.totalSubStages}
                            </span>
                            <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  row.progressPercent >= 100
                                    ? 'bg-emerald-500 w-full'
                                    : row.progressPercent >= 50
                                    ? 'bg-orange-500 w-1/2'
                                    : row.progressPercent > 0
                                    ? 'bg-orange-400 w-1/4'
                                    : 'w-0'
                                }`}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadgeStyle(
                              row.deptStageStatus
                            )}`}
                          >
                            {String(row.deptStageStatus || 'NOT_STARTED').replace(/_/g, ' ')}
                          </span>
                        </td>
                      </tr>
                    ))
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

      {/* ============================================================ */}
      {/* VIEW 2: KANBAN BOARD                                         */}
      {/* ============================================================ */}
      {currentSubTab === 'kanban' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs flex items-center justify-between gap-3 flex-wrap">
            <div className="w-full sm:w-80">
              <SmartSelect
                value={kanbanProjectFilter}
                onChange={(e) => setKanbanProjectFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              >
                <option value="ALL">All Assigned Work Orders ({projectsList.length})</option>
                {projectsList.map((p: any) => (
                  <option key={p.id || p.workOrderNumber} value={p.workOrderNumber}>
                    {p.workOrderNumber} — {formatCustomerLabel(p.customerCode, p.customerName)}
                  </option>
                ))}
              </SmartSelect>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {[
              { key: 'NOT_STARTED', label: 'Not Started', tone: 'border-t-slate-400' },
              { key: 'IN_PROGRESS', label: 'In Progress', tone: 'border-t-orange-500' },
              { key: 'COMPLETED', label: 'Completed', tone: 'border-t-emerald-500' }
            ].map((col) => {
              const colCards = kanbanCards.filter((c) => c.status === col.key);
              return (
                <div
                  key={col.key}
                  className={`bg-slate-50 rounded-2xl border border-slate-200 border-t-4 ${col.tone} p-3.5 space-y-3`}
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                      {col.label}
                    </h4>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-mono font-bold text-slate-700">
                      {colCards.length}
                    </span>
                  </div>

                  {colCards.length === 0 ? (
                    <div className="p-6 text-center text-[11px] text-slate-400 bg-white/60 rounded-xl border border-dashed border-slate-200">
                      No items in {col.label}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {colCards.map((card) => (
                        <div
                          key={`${card.kind}-${card.id}`}
                          className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProject(card.project);
                                setModalTab('stages');
                              }}
                              className="px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-orange-700 font-mono text-[10px] font-extrabold hover:bg-orange-100 cursor-pointer"
                            >
                              {card.workOrderNumber}
                            </button>
                            <span className="text-[10px] font-mono text-slate-500">
                              {formatDateShort(card.targetDate)}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900">{card.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {card.customerCode ? `[${card.customerCode}] ` : ''}
                            {card.customerName}
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600">
                              <UserCheck className="w-3 h-3 text-slate-400" />
                              <span>{card.assignee}</span>
                            </span>
                            <div className="flex items-center gap-1">
                              {col.key !== 'IN_PROGRESS' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    card.kind === 'SUBSTAGE'
                                      ? handleToggleSubStageStatus(card.id, 'IN_PROGRESS')
                                      : handleChangeMilestoneStatus(card.id, 'IN_PROGRESS')
                                  }
                                  className="px-2 py-1 rounded-lg bg-orange-50 hover:bg-orange-500 text-orange-700 hover:text-white text-[10px] font-bold transition-colors cursor-pointer"
                                >
                                  Start
                                </button>
                              )}
                              {col.key !== 'COMPLETED' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    card.kind === 'SUBSTAGE'
                                      ? handleToggleSubStageStatus(card.id, 'COMPLETED')
                                      : handleChangeMilestoneStatus(card.id, 'COMPLETED')
                                  }
                                  className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-[10px] font-bold transition-colors cursor-pointer"
                                >
                                  Complete
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* VIEW 3: GANTT TIMELINE                                       */}
      {/* ============================================================ */}
      {currentSubTab === 'gantt' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                  <th className="py-3 px-4">Work Order</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">{departmentLabel} Stage</th>
                  <th className="py-3 px-4">Target Date</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projectsList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      No Work Orders scheduled for {departmentLabel}.
                    </td>
                  </tr>
                ) : (
                  projectsList.map((p: any) => (
                    <tr
                      key={p.id || p.workOrderNumber}
                      onClick={() => {
                        setSelectedProject(p);
                        setModalTab('stages');
                      }}
                      className="hover:bg-slate-50/70 cursor-pointer"
                    >
                      <td className="py-3.5 px-4 font-mono font-extrabold text-orange-600">
                        {p.workOrderNumber}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        {p.customerCode ? `[${p.customerCode}] ` : ''}
                        {p.customerName}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-700">{p.deptStageTitle}</td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-slate-700">
                        {formatDateShort(p.deptTargetDate)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-32 h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                p.progressPercent >= 100
                                  ? 'bg-emerald-500 w-full'
                                  : p.progressPercent >= 50
                                  ? 'bg-orange-500 w-1/2'
                                  : p.progressPercent > 0
                                  ? 'bg-orange-400 w-1/4'
                                  : 'w-0'
                              }`}
                            />
                          </div>
                          <span className="font-mono text-[11px] font-bold text-slate-700">
                            {p.progressPercent}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadgeStyle(
                            p.deptStageStatus
                          )}`}
                        >
                          {String(p.deptStageStatus || 'NOT_STARTED').replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: WORK ORDER STAGE MANAGEMENT & TECHNICAL SPECIFICATION */}
      {/* ============================================================ */}
      {selectedProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl xl:max-w-6xl max-h-[90vh] flex flex-col overflow-hidden my-auto">
            {/* Crisp White Header Ribbon with Amber Top Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4 text-amber-700" />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                    {departmentLabel} Stages — {selectedProject.workOrderNumber}
                  </h3>
                  <WorkOrderRevisionBadge project={selectedProject} moduleKey={departmentModule} />
                </div>
              </div>

              <div className="flex items-center gap-2">
                {modalTab === 'stages' && (
                  <button
                    type="button"
                    onClick={() => setIsAddSubStageOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Attach Sub-Stage</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedProject(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Button-Type Tab Bar */}
            <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setModalTab('stages')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  modalTab === 'stages'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {departmentLabel} Stage &amp; Sub-Stages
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
                <FileText className="w-3.5 h-3.5" />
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
                <Layers className="w-3.5 h-3.5" />
                <span>BOM Changes</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {modalTab === 'tech-spec' ? (
                <WorkOrderTechSpecTab project={selectedProject} moduleKey={departmentModule} />
              ) : modalTab === 'bom-changes' ? (
                <WorkOrderBomChangesTab
                  projectId={selectedProject.projectId || selectedProject.workOrderNumber}
                  moduleKey={departmentModule}
                />
              ) : (
                <>
                  {/* Work Order & Stage Status Controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Work Order</span>
                      <span className="font-mono font-extrabold text-orange-600">
                        {selectedProject.workOrderNumber}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Customer</span>
                      <span className="font-bold text-slate-900">
                        {formatCustomerLabel(selectedProject.customerCode, selectedProject.customerName)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Target Date</span>
                      <span className="font-mono font-bold text-slate-800">
                        {formatDateShort(selectedProject.deptTargetDate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                        Overall Stage Status
                      </span>
                      <SmartSelect
                        value={selectedProject.deptStageStatus || 'NOT_STARTED'}
                        disabled={isUpdatingMilestone || !selectedProject.deptMilestone?.id}
                        onChange={(e) =>
                          selectedProject.deptMilestone?.id &&
                          handleChangeMilestoneStatus(selectedProject.deptMilestone.id, e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-bold"
                      >
                        <option value="NOT_STARTED">Not Started</option>
                        <option value="IN_PROGRESS">In Progress</option>
                        <option value="COMPLETED">Completed</option>
                      </SmartSelect>
                    </div>
                  </div>

                  {/* Attached Sub-Stages List */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                        Sub-Stages ({selectedProject.attachedSubStages.length})
                      </h4>
                    </div>

                    {selectedProject.attachedSubStages.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400">
                        No sub-stages attached yet. Click &ldquo;Attach Sub-Stage&rdquo; above to add one.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold text-slate-500 uppercase">
                              <th className="py-2.5 px-3.5">#</th>
                              <th className="py-2.5 px-3.5">Sub-Stage</th>
                              <th className="py-2.5 px-3.5">Assigned To</th>
                              <th className="py-2.5 px-3.5">Target Date</th>
                              <th className="py-2.5 px-3.5">Status</th>
                              <th className="py-2.5 px-3.5 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selectedProject.attachedSubStages.map((ss: any, idx: number) => (
                              <tr key={ss.id || idx} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-3.5 font-mono text-slate-400">{idx + 1}</td>
                                <td className="py-2.5 px-3.5">
                                  <div className="font-bold text-slate-900">{ss.title}</div>
                                  <div className="text-[10px] font-mono text-slate-400">{ss.subStageCode}</div>
                                </td>
                                <td className="py-2.5 px-3.5 font-semibold text-slate-700">
                                  {ss.assignedToUserName || '—'}
                                </td>
                                <td className="py-2.5 px-3.5 font-mono text-slate-700 whitespace-nowrap">
                                  {formatDateShort(ss.targetEndDate)}
                                </td>
                                <td className="py-2.5 px-3.5 w-44">
                                  <SmartSelect
                                    value={ss.status || 'NOT_STARTED'}
                                    onChange={(e) => handleToggleSubStageStatus(ss.id, e.target.value)}
                                    className="w-full px-2.5 py-1 text-[11px] bg-white border border-slate-200 rounded-lg font-bold"
                                  >
                                    <option value="NOT_STARTED">Not Started</option>
                                    <option value="IN_PROGRESS">In Progress</option>
                                    <option value="COMPLETED">Completed</option>
                                  </SmartSelect>
                                </td>
                                <td className="py-2.5 px-3.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveSubStage(ss.id)}
                                    title="Remove Sub-Stage"
                                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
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

      {/* ============================================================ */}
      {/* MODAL: ATTACH SUB-STAGE                                      */}
      {/* ============================================================ */}
      {isAddSubStageOpen && selectedProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-auto">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Plus className="w-4 h-4 text-amber-700" />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                  Attach {departmentLabel} Sub-Stage — {selectedProject.workOrderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddSubStageOpen(false)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAttachSubStage} className="p-6 space-y-4">
              {masterSubStages.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Select Master Sub-Stage
                  </label>
                  <SmartSelect
                    value={selectedMasterSubStageId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedMasterSubStageId(id);
                      const found = masterSubStages.find((m: any) => m.id === id);
                      if (found) setCustomTitle(found.title || '');
                    }}
                    className="w-full px-3 py-2.5 text-xs bg-white border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="">-- Choose Master Sub-Stage (or type custom below) --</option>
                    {masterSubStages.map((m: any) => (
                      <option key={m.id} value={m.id}>
                        {m.title} ({m.subStageCode})
                      </option>
                    ))}
                  </SmartSelect>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Sub-Stage Title<span className="text-red-500 font-bold ml-0.5">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="e.g. Incoming Material Kitting / Stage QC Inspection"
                  className={`w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-semibold ${
                    !customTitle.trim() ? 'border-l-2 border-l-red-400' : ''
                  }`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">Assign Engineer</label>
                  <SmartSelect
                    value={assignedUserId}
                    onChange={(e) => setAssignedUserId(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs bg-white border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="">Unassigned</option>
                    {deptUsers.map((u: any) => (
                      <option key={u.id || u._id} value={u.id || u._id}>
                        {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name || u.email}
                      </option>
                    ))}
                  </SmartSelect>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">Target Date</label>
                  <input
                    type="date"
                    value={targetEndDate}
                    onChange={(e) => setTargetEndDate(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">Est. Hours</label>
                  <input
                    type="number"
                    min={1}
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono font-semibold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddSubStageOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingSubStage}
                  className="px-5 py-2 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs disabled:opacity-50"
                >
                  {isAddingSubStage ? 'Attaching...' : 'Attach Sub-Stage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
