'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import WorkOrderExcelButton from './WorkOrderExcelButton';
import ProjectApprovalPreviewModal from './ProjectApprovalPreviewModal';
import {
  FolderGit2,
  Plus,
  Search,
  Cpu,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Clock,
  ArrowRight,
  X,
  FileCheck2,
  RotateCcw,
  Kanban,
  FileText,
  UserCheck,
  Building2,
  Check,
  Eye,
  Layers,
  Boxes,
  Briefcase,
  AlertCircle,
  Tag,
  ShieldCheck,
  Info,
  Edit2,
  Trash2,
  ListPlus,
  Printer,
  Download,
  IndianRupee,
  CalendarCheck,
  Upload,
  ExternalLink,
  Loader2,
  GitBranch
} from 'lucide-react';
import {
  useGetProjectsQuery,
  useCreateProjectMutation,
  useApproveProjectMutation,
  useUpdateProjectMutation,
  useDeleteProjectMutation,
  useGetAvailableCustomerPosQuery,
  useGetStageMastersQuery
} from '../api/projectApi';
import { setActiveProjectId, addToast } from '../../../store/uiSlice';
import ExcelColumnFilter, { DistinctValueItem } from '../../../components/ui/ExcelColumnFilter';
import TablePagination from '../../../components/ui/TablePagination';
import WorkOrderBomBadge from '../../../components/ui/WorkOrderBomBadge';
import SmartSelect from '../../../components/ui/SmartSelect';
import WorkOrderTechSpecTab, { resolveS3DocumentHref } from '../../../components/ui/WorkOrderTechSpecTab';
import {
  getWorkOrderPdfTemplate,
  buildMachineD27Items,
  buildSparesModZ220Items
} from '../utils/workOrderPdfLayout';
import { useGetModuleGovernanceQuery } from '../../admin/api/adminApi';

const PROJECT_ORDER_TYPES = [
  'POWER SECTOR',
  'AUTOMOTIVE SECTOR',
  'ELECTRICAL SECTOR',
  'TABLE TOP SECTOR',
  'MODIFICATION',
  'SPARES'
] as const;

const PROJECT_COST_CENTERS = ['MACHINE', 'MODIFICATION', 'SPARES'] as const;

const DEFAULT_ORDER_TYPE_PREFIXES: Record<string, string> = {
  'POWER SECTOR': 'A',
  'AUTOMOTIVE SECTOR': 'B',
  'ELECTRICAL SECTOR': 'C',
  'TABLE TOP SECTOR': 'D',
  MODIFICATION: 'SP',
  SPARES: 'Z'
};

export default function ProjectsTab() {
  const router = useRouter();
  const dispatch = useAppDispatch();

  // Queries & Mutations
  const { data, isLoading } = useGetProjectsQuery({});
  const { data: customerPoData, refetch: refetchAvailablePos } = useGetAvailableCustomerPosQuery();
  const { data: stageMastersData } = useGetStageMastersQuery();
  const { data: projectGovernanceData } = useGetModuleGovernanceQuery('project-setup');
  const [createProject, { isLoading: isCreating }] = useCreateProjectMutation();
  const [approveProject, { isLoading: isApproving }] = useApproveProjectMutation();
  const [updateProject, { isLoading: isUpdating }] = useUpdateProjectMutation();
  const [deleteProject, { isLoading: isDeleting }] = useDeleteProjectMutation();
  const currentUser = useAppSelector((state: any) => state.auth?.user);

  const masterPolicy = useMemo(
    () => (stageMastersData as any)?.prefixLockPolicy || {},
    [stageMastersData]
  );

  const governancePrefixPolicy = useMemo(
    () => (projectGovernanceData as any)?.config?.prefixPolicy || {},
    [projectGovernanceData]
  );

  const orderTypePrefixMap = useMemo<Record<string, string>>(
    () => ({
      ...DEFAULT_ORDER_TYPE_PREFIXES,
      ...(governancePrefixPolicy.orderTypePrefixes || {})
    }),
    [governancePrefixPolicy]
  );

  // Live 1-second ticker for real-time Edit & Delete countdown display
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatRemainingCountdown = (remainingMs: number) => {
    const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const hh = String(hours).padStart(2, '0');
    const mm = String(minutes).padStart(2, '0');
    const ss = String(seconds).padStart(2, '0');
    return days > 0 ? `${days}d ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
  };

  const getWorkOrderStatusMeta = (rawStatus?: string) => {
    const st = String(rawStatus || 'CREATED').toUpperCase();
    switch (st) {
      case 'CREATED':
        return {
          label: 'Created (Pending Approval)',
          shortLabel: 'Created',
          className: 'bg-amber-50 text-amber-700 border border-amber-200'
        };
      case 'APPROVED':
        return {
          label: 'Approved',
          shortLabel: 'Approved',
          className: 'bg-sky-50 text-sky-700 border border-sky-200'
        };
      case 'ASSIGNED_TO_DEPARTMENT':
        return {
          label: 'Assigned to Department',
          shortLabel: 'Assigned to Dept',
          className: 'bg-indigo-50 text-indigo-700 border border-indigo-200'
        };
      case 'IN_PROGRESS':
      case 'ACTIVE':
        return {
          label: 'In Progress',
          shortLabel: 'In Progress',
          className: 'bg-orange-50 text-orange-700 border border-orange-200'
        };
      case 'COMPLETED':
        return {
          label: 'Completed',
          shortLabel: 'Completed',
          className: 'bg-emerald-50 text-emerald-700 border border-emerald-200'
        };
      default:
        return {
          label: st.replace(/_/g, ' '),
          shortLabel: st.replace(/_/g, ' '),
          className: 'bg-slate-100 text-slate-700 border border-slate-200'
        };
    }
  };

  const checkProjectTimeWindow = (project: any, actionType: 'EDIT' | 'DELETE') => {
    const isEdit = actionType === 'EDIT';
    const shortAction = isEdit ? 'Edit' : 'Del';
    const mode = String(
      (isEdit ? masterPolicy.editTimeLimitMode : masterPolicy.deleteTimeLimitMode) || 'UNLIMITED'
    ).toUpperCase();

    if (mode === 'UNLIMITED') {
      return {
        allowed: true,
        mode: 'UNLIMITED',
        countdownText: 'Unlimited',
        shortCountdown: '∞',
        badgeText: `${shortAction}: ∞`,
        message: ''
      };
    }

    const limitHours = Number(
      isEdit ? masterPolicy.editTimeLimitHours ?? 0 : masterPolicy.deleteTimeLimitHours ?? 0
    );
    const label = isEdit ? 'editing' : 'deleting';

    if (isNaN(limitHours) || limitHours <= 0) {
      return {
        allowed: false,
        mode: 'LIMITED',
        countdownText: 'Locked (0h)',
        shortCountdown: 'Locked',
        badgeText: `${shortAction}: Locked`,
        message: `Just a heads up: ${label} Work Orders is locked (0 hours limit) in Project Setup > Masters > Approval & Time Policy.`
      };
    }

    const createdMs = project?.createdAt ? new Date(project.createdAt).getTime() : nowMs;
    const deadlineMs = createdMs + limitHours * 3600 * 1000;
    const remainingMs = deadlineMs - nowMs;

    if (remainingMs <= 0) {
      return {
        allowed: false,
        mode: 'LIMITED',
        countdownText: '00:00:00 (Expired)',
        shortCountdown: 'Expired',
        badgeText: `${shortAction}: Expired`,
        message: `Just a heads up: the ${limitHours}-hour time window for ${label} Work Order "${project.workOrderNumber}" has expired.`
      };
    }

    const formatted = formatRemainingCountdown(remainingMs);
    return {
      allowed: true,
      mode: 'LIMITED',
      countdownText: formatted,
      shortCountdown: formatted,
      badgeText: `${shortAction}: ${formatted}`,
      message: ''
    };
  };

  const handleApproveProject = async (project: any) => {
    const approverIds: string[] = Array.isArray(masterPolicy.approverUserIds)
      ? masterPolicy.approverUserIds.filter(Boolean)
      : [];
    const currentUserId = currentUser?.id || currentUser?._id;

    if (approverIds.length > 0 && currentUserId && !approverIds.includes(currentUserId)) {
      const names = Array.isArray(masterPolicy.approverUsers)
        ? masterPolicy.approverUsers.map((u: any) => u.name).filter(Boolean).join(', ')
        : 'assigned approvers';
      dispatch(
        addToast({
          type: 'warning',
          title: 'Approval Restricted',
          message: `Only assigned approver(s) (${names}) can approve this Work Order.`
        })
      );
      return;
    }

    try {
      const res = await approveProject(project.id || project.workOrderNumber).unwrap();
      dispatch(
        addToast({
          type: 'success',
          title: 'Work Order Approved',
          message:
            res.message ||
            `All set! Work Order ${project.workOrderNumber} is now approved and visible to assigned departments.`
        })
      );
      if (previewProject && (previewProject.id === project.id || previewProject.workOrderNumber === project.workOrderNumber)) {
        setPreviewProject(res.project);
      }
      if (woPdfProject && (woPdfProject.id === project.id || woPdfProject.workOrderNumber === project.workOrderNumber)) {
        setWoPdfProject(res.project);
      }
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          title: 'Approval Failed',
          message: err?.data?.message || 'We could not approve this Work Order right now.'
        })
      );
    }
  };

  const projects = data?.projects || [];
  const rawAvailablePos = customerPoData?.customerPos || [];
  const availablePos = useMemo(() => {
    const usedPoIds = new Set(projects.map((p: any) => p.customerPoId).filter(Boolean));
    const usedPoNumbers = new Set(
      projects.map((p: any) => (p.customerPoNumber || '').trim().toUpperCase()).filter(Boolean)
    );
    return rawAvailablePos.filter((po: any) => {
      if (!po.orderAcceptanceNumber || !String(po.orderAcceptanceNumber).trim()) return false;
      if (po.status !== 'OA_ISSUED') return false;
      if (po.convertedProjectId) return false;
      const poId = po._id || po.id;
      if (poId && usedPoIds.has(poId)) return false;
      if (po.poNumber && usedPoNumbers.has(String(po.poNumber).trim().toUpperCase())) return false;
      return true;
    });
  }, [rawAvailablePos, projects]);
  const stageMasters = stageMastersData?.stages || [];

  // Dedicated In-Line Search Bar State
  const [searchTerm, setSearchTerm] = useState('');

  // Column-Based Excel Filters State
  const [excelFilters, setExcelFilters] = useState<{
    workOrderNumber: string[] | null;
    orderType: string[] | null;
    costCenter: string[] | null;
    projectId: string[] | null;
    customerPoNumber: string[] | null;
    customerName: string[] | null;
    machineModel: string[] | null;
    currentStage: string[] | null;
    status: string[] | null;
  }>({
    workOrderNumber: null,
    orderType: null,
    costCenter: null,
    projectId: null,
    customerPoNumber: null,
    customerName: null,
    machineModel: null,
    currentStage: null,
    status: null
  });

  // Sorting State
  const [sortField, setSortField] = useState<string>('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, excelFilters, sortField, sortDirection, pageSize]);

  const handleSortChange = (field: string, direction: 'asc' | 'desc') => {
    setSortField(field);
    setSortDirection(direction);
  };

  // Clickable Preview Dossier Modal State (with 7 tabbed views)
  const [previewProject, setPreviewProject] = useState<any | null>(null);
  const [dossierActiveTab, setDossierActiveTab] = useState<'basic' | 'tech-spec' | 'bom-boq' | 'stages' | 'design-substages' | 'revisions' | 'mom-commissioning'>('basic');

  // Keep previewProject synchronized with latest projects query data (so live BOM & BOQ updates show immediately)
  useEffect(() => {
    if (previewProject && projects.length > 0) {
      const updatedMatch = projects.find(
        (p: any) =>
          (p.id && p.id === previewProject.id) ||
          (p.workOrderNumber && p.workOrderNumber === previewProject.workOrderNumber)
      );
      if (updatedMatch && updatedMatch !== previewProject) {
        setPreviewProject(updatedMatch);
      }
    }
  }, [projects, previewProject]);

  // Official Work Order PDF Sheet Modal State
  const [woPdfProject, setWoPdfProject] = useState<any | null>(null);

  // Project Approval & Release Preview Modal State
  const [approvalModalTarget, setApprovalModalTarget] = useState<{
    idOrWo: string;
    project?: any;
  } | null>(null);

  // Create / Edit Project Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'CREATE' | 'EDIT'>('CREATE');
  const [editProjectId, setEditProjectId] = useState<string | null>(null);
  const [creationMode, setCreationMode] = useState<'CUSTOMER_PO' | 'DIRECT'>('CUSTOMER_PO');
  const [selectedPoId, setSelectedPoId] = useState('');
  const [editingLinkedPoLabel, setEditingLinkedPoLabel] = useState('');

  // Dedicated Work Order Revision Modal State (Only for Already-Approved Work Orders)
  const [revisionTargetProject, setRevisionTargetProject] = useState<any | null>(null);
  const [revNextCode, setRevNextCode] = useState('REV-1');
  const [revReason, setRevReason] = useState('');
  const [revQty, setRevQty] = useState('1');
  const [revUnit, setRevUnit] = useState('Nos.');
  const [revOrderType, setRevOrderType] = useState('');
  const [revCostCenter, setRevCostCenter] = useState('');
  const [revTechSpec, setRevTechSpec] = useState('NA');
  const [revTechSpecPdf, setRevTechSpecPdf] = useState<any | null>(null);
  const [isUploadingRevPdf, setIsUploadingRevPdf] = useState(false);
  const [revMachineModel, setRevMachineModel] = useState('');
  const [revProductDescription, setRevProductDescription] = useState('');
  const [revDeliveryCommitmentDate, setRevDeliveryCommitmentDate] = useState('');
  const [revTargetDispatchDate, setRevTargetDispatchDate] = useState('');
  const [revStages, setRevStages] = useState<
    Array<{
      stageCode: string;
      title: string;
      leadRole: string;
      weightPercent: number;
      targetDate: string;
      notes: string;
    }>
  >([]);

  // Delete Confirmation Modal State
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    project: any;
  } | null>(null);

  // Form State
  const [orderType, setOrderType] = useState('');
  const [workOrderNumber, setWorkOrderNumber] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [machineModel, setMachineModel] = useState('');
  const [productDescription, setProductDescription] = useState('');
  const [costCenter, setCostCenter] = useState('');
  const [techSpec, setTechSpec] = useState('NA');
  const [techSpecPdf, setTechSpecPdf] = useState<any | null>(null);
  const [isUploadingTechSpecPdf, setIsUploadingTechSpecPdf] = useState(false);
  const [deliveryCommitmentDate, setDeliveryCommitmentDate] = useState('');
  const [targetDispatchDate, setTargetDispatchDate] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [amount, setAmount] = useState('');
  const [exchangeRate, setExchangeRate] = useState(1.0);

  // Department Stages State (Self-added by user, not pre-populated by default)
  const [configuredStages, setConfiguredStages] = useState<
    Array<{
      stageCode: string;
      title: string;
      leadRole: string;
      weightPercent: number;
      targetDate: string;
      notes: string;
    }>
  >([]);

  // Add a new department stage row from active Stage Masters
  const handleAddStage = () => {
    if (stageMasters.length === 0) {
      dispatch(
        addToast({
          type: 'warning',
          title: 'No Department Stages Found',
          message: 'Please create department stages in Project Setup > Masters > Department Stages first.'
        })
      );
      return;
    }

    const nextOrder = configuredStages.length + 1;
    const target = new Date();
    target.setDate(target.getDate() + nextOrder * 14);

    const usedCodes = new Set(configuredStages.map((s) => s.stageCode));
    const candidate = stageMasters.find((sm: any) => !usedCodes.has(sm.stageCode)) || stageMasters[0];

    setConfiguredStages((prev) => [
      ...prev,
      {
        stageCode: candidate.stageCode,
        title: candidate.stageName,
        leadRole: candidate.leadRole || 'Project Lead',
        weightPercent: candidate.weightPercent || 15,
        targetDate: target.toISOString().split('T')[0],
        notes: candidate.description || ''
      }
    ]);
  };

  // Remove a stage row
  const handleRemoveStage = (index: number) => {
    setConfiguredStages((prev) => prev.filter((_, i) => i !== index));
  };

  // Load all active stages from Department Stage Masters
  const handleLoadStandardStages = () => {
    if (stageMasters.length === 0) {
      dispatch(
        addToast({
          type: 'warning',
          title: 'No Department Stages Found',
          message: 'Please create stages in Project Setup > Masters > Department Stages first.'
        })
      );
      return;
    }

    const stagesToUse = stageMasters.map((sm: any, idx: number) => {
      const target = new Date();
      target.setDate(target.getDate() + (sm.standardDaysOffset || (idx + 1) * 14));
      return {
        stageCode: sm.stageCode,
        title: sm.stageName,
        leadRole: sm.leadRole || 'Department Lead',
        weightPercent: sm.weightPercent || 15,
        targetDate: target.toISOString().split('T')[0],
        notes: sm.description || ''
      };
    });

    setConfiguredStages(stagesToUse);
  };

  // Generate Suggested Next Work Order Number from Master Policy + Order Type Prefix (Guaranteed Collision-Free)
  const generateSuggestedIds = (selectedOrderType?: string) => {
    const currentYear = new Date().getFullYear();
    const policy = (stageMastersData as any)?.prefixLockPolicy || {};
    const govPolicy = governancePrefixPolicy || {};
    const normalizedType = String(selectedOrderType ?? '').trim().toUpperCase();
    const typePrefix = normalizedType ? orderTypePrefixMap[normalizedType] : '';
    const rawPrefix =
      typePrefix ||
      govPolicy.workOrderPrefix ||
      policy.workOrderPrefix ||
      'WO';
    const prefix = String(rawPrefix).trim().toUpperCase().replace(/-+$/, '');
    // Pure <PREFIX>-<AUTO_INCREMENT> format starting from 1 (no year, no zero-padding)
    const targetLead = `${prefix}-`;

    const usedNumbers = new Set<string>();
    let maxSeq = 0;
    projects.forEach((p: any) => {
      const wo = String(p.workOrderNumber || p.projectId || '').trim().toUpperCase();
      if (wo) usedNumbers.add(wo);
      if (p.projectId) usedNumbers.add(String(p.projectId).trim().toUpperCase());
      if (wo.startsWith(targetLead.toUpperCase())) {
        const suffix = wo.slice(targetLead.length);
        if (/^\d+$/.test(suffix)) {
          const num = parseInt(suffix, 10);
          if (!isNaN(num) && num > maxSeq) maxSeq = num;
        }
      }
    });

    let candidateSeq = Math.max(1, maxSeq + 1);
    let nextWo = `${targetLead}${candidateSeq}`;
    while (usedNumbers.has(nextWo.toUpperCase())) {
      candidateSeq += 1;
      nextWo = `${targetLead}${candidateSeq}`;
    }

    setWorkOrderNumber(nextWo);
    setProjectId(nextWo);
  };

  // Real-time live duplicate detection for Work Order Number
  const duplicateWorkOrderProject = useMemo(() => {
    const cleanWo = workOrderNumber.trim().toUpperCase();
    if (!cleanWo) return null;
    return (
      projects.find((p: any) => {
        if (modalMode === 'EDIT' && editProjectId) {
          if (p.id === editProjectId || p._id === editProjectId || p.projectId === editProjectId) {
            return false;
          }
        }
        const existingWo = String(p.workOrderNumber || p.projectId || '').trim().toUpperCase();
        const existingPrj = String(p.projectId || '').trim().toUpperCase();
        return existingWo === cleanWo || existingPrj === cleanWo;
      }) || null
    );
  }, [workOrderNumber, projects, modalMode, editProjectId]);

  // Open Create Modal (Empty stages by default)
  const handleOpenCreateModal = () => {
    refetchAvailablePos();
    setModalMode('CREATE');
    setEditProjectId(null);
    setOrderType('');
    generateSuggestedIds('');
    setConfiguredStages([]); // User adds their own stages, not by default!
    setSelectedPoId('');
    setEditingLinkedPoLabel('');
    setProjectName('');
    setCustomerName('');
    setMachineModel('');
    setProductDescription('');
    setCostCenter('');
    setTechSpec('NA');
    setTechSpecPdf(null);
    setDeliveryCommitmentDate('');
    setTargetDispatchDate('');
    setAmount('');
    setCreationMode('CUSTOMER_PO');
    setIsModalOpen(true);
  };

  // Open Edit Modal pre-filled (Strictly for Unapproved Work Orders)
  const handleOpenEditModal = (project: any) => {
    if (project.status !== 'CREATED') {
      dispatch(
        addToast({
          type: 'warning',
          title: 'Work Order Already Approved',
          message: 'Approved Work Orders cannot be edited directly. Use the Revise Work Order button instead.'
        })
      );
      return;
    }
    const check = checkProjectTimeWindow(project, 'EDIT');
    if (!check.allowed) {
      dispatch(
        addToast({
          type: 'warning',
          title: 'Edit Window Expired',
          message: check.message
        })
      );
      return;
    }
    setModalMode('EDIT');
    setEditProjectId(project.id || project.projectId);
    setOrderType(project.orderType || '');
    setWorkOrderNumber(project.workOrderNumber || '');
    setProjectId(project.projectId || '');
    setProjectName(project.projectName || '');
    setCustomerName(project.customerName || '');
    setMachineModel(project.machineModel || '');
    setProductDescription(project.productDescription || '');
    const rawCc = String(project.costCenter || project.contractValue?.costCenter || '').trim().toUpperCase();
    setCostCenter(rawCc === 'MODFICATION' ? 'MODIFICATION' : rawCc);
    setTechSpec(project.techSpec || project.contractValue?.techSpec || 'NA');
    setTechSpecPdf(project.techSpecPdf || project.contractValue?.techSpecPdf || null);
    setDeliveryCommitmentDate(
      project.deliveryCommitmentDate
        ? new Date(project.deliveryCommitmentDate).toISOString().split('T')[0]
        : ''
    );
    setTargetDispatchDate(
      project.targetDispatchDate
        ? new Date(project.targetDispatchDate).toISOString().split('T')[0]
        : ''
    );
    setCurrency(project.contractValue?.currency || 'INR');
    setAmount(String(project.contractValue?.amount || ''));
    setExchangeRate(Number(project.contractValue?.exchangeRate || 1.0));
    setSelectedPoId(project.customerPoId || '');
    const linkedPoNum = project.customerPoNumber || project.customerPoRef?.poNumber || '';
    if (project.customerPoId && linkedPoNum) {
      const custPrefix = project.customerCode ? `${project.customerCode} — ` : '';
      const commitPart = project.deliveryCommitmentDate
        ? ` • Commitment: ${formatDate(project.deliveryCommitmentDate)}`
        : '';
      setEditingLinkedPoLabel(
        `${linkedPoNum} • ${custPrefix}${project.customerName || 'Customer'} • (${project.machineModel || 'Machine'})${commitPart}`
      );
    } else {
      setEditingLinkedPoLabel('');
    }
    setCreationMode(project.customerPoNumber ? 'CUSTOMER_PO' : 'DIRECT');

    if (project.milestones && project.milestones.length > 0) {
      setConfiguredStages(
        project.milestones.map((m: any) => ({
          stageCode: m.stageCode || m.stage,
          title: m.title || m.stageCode,
          leadRole: m.leadRole || 'Project Manager',
          weightPercent: m.weightPercent || 10,
          targetDate: m.projectedDate || m.baselineDate
            ? new Date(m.projectedDate || m.baselineDate).toISOString().split('T')[0]
            : '',
          notes: m.notes || m.remarks?.[0]?.text || ''
        }))
      );
    } else {
      setConfiguredStages([]);
    }

    setIsModalOpen(true);
  };

  // Handle PO Selection & Auto-fill
  const handleSelectPo = (poId: string) => {
    setSelectedPoId(poId);
    if (!poId) {
      setCustomerName('');
      setMachineModel('');
      setProductDescription('');
      setDeliveryCommitmentDate('');
      setTargetDispatchDate('');
      setAmount('');
      return;
    }

    const po = availablePos.find((p: any) => p._id === poId || p.id === poId);
    if (po) {
      const cust = po.companyName || po.customerName || '';
      const poItemsList: any[] = Array.isArray(po.items) ? po.items : [];
      const firstItem = poItemsList[0];
      const model = String(firstItem?.modelCode || firstItem?.description || '').trim();

      const fullDesc = poItemsList
        .map((it: any, idx: number) => {
          const rawModel = String(it.modelCode || '').trim();
          const rawDesc = String(it.description || '').trim();
          const rawSpec = String(it.specifications || '').trim();
          const lines: string[] = [];
          if (poItemsList.length > 1 && rawModel && rawModel.toLowerCase() !== model.toLowerCase()) {
            lines.push(rawModel);
          }
          if (rawDesc && rawDesc.toLowerCase() !== rawModel.toLowerCase()) {
            lines.push(rawDesc);
          }
          if (rawSpec && !rawDesc.includes(rawSpec)) {
            lines.push(rawSpec);
          }
          return lines.join('\n');
        })
        .filter(Boolean)
        .join('\n');

      setCustomerName(cust);
      setMachineModel(model);
      setProductDescription(fullDesc);
      setProjectName(model ? `${cust} — ${model}` : cust);

      if (po.totalAmount) {
        setCurrency(po.totalAmount.currency || 'INR');
        setAmount(String(po.totalAmount.amount || ''));
        setExchangeRate(po.totalAmount.exchangeRate || 1.0);
      }

      if (po.deliveryCommitmentDate) {
        const commDate = new Date(po.deliveryCommitmentDate).toISOString().split('T')[0];
        setDeliveryCommitmentDate(commDate);
        setTargetDispatchDate(commDate);
      }
    }
  };

  const handleTechSpecPdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      dispatch(
        addToast({
          type: 'warning',
          message: 'Please select a valid PDF file for the Technical Specification Sheet.'
        })
      );
      return;
    }

    setIsUploadingTechSpecPdf(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read selected file.'));
        reader.readAsDataURL(file);
      });

      const woSlug = String(workOrderNumber || 'work-order')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-');
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
      const s3Key = `project-setup/work-orders/documents/${woSlug}/${Date.now()}_${cleanName}`;
      const token =
        (typeof window !== 'undefined' &&
          (localStorage.getItem('mht_access_token') || localStorage.getItem('mht_token') || localStorage.getItem('token'))) ||
        '';

      const res = await fetch('/api/v1/s3/direct-upload', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          key: s3Key,
          base64Data,
          contentType: 'application/pdf'
        })
      });

      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || 'Upload failed.');
      }

      const actorName =
        `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim() ||
        currentUser?.name ||
        currentUser?.email ||
        'User';

      setTechSpecPdf({
        fileName: file.name,
        key: json.key,
        url: json.url,
        permanentUrl: json.permanentUrl,
        uploadedAt: new Date().toISOString(),
        uploadedByName: actorName
      });

      dispatch(
        addToast({
          type: 'success',
          message: `All set! "${file.name}" uploaded as Technical Specification Sheet.`
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.message || 'We could not upload the Technical Specification PDF right now.'
        })
      );
    } finally {
      setIsUploadingTechSpecPdf(false);
    }
  };

  // Open Dedicated Work Order Revision Modal (Only After First Approval)
  const handleOpenRevisionModal = (project: any) => {
    if (!project || project.status === 'CREATED') return;
    const existingRevCount = Array.isArray(project.revisions) ? project.revisions.length : 0;
    const pendingPayload = project.pendingRevision?.proposedPayload || null;

    setRevisionTargetProject(project);
    setRevNextCode(`REV-${existingRevCount + 1}`);
    setRevReason(project.pendingRevision?.description || '');
    setRevQty(project.pendingRevision?.qty || '1');
    setRevUnit(project.pendingRevision?.unit || 'Nos.');
    setRevOrderType(pendingPayload?.orderType || project.orderType || '');
    const rawCc = String(
      pendingPayload?.costCenter || project.costCenter || project.contractValue?.costCenter || ''
    )
      .trim()
      .toUpperCase();
    setRevCostCenter(rawCc === 'MODFICATION' ? 'MODIFICATION' : rawCc);
    setRevTechSpec(pendingPayload?.techSpec || project.techSpec || project.contractValue?.techSpec || 'NA');
    setRevTechSpecPdf(
      pendingPayload?.techSpecPdf !== undefined
        ? pendingPayload.techSpecPdf
        : project.techSpecPdf || project.contractValue?.techSpecPdf || null
    );
    setRevMachineModel(pendingPayload?.machineModel || project.machineModel || '');
    setRevProductDescription(
      pendingPayload?.productDescription !== undefined
        ? pendingPayload.productDescription
        : project.productDescription || ''
    );
    const commDateSrc = pendingPayload?.deliveryCommitmentDate || project.deliveryCommitmentDate;
    setRevDeliveryCommitmentDate(
      commDateSrc ? new Date(commDateSrc).toISOString().split('T')[0] : ''
    );
    const dispDateSrc = pendingPayload?.targetDispatchDate || project.targetDispatchDate;
    setRevTargetDispatchDate(
      dispDateSrc ? new Date(dispDateSrc).toISOString().split('T')[0] : ''
    );

    if (Array.isArray(pendingPayload?.stages) && pendingPayload.stages.length > 0) {
      setRevStages(
        pendingPayload.stages.map((s: any) => ({
          stageCode: s.stageCode || s.stage,
          title: s.title || s.stageCode,
          leadRole: s.leadRole || 'Project Manager',
          weightPercent: s.weightPercent || 10,
          targetDate: s.targetDate ? new Date(s.targetDate).toISOString().split('T')[0] : '',
          notes: s.notes || ''
        }))
      );
    } else if (Array.isArray(project.milestones) && project.milestones.length > 0) {
      setRevStages(
        project.milestones.map((m: any) => ({
          stageCode: m.stageCode || m.stage,
          title: m.title || m.stageCode,
          leadRole: m.leadRole || 'Project Manager',
          weightPercent: m.weightPercent || 10,
          targetDate: m.projectedDate || m.baselineDate
            ? new Date(m.projectedDate || m.baselineDate).toISOString().split('T')[0]
            : '',
          notes: m.notes || m.remarks?.[0]?.text || ''
        }))
      );
    } else {
      setRevStages([]);
    }
  };

  const handleRevPdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !revisionTargetProject) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      dispatch(
        addToast({
          type: 'warning',
          message: 'Please select a valid PDF file for the Technical Specification Sheet.'
        })
      );
      return;
    }

    setIsUploadingRevPdf(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read selected file.'));
        reader.readAsDataURL(file);
      });

      const woSlug = String(revisionTargetProject.workOrderNumber || 'work-order')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-');
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
      const s3Key = `project-setup/work-orders/documents/${woSlug}/${Date.now()}_${cleanName}`;
      const token =
        (typeof window !== 'undefined' &&
          (localStorage.getItem('mht_access_token') ||
            localStorage.getItem('mht_token') ||
            localStorage.getItem('token'))) ||
        '';

      const res = await fetch('/api/v1/s3/direct-upload', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          key: s3Key,
          base64Data,
          contentType: 'application/pdf'
        })
      });

      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || 'Upload failed.');
      }

      const actorName =
        `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim() ||
        currentUser?.name ||
        currentUser?.email ||
        'User';

      setRevTechSpecPdf({
        fileName: file.name,
        key: json.key,
        url: json.url,
        permanentUrl: json.permanentUrl,
        uploadedAt: new Date().toISOString(),
        uploadedByName: actorName
      });

      dispatch(
        addToast({
          type: 'success',
          message: `All set! "${file.name}" attached to ${revNextCode}.`
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.message || 'We could not upload the Technical Specification PDF right now.'
        })
      );
    } finally {
      setIsUploadingRevPdf(false);
    }
  };

  const handleAddRevStage = () => {
    if (stageMasters.length === 0) {
      dispatch(
        addToast({
          type: 'warning',
          title: 'No Department Stages Found',
          message: 'Please create department stages in Project Setup > Masters > Department Stages first.'
        })
      );
      return;
    }
    const nextOrder = revStages.length + 1;
    const target = new Date();
    target.setDate(target.getDate() + nextOrder * 14);
    const usedCodes = new Set(revStages.map((s) => s.stageCode));
    const candidate = stageMasters.find((sm: any) => !usedCodes.has(sm.stageCode)) || stageMasters[0];

    setRevStages((prev) => [
      ...prev,
      {
        stageCode: candidate.stageCode,
        title: candidate.stageName,
        leadRole: candidate.leadRole || 'Project Lead',
        weightPercent: candidate.weightPercent || 15,
        targetDate: target.toISOString().split('T')[0],
        notes: candidate.description || ''
      }
    ]);
  };

  const handleSubmitRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisionTargetProject) return;
    if (!revReason.trim()) {
      dispatch(
        addToast({
          type: 'warning',
          message: 'Please enter a Revision Description explaining what changed.'
        })
      );
      return;
    }

    try {
      const targetId = revisionTargetProject.id || revisionTargetProject.projectId;
      const payload: any = {
        isRevisionSubmission: true,
        revisionReason: revReason.trim(),
        revisionQty: revQty.trim() || '1',
        revisionUnit: revUnit.trim() || 'Nos.',
        orderType: revOrderType.trim().toUpperCase(),
        costCenter: revCostCenter.trim().toUpperCase(),
        techSpec: revTechSpec.trim() || 'NA',
        techSpecPdf: revTechSpecPdf || null,
        machineModel: revMachineModel.trim(),
        productDescription: revProductDescription.trim(),
        deliveryCommitmentDate: revDeliveryCommitmentDate ? new Date(revDeliveryCommitmentDate) : undefined,
        targetDispatchDate: revTargetDispatchDate ? new Date(revTargetDispatchDate) : undefined,
        stages: revStages.map((st, idx) => ({
          stageCode: st.stageCode,
          title: st.title,
          leadRole: st.leadRole,
          weightPercent: st.weightPercent,
          targetDate: st.targetDate,
          notes: st.notes,
          order: idx + 1
        }))
      };

      const res = await updateProject({ id: targetId, ...payload }).unwrap();
      dispatch(
        addToast({
          type: 'success',
          message:
            res.message ||
            `All set! ${revNextCode} submitted for ${revisionTargetProject.workOrderNumber}.`
        })
      );
      if (previewProject && (previewProject.id === targetId || previewProject.projectId === targetId)) {
        setPreviewProject(res.project);
      }
      if (woPdfProject && (woPdfProject.id === targetId || woPdfProject.projectId === targetId)) {
        setWoPdfProject(res.project);
      }
      setRevisionTargetProject(null);
      if (res.revisionPending && (res.project?.id || res.project?.workOrderNumber)) {
        setApprovalModalTarget({
          idOrWo: res.project.id || res.project.workOrderNumber,
          project: res.project
        });
      }
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'We could not submit this revision right now. Please try again.'
        })
      );
    }
  };

  // Submit Create or Update Project
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (creationMode === 'CUSTOMER_PO' && !selectedPoId && !customerName) {
      dispatch(
        addToast({
          type: 'warning',
          message: 'Please pick a confirmed customer purchase order or switch to direct entry.'
        })
      );
      return;
    }

    if (!orderType.trim()) {
      dispatch(
        addToast({
          type: 'warning',
          message: 'Please select an Order Type so we can assign the right Work Order prefix.'
        })
      );
      return;
    }

    if (!costCenter.trim()) {
      dispatch(
        addToast({
          type: 'warning',
          message: 'Please select a Cost Center before saving.'
        })
      );
      return;
    }

    if (!customerName.trim() || !machineModel.trim()) {
      dispatch(
        addToast({
          type: 'warning',
          message: 'Customer Name and Machine Model are required.'
        })
      );
      return;
    }

    try {
      const cleanWo = workOrderNumber.trim().toUpperCase();
      const normalizedCostCenter = costCenter.trim().toUpperCase();
      const payload: any = {
        orderType: orderType.trim().toUpperCase(),
        workOrderNumber: cleanWo,
        projectId: cleanWo,
        projectName: projectName.trim() || `${customerName} — ${machineModel}`,
        customerName: customerName.trim(),
        machineModel: machineModel.trim(),
        productDescription: productDescription.trim(),
        costCenter: normalizedCostCenter,
        techSpec: techSpec.trim() || 'NA',
        techSpecPdf: techSpecPdf || null,
        deliveryCommitmentDate: deliveryCommitmentDate ? new Date(deliveryCommitmentDate) : undefined,
        targetDispatchDate: targetDispatchDate ? new Date(targetDispatchDate) : undefined,
        customerPoId: creationMode === 'CUSTOMER_PO' ? selectedPoId : undefined,
        contractValue: {
          currency,
          amount: Number(amount) || 0,
          exchangeRate: Number(exchangeRate) || 1.0,
          costCenter: normalizedCostCenter,
          techSpec: techSpec.trim() || 'NA'
        },
        stages: configuredStages.map((st, idx) => ({
          stageCode: st.stageCode,
          title: st.title,
          leadRole: st.leadRole,
          weightPercent: st.weightPercent,
          targetDate: st.targetDate,
          notes: st.notes,
          order: idx + 1
        }))
      };

      if (modalMode === 'EDIT' && editProjectId) {
        const res = await updateProject({ id: editProjectId, ...payload }).unwrap();
        dispatch(
          addToast({
            type: 'success',
            message:
              res.message ||
              `All set! Project ${res.project?.workOrderNumber || workOrderNumber} updated successfully.`
          })
        );
        if (previewProject && (previewProject.id === editProjectId || previewProject.projectId === editProjectId)) {
          setPreviewProject(res.project);
        }
        if (woPdfProject && (woPdfProject.id === editProjectId || woPdfProject.projectId === editProjectId)) {
          setWoPdfProject(res.project);
        }
        if (res.revisionPending && (res.project?.id || res.project?.workOrderNumber)) {
          setApprovalModalTarget({
            idOrWo: res.project.id || res.project.workOrderNumber,
            project: res.project
          });
        }
      } else {
        const res = await createProject(payload).unwrap();
        dispatch(setActiveProjectId(res.project?.projectId));
        dispatch(
          addToast({
            type: 'success',
            message: `All set! Master Work Order ${res.project?.workOrderNumber} created. Opening Approval Preview...`
          })
        );
        if (res.project?.id || res.project?.workOrderNumber) {
          setApprovalModalTarget({
            idOrWo: res.project.id || res.project.workOrderNumber,
            project: res.project
          });
        }
      }

      setIsModalOpen(false);
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'We could not save this project right now. Please try again.'
        })
      );
    }
  };

  // Delete Project Handler
  const handleDeleteProject = async () => {
    if (!deleteConfirm?.project) return;
    const target = deleteConfirm.project;

    try {
      await deleteProject(target.id || target.projectId).unwrap();
      dispatch(
        addToast({
          type: 'success',
          message: `All set! Project ${target.workOrderNumber} deleted successfully.`
        })
      );
      setDeleteConfirm(null);
      if (previewProject?.id === target.id || previewProject?.projectId === target.projectId) {
        setPreviewProject(null);
      }
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'We could not delete this project right now. Please try again.'
        })
      );
    }
  };

  // Distinct Values for Excel Column Filters
  const distinctValues = useMemo(() => {
    const build = (getter: (r: any) => string) => {
      const map: Record<string, number> = {};
      projects.forEach((r: any) => {
        const v = getter(r) || '(Blanks)';
        map[v] = (map[v] || 0) + 1;
      });
      return Object.entries(map)
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count);
    };

    return {
      workOrderNumber: build((r) => r.workOrderNumber),
      orderType: build((r) => r.orderType),
      costCenter: build((r) => String(r.costCenter || r.contractValue?.costCenter || '').trim().toUpperCase()),
      projectId: build((r) => r.projectId),
      customerPoNumber: build((r) => r.customerPoNumber || r.customerPoRef?.poNumber),
      customerName: build((r) => r.customerName),
      machineModel: build((r) => r.machineModel),
      currentStage: build((r) => r.currentStage?.replace(/_/g, ' ')),
      status: build((r) => r.status)
    };
  }, [projects]);

  // Filtered & Sorted Projects
  const filteredProjects = useMemo(() => {
    let result = projects.filter((r: any) => {
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const rowCostCenter = String(r.costCenter || r.contractValue?.costCenter || '').toLowerCase();
        const matches =
          r.workOrderNumber?.toLowerCase().includes(q) ||
          r.orderType?.toLowerCase().includes(q) ||
          rowCostCenter.includes(q) ||
          r.projectId?.toLowerCase().includes(q) ||
          r.customerName?.toLowerCase().includes(q) ||
          ((r as any).customerCode || '').toLowerCase().includes(q) ||
          r.machineModel?.toLowerCase().includes(q) ||
          r.customerPoNumber?.toLowerCase().includes(q) ||
          r.projectName?.toLowerCase().includes(q);
        if (!matches) return false;
      }

      if (excelFilters.workOrderNumber && !excelFilters.workOrderNumber.includes(r.workOrderNumber || '(Blanks)')) return false;
      if (excelFilters.orderType && !excelFilters.orderType.includes(r.orderType || '(Blanks)')) return false;
      const normalizedRowCc = String(r.costCenter || r.contractValue?.costCenter || '').trim().toUpperCase();
      if (excelFilters.costCenter && !excelFilters.costCenter.includes(normalizedRowCc || '(Blanks)')) return false;
      if (excelFilters.projectId && !excelFilters.projectId.includes(r.projectId || '(Blanks)')) return false;
      if (excelFilters.customerPoNumber && !excelFilters.customerPoNumber.includes(r.customerPoNumber || r.customerPoRef?.poNumber || '(Blanks)')) return false;
      if (excelFilters.customerName && !excelFilters.customerName.includes(r.customerName || '(Blanks)')) return false;
      if (excelFilters.machineModel && !excelFilters.machineModel.includes(r.machineModel || '(Blanks)')) return false;
      if (excelFilters.currentStage && !excelFilters.currentStage.includes(r.currentStage?.replace(/_/g, ' ') || '(Blanks)')) return false;
      if (excelFilters.status && !excelFilters.status.includes(r.status || '(Blanks)')) return false;

      return true;
    });

    result.sort((a: any, b: any) => {
      let va = sortField === 'costCenter' ? (a.costCenter || a.contractValue?.costCenter || '') : a[sortField];
      let vb = sortField === 'costCenter' ? (b.costCenter || b.contractValue?.costCenter || '') : b[sortField];
      if (typeof va === 'string') va = va.toLowerCase();
      if (typeof vb === 'string') vb = vb.toLowerCase();
      if (va < vb) return sortDirection === 'asc' ? -1 : 1;
      if (va > vb) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [projects, searchTerm, excelFilters, sortField, sortDirection]);

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    Object.values(excelFilters).some((f) => f !== null);

  const handleResetFilters = () => {
    setSearchTerm('');
    setExcelFilters({
      workOrderNumber: null,
      orderType: null,
      costCenter: null,
      projectId: null,
      customerPoNumber: null,
      customerName: null,
      machineModel: null,
      currentStage: null,
      status: null
    });
  };

  const formatCurrency = (amt: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amt || 0);
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return 'TBD';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  const formatDateTime = (dateStr?: string) => {
    if (!dateStr) return 'N/A';
    try {
      return new Date(dateStr).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return dateStr;
    }
  };

  // Formats date as DD-MMM-YY (e.g. 14-Aug-26) for official Machine House Work Order sheet
  const formatWoSheetDate = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '';
      const day = String(d.getDate()).padStart(2, '0');
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const mon = months[d.getMonth()];
      const yr = String(d.getFullYear()).slice(-2);
      return `${day}-${mon}-${yr}`;
    } catch {
      return '';
    }
  };

  // Isolated Single-Page A4 Portrait Print / Download PDF Handler for Work Order Sheet
  const handlePrintWorkOrderPdf = () => {
    const printContent = document.getElementById('wo-printable-document');
    if (!printContent || !woPdfProject) {
      window.print();
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.className = 'fixed right-0 bottom-0 w-0 h-0 border-0 opacity-0 pointer-events-none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }

    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((el) => el.outerHTML)
      .join('\n');

    const safeTitle = `Work_Order_${String(woPdfProject.workOrderNumber || 'WO').replace(/[^a-zA-Z0-9_-]/g, '_')}`;

    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${safeTitle}</title>
          ${styles}
          <style>
            @page {
              size: A4 landscape;
              margin: 8mm;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
              font-family: 'Times New Roman', Times, serif;
            }
            * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
            }
            #wo-print-wrapper {
              width: 100%;
              max-width: 280mm;
              margin: 0 auto;
            }
          </style>
        </head>
        <body>
          <div id="wo-print-wrapper">
            ${printContent.innerHTML}
          </div>
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }, 450);
  };

  const previewDesignSubStages = useMemo(() => {
    if (!previewProject?.milestones) return [];
    const designMilestone = previewProject.milestones.find(
      (m: any) =>
        m.stageCode === 'DESIGN_BOM' ||
        m.stage === 'DESIGN_BOM' ||
        m.departmentModule === 'design'
    );
    return designMilestone?.subStages || [];
  }, [previewProject]);

  return (
    <div className="space-y-4">
      {/* Top Dedicated In-Line Table Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Left Side: Dedicated Search Bar */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search projects by Work Order No., Customer, Machine, PO..."
            className="w-full pl-9 pr-9 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all placeholder:text-slate-400"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Right Side: Reset Filters & Primary Create Button */}
        <div className="flex items-center gap-2 justify-end">
          {hasActiveFilters && (
            <button
              onClick={handleResetFilters}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}

          <WorkOrderExcelButton
            search={searchTerm}
            label="Export Excel"
            title="Download Excel tracker (1 tab per Work Order)"
          />

          <button
            onClick={handleOpenCreateModal}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 active:bg-orange-700 rounded-xl shadow-xs shadow-orange-500/20 transition-all shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create Project</span>
          </button>
        </div>
      </div>

      {/* Universal Projects Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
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
                    distinctValues={distinctValues.workOrderNumber}
                    selectedValues={excelFilters.workOrderNumber}
                    onFilterChange={(selected) =>
                      setExcelFilters((prev) => ({ ...prev, workOrderNumber: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                  />
                </th>
                <th className="py-3 px-3">
                  <ExcelColumnFilter
                    title="Order Type"
                    columnKey="orderType"
                    distinctValues={distinctValues.orderType}
                    selectedValues={excelFilters.orderType}
                    onFilterChange={(selected) =>
                      setExcelFilters((prev) => ({ ...prev, orderType: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                  />
                </th>
                <th className="py-3 px-3">
                  <ExcelColumnFilter
                    title="Cost Center"
                    columnKey="costCenter"
                    distinctValues={distinctValues.costCenter}
                    selectedValues={excelFilters.costCenter}
                    onFilterChange={(selected) =>
                      setExcelFilters((prev) => ({ ...prev, costCenter: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                  />
                </th>
                <th className="py-3 px-3">
                  <ExcelColumnFilter
                    title="Customer PO"
                    columnKey="customerPoNumber"
                    distinctValues={distinctValues.customerPoNumber}
                    selectedValues={excelFilters.customerPoNumber}
                    onFilterChange={(selected) =>
                      setExcelFilters((prev) => ({ ...prev, customerPoNumber: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                  />
                </th>
                <th className="py-3 px-4">
                  <ExcelColumnFilter
                    title="Customer Name"
                    columnKey="customerName"
                    distinctValues={distinctValues.customerName}
                    selectedValues={excelFilters.customerName}
                    onFilterChange={(selected) =>
                      setExcelFilters((prev) => ({ ...prev, customerName: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                  />
                </th>
                <th className="py-3 px-4">
                  <ExcelColumnFilter
                    title="Machine / Product"
                    columnKey="machineModel"
                    distinctValues={distinctValues.machineModel}
                    selectedValues={excelFilters.machineModel}
                    onFilterChange={(selected) =>
                      setExcelFilters((prev) => ({ ...prev, machineModel: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                  />
                </th>
                <th className="py-3 px-3">
                  <div className="flex items-center gap-1 whitespace-nowrap">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>PO / Commitment Date</span>
                  </div>
                </th>
                <th className="py-3 px-3">
                  <ExcelColumnFilter
                    title="Status"
                    columnKey="status"
                    distinctValues={distinctValues.status}
                    selectedValues={excelFilters.status}
                    onFilterChange={(selected) =>
                      setExcelFilters((prev) => ({ ...prev, status: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                    align="right"
                  />
                </th>
                <th className="py-3 px-4 text-center w-36">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    Loading project records...
                  </td>
                </tr>
              ) : filteredProjects.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center">
                    <div className="max-w-sm mx-auto text-center space-y-2">
                      <Cpu className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-xs font-bold text-slate-700">No project records match criteria.</p>
                      <p className="text-[11px] text-slate-400">
                        Mint a new project using the "Create Project" button above.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredProjects
                  .slice((page - 1) * pageSize, page * pageSize)
                  .map((row: any, idx: number) => {
                  const poNum = row.customerPoNumber || row.customerPoRef?.poNumber;
                  const poDate = row.poReceiptDate || row.customerPoRef?.poDate;
                  const commDate = row.deliveryCommitmentDate || row.targetDispatchDate;

                  return (
                    <tr
                      key={row.id || idx}
                      className="hover:bg-slate-50/80 transition-colors group cursor-pointer"
                      title="Double-click row to preview Work Order"
                      onDoubleClick={() => {
                        setPreviewProject(row);
                        setDossierActiveTab('basic');
                      }}
                    >
                      <td className="py-3.5 px-3 text-center text-slate-400 text-[11px] font-mono">
                        {(page - 1) * pageSize + idx + 1}
                      </td>

                      {/* Clickable Work Order Identifier */}
                      <td className="py-3.5 px-4 font-mono font-extrabold text-slate-900 group-hover:text-orange-600 transition-colors">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-lg bg-orange-50 border border-orange-200 text-orange-700 text-xs">
                            {row.workOrderNumber}
                          </span>
                          {row.currentRevision && row.currentRevision !== 'REV-0' && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-800 text-[10px] font-mono font-extrabold">
                              {row.currentRevision}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewProject(row);
                              setDossierActiveTab('bom-boq');
                            }}
                            className="inline-flex items-center gap-1 cursor-pointer"
                            title="Click to inspect attached BOM & BOQ"
                          >
                            <WorkOrderBomBadge
                              isBomLocked={row.isBomLocked}
                              bomStatus={row.bomStatus}
                              bomAttached={row.bomAttached}
                              attachedDrawingsCount={row.attachedDrawingsCount}
                            />
                            {row.bomAttached && (
                              <span className="px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-mono font-bold text-slate-700">
                                {row.bomItems?.length || 0} BOQ
                              </span>
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        {row.orderType ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-bold whitespace-nowrap">
                            {row.orderType}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-3">
                        {(() => {
                          const cc = String(row.costCenter || row.contractValue?.costCenter || '').trim().toUpperCase();
                          return cc ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 text-[10px] font-bold whitespace-nowrap">
                              {cc}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px]">—</span>
                          );
                        })()}
                      </td>

                      <td className="py-3.5 px-3">
                        {poNum ? (
                          <div className="flex items-center gap-1 text-slate-800 font-mono text-[11px]">
                            <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{poNum}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">Direct Entry</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(row as any).customerCode && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold shrink-0">
                              {(row as any).customerCode}
                            </span>
                          )}
                          <span>{row.customerName}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="max-w-xs">
                          <span className="font-semibold text-slate-800">{row.machineModel}</span>
                          {row.productDescription && (
                            <p className="text-[11px] text-slate-400 italic truncate">
                              {row.productDescription}
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 font-mono text-[11px] whitespace-nowrap">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 text-slate-500">
                            <span className="font-sans text-[10px] font-bold uppercase text-slate-400 w-11">
                              PO:
                            </span>
                            <span className="text-slate-700 font-semibold">
                              {poDate ? formatDate(poDate) : '—'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-sans text-[10px] font-bold uppercase text-slate-400 w-11">
                              Commit:
                            </span>
                            <span className="text-emerald-700 font-bold">
                              {formatDate(commDate)}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td
                        className="py-3.5 px-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {row.status === 'CREATED' ? (
                          <button
                            type="button"
                            onClick={() =>
                              setApprovalModalTarget({
                                idOrWo: row.id || row.workOrderNumber || row.projectId,
                                project: row
                              })
                            }
                            title="Review Assigned Stages & Approve Project"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-50 hover:bg-emerald-600 text-amber-800 hover:text-white border border-amber-300 hover:border-emerald-600 transition-all cursor-pointer"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>Pending Approval</span>
                          </button>
                        ) : (
                          (() => {
                            const meta = getWorkOrderStatusMeta(row.status);
                            return (
                              <div className="flex flex-col items-start gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setApprovalModalTarget({
                                      idOrWo: row.id || row.workOrderNumber || row.projectId,
                                      project: row
                                    })
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold hover:ring-2 hover:ring-orange-300 transition-all cursor-pointer ${meta.className}`}
                                  title="View Approved Release Preview & Download PDF"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{meta.shortLabel}</span>
                                </button>
                                {row.pendingRevision && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setApprovalModalTarget({
                                        idOrWo: row.id || row.workOrderNumber || row.projectId,
                                        project: row
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 hover:bg-orange-500 text-amber-800 hover:text-white border border-amber-300 transition-all cursor-pointer whitespace-nowrap"
                                    title="Review & Approve Pending Work Order Revision"
                                  >
                                    <AlertTriangle className="w-3 h-3" />
                                    <span>{row.pendingRevision.revisionCode} Pending Approval</span>
                                  </button>
                                )}
                              </div>
                            );
                          })()
                        )}
                      </td>

                      <td
                        className="py-3.5 px-4 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {(() => {
                          const editWin = checkProjectTimeWindow(row, 'EDIT');
                          const delWin = checkProjectTimeWindow(row, 'DELETE');
                          return (
                            <div className="flex items-center justify-center gap-1">
                              {/* Costing Dashboard Icon Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  dispatch(setActiveProjectId(row.workOrderNumber || row.projectId));
                                  router.push('/project-setup/costing');
                                }}
                                title="Costing Dashboard"
                                className="p-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors"
                              >
                                <IndianRupee className="w-4 h-4" />
                              </button>

                              {/* Kanban Icon Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  dispatch(setActiveProjectId(row.workOrderNumber || row.projectId));
                                  router.push('/project-setup/kanban');
                                }}
                                title="Kanban Board"
                                className="p-1.5 text-orange-500 hover:text-orange-700 hover:bg-orange-50 rounded-lg transition-colors"
                              >
                                <Kanban className="w-4 h-4" />
                              </button>

                              {/* Milestones Icon Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  dispatch(setActiveProjectId(row.workOrderNumber || row.projectId));
                                  router.push('/project-setup/milestones');
                                }}
                                title="Milestones"
                                className="p-1.5 text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors"
                              >
                                <CalendarCheck className="w-4 h-4" />
                              </button>

                              {/* Excel Download Icon Button */}
                              <WorkOrderExcelButton
                                variant="icon"
                                projectId={row.id || row.projectId}
                                fileNameHint={row.workOrderNumber || row.projectId}
                                title={`Download Excel Tracker (${row.workOrderNumber || row.projectId})`}
                              />

                              {/* Preview Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  setPreviewProject(row);
                                  setDossierActiveTab('basic');
                                }}
                                title="Preview Dossier"
                                className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                              >
                                <Eye className="w-4 h-4" />
                              </button>

                              {/* Revise Work Order Icon Button (Shown ONLY After First Approval) */}
                              {row.status !== 'CREATED' && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenRevisionModal(row)}
                                  title={`Revise Work Order (${row.workOrderNumber})`}
                                  className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                                >
                                  <GitBranch className="w-4 h-4" />
                                </button>
                              )}

                              {/* Edit Button (Locked After First Approval) */}
                              {(() => {
                                const isApprovedLocked = row.status !== 'CREATED';
                                const canEdit = editWin.allowed && !isApprovedLocked;
                                return (
                                  <button
                                    type="button"
                                    disabled={!canEdit}
                                    onClick={() => handleOpenEditModal(row)}
                                    title={
                                      isApprovedLocked
                                        ? 'Approved Work Orders cannot be edited directly. Use Revise Work Order.'
                                        : editWin.allowed
                                        ? 'Edit Work Order'
                                        : editWin.message
                                    }
                                    className={`p-1.5 rounded-lg transition-colors ${
                                      canEdit
                                        ? 'text-orange-500 hover:text-orange-700 hover:bg-orange-50 cursor-pointer'
                                        : 'text-slate-300 opacity-50 cursor-not-allowed'
                                    }`}
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                );
                              })()}

                              {/* Delete Button */}
                              <button
                                type="button"
                                disabled={!delWin.allowed}
                                onClick={() => {
                                  if (!delWin.allowed) return;
                                  setDeleteConfirm({ isOpen: true, project: row });
                                }}
                                title={delWin.allowed ? 'Delete Work Order' : delWin.message}
                                className={`p-1.5 rounded-lg transition-colors ${
                                  delWin.allowed
                                    ? 'text-red-500 hover:text-red-700 hover:bg-red-50 cursor-pointer'
                                    : 'text-slate-300 opacity-50 cursor-not-allowed'
                                }`}
                              >
                                <Trash2 className="w-4 h-4" />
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

      {/* Create / Edit Project Modal (Wide expansive layout so all fields fit comfortably) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[96vw] xl:max-w-[1520px] 2xl:max-w-[1680px] overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto">
            {/* Crisp White Header Ribbon with Amber/Yellow Top Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Cpu className="w-4 h-4 text-amber-700" />
                </div>
                <div>
                  <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                    {modalMode === 'EDIT' ? `Edit Project — ${workOrderNumber}` : 'Create Project — Mint Master Work Order'}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {modalMode === 'EDIT'
                      ? 'Update project commercial terms, commitment dates, and milestone directives'
                      : 'Work order generation with Customer PO sync and custom department stages'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Expansive Form Body */}
            <form onSubmit={handleFormSubmit} className="p-5 sm:p-6 space-y-5 max-h-[86vh] overflow-y-auto">
              {/* Section 1: Creation Source & Customer PO Selection */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    Project Creation Source *
                  </label>
                  <div className="flex items-center gap-2 p-1 bg-slate-200/70 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setCreationMode('CUSTOMER_PO')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        creationMode === 'CUSTOMER_PO'
                          ? 'bg-orange-500 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      From Customer PO
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreationMode('DIRECT');
                        setSelectedPoId('');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        creationMode === 'DIRECT'
                          ? 'bg-orange-500 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Direct Project Entry
                    </button>
                  </div>
                </div>

                {creationMode === 'CUSTOMER_PO' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Select Confirmed Customer PO *
                    </label>
                    <SmartSelect
                      value={selectedPoId}
                      onChange={(e) => handleSelectPo(e.target.value)}
                      required={modalMode === 'CREATE'}
                      className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-medium"
                    >
                      <option value="">-- Choose OA-Approved Customer Purchase Order --</option>
                      {selectedPoId &&
                        !availablePos.some((po: any) => (po._id || po.id) === selectedPoId) && (
                          <option value={selectedPoId}>
                            {editingLinkedPoLabel || selectedPoId}
                          </option>
                        )}
                      {availablePos.map((po: any) => (
                        <option key={po._id || po.id} value={po._id || po.id}>
                          {po.poNumber} {po.orderAcceptanceNumber ? `(OA: ${po.orderAcceptanceNumber})` : ''} • {po.customerCode || po.customer?.customerCode ? `${po.customerCode || po.customer?.customerCode} — ` : ''}{po.companyName || po.customerName} • ({po.items?.[0]?.modelCode || po.items?.[0]?.description || 'Machine'}) {po.deliveryCommitmentDate ? `• Commitment: ${formatDate(po.deliveryCommitmentDate)}` : ''}
                        </option>
                      ))}
                    </SmartSelect>
                  </div>
                )}
              </div>

              {/* Section 2: Order Type, Work Order & Commitment Timeline */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Order Type<span className="text-red-500 font-bold ml-0.5">*</span>
                  </label>
                  <SmartSelect
                    value={orderType}
                    required
                    onChange={(e) => {
                      const nextType = e.target.value;
                      setOrderType(nextType);
                      if (modalMode === 'CREATE') {
                        generateSuggestedIds(nextType);
                      }
                    }}
                    className={`w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-semibold ${
                      !orderType ? 'border-l-2 border-l-red-400' : ''
                    }`}
                  >
                    <option value="">Select Order Type</option>
                    {PROJECT_ORDER_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type} ({orderTypePrefixMap[type] || 'WO'})
                      </option>
                    ))}
                  </SmartSelect>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Work Order Number<span className="text-red-500 font-bold ml-0.5">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={workOrderNumber}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setWorkOrderNumber(val);
                      setProjectId(val);
                    }}
                    placeholder="e.g. A-2026-1001"
                    className={`w-full px-3.5 py-2.5 text-xs rounded-xl focus:outline-none font-mono font-bold transition-all ${
                      duplicateWorkOrderProject
                        ? 'bg-red-50/60 border border-red-400 text-red-700 focus:ring-2 focus:ring-red-500/20 focus:border-red-500'
                        : !workOrderNumber.trim()
                        ? 'bg-slate-50 border border-slate-200 border-l-2 border-l-red-400 text-orange-600 focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500'
                        : 'bg-slate-50 border border-slate-200 text-orange-600 focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500'
                    }`}
                  />
                  {duplicateWorkOrderProject && (
                    <p className="mt-1.5 text-[11px] font-semibold text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Work Order <strong className="font-mono">{workOrderNumber.trim().toUpperCase()}</strong> is already used by{' '}
                        <strong>{duplicateWorkOrderProject.customerName}</strong>. Please enter a unique number.
                      </span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Delivery Commitment Date
                  </label>
                  <input
                    type="date"
                    value={deliveryCommitmentDate}
                    onChange={(e) => {
                      setDeliveryCommitmentDate(e.target.value);
                      if (!targetDispatchDate) setTargetDispatchDate(e.target.value);
                    }}
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-mono font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Target Dispatch Date<span className="text-red-500 font-bold ml-0.5">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={targetDispatchDate}
                    onChange={(e) => setTargetDispatchDate(e.target.value)}
                    className={`w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-mono font-semibold ${
                      !targetDispatchDate ? 'border-l-2 border-l-red-400' : ''
                    }`}
                  />
                </div>
              </div>

              {/* Section 3: Customer & Contract Value */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Customer / Client Name<span className="text-red-500 font-bold ml-0.5">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Customer / company name"
                    className={`w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-semibold ${
                      !customerName.trim() ? 'border-l-2 border-l-red-400' : ''
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Contract Value (₹)<span className="text-red-500 font-bold ml-0.5">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">
                      ₹
                    </span>
                    <input
                      type="number"
                      required
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0"
                      className={`w-full pl-8 pr-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-mono font-bold ${
                        !String(amount).trim() ? 'border-l-2 border-l-red-400' : ''
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Section 3A: Product / Machine Model & Description / Specification (Side-by-side Equal Width) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Product / Machine Model<span className="text-red-500 font-bold ml-0.5">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={machineModel}
                    onChange={(e) => setMachineModel(e.target.value)}
                    placeholder="Model name"
                    className={`w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-extrabold text-slate-900 leading-snug resize-y ${
                      !machineModel.trim() ? 'border-l-2 border-l-red-400' : ''
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Description / Specification
                  </label>
                  <textarea
                    rows={3}
                    value={productDescription}
                    onChange={(e) => setProductDescription(e.target.value)}
                    placeholder="Machine description & technical specifications"
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-medium text-slate-800 placeholder:text-slate-400 leading-snug resize-y"
                  />
                </div>
              </div>

              {/* Section 3B: Work Order Sheet Metadata (Cost Center, Tech Spec & Tech Spec PDF) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Cost Center<span className="text-red-500 font-bold ml-0.5">*</span>
                  </label>
                  <SmartSelect
                    value={costCenter}
                    required
                    onChange={(e) => setCostCenter(e.target.value)}
                    className={`w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-semibold ${
                      !costCenter ? 'border-l-2 border-l-red-400' : ''
                    }`}
                  >
                    <option value="">Select Cost Center</option>
                    {PROJECT_COST_CENTERS.map((cc) => (
                      <option key={cc} value={cc}>
                        {cc}
                      </option>
                    ))}
                    {costCenter &&
                      !(PROJECT_COST_CENTERS as readonly string[]).includes(costCenter) && (
                        <option value={costCenter}>{costCenter}</option>
                      )}
                  </SmartSelect>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Tech Spec
                  </label>
                  <input
                    type="text"
                    value={techSpec}
                    onChange={(e) => setTechSpec(e.target.value)}
                    placeholder="NA"
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Technical Specification Sheet (PDF)
                  </label>
                  {techSpecPdf ? (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 bg-orange-50/60 border border-orange-200 rounded-xl">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-red-600 shrink-0" />
                        <span className="text-xs font-bold text-slate-800 truncate">
                          {techSpecPdf.fileName || 'Tech_Spec.pdf'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {resolveS3DocumentHref(techSpecPdf) && (
                          <a
                            href={resolveS3DocumentHref(techSpecPdf)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="See PDF"
                            className="p-1 text-slate-500 hover:text-orange-600 rounded-lg hover:bg-white transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <label
                          title="Replace PDF"
                          className="px-2 py-1 text-[10px] font-bold text-orange-700 bg-white border border-orange-200 hover:bg-orange-100 rounded-lg cursor-pointer transition-colors"
                        >
                          {isUploadingTechSpecPdf ? '...' : 'Replace'}
                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            onChange={handleTechSpecPdfUpload}
                            disabled={isUploadingTechSpecPdf}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          title="Remove PDF"
                          onClick={() => setTechSpecPdf(null)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-bold text-slate-600 bg-slate-50 hover:bg-orange-50/50 border border-dashed border-slate-300 hover:border-orange-400 rounded-xl cursor-pointer transition-all">
                      {isUploadingTechSpecPdf ? (
                        <>
                          <Loader2 className="w-4 h-4 text-orange-500 animate-spin" />
                          <span>Uploading PDF...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4 text-orange-500" />
                          <span>Upload Tech Spec PDF</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={handleTechSpecPdfUpload}
                        disabled={isUploadingTechSpecPdf}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Section 5: Department Stages Configuration (Self-added by user, not pre-populated by default) */}
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                      Department Stages Configuration
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Add milestones, target dates, and instructions for each department
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {configuredStages.length === 0 && (
                      <button
                        type="button"
                        onClick={handleLoadStandardStages}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
                      >
                        <ListPlus className="w-3.5 h-3.5" />
                        <span>Load Standard Template</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleAddStage}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs shadow-orange-500/20 transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Stage</span>
                    </button>
                  </div>
                </div>

                {configuredStages.length === 0 ? (
                  <div className="p-8 text-center bg-slate-50/80 rounded-2xl border border-dashed border-slate-300 space-y-2">
                    <Layers className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-xs font-bold text-slate-700">No Department Stages Added Yet</p>
                    <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                      Click the &ldquo;Add Stage&rdquo; button above to configure milestones for Design, Purchase, Production, Quality, etc.
                    </p>
                    <button
                      type="button"
                      onClick={handleAddStage}
                      className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add First Stage</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {configuredStages.map((st, idx) => (
                      <div
                        key={idx}
                        className="p-4 bg-slate-50/80 border border-slate-200 rounded-2xl space-y-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                          {/* Stage Number & Title / Dropdown */}
                          <div className="sm:col-span-7 flex items-center gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-orange-100 text-orange-700 font-bold text-xs flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="flex-1">
                              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                Stage Name *
                              </label>
                              <div className="flex items-center gap-1.5">
                                <SmartSelect
                                  value={st.stageCode}
                                  onChange={(e) => {
                                    const code = e.target.value;
                                    const found = stageMasters.find((sm: any) => sm.stageCode === code);
                                    setConfiguredStages((prev) =>
                                      prev.map((s, i) =>
                                        i === idx
                                          ? {
                                              ...s,
                                              stageCode: code,
                                              title: found ? found.stageName : s.title,
                                              leadRole: found ? found.leadRole : s.leadRole
                                            }
                                          : s
                                      )
                                    );
                                  }}
                                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-semibold"
                                >
                                  <option value={st.stageCode}>{st.title || st.stageCode}</option>
                                  {stageMasters.map((sm: any) => (
                                    <option key={sm.stageCode} value={sm.stageCode}>
                                      {sm.stageName} ({sm.stageCode})
                                    </option>
                                  ))}
                                </SmartSelect>
                              </div>
                            </div>
                          </div>

                          {/* Target Date */}
                          <div className="sm:col-span-4">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                              Target Date *
                            </label>
                            <input
                              type="date"
                              required
                              value={st.targetDate}
                              onChange={(e) => {
                                const val = e.target.value;
                                setConfiguredStages((prev) =>
                                  prev.map((s, i) => (i === idx ? { ...s, targetDate: val } : s))
                                );
                              }}
                              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-mono font-semibold"
                            />
                          </div>

                          {/* Remove Button */}
                          <div className="sm:col-span-1 flex justify-end items-end pt-4 sm:pt-0">
                            <button
                              type="button"
                              onClick={() => handleRemoveStage(idx)}
                              title="Remove Stage"
                              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Notes Row */}
                        <div>
                          <input
                            type="text"
                            value={st.notes}
                            onChange={(e) => {
                              const val = e.target.value;
                              setConfiguredStages((prev) =>
                                prev.map((s, i) => (i === idx ? { ...s, notes: val } : s))
                              );
                            }}
                            placeholder="Department directives or milestone instructions..."
                            className="w-full px-3.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 placeholder:text-slate-400"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Modal Footer Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating || isUpdating || Boolean(duplicateWorkOrderProject)}
                  className="px-6 py-2.5 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 active:bg-orange-700 rounded-xl shadow-xs shadow-orange-500/20 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>
                    {isCreating || isUpdating
                      ? 'Saving...'
                      : modalMode === 'EDIT'
                      ? 'Save Changes'
                      : 'Mint Master Project'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dedicated Work Order Revision Modal (Only for Already-Approved Work Orders) */}
      {revisionTargetProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[96vw] xl:max-w-[1440px] 2xl:max-w-[1560px] overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto">
            {/* Crisp White Header Ribbon with Amber Top Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <GitBranch className="w-4 h-4 text-amber-700" />
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                    Revise Work Order — {revisionTargetProject.workOrderNumber}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 font-mono text-[11px] font-extrabold">
                    {revNextCode}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-red-600 text-[10px] font-bold">
                    * Required fields
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRevisionTargetProject(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitRevision} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              {/* Immutable Identity Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Work Order No.</span>
                  <span className="font-mono font-extrabold text-orange-600">
                    {revisionTargetProject.workOrderNumber}
                  </span>
                  <span className="ml-2 px-1.5 py-0.5 rounded-md bg-slate-200 text-slate-700 font-mono text-[10px] font-bold">
                    Current: {revisionTargetProject.currentRevision || 'REV-0'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Customer</span>
                  <span className="font-bold text-slate-900">
                    {revisionTargetProject.customerCode ? `[${revisionTargetProject.customerCode}] ` : ''}
                    {revisionTargetProject.customerName}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Customer PO</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {revisionTargetProject.customerPoNumber ||
                      revisionTargetProject.customerPoRef?.poNumber ||
                      'Direct Entry'}
                  </span>
                </div>
              </div>

              {/* Section A: Revision Record Details */}
              <div className="p-4 bg-amber-50/70 border border-amber-300 rounded-2xl space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-8">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Revision Description / Reason<span className="text-red-500 font-bold ml-0.5">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={revReason}
                      onChange={(e) => setRevReason(e.target.value)}
                      placeholder="What changed in this revision (appears in Work Order PDF & department alerts)"
                      className={`w-full px-3.5 py-2.5 text-xs bg-white border border-amber-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-semibold ${
                        !revReason.trim() ? 'border-l-2 border-l-red-400' : ''
                      }`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">Qty</label>
                    <input
                      type="text"
                      value={revQty}
                      onChange={(e) => setRevQty(e.target.value)}
                      placeholder="1"
                      className="w-full px-3 py-2.5 text-xs bg-white border border-amber-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-mono font-semibold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">Unit</label>
                    <input
                      type="text"
                      value={revUnit}
                      onChange={(e) => setRevUnit(e.target.value)}
                      placeholder="Nos."
                      className="w-full px-3 py-2.5 text-xs bg-white border border-amber-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* Section B: Technical Details & Technical Specification Sheet (PDF) */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Machine / Product Model<span className="text-red-500 font-bold ml-0.5">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={revMachineModel}
                      onChange={(e) => setRevMachineModel(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Tech Spec Reference
                    </label>
                    <input
                      type="text"
                      value={revTechSpec}
                      onChange={(e) => setRevTechSpec(e.target.value)}
                      placeholder="NA"
                      className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Technical Specification Sheet (PDF)
                    </label>
                    {revTechSpecPdf ? (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-orange-50/60 border border-orange-200 rounded-xl">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-red-600 shrink-0" />
                          <span className="text-xs font-bold text-slate-800 truncate">
                            {revTechSpecPdf.fileName || 'Tech_Spec.pdf'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {resolveS3DocumentHref(revTechSpecPdf) && (
                            <a
                              href={resolveS3DocumentHref(revTechSpecPdf)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="See PDF"
                              className="p-1 text-slate-500 hover:text-orange-600 rounded-lg hover:bg-white transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <label
                            title="Replace PDF"
                            className="px-2 py-1 text-[10px] font-bold text-orange-700 bg-white border border-orange-200 hover:bg-orange-100 rounded-lg cursor-pointer transition-colors"
                          >
                            {isUploadingRevPdf ? '...' : 'Replace'}
                            <input
                              type="file"
                              accept="application/pdf,.pdf"
                              onChange={handleRevPdfUpload}
                              disabled={isUploadingRevPdf}
                              className="hidden"
                            />
                          </label>
                          <button
                            type="button"
                            title="Remove PDF"
                            onClick={() => setRevTechSpecPdf(null)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-bold text-slate-600 bg-slate-50 hover:bg-orange-50/50 border border-dashed border-slate-300 hover:border-orange-400 rounded-xl cursor-pointer transition-all">
                        {isUploadingRevPdf ? (
                          <>
                            <Loader2 className="w-4 h-4 text-orange-500 animate-spin" />
                            <span>Uploading PDF...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-4 h-4 text-orange-500" />
                            <span>Upload Revised Tech Spec PDF</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={handleRevPdfUpload}
                          disabled={isUploadingRevPdf}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Product Technical Description &amp; Specifications
                  </label>
                  <textarea
                    rows={3}
                    value={revProductDescription}
                    onChange={(e) => setRevProductDescription(e.target.value)}
                    placeholder="Technical specifications, model details, and revisions..."
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-mono text-slate-800"
                  />
                </div>
              </div>

              {/* Section C: Classification & Schedule Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">Order Type</label>
                  <SmartSelect
                    value={revOrderType}
                    onChange={(e) => setRevOrderType(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-semibold"
                  >
                    <option value="">Select Order Type</option>
                    {PROJECT_ORDER_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </SmartSelect>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">Cost Center</label>
                  <SmartSelect
                    value={revCostCenter}
                    onChange={(e) => setRevCostCenter(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-semibold"
                  >
                    <option value="">Select Cost Center</option>
                    {PROJECT_COST_CENTERS.map((cc) => (
                      <option key={cc} value={cc}>
                        {cc}
                      </option>
                    ))}
                  </SmartSelect>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Delivery Commitment Date
                  </label>
                  <input
                    type="date"
                    value={revDeliveryCommitmentDate}
                    onChange={(e) => setRevDeliveryCommitmentDate(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-mono font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Target Dispatch Date
                  </label>
                  <input
                    type="date"
                    value={revTargetDispatchDate}
                    onChange={(e) => setRevTargetDispatchDate(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-mono font-semibold"
                  />
                </div>
              </div>

              {/* Section D: Department Stages & Target Dates */}
              <div className="space-y-2.5 pt-3 border-t border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                    Department Stages &amp; Target Dates
                  </h4>
                  <button
                    type="button"
                    onClick={handleAddRevStage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Stage</span>
                  </button>
                </div>

                {revStages.length > 0 && (
                  <div className="space-y-2">
                    {revStages.map((st, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                      >
                        <div className="sm:col-span-5">
                          <SmartSelect
                            value={st.stageCode}
                            onChange={(e) => {
                              const code = e.target.value;
                              const found = stageMasters.find((sm: any) => sm.stageCode === code);
                              setRevStages((prev) =>
                                prev.map((s, i) =>
                                  i === idx
                                    ? {
                                        ...s,
                                        stageCode: code,
                                        title: found ? found.stageName : s.title,
                                        leadRole: found ? found.leadRole : s.leadRole
                                      }
                                    : s
                                )
                              );
                            }}
                            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-semibold"
                          >
                            <option value={st.stageCode}>{st.title || st.stageCode}</option>
                            {stageMasters.map((sm: any) => (
                              <option key={sm.stageCode} value={sm.stageCode}>
                                {sm.stageName} ({sm.stageCode})
                              </option>
                            ))}
                          </SmartSelect>
                        </div>
                        <div className="sm:col-span-3">
                          <input
                            type="date"
                            value={st.targetDate}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRevStages((prev) =>
                                prev.map((s, i) => (i === idx ? { ...s, targetDate: val } : s))
                              );
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-mono font-semibold"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <input
                            type="text"
                            value={st.notes}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRevStages((prev) =>
                                prev.map((s, i) => (i === idx ? { ...s, notes: val } : s))
                              );
                            }}
                            placeholder="Stage note..."
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setRevStages((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRevisionTargetProject(null)}
                  className="px-5 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdating || isUploadingRevPdf}
                  className="px-6 py-2.5 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs shadow-orange-500/20 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  <span>{isUpdating ? 'Submitting...' : `Submit Revision (${revNextCode})`}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clickable Preview Dossier Modal (Spacious width w-full max-w-5xl xl:max-w-6xl) */}
      {previewProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[96vw] xl:max-w-[1520px] 2xl:max-w-[1680px] overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto">
            {/* Crisp White Header Ribbon with Amber/Yellow Top Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Cpu className="w-4 h-4 text-amber-700" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                      {previewProject.workOrderNumber} — {previewProject.customerName}
                    </h3>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {previewProject.machineModel}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Approve from Dossier (when status === 'CREATED') */}
                {previewProject.status === 'CREATED' && (
                  <button
                    type="button"
                    disabled={isApproving}
                    onClick={() =>
                      setApprovalModalTarget({
                        idOrWo: previewProject.id || previewProject.workOrderNumber || previewProject.projectId,
                        project: previewProject
                      })
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-all cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Review &amp; Approve</span>
                  </button>
                )}

                {/* Work Order PDF Sheet from Dossier */}
                <button
                  type="button"
                  onClick={() => setWoPdfProject(previewProject)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Work Order PDF</span>
                </button>

                {/* Revise from Dossier (Shown ONLY After First Approval) */}
                {previewProject.status !== 'CREATED' && (
                  <button
                    type="button"
                    onClick={() => {
                      const p = previewProject;
                      setPreviewProject(null);
                      handleOpenRevisionModal(p);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl shadow-xs transition-all cursor-pointer"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>Revise</span>
                  </button>
                )}

                {/* Edit from Dossier (Locked After First Approval) */}
                {(() => {
                  const editWin = checkProjectTimeWindow(previewProject, 'EDIT');
                  const isApprovedLocked = previewProject.status !== 'CREATED';
                  const canEdit = editWin.allowed && !isApprovedLocked;
                  return (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => {
                        if (!canEdit) return;
                        const p = previewProject;
                        setPreviewProject(null);
                        handleOpenEditModal(p);
                      }}
                      title={
                        isApprovedLocked
                          ? 'Approved Work Orders cannot be edited directly. Use Revise.'
                          : editWin.allowed
                          ? 'Edit Work Order'
                          : editWin.message
                      }
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl shadow-xs transition-all ${
                        canEdit
                          ? 'text-white bg-orange-500 hover:bg-orange-600 cursor-pointer'
                          : 'text-slate-300 bg-slate-100 border border-slate-200 opacity-50 cursor-not-allowed'
                      }`}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  );
                })()}

                {/* Delete from Dossier */}
                {(() => {
                  const delWin = checkProjectTimeWindow(previewProject, 'DELETE');
                  return (
                    <button
                      type="button"
                      disabled={!delWin.allowed}
                      onClick={() => {
                        if (!delWin.allowed) return;
                        setDeleteConfirm({ isOpen: true, project: previewProject });
                      }}
                      title={delWin.allowed ? 'Delete Work Order' : delWin.message}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl transition-all border ${
                        delWin.allowed
                          ? 'text-red-600 bg-red-50 hover:bg-red-100 border-red-200 cursor-pointer'
                          : 'text-slate-300 bg-slate-100 border-slate-200 opacity-50 cursor-not-allowed'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  );
                })()}

                {/* Costing from Dossier */}
                <button
                  type="button"
                  onClick={() => {
                    dispatch(setActiveProjectId(previewProject.workOrderNumber || previewProject.projectId));
                    router.push('/project-setup/costing');
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-xl shadow-xs transition-all"
                >
                  <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Costing</span>
                </button>

                {/* Kanban from Dossier */}
                <button
                  type="button"
                  onClick={() => {
                    dispatch(setActiveProjectId(previewProject.projectId));
                    router.push('/project-setup/kanban');
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl shadow-xs transition-all"
                >
                  <Kanban className="w-3.5 h-3.5 text-orange-500" />
                  <span>Kanban</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewProject(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Dossier Navigation: 4 Button-Type Tabs */}
            <div className="px-6 pt-4 pb-2 bg-slate-50/50 border-b border-slate-200 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDossierActiveTab('basic')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  dossierActiveTab === 'basic'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Basic Details & Product</span>
              </button>

              <button
                type="button"
                onClick={() => setDossierActiveTab('tech-spec')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  dossierActiveTab === 'tech-spec'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Technical Specification</span>
                {(previewProject.techSpecPdf || previewProject.contractValue?.techSpecPdf) && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      dossierActiveTab === 'tech-spec'
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    PDF
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setDossierActiveTab('bom-boq')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  dossierActiveTab === 'bom-boq'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>BOM & BOQ</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
                  {(previewProject.bomItems?.length || 0) + (previewProject.attachedDrawings?.length || 0)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDossierActiveTab('stages')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  dossierActiveTab === 'stages'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Department Stages & Status</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
                  {previewProject.milestones?.length || 0}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDossierActiveTab('design-substages')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  dossierActiveTab === 'design-substages'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Boxes className="w-3.5 h-3.5" />
                <span>Design Sub-Stages</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
                  {previewDesignSubStages.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDossierActiveTab('revisions')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  dossierActiveTab === 'revisions'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Revisions &amp; Acknowledgements</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    dossierActiveTab === 'revisions'
                      ? 'bg-white/20 text-white'
                      : previewProject.pendingRevision
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {(previewProject.revisions?.length || 0) + (previewProject.pendingRevision ? 1 : 0)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDossierActiveTab('mom-commissioning')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  dossierActiveTab === 'mom-commissioning'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>MOM &amp; Commissioning Reports</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    dossierActiveTab === 'mom-commissioning'
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {Array.isArray(previewProject.afterSalesReports)
                    ? previewProject.afterSalesReports.length
                    : 0}
                </span>
              </button>
            </div>

            {/* Tab Contents */}
            <div className="p-6 max-h-[76vh] overflow-y-auto">
              {/* Tab: MOM & Commissioning Reports (Attached in After Sales) */}
              {dossierActiveTab === 'mom-commissioning' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                      MOM &amp; Commissioning Reports (PDF)
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-mono font-bold">
                      {Array.isArray(previewProject.afterSalesReports)
                        ? previewProject.afterSalesReports.length
                        : 0}{' '}
                      Documents
                    </span>
                  </div>

                  {!Array.isArray(previewProject.afterSalesReports) ||
                  previewProject.afterSalesReports.length === 0 ? (
                    <div className="p-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 space-y-1.5">
                      <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-xs font-bold text-slate-600">
                        No MOM or Commissioning Report attached yet
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {previewProject.afterSalesReports.map((rep: any) => {
                        const href = resolveS3DocumentHref(rep);
                        const isMom = String(rep.reportType || '').toUpperCase() === 'MOM';
                        return (
                          <div
                            key={rep.id || rep.key}
                            className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                                <FileText className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                                      isMom
                                        ? 'bg-sky-50 text-sky-700 border-sky-200'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    }`}
                                  >
                                    {isMom ? 'MOM' : 'Commissioning Report'}
                                  </span>
                                  <span className="text-xs font-extrabold text-slate-900 truncate">
                                    {rep.title || rep.fileName}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {rep.fileName}
                                  {rep.uploadedByName ? ` • ${rep.uploadedByName}` : ''}
                                  {rep.uploadedAt ? ` • ${formatDateTime(rep.uploadedAt)}` : ''}
                                </p>
                              </div>
                            </div>

                            {href && (
                              <div className="flex items-center gap-2 shrink-0">
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
                                >
                                  <ExternalLink className="w-3.5 h-3.5 text-orange-500" />
                                  <span>See PDF</span>
                                </a>
                                <a
                                  href={href}
                                  download={rep.fileName || 'Report.pdf'}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-colors"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download PDF</span>
                                </a>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Tab: Technical Specification Sheet & Revision Details */}
              {dossierActiveTab === 'tech-spec' && (
                <WorkOrderTechSpecTab project={previewProject} moduleKey="project-setup" />
              )}

              {/* Tab 1: Basic Details & Complete Product Description */}
              {dossierActiveTab === 'basic' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Project & Order Spine */}
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                        Order & Identification Spine
                      </h4>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between py-1 border-b border-slate-200/60">
                          <span className="text-slate-500">Work Order No:</span>
                          <span className="font-mono font-bold text-orange-600">
                            {previewProject.workOrderNumber}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
                          <span className="text-slate-500">Order Type:</span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-800 text-[10px] font-bold">
                            {previewProject.orderType || '—'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
                          <span className="text-slate-500">Cost Center:</span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-800 text-[10px] font-bold">
                            {previewProject.costCenter || previewProject.contractValue?.costCenter || '—'}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/60">
                          <span className="text-slate-500">Customer PO Number:</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {previewProject.customerPoNumber || previewProject.customerPoRef?.poNumber || 'Direct Minting'}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/60">
                          <span className="text-slate-500">Customer Name:</span>
                          <span className="font-bold text-slate-900">{previewProject.customerName}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 border-b border-slate-200/60">
                          <span className="text-slate-500">Work Order Status:</span>
                          {(() => {
                            const meta = getWorkOrderStatusMeta(previewProject.status);
                            return (
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${meta.className}`}
                              >
                                {meta.label}
                              </span>
                            );
                          })()}
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-slate-500">Approval Status:</span>
                          <span className="font-semibold text-slate-800">
                            {previewProject.status === 'CREATED'
                              ? 'Pending Approver Sign-Off'
                              : previewProject.approvedByName
                              ? `${previewProject.approvedByName}${
                                  previewProject.approvedAt
                                    ? ` (${formatDateTime(previewProject.approvedAt)})`
                                    : ''
                                }`
                              : 'Approved'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Timeline & Commercial Terms */}
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                        Timeline & Commercials
                      </h4>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between py-1 border-b border-slate-200/60">
                          <span className="text-slate-500">PO Date:</span>
                          <span className="font-mono font-semibold text-slate-800">
                            {previewProject.poReceiptDate || previewProject.customerPoRef?.poDate
                              ? formatDate(previewProject.poReceiptDate || previewProject.customerPoRef?.poDate)
                              : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/60">
                          <span className="text-slate-500">Delivery Commitment Date:</span>
                          <span className="font-mono font-bold text-emerald-700">
                            {formatDate(previewProject.deliveryCommitmentDate)}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/60">
                          <span className="text-slate-500">Target Dispatch Date:</span>
                          <span className="font-mono font-bold text-slate-800">
                            {formatDate(previewProject.targetDispatchDate)}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/60">
                          <span className="text-slate-500">Project Start Date:</span>
                          <span className="font-mono text-slate-700">
                            {formatDate(previewProject.startDate)}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/60">
                          <span className="text-slate-500">Contract Value:</span>
                          <span className="font-mono font-extrabold text-slate-900 text-sm">
                            {formatCurrency(previewProject.contractValue?.amount || 0)}
                          </span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-slate-500">Current Stage:</span>
                          <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-200 text-slate-800 uppercase">
                            {previewProject.currentStage?.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Complete Product Description Card */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                      Product Technical Description & Specifications
                    </h4>
                    <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Cpu className="w-4 h-4 text-orange-500" />
                        <span className="text-xs font-bold text-slate-900">
                          {previewProject.machineModel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed font-mono">
                        {previewProject.productDescription || 'No detailed technical specification attached.'}
                      </p>
                    </div>
                  </div>

                  {/* Attached Engineering BOM & BOQ Summary Card */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                          Engineering BOM & BOQ Status
                        </h4>
                        <WorkOrderBomBadge
                          isBomLocked={previewProject.isBomLocked}
                          bomStatus={previewProject.bomStatus}
                          bomAttached={previewProject.bomAttached}
                          attachedDrawingsCount={previewProject.attachedDrawingsCount}
                          size="xs"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDossierActiveTab('bom-boq')}
                          className="px-3 py-1.5 text-xs font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-xl transition-colors"
                        >
                          View Full BOM & BOQ ({(previewProject.bomItems?.length || 0) + (previewProject.attachedDrawings?.length || 0)})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            dispatch(setActiveProjectId(previewProject.workOrderNumber || previewProject.projectId));
                            router.push('/project-setup/costing');
                          }}
                          className="px-3 py-1.5 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl transition-colors"
                        >
                          Costing Dashboard
                        </button>
                      </div>
                    </div>

                    {previewProject.bomAttached ? (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-white border border-slate-200 rounded-xl p-3">
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">BOM Number</span>
                          <span className="text-xs font-mono font-bold text-slate-900">
                            {previewProject.bomNumber || 'Attached'} ({previewProject.bomRevision || 'REV-0'})
                          </span>
                        </div>
                        <div className="bg-white border border-slate-200 rounded-xl p-3">
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">Attached Drawings</span>
                          <span className="text-xs font-extrabold text-sky-700">
                            {previewProject.attachedDrawings?.length || 0} Drawing(s)
                          </span>
                        </div>
                        <div className="bg-white border border-slate-200 rounded-xl p-3">
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">BOQ Line Items</span>
                          <span className="text-xs font-extrabold text-slate-900">
                            {previewProject.bomItems?.length || 0} Item(s)
                          </span>
                        </div>
                        <div className="bg-white border border-slate-200 rounded-xl p-3">
                          <span className="text-[10px] font-bold text-slate-400 uppercase block">Estimated BOM Cost</span>
                          <span className="text-xs font-mono font-extrabold text-emerald-700">
                            {formatCurrency(previewProject.bomSummary?.estimatedTotalCostINR || 0)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-white border border-slate-200 rounded-xl p-3 text-xs text-slate-500">
                        No Design Drawing or BOM & BOQ attached yet. Attach drawings or BOM items in Design & CAD &gt; Projects to populate this Work Order.
                      </div>
                    )}
                  </div>

                  {/* Mandatory Universal Action Tracking / Dual-Card Audit Section */}
                  <div className="border-t border-slate-200 pt-4">
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-3">
                      Audit Trail
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-[10px] uppercase font-bold text-slate-400">Created By</p>
                          <p className="text-xs font-bold text-slate-800">
                            {previewProject.createdByName || 'System'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatDateTime(previewProject.createdAt)}
                          </p>
                        </div>
                      </div>

                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                          <Calendar className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-[10px] uppercase font-bold text-slate-400">Last Updated By</p>
                          <p className="text-xs font-bold text-slate-800">
                            {previewProject.updatedByName || 'System'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatDateTime(previewProject.updatedAt)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: BOM & BOQ Details & Attached Drawings */}
              {dossierActiveTab === 'bom-boq' && (
                <div className="space-y-5">
                  {/* Top BOM KPI Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">BOM Reference</span>
                      <span className="text-xs font-mono font-extrabold text-slate-900">
                        {previewProject.bomNumber || 'Not Assigned'}
                      </span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Attached Drawings</span>
                      <span className="text-sm font-black text-sky-700">
                        {previewProject.attachedDrawings?.length || 0}
                      </span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Total BOQ Items</span>
                      <span className="text-sm font-black text-slate-900">
                        {previewProject.bomItems?.length || 0}
                      </span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Make / Buy Split</span>
                      <span className="text-xs font-extrabold text-slate-800">
                        {previewProject.bomSummary?.makeCount || 0} Make • {previewProject.bomSummary?.buyCount || 0} Buy
                      </span>
                    </div>
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                      <span className="text-[10px] font-bold text-emerald-700 uppercase block">Est. BOM Cost</span>
                      <span className="text-sm font-mono font-black text-emerald-800">
                        {formatCurrency(previewProject.bomSummary?.estimatedTotalCostINR || 0)}
                      </span>
                    </div>
                  </div>

                  {/* Attached Design Drawings Table */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                      Attached Design Drawings ({previewProject.attachedDrawings?.length || 0})
                    </h4>
                    {(!previewProject.attachedDrawings || previewProject.attachedDrawings.length === 0) ? (
                      <div className="p-6 text-center bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-500">
                        No design drawings attached to this Work Order yet.
                      </div>
                    ) : (
                      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                                <th className="py-2.5 px-3 w-10 text-center">#</th>
                                <th className="py-2.5 px-3">Drawing / Assembly Code</th>
                                <th className="py-2.5 px-3">Description</th>
                                <th className="py-2.5 px-3">Type</th>
                                <th className="py-2.5 px-3">Revision</th>
                                <th className="py-2.5 px-3">Status</th>
                                <th className="py-2.5 px-3 text-right">Document</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {previewProject.attachedDrawings.map((drw: any, dIdx: number) => {
                                const pdfLink = drw.primaryPdfUrl || drw.pdfUrl || drw.drawingPdfUrl || '';
                                return (
                                  <tr key={drw.id || drw.itemCode || dIdx} className="hover:bg-slate-50">
                                    <td className="py-2.5 px-3 text-center font-mono text-slate-400">{dIdx + 1}</td>
                                    <td className="py-2.5 px-3 font-mono font-bold text-orange-600">
                                      {drw.itemCode || drw.drawingNumber || drw.name}
                                    </td>
                                    <td className="py-2.5 px-3 font-semibold text-slate-800">
                                      {drw.itemName || drw.description || '—'}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold uppercase">
                                        {drw.classification || drw.itemType || 'ASSEMBLY'}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-slate-600">
                                      {drw.revision || 'Rev 1.0'}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                          drw.approvalStatus === 'APPROVED' || drw.isFrozen
                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                                        }`}
                                      >
                                        {drw.approvalStatus || 'ATTACHED'}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 text-right">
                                      {pdfLink ? (
                                        <a
                                          href={pdfLink}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-100 border border-orange-200 text-[11px] font-bold"
                                        >
                                          <FileText className="w-3 h-3" />
                                          <span>See PDF</span>
                                        </a>
                                      ) : (
                                        <span className="text-slate-400 text-[11px]">No PDF</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* BOM & BOQ Line Items Table */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                      Bill of Materials & BOQ Line Items ({previewProject.bomItems?.length || 0})
                    </h4>
                    {(!previewProject.bomItems || previewProject.bomItems.length === 0) ? (
                      <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-500">
                        No BOM & BOQ line items added for this Work Order yet.
                      </div>
                    ) : (
                      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                                <th className="py-2.5 px-3 w-10 text-center">#</th>
                                <th className="py-2.5 px-3">Item / Part Code</th>
                                <th className="py-2.5 px-3">Item Description</th>
                                <th className="py-2.5 px-3">Category / Type</th>
                                <th className="py-2.5 px-3 text-center">Make/Buy</th>
                                <th className="py-2.5 px-3 text-right">Qty / Machine</th>
                                <th className="py-2.5 px-3">UOM</th>
                                <th className="py-2.5 px-3 text-right">Std Rate</th>
                                <th className="py-2.5 px-3 text-right">Est. Amount</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {previewProject.bomItems.map((it: any, iIdx: number) => {
                                const qty = Number(it.quantityPerMachine || it.baseQty || 1);
                                const rate = Number(it.standardRateINR || it.rate || 0);
                                const lineTotal = qty * rate;
                                return (
                                  <tr key={it.id || it.itemCode || iIdx} className="hover:bg-slate-50">
                                    <td className="py-2.5 px-3 text-center font-mono text-slate-400">{iIdx + 1}</td>
                                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                                      {it.itemCode || it.drawingNumber || '—'}
                                    </td>
                                    <td className="py-2.5 px-3 font-medium text-slate-800">
                                      {it.itemName || it.description || '—'}
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-600">
                                      {it.category || it.itemType || 'Component'}
                                    </td>
                                    <td className="py-2.5 px-3 text-center">
                                      <span
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                          String(it.makeOrBuy || '').toUpperCase() === 'MAKE'
                                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                                        }`}
                                      >
                                        {it.makeOrBuy || 'BUY'}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                                      {qty}
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-500">{it.uom || it.baseUom || 'Nos'}</td>
                                    <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                                      {rate > 0 ? formatCurrency(rate) : '—'}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                                      {lineTotal > 0 ? formatCurrency(lineTotal) : '—'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 2: Department Stages & Status */}
              {dossierActiveTab === 'stages' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                        Department Operational Milestones
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Target dates, lead roles, and progress status across all plant departments
                      </p>
                    </div>
                  </div>

                  {(!previewProject.milestones || previewProject.milestones.length === 0) ? (
                    <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200">
                      <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-700">No milestones initialized.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {previewProject.milestones.map((m: any, idx: number) => {
                        const isDone = m.status === 'COMPLETED';
                        const inProgress = m.status === 'IN_PROGRESS';

                        return (
                          <div
                            key={m._id || m.id || idx}
                            className={`p-4 rounded-2xl border transition-all ${
                              isDone
                                ? 'bg-emerald-50/50 border-emerald-200'
                                : inProgress
                                ? 'bg-orange-50/40 border-orange-200 shadow-xs'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className={`w-6 h-6 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${
                                    isDone
                                      ? 'bg-emerald-600 text-white'
                                      : inProgress
                                      ? 'bg-orange-500 text-white'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {idx + 1}
                                </span>
                                <div>
                                  <h5 className="text-xs font-extrabold text-slate-900">
                                    {m.title || m.stageCode}
                                  </h5>
                                  <p className="text-[11px] text-slate-500">
                                    Department: <span className="capitalize">{m.departmentModule || 'Project'}</span> • Lead: {m.leadRole || 'Project Manager'}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                <div className="text-right">
                                  <span className="text-[10px] text-slate-400 block uppercase font-medium">
                                    Target Date
                                  </span>
                                  <span className="font-mono text-xs font-bold text-slate-800">
                                    {formatDate(m.projectedDate || m.baselineDate)}
                                  </span>
                                </div>

                                <span
                                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                    isDone
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : inProgress
                                      ? 'bg-orange-100 text-orange-800'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {m.status?.replace(/_/g, ' ')}
                                </span>
                              </div>
                            </div>

                            {/* Milestone Notes */}
                            {(m.notes || (m.remarks && m.remarks.length > 0)) && (
                              <div className="mt-2 pt-2 border-t border-slate-200/60 text-xs text-slate-600">
                                <span className="font-semibold text-slate-700">Notes: </span>
                                <span>{m.notes || m.remarks?.[0]?.text}</span>
                              </div>
                            )}

                            {/* Sub-stages count badge if present */}
                            {m.subStages && m.subStages.length > 0 && (
                              <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                                <Boxes className="w-3.5 h-3.5 text-slate-400" />
                                <span>{m.subStages.length} Sub-Stages configured for this department</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 3: Design Sub-Stages Status */}
              {dossierActiveTab === 'design-substages' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                        Design Department Sub-Stages
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Detailed engineering execution stages from Design & BOM team
                      </p>
                    </div>
                  </div>

                  {previewDesignSubStages.length === 0 ? (
                    <div className="p-10 text-center bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                      <Boxes className="w-9 h-9 text-slate-300 mx-auto" />
                      <h5 className="text-xs font-bold text-slate-700">No Design Sub-Stages Initialized</h5>
                      <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                        Sub-stages defined in Design &gt; Masters &gt; Sub-Stages will appear here once attached to this project.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {previewDesignSubStages.map((ss: any, sIdx: number) => {
                        const isDone = ss.status === 'COMPLETED';
                        const inProgress = ss.status === 'IN_PROGRESS';

                        return (
                          <div
                            key={ss._id || ss.id || sIdx}
                            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                              isDone
                                ? 'bg-emerald-50/40 border-emerald-200'
                                : inProgress
                                ? 'bg-orange-50/30 border-orange-200'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                                {sIdx + 1}
                              </span>
                              <div>
                                <div className="flex items-center gap-2">
                                  <h6 className="text-xs font-bold text-slate-900">{ss.title}</h6>
                                  <span className="text-[10px] font-mono text-slate-400">
                                    [{ss.subStageCode}]
                                  </span>
                                </div>
                                {ss.assignedToUserName && (
                                  <p className="text-[11px] text-slate-500">
                                    Assigned: {ss.assignedToUserName}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-4">
                              <div className="text-right">
                                <span className="text-[10px] text-slate-400 block uppercase font-medium">
                                  Target Date
                                </span>
                                <span className="font-mono text-xs font-bold text-slate-800">
                                  {formatDate(ss.targetEndDate || ss.baselineStartDate)}
                                </span>
                              </div>

                              <span
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                                  isDone
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : inProgress
                                    ? 'bg-orange-100 text-orange-800'
                                    : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {ss.status?.replace(/_/g, ' ')}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 5: Revisions & Department Acknowledgements */}
              {dossierActiveTab === 'revisions' && (
                <div className="space-y-5">
                  {(() => {
                    const deptLabelMap: Record<string, string> = {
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
                    const normalizeDeptKey = (raw?: string) => {
                      const k = String(raw || '').trim().toLowerCase();
                      if (k === 'production') return 'production-trial';
                      return k;
                    };
                    const formatDeptName = (key: string) =>
                      deptLabelMap[key] ||
                      key.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

                    const attachedModules = Array.from(
                      new Set(
                        (previewProject.milestones || [])
                          .map((m: any) => normalizeDeptKey(m.departmentModule))
                          .filter(Boolean)
                      )
                    ) as string[];

                    const revisionsList: any[] = Array.isArray(previewProject.revisions)
                      ? [...previewProject.revisions].reverse()
                      : [];
                    const pendingRev = previewProject.pendingRevision || null;

                    return (
                      <>
                        {/* Pending Revision Card */}
                        {pendingRev && (
                          <div className="bg-amber-50/90 border-2 border-amber-300 rounded-2xl p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                                <span className="px-2 py-0.5 rounded-md bg-amber-200 text-amber-950 font-mono text-[11px] font-extrabold">
                                  {pendingRev.revisionCode || 'REV-1'}
                                </span>
                                <span className="text-xs font-extrabold text-amber-950">
                                  Pending Work Order Revision Approval
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setApprovalModalTarget({
                                    idOrWo: previewProject.id || previewProject.workOrderNumber,
                                    project: previewProject
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Review &amp; Approve</span>
                              </button>
                            </div>

                            <div className="bg-white rounded-xl border border-amber-200 p-3 text-xs space-y-1">
                              <p className="font-bold text-slate-900">{pendingRev.description}</p>
                              <p className="text-[11px] text-slate-500">
                                Revised by <strong className="text-slate-700">{pendingRev.revisedBy || 'User'}</strong> on{' '}
                                <span className="font-mono">{formatDateTime(pendingRev.date)}</span> • Qty:{' '}
                                <strong className="font-mono">{pendingRev.qty || '1'}</strong> {pendingRev.unit || 'Nos.'}
                              </p>
                            </div>

                            {Array.isArray(pendingRev.changes) && pendingRev.changes.length > 0 && (
                              <div className="bg-white rounded-xl border border-amber-200 overflow-hidden">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead>
                                    <tr className="bg-amber-100/60 border-b border-amber-200 text-[10px] font-extrabold text-amber-900 uppercase">
                                      <th className="py-2 px-3">Field Changed</th>
                                      <th className="py-2 px-3">Previous</th>
                                      <th className="py-2 px-3">Proposed</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-amber-100">
                                    {pendingRev.changes.map((ch: any, cIdx: number) => (
                                      <tr key={cIdx}>
                                        <td className="py-2 px-3 font-bold text-slate-800">{ch.label || ch.field}</td>
                                        <td className="py-2 px-3 text-slate-500 line-through">{ch.from || '—'}</td>
                                        <td className="py-2 px-3 font-bold text-emerald-700">{ch.to || '—'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Approved Revisions & Department Acknowledgements */}
                        {revisionsList.length === 0 && !pendingRev ? (
                          <div className="p-10 text-center bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                            <RotateCcw className="w-9 h-9 text-slate-300 mx-auto" />
                            <h5 className="text-xs font-bold text-slate-700">No Revisions Recorded (REV-0)</h5>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {revisionsList.map((rev: any, rIdx: number) => {
                              const acks: any[] = Array.isArray(rev.acknowledgedModules)
                                ? rev.acknowledgedModules
                                : [];
                              const ackByKey = new Map<string, any>();
                              acks.forEach((a) => {
                                const k = normalizeDeptKey(a.moduleKey);
                                if (k) ackByKey.set(k, a);
                              });
                              const allModules = Array.from(
                                new Set([...attachedModules, ...Array.from(ackByKey.keys())])
                              );
                              const ackCount = allModules.filter((m) => ackByKey.has(m)).length;

                              return (
                                <div
                                  key={rev.revisionCode || rIdx}
                                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs"
                                >
                                  {/* Revision Header */}
                                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="px-2.5 py-0.5 rounded-lg bg-orange-500 text-white font-mono text-[11px] font-extrabold">
                                        {rev.revisionCode || `REV-${revisionsList.length - rIdx}`}
                                      </span>
                                      <span className="text-xs font-extrabold text-slate-900">
                                        {rev.description || 'Work Order Revised'}
                                      </span>
                                    </div>
                                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                      {ackCount}/{allModules.length} Acknowledged
                                    </span>
                                  </div>

                                  <div className="p-4 space-y-4">
                                    {/* Revision Metadata */}
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                          Revised By
                                        </span>
                                        <span className="font-bold text-slate-900">{rev.revisedBy || '—'}</span>
                                        <span className="block text-[10px] font-mono text-slate-500">
                                          {formatDateTime(rev.date)}
                                        </span>
                                      </div>
                                      <div className="p-2.5 rounded-xl bg-emerald-50/50 border border-emerald-200/80">
                                        <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                                          Approved By
                                        </span>
                                        <span className="font-bold text-emerald-900">
                                          {rev.approvedByName || '—'}
                                        </span>
                                        <span className="block text-[10px] font-mono text-emerald-700/80">
                                          {formatDateTime(rev.approvedAt)}
                                        </span>
                                      </div>
                                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                          Qty / Approval Remark
                                        </span>
                                        <span className="font-mono font-bold text-slate-800">
                                          {rev.qty || '1'} {rev.unit || 'Nos.'}
                                        </span>
                                        {rev.approvalRemark && (
                                          <span className="block text-[11px] text-slate-600 mt-0.5">
                                            {rev.approvalRemark}
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    {/* Field Changes Diff */}
                                    {Array.isArray(rev.changes) && rev.changes.length > 0 && (
                                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                                        <table className="w-full text-left border-collapse text-xs">
                                          <thead>
                                            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold text-slate-500 uppercase">
                                              <th className="py-1.5 px-3">Field Changed</th>
                                              <th className="py-1.5 px-3">Previous</th>
                                              <th className="py-1.5 px-3">Updated</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-slate-100">
                                            {rev.changes.map((ch: any, cIdx: number) => (
                                              <tr key={cIdx}>
                                                <td className="py-1.5 px-3 font-bold text-slate-800">
                                                  {ch.label || ch.field}
                                                </td>
                                                <td className="py-1.5 px-3 text-slate-500 line-through">
                                                  {ch.from || '—'}
                                                </td>
                                                <td className="py-1.5 px-3 font-bold text-emerald-700">
                                                  {ch.to || '—'}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    )}

                                    {/* Department / Module Acknowledgements Table */}
                                    <div className="space-y-2">
                                      <h5 className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider">
                                        Department Acknowledgements &amp; Comments
                                      </h5>
                                      {allModules.length === 0 ? (
                                        <p className="text-xs text-slate-400 italic">
                                          No department stages attached to this Work Order.
                                        </p>
                                      ) : (
                                        <div className="border border-slate-200 rounded-xl overflow-x-auto">
                                          <table className="w-full text-left border-collapse text-xs">
                                            <thead>
                                              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold text-slate-600 uppercase">
                                                <th className="py-2 px-3">Department / Module</th>
                                                <th className="py-2 px-3">Status</th>
                                                <th className="py-2 px-3">Acknowledged By</th>
                                                <th className="py-2 px-3">Date &amp; Time</th>
                                                <th className="py-2 px-3">Comment</th>
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                              {allModules.map((modKey) => {
                                                const ack = ackByKey.get(modKey);
                                                return (
                                                  <tr key={modKey} className="hover:bg-slate-50/70">
                                                    <td className="py-2.5 px-3 font-bold text-slate-900">
                                                      {formatDeptName(modKey)}
                                                    </td>
                                                    <td className="py-2.5 px-3">
                                                      {ack ? (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                                          <CheckCircle2 className="w-3 h-3" />
                                                          <span>Acknowledged</span>
                                                        </span>
                                                      ) : (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold">
                                                          <Clock className="w-3 h-3" />
                                                          <span>Pending</span>
                                                        </span>
                                                      )}
                                                    </td>
                                                    <td className="py-2.5 px-3 font-semibold text-slate-800">
                                                      {ack?.acknowledgedByName || '—'}
                                                    </td>
                                                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                                                      {ack?.acknowledgedAt
                                                        ? formatDateTime(ack.acknowledgedAt)
                                                        : '—'}
                                                    </td>
                                                    <td className="py-2.5 px-3 text-slate-700">
                                                      {ack?.comment ? (
                                                        <span>{ack.comment}</span>
                                                      ) : (
                                                        <span className="text-slate-400">—</span>
                                                      )}
                                                    </td>
                                                  </tr>
                                                );
                                              })}
                                            </tbody>
                                          </table>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Official Work Order PDF Sheet Modal (With Target Dates & Approval) */}
      {woPdfProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[96vw] xl:max-w-[1520px] 2xl:max-w-[1680px] max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto">
            {/* Crisp White Modal Header Ribbon with Amber/Yellow Top Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Printer className="w-4 h-4 text-amber-700" />
                </div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                    Work Order Sheet — {woPdfProject.workOrderNumber}
                  </h3>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-mono text-[10px] font-bold">
                    {getWorkOrderPdfTemplate(woPdfProject) === 'MACHINE_D27'
                      ? 'D-27 (Machine)'
                      : 'Z-220 (Spares / Modification)'}
                  </span>
                  {(() => {
                    const meta = getWorkOrderStatusMeta(woPdfProject.status);
                    return (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${meta.className}`}
                      >
                        {meta.label}
                      </span>
                    );
                  })()}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {woPdfProject.status === 'CREATED' && (
                  <button
                    type="button"
                    disabled={isApproving}
                    onClick={() => handleApproveProject(woPdfProject)}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-all cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isApproving ? 'Approving...' : 'Approve Work Order'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handlePrintWorkOrderPdf}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 active:bg-orange-700 rounded-xl shadow-xs shadow-orange-500/20 transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download / Print Work Order PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setWoPdfProject(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Preview Area Containing Printable A4 Landscape Document */}
            <div className="p-4 sm:p-6 bg-slate-100 overflow-y-auto flex-1">
              <div
                id="wo-printable-document"
                className="bg-white border border-slate-900 max-w-[1280px] mx-auto shadow-sm font-serif text-slate-950 flex flex-col justify-between min-h-[740px]"
              >
                <div>
                  {/* 1. Official Machine House Corporate Nameplate Header */}
                  <div className="px-6 py-3 bg-white flex items-center justify-start">
                    <img
                      src="/branding/mh_logo_plate.png"
                      alt="Machine House Winding Technologies"
                      className="h-16 w-auto object-contain"
                    />
                  </div>

                  {/* 2. Full-Width Orange "Work Order" Banner */}
                  <div className="bg-[#F59223] border-y border-slate-900 py-1 text-center">
                    <h2 className="text-base font-bold text-slate-950 tracking-wide">
                      Work Order
                    </h2>
                  </div>

                  {/* 3. Main Sheet Content Area */}
                  <div className="px-6 pt-4 pb-2 space-y-4">
                    {/* Upper 5-Column Metadata Block */}
                    <table className="w-full border-collapse border border-slate-900 text-xs text-slate-950">
                      <tbody>
                        <tr>
                          <td className="w-[24%] border border-slate-900 px-2.5 py-1.5 text-right font-normal">
                            Purchase Order Number
                          </td>
                          <td className="w-[22%] border border-slate-900 px-2.5 py-1.5 text-center font-normal">
                            {woPdfProject.customerPoNumber ||
                              woPdfProject.customerPoRef?.poNumber ||
                              'Direct Order'}
                          </td>
                          <td className="w-[18%] border border-slate-900 px-2.5 py-1.5 text-center font-normal">
                            Cost Center
                          </td>
                          <td
                            colSpan={2}
                            className="w-[36%] border border-slate-900 px-2.5 py-1.5 text-center font-normal text-sm"
                          >
                            {woPdfProject.costCenter ||
                              woPdfProject.contractValue?.costCenter ||
                              'Modification'}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-slate-900 px-2.5 py-1.5 text-right font-normal">
                            Purchase Order Receipt Date
                          </td>
                          <td className="border border-slate-900 px-2.5 py-1.5 text-center font-normal">
                            {formatWoSheetDate(woPdfProject.poReceiptDate)}
                          </td>
                          <td className="border border-slate-900 px-2.5 py-1.5 text-center"></td>
                          <td className="w-[21%] border border-slate-900 px-2.5 py-1.5 text-center font-normal">
                            Name
                          </td>
                          <td className="w-[15%] border border-slate-900 px-2.5 py-1.5 text-center font-normal">
                            Signature
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-slate-900 px-2.5 py-2.5 text-right font-normal">
                            Work Order Number
                          </td>
                          <td className="border border-slate-900 px-2.5 py-2.5 text-center font-normal">
                            {woPdfProject.workOrderNumber}
                          </td>
                          <td className="border border-slate-900 px-2.5 py-2.5 text-center font-normal">
                            Prepared by
                          </td>
                          <td className="border border-slate-900 px-2.5 py-2.5 text-center font-normal text-sm">
                            {woPdfProject.createdByName || 'Project Lead'}
                          </td>
                          <td className="border border-slate-900 px-2.5 py-2.5 text-center text-[10px] italic text-slate-600">
                            {woPdfProject.createdByName ? 'Signed' : ''}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-slate-900 px-2.5 py-2.5 text-right font-normal">
                            Work Order Released Date
                          </td>
                          <td className="border border-slate-900 px-2.5 py-2.5 text-center font-normal">
                            {formatWoSheetDate(
                              woPdfProject.approvedAt ||
                                woPdfProject.startDate ||
                                woPdfProject.createdAt
                            )}
                          </td>
                          <td className="border border-slate-900 px-2.5 py-2.5 text-center font-normal">
                            Approved by
                          </td>
                          <td className="border border-slate-900 px-2.5 py-2.5 text-center font-normal">
                            {woPdfProject.status === 'CREATED'
                              ? 'Pending Approval'
                              : woPdfProject.approvedByName ||
                                woPdfProject.createdByName ||
                                'Approved'}
                          </td>
                          <td className="border border-slate-900 px-2.5 py-2.5 text-center text-[10px] font-semibold text-emerald-700">
                            {woPdfProject.status !== 'CREATED' ? 'Approved' : ''}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    {/* Tech Spec & Project Row */}
                    <table className="w-full border-collapse border border-slate-900 text-xs text-slate-950">
                      <tbody>
                        <tr>
                          <td className="w-[13%] border border-slate-900 px-2.5 py-1.5 text-center font-normal">
                            Tech Spec
                          </td>
                          <td className="w-[26%] border border-slate-900 px-2.5 py-1.5 text-center font-normal text-sm">
                            {woPdfProject.techSpec ||
                              woPdfProject.contractValue?.techSpec ||
                              'NA'}
                          </td>
                          <td className="w-[13%] border border-slate-900 px-2.5 py-1.5 text-right font-normal">
                            Project
                          </td>
                          <td className="w-[48%] border border-slate-900 px-2.5 py-1.5 text-center font-normal">
                            {woPdfProject.customerName}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    {/* Unified Project Timeline + Line Items + Revision Record Details Sheet Block */}
                    {(() => {
                      const pdfTemplate = getWorkOrderPdfTemplate(woPdfProject);
                      const isMachineD27 = pdfTemplate === 'MACHINE_D27';
                      const d27Items = isMachineD27 ? buildMachineD27Items(woPdfProject) : [];
                      const z220Items = !isMachineD27 ? buildSparesModZ220Items(woPdfProject) : [];
                      const colCount = Math.max((woPdfProject.milestones || []).length, 1);

                      return (
                    <div className="border border-slate-900">
                      {/* Dynamic Project Timeline Section (D-27 has "Project Timeline" header; Z-220 has blank top bar) */}
                      <table className="w-full border-collapse text-xs text-slate-950">
                        <thead>
                          <tr>
                            <th
                              colSpan={colCount}
                              className="border-b border-slate-900 px-2.5 py-1.5 text-center font-normal h-7"
                            >
                              {isMachineD27 ? 'Project Timeline' : ''}
                            </th>
                          </tr>
                          {(woPdfProject.milestones || []).length > 0 ? (
                            <tr>
                              {woPdfProject.milestones.map((m: any, idx: number) => (
                                <th
                                  key={m.id || m._id || idx}
                                  className="border-b border-r last:border-r-0 border-slate-900 px-2 py-2 text-center font-normal align-middle"
                                >
                                  {m.title || m.stageCode}
                                </th>
                              ))}
                            </tr>
                          ) : (
                            <tr>
                              <th className="border-b border-slate-900 px-2 py-2 text-center font-normal text-slate-500">
                                No Department Stages Added
                              </th>
                            </tr>
                          )}
                        </thead>
                        <tbody>
                          {(woPdfProject.milestones || []).length > 0 ? (
                            <tr>
                              {woPdfProject.milestones.map((m: any, idx: number) => (
                                <td
                                  key={m.id || m._id || idx}
                                  className="border-b border-r last:border-r-0 border-slate-900 px-2 py-3 text-center font-semibold text-slate-950 h-11 align-middle"
                                >
                                  {formatWoSheetDate(m.projectedDate || m.baselineDate) || '—'}
                                </td>
                              ))}
                            </tr>
                          ) : (
                            <tr>
                              <td className="border-b border-slate-900 px-2 py-3 text-center text-slate-400 h-11">
                                —
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>

                      {/* Work Order Line Items Table (D-27: 5-Col with rowSpan specs | Z-220: 6-Col with Rev) */}
                      {isMachineD27 ? (
                        <table className="w-full border-collapse text-xs text-slate-950">
                          <thead>
                            <tr>
                              <th className="w-[8%] border-b border-r border-slate-900 px-2 py-1 text-center font-bold">
                                Sl. No.
                              </th>
                              <th className="w-[22%] border-b border-r border-slate-900 px-2 py-1 text-center font-bold">
                                Model Name
                              </th>
                              <th className="w-[50%] border-b border-r border-slate-900 px-2 py-1 text-center font-bold">
                                Description / Specification
                              </th>
                              <th className="w-[10%] border-b border-r border-slate-900 px-2 py-1 text-center font-bold">
                                Qty
                              </th>
                              <th className="w-[10%] border-b border-slate-900 px-2 py-1 text-center font-bold">
                                Unit
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {d27Items.map((item, idx) => {
                              const totalRows = 1 + item.specLines.length;
                              return (
                                <React.Fragment key={idx}>
                                  <tr>
                                    <td
                                      rowSpan={totalRows}
                                      className="border-b border-r border-slate-900 px-2 py-1.5 text-center align-middle"
                                    >
                                      {item.slNo}
                                    </td>
                                    <td
                                      rowSpan={totalRows}
                                      className="border-b border-r border-slate-900 px-2 py-1.5 text-center align-middle font-bold text-slate-950 whitespace-pre-line"
                                    >
                                      {item.partId}
                                    </td>
                                    <td
                                      className={`border-b border-r border-slate-900 px-2.5 py-1.5 text-left ${
                                        item.specLines.length > 0 ? 'font-bold text-slate-950' : 'text-slate-900'
                                      }`}
                                    >
                                      {item.headerLine}
                                    </td>
                                    <td
                                      rowSpan={totalRows}
                                      className="border-b border-r border-slate-900 px-2 py-1.5 text-center align-middle"
                                    >
                                      {item.qty}
                                    </td>
                                    <td
                                      rowSpan={totalRows}
                                      className="border-b border-slate-900 px-2 py-1.5 text-center align-middle"
                                    >
                                      {item.unit}
                                    </td>
                                  </tr>
                                  {item.specLines.map((specLine, sIdx) => (
                                    <tr key={`${idx}-spec-${sIdx}`}>
                                      <td className="border-b border-r border-slate-900 px-2.5 py-1 text-left leading-snug text-slate-900">
                                        {specLine}
                                      </td>
                                    </tr>
                                  ))}
                                </React.Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      ) : (
                        <table className="w-full border-collapse text-xs text-slate-950">
                          <thead>
                            <tr>
                              <th className="w-[8%] border-b border-r border-slate-900 px-2 py-1 text-center font-bold">
                                Sl. No.
                              </th>
                              <th className="w-[22%] border-b border-r border-slate-900 px-2 py-1 text-center font-bold">
                                Model Name
                              </th>
                              <th className="w-[7%] border-b border-r border-slate-900 px-2 py-1 text-center font-bold">
                                Rev
                              </th>
                              <th className="w-[41%] border-b border-r border-slate-900 px-2 py-1 text-center font-bold">
                                Description / Specification
                              </th>
                              <th className="w-[11%] border-b border-r border-slate-900 px-2 py-1 text-center font-bold">
                                Qty
                              </th>
                              <th className="w-[11%] border-b border-slate-900 px-2 py-1 text-center font-bold">
                                Unit
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {z220Items.map((item, idx) => (
                              <tr key={idx}>
                                <td className="border-b border-r border-slate-900 px-2 py-1.5 text-center">
                                  {item.slNo}
                                </td>
                                <td className="border-b border-r border-slate-900 px-2 py-1.5 text-center font-bold text-slate-950 whitespace-pre-line">
                                  {item.partId}
                                </td>
                                <td className="border-b border-r border-slate-900 px-2 py-1.5 text-center">
                                  {item.rev}
                                </td>
                                <td className="border-b border-r border-slate-900 px-2.5 py-1.5 text-center whitespace-pre-line leading-snug text-slate-900">
                                  {item.description}
                                </td>
                                <td className="border-b border-r border-slate-900 px-2 py-1.5 text-center">
                                  {item.qty}
                                </td>
                                <td className="border-b border-slate-900 px-2 py-1.5 text-center">
                                  {item.unit}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}

                      {/* Open Sheet Space Below Items (Matches Official Landscape Format) */}
                      <div className="h-24 border-b border-slate-900 bg-white"></div>

                      {/* Revision Record Details Table (Bottom of Work Order PDF) */}
                      <table className="w-full border-collapse text-xs text-slate-950">
                        <thead>
                          <tr>
                            <th
                              colSpan={8}
                              className="border-b border-slate-900 px-2.5 py-1 text-left font-bold bg-slate-50"
                            >
                              Revision Record Details
                            </th>
                          </tr>
                          <tr>
                            <th className="w-[6%] border-b border-r border-slate-900 px-2 py-1 text-center font-normal">
                              Sl. No.
                            </th>
                            <th className="w-[8%] border-b border-r border-slate-900 px-2 py-1 text-center font-normal">
                              Rev
                            </th>
                            <th className="w-[38%] border-b border-r border-slate-900 px-2 py-1 text-center font-normal">
                              Description
                            </th>
                            <th className="w-[7%] border-b border-r border-slate-900 px-2 py-1 text-center font-normal">
                              Qty
                            </th>
                            <th className="w-[7%] border-b border-r border-slate-900 px-2 py-1 text-center font-normal">
                              Unit
                            </th>
                            <th className="w-[10%] border-b border-r border-slate-900 px-2 py-1 text-center font-normal">
                              Date
                            </th>
                            <th className="w-[12%] border-b border-r border-slate-900 px-2 py-1 text-center font-normal">
                              Revised by
                            </th>
                            <th className="w-[12%] border-b border-slate-900 px-2 py-1 text-center font-normal">
                              Approved by
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {Array.isArray(woPdfProject.revisions) &&
                          woPdfProject.revisions.length > 0 ? (
                            woPdfProject.revisions.map((rev: any, rIdx: number) => (
                              <tr key={rIdx} className="h-7">
                                <td className="border-t border-r border-slate-900 px-2 py-1 text-center">
                                  {rev.slNo || rIdx + 1}
                                </td>
                                <td className="border-t border-r border-slate-900 px-2 py-1 text-center font-bold">
                                  {rev.revisionCode || `REV-${rIdx + 1}`}
                                </td>
                                <td className="border-t border-r border-slate-900 px-2 py-1 text-left">
                                  {rev.description || ''}
                                </td>
                                <td className="border-t border-r border-slate-900 px-2 py-1 text-center">
                                  {rev.qty || ''}
                                </td>
                                <td className="border-t border-r border-slate-900 px-2 py-1 text-center">
                                  {rev.unit || ''}
                                </td>
                                <td className="border-t border-r border-slate-900 px-2 py-1 text-center">
                                  {formatWoSheetDate(rev.date)}
                                </td>
                                <td className="border-t border-r border-slate-900 px-2 py-1 text-center">
                                  {rev.revisedBy || ''}
                                </td>
                                <td className="border-t border-slate-900 px-2 py-1 text-center font-semibold">
                                  {rev.approvedByName || (rev.status === 'PENDING_APPROVAL' ? 'Pending' : '')}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr className="h-7">
                              <td className="border-r border-slate-900 px-2 py-1"></td>
                              <td className="border-r border-slate-900 px-2 py-1"></td>
                              <td className="border-r border-slate-900 px-2 py-1"></td>
                              <td className="border-r border-slate-900 px-2 py-1"></td>
                              <td className="border-r border-slate-900 px-2 py-1"></td>
                              <td className="border-r border-slate-900 px-2 py-1"></td>
                              <td className="border-r border-slate-900 px-2 py-1"></td>
                              <td className="px-2 py-1"></td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                      );
                    })()}
                  </div>
                </div>

                {/* 4. Official Corporate Orange Footer Bar */}
                <div className="bg-[#F59223] border-t border-slate-900 px-4 py-2 flex items-center justify-between text-[11px] text-slate-950 leading-snug mt-6">
                  <div>
                    <p>#3 Muniyappa Building, Hommadevanahalli,</p>
                    <p>Kempegowda Road, Basavanapura,</p>
                    <p>Gottigere Post, Bangalore – 560083</p>
                  </div>
                  <div className="text-right">
                    <p>+91 98454 44962</p>
                    <p className="text-blue-700 underline">
                      marketing@machinehousetechnologies.com
                    </p>
                    <p className="text-blue-700 underline">
                      www.machinehousewindingtechnologies.com
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (Standard MH Confirmation Dialog — Zero Native Browser Popups) */}
      {deleteConfirm?.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto">
            {/* Crisp White Header Ribbon with Amber Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 border border-red-200/50 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4 text-red-600" />
                </div>
                <div>
                  <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                    Delete Project?
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Delete work order{' '}
                <strong className="text-slate-900 font-mono font-bold">
                  {deleteConfirm.project.workOrderNumber}
                </strong>{' '}
                ({deleteConfirm.project.projectName})? Once removed, you won&apos;t be able to recover this project record, and any linked Customer PO will be reverted to unlinked status.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
                >
                  Keep it
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDeleteProject}
                  className="px-5 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 active:bg-red-800 rounded-xl shadow-xs transition-all disabled:opacity-50"
                >
                  {isDeleting ? 'Deleting...' : 'Yes, delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Project Approval & Release Preview Modal */}
      {approvalModalTarget && (
        <ProjectApprovalPreviewModal
          projectIdOrWo={approvalModalTarget.idOrWo}
          initialProject={approvalModalTarget.project || null}
          onClose={() => setApprovalModalTarget(null)}
          onApproved={(updatedProject) => {
            if (
              previewProject &&
              (previewProject.id === updatedProject.id ||
                previewProject.workOrderNumber === updatedProject.workOrderNumber)
            ) {
              setPreviewProject(updatedProject);
            }
            if (
              woPdfProject &&
              (woPdfProject.id === updatedProject.id ||
                woPdfProject.workOrderNumber === updatedProject.workOrderNumber)
            ) {
              setWoPdfProject(updatedProject);
            }
          }}
        />
      )}
    </div>
  );
}
