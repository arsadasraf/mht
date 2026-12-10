'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  ShieldCheck,
  ClipboardCheck,
  Search,
  Plus,
  RotateCcw,
  Eye,
  Edit2,
  Trash2,
  X,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileWarning,
  UserCheck,
  Wrench,
  Sparkles,
  Kanban,
  Table2,
  Cpu,
  ArrowRight,
  FileText,
  Upload,
  ExternalLink,
  Download,
  Loader2
} from 'lucide-react';
import { resolveS3DocumentHref } from '../../../components/ui/WorkOrderTechSpecTab';
import { useAppDispatch } from '../../../store/hooks';
import { addToast } from '../../../store/uiSlice';
import {
  useGetWarrantiesQuery,
  useCreateWarrantyMutation,
  useUpdateWarrantyMutation,
  useDeleteWarrantyMutation,
  useGetServiceTicketsQuery,
  useCreateServiceTicketMutation,
  useUpdateServiceTicketMutation,
  useDeleteServiceTicketMutation,
  useGetAfterSalesTeamQuery
} from '../api/afterSalesApi';
import { useGetProjectsQuery } from '../../project-setup/api/projectApi';
import ExcelColumnFilter, { DistinctValueItem } from '../../../components/ui/ExcelColumnFilter';
import SearchableSelect, { SearchableSelectOption } from '../../../components/ui/SearchableSelect';
import SmartSelect from '../../../components/ui/SmartSelect';
import { formatCustomerLabel } from '../../../utils/customerDisplay';

export type WarrantyCapaSubTab = 'warranties' | 'capa';

interface WarrantyAndTicketsTabProps {
  initialSubTab?: WarrantyCapaSubTab;
}

const COMPLAINT_CATEGORIES = [
  { value: 'MECHANICAL', label: 'Mechanical' },
  { value: 'ELECTRICAL', label: 'Electrical' },
  { value: 'AUTOMATION_PLC', label: 'Automation / PLC' },
  { value: 'SOFTWARE', label: 'Software / HMI' },
  { value: 'SAFETY', label: 'Safety Interlock' },
  { value: 'DOCUMENTATION', label: 'Documentation / Training' },
  { value: 'OTHER', label: 'Other' }
];

const SEVERITIES = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' }
];

const CAPA_STATUSES = [
  { value: 'OPEN', label: 'Open' },
  { value: 'RCA_IN_PROGRESS', label: 'RCA In Progress' },
  { value: 'ACTION_IMPLEMENTED', label: 'Action Implemented' },
  { value: 'VERIFIED_CLOSED', label: 'Verified & Closed' }
];

const SERVICE_TYPES = [
  { value: 'WARRANTY_CLAIM', label: 'Warranty Claim' },
  { value: 'BREAKDOWN', label: 'Emergency Breakdown' },
  { value: 'PREVENTIVE_MAINTENANCE', label: 'Preventive Maintenance' },
  { value: 'SPARE_PARTS', label: 'Spare Parts Request' },
  { value: 'COMMISSIONING', label: 'Post-Commissioning Support' }
];

const formatDate = (d?: string | null) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (d?: string | null) => {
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

const toDateInput = (d?: string | null) => {
  if (!d) return new Date().toISOString().slice(0, 10);
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return new Date().toISOString().slice(0, 10);
  return dt.toISOString().slice(0, 10);
};

const calcEndDatePreview = (startStr: string, months: number) => {
  if (!startStr) return '—';
  const d = new Date(startStr);
  if (Number.isNaN(d.getTime())) return '—';
  d.setMonth(d.getMonth() + (Number(months) || 12));
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function WarrantyAndTicketsTab({ initialSubTab }: WarrantyAndTicketsTabProps = {}) {
  const dispatch = useAppDispatch();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlProjectId = searchParams?.get('projectId') || '';
  const urlView = searchParams?.get('view') || '';

  const currentSubTab: WarrantyCapaSubTab =
    initialSubTab || (pathname?.includes('/after-sales/warranty/capa') ? 'capa' : 'warranties');

  // Work-Order-specific CAPA Filter & View Mode (Kanban vs Table)
  const [selectedCapaProjectId, setSelectedCapaProjectId] = useState<string>(urlProjectId || 'ALL');
  const [capaViewMode, setCapaViewMode] = useState<'kanban' | 'table'>(
    urlView === 'kanban' || Boolean(urlProjectId) ? 'kanban' : 'table'
  );

  useEffect(() => {
    if (urlProjectId) {
      setSelectedCapaProjectId(urlProjectId);
      setCapaViewMode(urlView === 'table' ? 'table' : 'kanban');
    }
  }, [urlProjectId, urlView]);

  // Queries
  const { data: warrantiesData, isLoading: isLoadingWarranties } = useGetWarrantiesQuery({});
  const { data: ticketsData, isLoading: isLoadingTickets } = useGetServiceTicketsQuery({});
  const { data: projectsData } = useGetProjectsQuery({ departmentModule: 'after-sales' });
  const { data: teamData } = useGetAfterSalesTeamQuery();

  // Mutations
  const [createWarranty, { isLoading: isCreatingWarranty }] = useCreateWarrantyMutation();
  const [updateWarranty, { isLoading: isUpdatingWarranty }] = useUpdateWarrantyMutation();
  const [deleteWarranty, { isLoading: isDeletingWarranty }] = useDeleteWarrantyMutation();

  const [createTicket, { isLoading: isCreatingTicket }] = useCreateServiceTicketMutation();
  const [updateTicket, { isLoading: isUpdatingTicket }] = useUpdateServiceTicketMutation();
  const [deleteTicket, { isLoading: isDeletingTicket }] = useDeleteServiceTicketMutation();

  const warranties = useMemo(() => warrantiesData?.warranties || [], [warrantiesData]);
  const tickets = useMemo(() => ticketsData?.tickets || [], [ticketsData]);
  const projects = useMemo(() => projectsData?.projects || [], [projectsData]);
  const teamMembers = useMemo(() => teamData?.members || [], [teamData]);

  // Search & Excel Column Filters
  const [warrantySearch, setWarrantySearch] = useState('');
  const [warrantyFilters, setWarrantyFilters] = useState<Record<string, string[]>>({});
  const [warrantySort, setWarrantySort] = useState<{ field: string; dir: 'asc' | 'desc' }>({
    field: 'warrantyNumber',
    dir: 'desc'
  });

  const [capaSearch, setCapaSearch] = useState('');
  const [capaFilters, setCapaFilters] = useState<Record<string, string[]>>({});
  const [capaSort, setCapaSort] = useState<{ field: string; dir: 'asc' | 'desc' }>({
    field: 'capaNumber',
    dir: 'desc'
  });

  // Modals State
  const [isWarrantyModalOpen, setIsWarrantyModalOpen] = useState(false);
  const [editingWarranty, setEditingWarranty] = useState<any | null>(null);
  const [previewWarranty, setPreviewWarranty] = useState<any | null>(null);
  const [deletingWarranty, setDeletingWarranty] = useState<any | null>(null);

  const [isCapaModalOpen, setIsCapaModalOpen] = useState(false);
  const [editingCapa, setEditingCapa] = useState<any | null>(null);
  const [previewCapa, setPreviewCapa] = useState<any | null>(null);
  const [deletingCapa, setDeletingCapa] = useState<any | null>(null);

  // Warranty Form State (Multi-Machine)
  const [warrantyForm, setWarrantyForm] = useState<{
    projectId: string;
    customerCode: string;
    customerName: string;
    commissioningDate: string;
    warrantyMonths: number;
    warrantyStartDate: string;
    coverageTerms: string;
    amcStatus: string;
    notes: string;
    machines: Array<{
      machineModel: string;
      machineSerialNo: string;
      commissioningDate: string;
      warrantyMonths: number;
      remarks: string;
    }>;
  }>({
    projectId: '',
    customerCode: '',
    customerName: '',
    commissioningDate: new Date().toISOString().slice(0, 10),
    warrantyMonths: 12,
    warrantyStartDate: new Date().toISOString().slice(0, 10),
    coverageTerms: '12 Months standard warranty covering manufacturing defects in mechanical, electrical & control assemblies.',
    amcStatus: 'NONE',
    notes: '',
    machines: [
      {
        machineModel: '',
        machineSerialNo: '',
        commissioningDate: new Date().toISOString().slice(0, 10),
        warrantyMonths: 12,
        remarks: ''
      }
    ]
  });

  // CAPA Form State
  const [capaForm, setCapaForm] = useState({
    projectId: '',
    customerCode: '',
    customerName: '',
    machineModel: '',
    machineSerialNo: '',
    serviceType: 'WARRANTY_CLAIM',
    complaintCategory: 'MECHANICAL',
    severity: 'MEDIUM',
    reportedDate: new Date().toISOString().slice(0, 10),
    capaOwnerName: '',
    title: '',
    description: '',
    containmentAction: '',
    rootCauseAnalysis: '',
    correctiveAction: '',
    preventiveAction: '',
    targetClosureDate: '',
    verificationNotes: '',
    capaStatus: 'OPEN',
    reportDocuments: [] as any[]
  });

  const [capaDocType, setCapaDocType] = useState<'SERVICE_REPORT' | 'MOM'>('SERVICE_REPORT');
  const [capaDocTitle, setCapaDocTitle] = useState('');
  const [isUploadingCapaDoc, setIsUploadingCapaDoc] = useState(false);

  const handleUploadCapaReportPdf = async (
    e: React.ChangeEvent<HTMLInputElement>,
    directPreviewTicket?: any
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      dispatch(
        addToast({
          type: 'warning',
          message: 'Please select a valid PDF file for the MOM or Service Report.'
        })
      );
      return;
    }

    setIsUploadingCapaDoc(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read selected file.'));
        reader.readAsDataURL(file);
      });

      const refSlug = String(
        directPreviewTicket?.capaNumber ||
          directPreviewTicket?.ticketNumber ||
          editingCapa?.capaNumber ||
          capaForm.projectId ||
          'capa'
      )
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-');
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
      const s3Key = `after-sales/capa/documents/${refSlug}/${Date.now()}_${cleanName}`;
      const token =
        (typeof window !== 'undefined' &&
          (localStorage.getItem('mht_access_token') ||
            localStorage.getItem('mht_token') ||
            localStorage.getItem('token'))) ||
        '';

      const uploadRes = await fetch('/api/v1/s3/direct-upload', {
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
      const uploadJson = await uploadRes.json();
      if (!uploadRes.ok || !uploadJson?.success) {
        throw new Error(uploadJson?.message || 'PDF upload failed.');
      }

      const newDoc = {
        id: `capadoc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        reportType: capaDocType,
        title: capaDocTitle.trim(),
        fileName: file.name,
        key: uploadJson.key,
        url: uploadJson.url,
        permanentUrl: uploadJson.permanentUrl,
        uploadedAt: new Date().toISOString()
      };

      if (directPreviewTicket) {
        const existingDocs = Array.isArray(directPreviewTicket.reportDocuments)
          ? directPreviewTicket.reportDocuments
          : [];
        const updatedDocs = [newDoc, ...existingDocs];
        const res = await updateTicket({
          id: directPreviewTicket.id,
          reportDocuments: updatedDocs
        }).unwrap();
        setPreviewCapa(res?.ticket || { ...directPreviewTicket, reportDocuments: updatedDocs });
        setCapaDocTitle('');
        dispatch(
          addToast({
            type: 'success',
            message: `All set! "${file.name}" attached to ${directPreviewTicket.capaNumber || directPreviewTicket.ticketNumber}.`
          })
        );
      } else {
        setCapaForm((prev) => ({
          ...prev,
          reportDocuments: [newDoc, ...(Array.isArray(prev.reportDocuments) ? prev.reportDocuments : [])]
        }));
        setCapaDocTitle('');
        dispatch(
          addToast({
            type: 'success',
            message: `All set! "${file.name}" uploaded.`
          })
        );
      }
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || err?.message || 'We could not upload this PDF right now.'
        })
      );
    } finally {
      setIsUploadingCapaDoc(false);
    }
  };

  const handleRemovePreviewCapaDoc = async (docId: string) => {
    if (!previewCapa) return;
    try {
      const existingDocs = Array.isArray(previewCapa.reportDocuments) ? previewCapa.reportDocuments : [];
      const updatedDocs = existingDocs.filter((d: any) => String(d.id) !== String(docId));
      const res = await updateTicket({
        id: previewCapa.id,
        reportDocuments: updatedDocs
      }).unwrap();
      setPreviewCapa(res?.ticket || { ...previewCapa, reportDocuments: updatedDocs });
      dispatch(addToast({ type: 'success', message: 'Report removed.' }));
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'We could not remove this report right now.'
        })
      );
    }
  };

  // Helper: normalize machines array from a warranty record
  const getWarrantyMachines = (w: any) => {
    if (Array.isArray(w?.machines) && w.machines.length > 0) return w.machines;
    if (w?.machineModel || w?.machineSerialNo) {
      return [
        {
          machineModel: w.machineModel || '',
          machineSerialNo: w.machineSerialNo || '',
          commissioningDate: w.commissioningDate,
          warrantyMonths: w.warrantyMonths || 12,
          warrantyEndDate: w.warrantyEndDate,
          remarks: ''
        }
      ];
    }
    return [];
  };

  const getDistinctValues = (dataset: any[], field: string): DistinctValueItem[] => {
    const map: Record<string, number> = {};
    dataset.forEach((it) => {
      const val = String(it[field] || '');
      if (val) map[val] = (map[val] || 0) + 1;
    });
    return Object.entries(map).map(([value, count]) => ({ value, count }));
  };

  // Filtered Warranties
  const filteredWarranties = useMemo(() => {
    return warranties
      .filter((w: any) => {
        if (warrantySearch.trim()) {
          const q = warrantySearch.toLowerCase();
          const hay = [
            w.warrantyNumber,
            w.projectId,
            w.customerCode,
            w.customerName,
            w.machineModel,
            w.machineSerialNo,
            w.computedStatus
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        for (const [k, vals] of Object.entries(warrantyFilters)) {
          if (vals.length > 0 && !vals.includes(String(w[k] || ''))) return false;
        }
        return true;
      })
      .sort((a: any, b: any) => {
        const va = String(a[warrantySort.field] || '');
        const vb = String(b[warrantySort.field] || '');
        return warrantySort.dir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      });
  }, [warranties, warrantySearch, warrantyFilters, warrantySort]);

  // Filtered CAPAs (also respects Work-Order-specific filter from ?projectId= or toolbar)
  const filteredTickets = useMemo(() => {
    return tickets
      .filter((t: any) => {
        if (selectedCapaProjectId && selectedCapaProjectId !== 'ALL') {
          if (String(t.projectId || '').toUpperCase() !== String(selectedCapaProjectId).toUpperCase()) {
            return false;
          }
        }
        if (capaSearch.trim()) {
          const q = capaSearch.toLowerCase();
          const hay = [
            t.capaNumber,
            t.ticketNumber,
            t.projectId,
            t.customerCode,
            t.customerName,
            t.machineModel,
            t.machineSerialNo,
            t.title,
            t.description,
            t.rootCauseAnalysis,
            t.capaOwnerName,
            t.complaintCategory,
            t.capaStatus
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        for (const [k, vals] of Object.entries(capaFilters)) {
          if (vals.length > 0 && !vals.includes(String(t[k] || ''))) return false;
        }
        return true;
      })
      .sort((a: any, b: any) => {
        const va = String(a[capaSort.field] || '');
        const vb = String(b[capaSort.field] || '');
        return capaSort.dir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      });
  }, [tickets, selectedCapaProjectId, capaSearch, capaFilters, capaSort]);

  // Open Register Warranty Modal
  const handleOpenAddWarranty = () => {
    setEditingWarranty(null);
    const today = new Date().toISOString().slice(0, 10);
    setWarrantyForm({
      projectId: '',
      customerCode: '',
      customerName: '',
      commissioningDate: today,
      warrantyMonths: 12,
      warrantyStartDate: today,
      coverageTerms: '12 Months standard warranty covering manufacturing defects in mechanical, electrical & control assemblies.',
      amcStatus: 'NONE',
      notes: '',
      machines: [
        {
          machineModel: '',
          machineSerialNo: '',
          commissioningDate: today,
          warrantyMonths: 12,
          remarks: ''
        }
      ]
    });
    setIsWarrantyModalOpen(true);
  };

  const handleOpenEditWarranty = (w: any) => {
    setEditingWarranty(w);
    const existingMachines = getWarrantyMachines(w).map((m: any) => ({
      machineModel: m.machineModel || '',
      machineSerialNo: m.machineSerialNo || '',
      commissioningDate: toDateInput(m.commissioningDate || w.commissioningDate),
      warrantyMonths: Number(m.warrantyMonths || w.warrantyMonths) || 12,
      remarks: m.remarks || ''
    }));
    setWarrantyForm({
      projectId: w.projectId || '',
      customerCode: w.customerCode || '',
      customerName: w.customerName || '',
      commissioningDate: toDateInput(w.commissioningDate),
      warrantyMonths: Number(w.warrantyMonths) || 12,
      warrantyStartDate: toDateInput(w.warrantyStartDate),
      coverageTerms: w.coverageTerms || '',
      amcStatus: w.amcStatus || 'NONE',
      notes: w.notes || '',
      machines:
        existingMachines.length > 0
          ? existingMachines
          : [
              {
                machineModel: w.machineModel || '',
                machineSerialNo: w.machineSerialNo || '',
                commissioningDate: toDateInput(w.commissioningDate),
                warrantyMonths: Number(w.warrantyMonths) || 12,
                remarks: ''
              }
            ]
    });
    setIsWarrantyModalOpen(true);
  };

  const handleSelectProjectForWarranty = (woNumber: string) => {
    const match = projects.find((p: any) => (p.workOrderNumber || p.projectId) === woNumber);
    setWarrantyForm((prev) => ({
      ...prev,
      projectId: woNumber,
      customerCode: match?.customerCode || prev.customerCode,
      customerName: match?.customerName || prev.customerName,
      machines:
        prev.machines.length === 1 && !prev.machines[0].machineModel && match?.machineModel
          ? [{ ...prev.machines[0], machineModel: match.machineModel }]
          : prev.machines
    }));
  };

  const handleSaveWarranty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!warrantyForm.projectId) {
      dispatch(addToast({ type: 'warning', message: 'Please select a Work Order first.' }));
      return;
    }
    try {
      if (editingWarranty) {
        await updateWarranty({ id: editingWarranty.id, ...warrantyForm }).unwrap();
        dispatch(addToast({ type: 'success', message: `Great! Warranty ${editingWarranty.warrantyNumber} updated.` }));
      } else {
        await createWarranty(warrantyForm).unwrap();
        dispatch(addToast({ type: 'success', message: `All set! Warranty registered for ${warrantyForm.projectId}.` }));
      }
      setIsWarrantyModalOpen(false);
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || "We couldn't save this warranty right now. Please try again."
        })
      );
    }
  };

  const handleConfirmDeleteWarranty = async () => {
    if (!deletingWarranty) return;
    try {
      await deleteWarranty(deletingWarranty.id).unwrap();
      dispatch(addToast({ type: 'success', message: `Warranty ${deletingWarranty.warrantyNumber} removed.` }));
      setDeletingWarranty(null);
      if (previewWarranty?.id === deletingWarranty.id) setPreviewWarranty(null);
    } catch (err: any) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || "We couldn't remove this warranty." }));
    }
  };

  // Open Log / Edit Complaint & CAPA Modal
  const handleOpenAddCapa = (prefillWo?: any) => {
    setEditingCapa(null);
    const woNum = prefillWo?.projectId || prefillWo?.workOrderNumber || (selectedCapaProjectId !== 'ALL' ? selectedCapaProjectId : '');
    const wMatch = warranties.find((w: any) => w.projectId === woNum);
    const pMatch = projects.find((p: any) => (p.workOrderNumber || p.projectId) === woNum);
    const firstMachine = wMatch ? getWarrantyMachines(wMatch)[0] : null;
    setCapaForm({
      projectId: woNum,
      customerCode: prefillWo?.customerCode || wMatch?.customerCode || pMatch?.customerCode || '',
      customerName: prefillWo?.customerName || wMatch?.customerName || pMatch?.customerName || '',
      machineModel: firstMachine?.machineModel || prefillWo?.machineModel || wMatch?.machineModel || pMatch?.machineModel || '',
      machineSerialNo: firstMachine?.machineSerialNo || prefillWo?.machineSerialNo || '',
      serviceType: 'WARRANTY_CLAIM',
      complaintCategory: 'MECHANICAL',
      severity: 'MEDIUM',
      reportedDate: new Date().toISOString().slice(0, 10),
      capaOwnerName: '',
      title: '',
      description: '',
      containmentAction: '',
      rootCauseAnalysis: '',
      correctiveAction: '',
      preventiveAction: '',
      targetClosureDate: '',
      verificationNotes: '',
      capaStatus: 'OPEN',
      reportDocuments: []
    });
    setIsCapaModalOpen(true);
  };

  const handleOpenEditCapa = (t: any) => {
    setEditingCapa(t);
    setCapaForm({
      projectId: t.projectId || '',
      customerCode: t.customerCode || '',
      customerName: t.customerName || '',
      machineModel: t.machineModel || '',
      machineSerialNo: t.machineSerialNo || '',
      serviceType: t.serviceType || 'WARRANTY_CLAIM',
      complaintCategory: t.complaintCategory || 'MECHANICAL',
      severity: t.severity || 'MEDIUM',
      reportedDate: toDateInput(t.reportedDate || t.createdAt),
      capaOwnerName: t.capaOwnerName || t.fieldEngineerName || '',
      title: t.title || '',
      description: t.description || '',
      containmentAction: t.containmentAction || '',
      rootCauseAnalysis: t.rootCauseAnalysis || '',
      correctiveAction: t.correctiveAction || '',
      preventiveAction: t.preventiveAction || '',
      targetClosureDate: t.targetClosureDate ? toDateInput(t.targetClosureDate) : '',
      verificationNotes: t.verificationNotes || '',
      capaStatus: t.capaStatus || 'OPEN',
      reportDocuments: Array.isArray(t.reportDocuments) ? t.reportDocuments : []
    });
    setIsCapaModalOpen(true);
  };

  const handleSelectProjectForCapa = (woNumber: string) => {
    const wMatch = warranties.find((w: any) => w.projectId === woNumber);
    const pMatch = projects.find((p: any) => (p.workOrderNumber || p.projectId) === woNumber);
    const firstMachine = wMatch ? getWarrantyMachines(wMatch)[0] : null;
    setCapaForm((prev) => ({
      ...prev,
      projectId: woNumber,
      customerCode: wMatch?.customerCode || pMatch?.customerCode || '',
      customerName: wMatch?.customerName || pMatch?.customerName || '',
      machineModel: firstMachine?.machineModel || wMatch?.machineModel || pMatch?.machineModel || '',
      machineSerialNo: firstMachine?.machineSerialNo || ''
    }));
  };

  // Quick Kanban Status Transition
  const handleQuickMoveCapaStatus = async (ticket: any, nextStatus: string) => {
    try {
      await updateTicket({ id: ticket.id, capaStatus: nextStatus }).unwrap();
      dispatch(
        addToast({
          type: 'success',
          message: `Moved ${ticket.capaNumber || ticket.ticketNumber} to ${nextStatus.replace(/_/g, ' ')}.`
        })
      );
    } catch {
      dispatch(addToast({ type: 'error', message: "We couldn't update the CAPA status right now." }));
    }
  };

  const handleSaveCapa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capaForm.projectId || !capaForm.title.trim()) {
      dispatch(addToast({ type: 'warning', message: 'Please select a Work Order and enter a complaint title.' }));
      return;
    }
    try {
      if (editingCapa) {
        await updateTicket({ id: editingCapa.id, ...capaForm }).unwrap();
        dispatch(
          addToast({
            type: 'success',
            message: `Great! ${editingCapa.capaNumber || editingCapa.ticketNumber} updated.`
          })
        );
      } else {
        await createTicket(capaForm).unwrap();
        dispatch(
          addToast({
            type: 'success',
            message: `All set! Complaint & CAPA logged for ${capaForm.projectId}.`
          })
        );
      }
      setIsCapaModalOpen(false);
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || "We couldn't save this CAPA right now. Please try again."
        })
      );
    }
  };

  const handleConfirmDeleteCapa = async () => {
    if (!deletingCapa) return;
    try {
      await deleteTicket(deletingCapa.id).unwrap();
      dispatch(
        addToast({
          type: 'success',
          message: `${deletingCapa.capaNumber || deletingCapa.ticketNumber} removed.`
        })
      );
      setDeletingCapa(null);
      if (previewCapa?.id === deletingCapa.id) setPreviewCapa(null);
    } catch (err: any) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || "We couldn't delete this record." }));
    }
  };

  // Combined Work Order options (projects + already-registered warranties)
  const workOrderOptions = useMemo(() => {
    const map = new Map<string, { wo: string; label: string }>();
    projects.forEach((p: any) => {
      const wo = p.workOrderNumber || p.projectId;
      if (wo) {
        const cust = formatCustomerLabel(p.customerCode, p.customerName) || p.customerName || '';
        map.set(wo, { wo, label: `${wo} — ${cust}${p.machineModel ? ` (${p.machineModel})` : ''}` });
      }
    });
    warranties.forEach((w: any) => {
      if (w.projectId && !map.has(w.projectId)) {
        const cust = formatCustomerLabel(w.customerCode, w.customerName) || w.customerName || '';
        map.set(w.projectId, {
          wo: w.projectId,
          label: `${w.projectId} — ${cust}${w.machineModel ? ` (${w.machineModel})` : ''}`
        });
      }
    });
    return Array.from(map.values());
  }, [projects, warranties]);

  // Live warranty badge & covered machines for selected WO in CAPA form
  const selectedCapaWarranty = useMemo(
    () => warranties.find((w: any) => w.projectId === capaForm.projectId) || null,
    [warranties, capaForm.projectId]
  );

  const selectedCapaMachines = useMemo(() => {
    const matchingWarranties = warranties.filter((w: any) => w.projectId === capaForm.projectId);
    const list: Array<{ machineModel: string; machineSerialNo: string }> = [];
    matchingWarranties.forEach((w: any) => {
      getWarrantyMachines(w).forEach((m: any) => {
        if (m.machineModel || m.machineSerialNo) {
          list.push({ machineModel: m.machineModel || '', machineSerialNo: m.machineSerialNo || '' });
        }
      });
    });
    return list;
  }, [warranties, capaForm.projectId]);

  const capaWorkOrderSelectOptions: SearchableSelectOption[] = useMemo(() => {
    return workOrderOptions.map((o) => {
      const [wo, ...rest] = o.label.split(' — ');
      return { value: o.wo, label: wo, subLabel: rest.join(' — ') };
    });
  }, [workOrderOptions]);

  const activeContextWarranties = useMemo(() => {
    if (!selectedCapaProjectId || selectedCapaProjectId === 'ALL') return [];
    return warranties.filter(
      (w: any) => String(w.projectId || '').toUpperCase() === String(selectedCapaProjectId).toUpperCase()
    );
  }, [warranties, selectedCapaProjectId]);

  const activeContextProject = useMemo(() => {
    if (!selectedCapaProjectId || selectedCapaProjectId === 'ALL') return null;
    return (
      projects.find(
        (p: any) =>
          String(p.workOrderNumber || p.projectId || '').toUpperCase() === String(selectedCapaProjectId).toUpperCase()
      ) || null
    );
  }, [projects, selectedCapaProjectId]);

  const hasWarrantyFilters = Boolean(warrantySearch.trim() || Object.keys(warrantyFilters).length > 0);
  const hasCapaFilters = Boolean(
    capaSearch.trim() || Object.keys(capaFilters).length > 0 || selectedCapaProjectId !== 'ALL'
  );

  const renderWarrantyStatusBadge = (status: string, daysRemaining?: number) => {
    if (status === 'ACTIVE') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={11} />
          <span>Active{typeof daysRemaining === 'number' ? ` (${daysRemaining}d)` : ''}</span>
        </span>
      );
    }
    if (status === 'EXPIRING_SOON') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
          <Clock size={11} />
          <span>Expiring ({daysRemaining}d)</span>
        </span>
      );
    }
    if (status === 'AMC_COVERED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
          <ShieldCheck size={11} />
          <span>AMC Active</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
        <AlertTriangle size={11} />
        <span>Expired</span>
      </span>
    );
  };

  const renderCapaStatusBadge = (status: string) => {
    if (status === 'VERIFIED_CLOSED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={11} />
          <span>Verified &amp; Closed</span>
        </span>
      );
    }
    if (status === 'ACTION_IMPLEMENTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
          <span>Action Implemented</span>
        </span>
      );
    }
    if (status === 'RCA_IN_PROGRESS') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
          <span>RCA In Progress</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
        <span>Open</span>
      </span>
    );
  };

  return (
    <div className="space-y-5 pb-20">
      {/* Left-Aligned Sub-Tab Pill Bar */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        <div className="inline-flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200/80">
          <Link
            href="/after-sales/warranty/warranties"
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all duration-150 ${
              currentSubTab === 'warranties'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Machine Warranties ({warranties.length})</span>
          </Link>
          <Link
            href="/after-sales/warranty/capa"
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all duration-150 ${
              currentSubTab === 'capa'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Complaints &amp; CAPA ({tickets.length})</span>
          </Link>
        </div>
      </div>

      {/* ================================================================= */}
      {/* SUB-TAB 1: MACHINE WARRANTIES REGISTRY                            */}
      {/* ================================================================= */}
      {currentSubTab === 'warranties' && (
        <div className="space-y-4">
          {/* Dedicated Table Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search Warranty #, WO, Customer, Machine, Serial..."
                value={warrantySearch}
                onChange={(e) => setWarrantySearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:bg-white focus:border-orange-500"
              />
              {warrantySearch && (
                <button
                  type="button"
                  onClick={() => setWarrantySearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {hasWarrantyFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setWarrantySearch('');
                    setWarrantyFilters({});
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenAddWarranty}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs shadow-orange-500/20 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Register Warranty</span>
              </button>
            </div>
          </div>

          {/* Warranties Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3.5 w-10 text-center">#</th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Warranty #"
                        columnKey="warrantyNumber"
                        distinctValues={getDistinctValues(warranties, 'warrantyNumber')}
                        selectedValues={warrantyFilters['warrantyNumber']}
                        currentSortField={warrantySort.field}
                        currentSortDirection={warrantySort.dir}
                        onSortChange={(field, dir) => setWarrantySort({ field, dir })}
                        onFilterChange={(vals) =>
                          setWarrantyFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['warrantyNumber'];
                            else n['warrantyNumber'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Work Order"
                        columnKey="projectId"
                        distinctValues={getDistinctValues(warranties, 'projectId')}
                        selectedValues={warrantyFilters['projectId']}
                        currentSortField={warrantySort.field}
                        currentSortDirection={warrantySort.dir}
                        onSortChange={(field, dir) => setWarrantySort({ field, dir })}
                        onFilterChange={(vals) =>
                          setWarrantyFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['projectId'];
                            else n['projectId'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Customer"
                        columnKey="customerName"
                        distinctValues={getDistinctValues(warranties, 'customerName')}
                        selectedValues={warrantyFilters['customerName']}
                        currentSortField={warrantySort.field}
                        currentSortDirection={warrantySort.dir}
                        onSortChange={(field, dir) => setWarrantySort({ field, dir })}
                        onFilterChange={(vals) =>
                          setWarrantyFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['customerName'];
                            else n['customerName'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Machine & Serial"
                        columnKey="machineModel"
                        distinctValues={getDistinctValues(warranties, 'machineModel')}
                        selectedValues={warrantyFilters['machineModel']}
                        onFilterChange={(vals) =>
                          setWarrantyFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['machineModel'];
                            else n['machineModel'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">Commissioned</th>
                    <th className="px-4 py-3.5">Valid Until</th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Status"
                        columnKey="computedStatus"
                        distinctValues={getDistinctValues(warranties, 'computedStatus')}
                        selectedValues={warrantyFilters['computedStatus']}
                        onFilterChange={(vals) =>
                          setWarrantyFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['computedStatus'];
                            else n['computedStatus'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5 text-center">CAPAs</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoadingWarranties ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-400">
                        Loading machine warranties...
                      </td>
                    </tr>
                  ) : filteredWarranties.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-14 text-center">
                        <div className="flex flex-col items-center gap-2.5">
                          <ShieldCheck className="w-9 h-9 text-slate-300" />
                          <p className="text-xs font-bold text-slate-700">No machine warranties registered yet</p>
                          <button
                            type="button"
                            onClick={handleOpenAddWarranty}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs cursor-pointer"
                          >
                            <Plus size={14} />
                            <span>Register Warranty</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredWarranties.map((w: any, idx: number) => (
                      <tr key={w.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => setPreviewWarranty(w)}
                            className="font-mono font-bold text-orange-600 hover:underline bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md text-[11px] cursor-pointer"
                          >
                            {w.warrantyNumber}
                          </button>
                        </td>
                        <td className="px-4 py-3.5 font-mono font-bold text-slate-800">{w.projectId}</td>
                        <td className="px-4 py-3.5 font-semibold text-slate-900">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {w.customerCode && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold shrink-0">
                                {w.customerCode}
                              </span>
                            )}
                            <span>{w.customerName}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          {(() => {
                            const mList = getWarrantyMachines(w);
                            if (mList.length === 0) {
                              return <span className="text-slate-400">—</span>;
                            }
                            const first = mList[0];
                            return (
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-slate-800">{first.machineModel || '—'}</span>
                                  {mList.length > 1 && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 text-[10px] font-bold">
                                      <Cpu size={10} />+{mList.length - 1} more
                                    </span>
                                  )}
                                </div>
                                {first.machineSerialNo && (
                                  <div className="text-[10px] font-mono text-slate-400">SN: {first.machineSerialNo}</div>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-600 whitespace-nowrap">
                          {formatDate(w.commissioningDate)}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-800">{formatDate(w.warrantyEndDate)}</div>
                          <div className="text-[10px] text-slate-400">{w.warrantyMonths} Months</div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {renderWarrantyStatusBadge(w.computedStatus, w.daysRemaining)}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            {w.openCapas || 0} Open / {w.totalCapas || 0}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-nowrap whitespace-nowrap">
                            <Link
                              href={`/after-sales/warranty/capa?projectId=${encodeURIComponent(w.projectId)}&view=kanban`}
                              title={`Open CAPA & Complaints Board for ${w.projectId}`}
                              className="p-1.5 rounded-xl border border-sky-200 bg-sky-50/80 hover:bg-sky-100 text-sky-700 transition-colors shadow-2xs shrink-0"
                            >
                              <Kanban size={14} />
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleOpenAddCapa(w)}
                              title={`Add Complaint & CAPA for ${w.projectId}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-colors shadow-2xs cursor-pointer shrink-0"
                            >
                              <Plus size={13} />
                              <span>Add Complaint</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewWarranty(w)}
                              title="Preview Warranty Dossier"
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditWarranty(w)}
                              title="Edit Warranty"
                              className="p-1.5 text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors cursor-pointer shrink-0"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingWarranty(w)}
                              title="Delete Warranty"
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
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
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: COMPLAINTS & CAPA (WORK-ORDER KANBAN + REGISTER)       */}
      {/* ================================================================= */}
      {currentSubTab === 'capa' && (
        <div className="space-y-4">
          {/* Dedicated 2-Row Toolbar: Search + Work Order Picker + Kanban/Table Toggle */}
          <div className="space-y-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="relative md:col-span-5">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search CAPA #, Ticket #, WO, Machine, Issue, RCA..."
                  value={capaSearch}
                  onChange={(e) => setCapaSearch(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:bg-white focus:border-orange-500"
                />
                {capaSearch && (
                  <button
                    type="button"
                    onClick={() => setCapaSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="md:col-span-7">
                <SearchableSelect
                  label="Work Order"
                  options={capaWorkOrderSelectOptions}
                  value={selectedCapaProjectId}
                  onChange={(val) => setSelectedCapaProjectId(val)}
                  placeholder="All Work Orders"
                  allOptionLabel="All Work Orders"
                  className="w-full"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
              {/* View Mode Pill Switcher: Kanban Board | Table Register */}
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setCapaViewMode('kanban')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    capaViewMode === 'kanban'
                      ? 'bg-orange-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                  }`}
                >
                  <Kanban size={13} />
                  <span>CAPA Board</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCapaViewMode('table')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    capaViewMode === 'table'
                      ? 'bg-orange-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                  }`}
                >
                  <Table2 size={13} />
                  <span>Table Register</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {hasCapaFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setCapaSearch('');
                      setCapaFilters({});
                      setSelectedCapaProjectId('ALL');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Filters</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenAddCapa()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs shadow-orange-500/20 transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Log Complaint &amp; CAPA</span>
                </button>
              </div>
            </div>
          </div>

          {/* Work-Order Specific Context Strip (when deep-linked or filtered to a Work Order) */}
          {selectedCapaProjectId !== 'ALL' && (
            <div className="bg-white rounded-2xl border border-orange-200 border-l-4 border-l-orange-500 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-extrabold text-sm text-orange-600 bg-orange-50 border border-orange-200 px-2.5 py-0.5 rounded-lg">
                    {selectedCapaProjectId}
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    {formatCustomerLabel(
                      activeContextWarranties[0]?.customerCode || activeContextProject?.customerCode,
                      activeContextWarranties[0]?.customerName || activeContextProject?.customerName
                    ) ||
                      activeContextWarranties[0]?.customerName ||
                      activeContextProject?.customerName ||
                      'Work Order CAPA Workspace'}
                  </span>
                  {activeContextWarranties[0] &&
                    renderWarrantyStatusBadge(
                      activeContextWarranties[0].computedStatus,
                      activeContextWarranties[0].daysRemaining
                    )}
                </div>
                {activeContextWarranties.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold uppercase text-slate-400">Covered Machines:</span>
                    {activeContextWarranties.flatMap((w: any) => getWarrantyMachines(w)).map((m: any, i: number) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold"
                      >
                        <Cpu size={10} className="text-orange-500" />
                        <span>{m.machineModel || 'Machine'}</span>
                        {m.machineSerialNo && <span className="font-mono text-slate-500">({m.machineSerialNo})</span>}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700">
                  {filteredTickets.length} CAPA{filteredTickets.length === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCapaProjectId('ALL')}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Show All Work Orders
                </button>
              </div>
            </div>
          )}

          {/* VIEW 1: 4-COLUMN CAPA KANBAN BOARD */}
          {capaViewMode === 'kanban' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
              {[
                { key: 'OPEN', label: 'Open Complaints', badge: 'bg-red-50 text-red-700 border-red-200', dot: 'bg-red-500' },
                { key: 'RCA_IN_PROGRESS', label: 'RCA In Progress', badge: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' },
                { key: 'ACTION_IMPLEMENTED', label: 'Action Implemented', badge: 'bg-sky-50 text-sky-700 border-sky-200', dot: 'bg-sky-500' },
                { key: 'VERIFIED_CLOSED', label: 'Verified & Closed', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' }
              ].map((col, colIdx, cols) => {
                const colItems = filteredTickets.filter((t: any) => (t.capaStatus || 'OPEN') === col.key);
                const nextCol = cols[colIdx + 1];
                return (
                  <div
                    key={col.key}
                    className="bg-slate-100/70 rounded-2xl border border-slate-200/90 p-3 space-y-3 min-h-[260px]"
                  >
                    <div className="flex items-center justify-between px-1">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                        <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">{col.label}</h3>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${col.badge}`}>
                        {colItems.length}
                      </span>
                    </div>

                    {colItems.length === 0 ? (
                      <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-300/80 bg-white/60 text-[11px] text-slate-400">
                        No complaints in this stage
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {colItems.map((t: any) => (
                          <div
                            key={t.id}
                            onClick={() => setPreviewCapa(t)}
                            className="bg-white rounded-xl border border-slate-200 hover:border-orange-300 p-3.5 shadow-2xs hover:shadow-sm transition-all cursor-pointer space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-[11px] text-orange-600 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md">
                                {t.capaNumber || t.ticketNumber}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${
                                  t.severity === 'CRITICAL'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : t.severity === 'HIGH'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                              >
                                {t.severity || 'MEDIUM'}
                              </span>
                            </div>

                            <div>
                              <div className="text-xs font-extrabold text-slate-900 line-clamp-2">{t.title}</div>
                              <div className="text-[10px] font-mono text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-slate-700">{t.projectId}</span>
                                {t.machineModel && <span>• {t.machineModel}</span>}
                                {t.machineSerialNo && <span className="text-orange-600">({t.machineSerialNo})</span>}
                              </div>
                            </div>

                            {t.rootCauseAnalysis && (
                              <div className="p-2 rounded-lg bg-slate-50 border border-slate-100 text-[10px] text-slate-600 line-clamp-2">
                                <span className="font-bold text-slate-800">RCA: </span>
                                {t.rootCauseAnalysis}
                              </div>
                            )}

                            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[10px] text-slate-500">
                              <span className="font-semibold text-slate-700 truncate max-w-[120px]">
                                {t.capaOwnerName || t.fieldEngineerName || 'Unassigned'}
                              </span>
                              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditCapa(t)}
                                  title="Edit CAPA"
                                  className="p-1 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded-md cursor-pointer"
                                >
                                  <Edit2 size={12} />
                                </button>
                                {nextCol && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickMoveCapaStatus(t, nextCol.key)}
                                    title={`Move to ${nextCol.label}`}
                                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 font-bold cursor-pointer"
                                  >
                                    <span>Next</span>
                                    <ArrowRight size={10} />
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
          )}

          {/* VIEW 2: CAPA TABLE REGISTER */}
          {capaViewMode === 'table' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3.5 w-10 text-center">#</th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="CAPA / Ticket #"
                        columnKey="capaNumber"
                        distinctValues={getDistinctValues(tickets, 'capaNumber')}
                        selectedValues={capaFilters['capaNumber']}
                        currentSortField={capaSort.field}
                        currentSortDirection={capaSort.dir}
                        onSortChange={(field, dir) => setCapaSort({ field, dir })}
                        onFilterChange={(vals) =>
                          setCapaFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['capaNumber'];
                            else n['capaNumber'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Work Order"
                        columnKey="projectId"
                        distinctValues={getDistinctValues(tickets, 'projectId')}
                        selectedValues={capaFilters['projectId']}
                        onFilterChange={(vals) =>
                          setCapaFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['projectId'];
                            else n['projectId'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Customer"
                        columnKey="customerName"
                        distinctValues={getDistinctValues(tickets, 'customerName')}
                        selectedValues={capaFilters['customerName']}
                        onFilterChange={(vals) =>
                          setCapaFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['customerName'];
                            else n['customerName'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Category"
                        columnKey="complaintCategory"
                        distinctValues={getDistinctValues(tickets, 'complaintCategory')}
                        selectedValues={capaFilters['complaintCategory']}
                        onFilterChange={(vals) =>
                          setCapaFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['complaintCategory'];
                            else n['complaintCategory'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">Complaint Summary</th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Warranty"
                        columnKey="warrantyStatus"
                        distinctValues={getDistinctValues(tickets, 'warrantyStatus')}
                        selectedValues={capaFilters['warrantyStatus']}
                        onFilterChange={(vals) =>
                          setCapaFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['warrantyStatus'];
                            else n['warrantyStatus'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="CAPA Owner"
                        columnKey="capaOwnerName"
                        distinctValues={getDistinctValues(tickets, 'capaOwnerName')}
                        selectedValues={capaFilters['capaOwnerName']}
                        onFilterChange={(vals) =>
                          setCapaFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['capaOwnerName'];
                            else n['capaOwnerName'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="CAPA Status"
                        columnKey="capaStatus"
                        distinctValues={getDistinctValues(tickets, 'capaStatus')}
                        selectedValues={capaFilters['capaStatus']}
                        onFilterChange={(vals) =>
                          setCapaFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['capaStatus'];
                            else n['capaStatus'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoadingTickets ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-400">
                        Loading complaints &amp; CAPA register...
                      </td>
                    </tr>
                  ) : filteredTickets.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-14 text-center">
                        <div className="flex flex-col items-center gap-2.5">
                          <ClipboardCheck className="w-9 h-9 text-slate-300" />
                          <p className="text-xs font-bold text-slate-700">No complaints or CAPA records logged yet</p>
                          <button
                            type="button"
                            onClick={() => handleOpenAddCapa()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs cursor-pointer"
                          >
                            <Plus size={14} />
                            <span>Log Complaint &amp; CAPA</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredTickets.map((t: any, idx: number) => (
                      <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPreviewCapa(t)}
                            className="font-mono font-bold text-orange-600 hover:underline bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md text-[11px] cursor-pointer block"
                          >
                            {t.capaNumber || t.ticketNumber}
                          </button>
                          {t.capaNumber && (
                            <span className="text-[10px] font-mono text-slate-400 mt-0.5 block">{t.ticketNumber}</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-mono font-bold text-slate-800 whitespace-nowrap">
                          {t.projectId}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-900">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {t.customerCode && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold shrink-0">
                                {t.customerCode}
                              </span>
                            )}
                            <span>{t.customerName}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                            {(t.complaintCategory || 'MECHANICAL').replace(/_/g, ' ')}
                          </span>
                          <span
                            className={`ml-1 inline-flex px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${
                              t.severity === 'CRITICAL'
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : t.severity === 'HIGH'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {t.severity || 'MEDIUM'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 max-w-xs">
                          <button
                            type="button"
                            onClick={() => setPreviewCapa(t)}
                            className="font-bold text-slate-900 hover:text-orange-600 hover:underline text-left block truncate max-w-xs cursor-pointer"
                          >
                            {t.title}
                          </button>
                          {t.rootCauseAnalysis && (
                            <p className="text-[10px] text-slate-500 truncate mt-0.5">RCA: {t.rootCauseAnalysis}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              t.warrantyStatus === 'UNDER_WARRANTY'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : t.warrantyStatus === 'AMC_COVERED'
                                ? 'bg-sky-50 text-sky-700 border-sky-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {(t.warrantyStatus || 'OUT_OF_WARRANTY').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-700 whitespace-nowrap">
                          {t.capaOwnerName || t.fieldEngineerName || '—'}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {renderCapaStatusBadge(t.capaStatus || 'OPEN')}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1 flex-nowrap whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setPreviewCapa(t)}
                              title="View CAPA Dossier"
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditCapa(t)}
                              title="Update CAPA"
                              className="p-1.5 text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingCapa(t)}
                              title="Delete CAPA"
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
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
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 1: REGISTER / EDIT MACHINE WARRANTY (MULTI-MACHINE)         */}
      {/* ================================================================= */}
      {isWarrantyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                  {editingWarranty ? `Edit Warranty — ${editingWarranty.warrantyNumber}` : 'Register Machine Warranty'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsWarrantyModalOpen(false)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWarranty} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 pb-20 space-y-5 overflow-y-auto flex-1 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 lg:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Work Order *</label>
                    <SmartSelect
                      value={warrantyForm.projectId}
                      disabled={Boolean(editingWarranty)}
                      onChange={(e) => handleSelectProjectForWarranty(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500"
                    >
                      <option value="">-- Select Commissioned Work Order --</option>
                      {workOrderOptions.map((o) => (
                        <option key={o.wo} value={o.wo}>
                          {o.label}
                        </option>
                      ))}
                    </SmartSelect>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">AMC Status</label>
                    <SmartSelect
                      value={warrantyForm.amcStatus}
                      onChange={(e) => setWarrantyForm({ ...warrantyForm, amcStatus: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500"
                    >
                      <option value="NONE">No AMC</option>
                      <option value="ACTIVE">AMC Active</option>
                      <option value="EXPIRED">AMC Expired</option>
                    </SmartSelect>
                  </div>

                  <div className="sm:col-span-2 lg:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Customer</label>
                    <input
                      type="text"
                      value={
                        formatCustomerLabel(warrantyForm.customerCode, warrantyForm.customerName) ||
                        warrantyForm.customerName
                      }
                      onChange={(e) => setWarrantyForm({ ...warrantyForm, customerName: e.target.value })}
                      placeholder="Customer name"
                      className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Default Commissioning Date</label>
                    <input
                      type="date"
                      required
                      value={warrantyForm.commissioningDate}
                      onChange={(e) =>
                        setWarrantyForm({
                          ...warrantyForm,
                          commissioningDate: e.target.value,
                          warrantyStartDate: e.target.value
                        })
                      }
                      className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500"
                    />
                  </div>
                </div>

                {/* Multi-Machine Coverage Builder */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                      <Cpu size={14} className="text-orange-600" />
                      <span>Covered Machines ({warrantyForm.machines.length})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setWarrantyForm((prev) => ({
                          ...prev,
                          machines: [
                            ...prev.machines,
                            {
                              machineModel: prev.machines[0]?.machineModel || '',
                              machineSerialNo: '',
                              commissioningDate: prev.commissioningDate,
                              warrantyMonths: prev.warrantyMonths || 12,
                              remarks: ''
                            }
                          ]
                        }))
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-xs font-bold cursor-pointer"
                    >
                      <Plus size={13} />
                      <span>Add Machine</span>
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500">
                        <tr>
                          <th className="py-2 px-2.5 min-w-[180px]">Machine Model *</th>
                          <th className="py-2 px-2.5 w-36">Serial No.</th>
                          <th className="py-2 px-2.5 w-36">Commissioned</th>
                          <th className="py-2 px-2.5 w-20 text-right">Months</th>
                          <th className="py-2 px-2.5 w-28">Valid Until</th>
                          <th className="py-2 px-2 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {warrantyForm.machines.map((m, idx) => (
                          <tr key={idx}>
                            <td className="p-1.5">
                              <input
                                type="text"
                                required
                                value={m.machineModel}
                                onChange={(e) =>
                                  setWarrantyForm((prev) => ({
                                    ...prev,
                                    machines: prev.machines.map((x, i) =>
                                      i === idx ? { ...x, machineModel: e.target.value } : x
                                    )
                                  }))
                                }
                                placeholder="Machine model"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={m.machineSerialNo}
                                onChange={(e) =>
                                  setWarrantyForm((prev) => ({
                                    ...prev,
                                    machines: prev.machines.map((x, i) =>
                                      i === idx ? { ...x, machineSerialNo: e.target.value } : x
                                    )
                                  }))
                                }
                                placeholder="Serial No."
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 font-mono text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="date"
                                value={m.commissioningDate}
                                onChange={(e) =>
                                  setWarrantyForm((prev) => ({
                                    ...prev,
                                    machines: prev.machines.map((x, i) =>
                                      i === idx ? { ...x, commissioningDate: e.target.value } : x
                                    )
                                  }))
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 font-mono text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min={1}
                                max={120}
                                value={m.warrantyMonths}
                                onChange={(e) =>
                                  setWarrantyForm((prev) => ({
                                    ...prev,
                                    machines: prev.machines.map((x, i) =>
                                      i === idx ? { ...x, warrantyMonths: Number(e.target.value) || 12 } : x
                                    )
                                  }))
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-right font-mono font-bold text-xs"
                              />
                            </td>
                            <td className="p-1.5 whitespace-nowrap">
                              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-lg inline-block">
                                {calcEndDatePreview(m.commissioningDate, m.warrantyMonths)}
                              </span>
                            </td>
                            <td className="p-1.5 text-center">
                              {warrantyForm.machines.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setWarrantyForm((prev) => ({
                                      ...prev,
                                      machines: prev.machines.filter((_, i) => i !== idx)
                                    }))
                                  }
                                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Coverage Terms</label>
                    <textarea
                      rows={2}
                      value={warrantyForm.coverageTerms}
                      onChange={(e) => setWarrantyForm({ ...warrantyForm, coverageTerms: e.target.value })}
                      placeholder="Warranty coverage terms & exclusions"
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Notes</label>
                    <textarea
                      rows={2}
                      value={warrantyForm.notes}
                      onChange={(e) => setWarrantyForm({ ...warrantyForm, notes: e.target.value })}
                      placeholder="Commissioning handover notes"
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsWarrantyModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingWarranty || isUpdatingWarranty}
                  className="px-5 py-2 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isCreatingWarranty || isUpdatingWarranty
                    ? 'Saving...'
                    : editingWarranty
                    ? 'Update Warranty'
                    : 'Register Warranty'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: LOG / UPDATE COMPLAINT & CAPA                            */}
      {/* ================================================================= */}
      {isCapaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl xl:max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                  {editingCapa
                    ? `Update Complaint & CAPA — ${editingCapa.capaNumber || editingCapa.ticketNumber}`
                    : 'Log Customer Complaint & CAPA'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsCapaModalOpen(false)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCapa} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 pb-24 space-y-5 overflow-y-auto flex-1 text-xs">
                {/* Section 1: Complaint Identification */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-800">
                      1. Complaint &amp; Machine Reference
                    </span>
                    {capaForm.projectId && (
                      <div>
                        {selectedCapaWarranty ? (
                          renderWarrantyStatusBadge(
                            selectedCapaWarranty.computedStatus,
                            selectedCapaWarranty.daysRemaining
                          )
                        ) : (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                            No Warranty Registered
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Work Order *</label>
                      <SmartSelect
                        value={capaForm.projectId}
                        disabled={Boolean(editingCapa)}
                        onChange={(e) => handleSelectProjectForCapa(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:border-orange-500"
                      >
                        <option value="">-- Select Work Order --</option>
                        {workOrderOptions.map((o) => (
                          <option key={o.wo} value={o.wo}>
                            {o.label}
                          </option>
                        ))}
                      </SmartSelect>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                        Machine &amp; Serial No.
                      </label>
                      {selectedCapaMachines.length > 0 ? (
                        <SmartSelect
                          value={`${capaForm.machineModel}|||${capaForm.machineSerialNo}`}
                          onChange={(e) => {
                            const [mModel, mSerial] = e.target.value.split('|||');
                            setCapaForm({
                              ...capaForm,
                              machineModel: mModel || '',
                              machineSerialNo: mSerial || ''
                            });
                          }}
                          className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:border-orange-500"
                        >
                          <option value="|||">-- Select Machine --</option>
                          {selectedCapaMachines.map((m, idx) => (
                            <option key={idx} value={`${m.machineModel}|||${m.machineSerialNo}`}>
                              {m.machineModel}{m.machineSerialNo ? ` (${m.machineSerialNo})` : ''}
                            </option>
                          ))}
                        </SmartSelect>
                      ) : (
                        <input
                          type="text"
                          value={capaForm.machineSerialNo}
                          onChange={(e) => setCapaForm({ ...capaForm, machineSerialNo: e.target.value })}
                          placeholder="Machine Serial No."
                          className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-xl focus:border-orange-500"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Category</label>
                      <SmartSelect
                        value={capaForm.complaintCategory}
                        onChange={(e) => setCapaForm({ ...capaForm, complaintCategory: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:border-orange-500"
                      >
                        {COMPLAINT_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </SmartSelect>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Severity</label>
                      <SmartSelect
                        value={capaForm.severity}
                        onChange={(e) => setCapaForm({ ...capaForm, severity: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:border-orange-500"
                      >
                        {SEVERITIES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </SmartSelect>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Service Type</label>
                      <SmartSelect
                        value={capaForm.serviceType}
                        onChange={(e) => setCapaForm({ ...capaForm, serviceType: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:border-orange-500"
                      >
                        {SERVICE_TYPES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </SmartSelect>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Reported Date</label>
                      <input
                        type="date"
                        value={capaForm.reportedDate}
                        onChange={(e) => setCapaForm({ ...capaForm, reportedDate: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-xl focus:border-orange-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">CAPA Owner</label>
                      <SmartSelect
                        value={capaForm.capaOwnerName}
                        onChange={(e) => setCapaForm({ ...capaForm, capaOwnerName: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:border-orange-500"
                      >
                        <option value="">-- Assign Engineer --</option>
                        {teamMembers.map((m: any) => (
                          <option key={m.id || m._id} value={m.fullName}>
                            {m.fullName} ({m.memberCode})
                          </option>
                        ))}
                      </SmartSelect>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Target Closure</label>
                      <input
                        type="date"
                        value={capaForm.targetClosureDate}
                        onChange={(e) => setCapaForm({ ...capaForm, targetClosureDate: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-xl focus:border-orange-500"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-4">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                        Complaint Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={capaForm.title}
                        onChange={(e) => setCapaForm({ ...capaForm, title: e.target.value })}
                        placeholder="Brief complaint summary"
                        className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:border-orange-500"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-4">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                        Complaint Description &amp; Symptoms
                      </label>
                      <textarea
                        rows={2}
                        value={capaForm.description}
                        onChange={(e) => setCapaForm({ ...capaForm, description: e.target.value })}
                        placeholder="Observed issue, alarm codes, operating conditions..."
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:border-orange-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 2: Structured CAPA Workflow */}
                <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3.5">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-orange-700">
                      2. CAPA Analysis &amp; Action Plan
                    </span>
                    <div className="w-52">
                      <SmartSelect
                        value={capaForm.capaStatus}
                        onChange={(e) => setCapaForm({ ...capaForm, capaStatus: e.target.value })}
                        className="w-full px-3 py-1.5 text-xs font-bold bg-orange-50 border border-orange-200 text-orange-800 rounded-xl"
                      >
                        {CAPA_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            Status: {s.label}
                          </option>
                        ))}
                      </SmartSelect>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                        Immediate Containment Action
                      </label>
                      <textarea
                        rows={3}
                        value={capaForm.containmentAction}
                        onChange={(e) => setCapaForm({ ...capaForm, containmentAction: e.target.value })}
                        placeholder="Immediate action taken to restore customer production..."
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                        Root Cause Analysis (RCA / 5-Why)
                      </label>
                      <textarea
                        rows={3}
                        value={capaForm.rootCauseAnalysis}
                        onChange={(e) => setCapaForm({ ...capaForm, rootCauseAnalysis: e.target.value })}
                        placeholder="Underlying technical / process root cause..."
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                        Corrective Action (Permanent Fix)
                      </label>
                      <textarea
                        rows={3}
                        value={capaForm.correctiveAction}
                        onChange={(e) => setCapaForm({ ...capaForm, correctiveAction: e.target.value })}
                        placeholder="Permanent engineering / field fix for this Work Order..."
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                        Preventive Action (Systemic)
                      </label>
                      <textarea
                        rows={3}
                        value={capaForm.preventiveAction}
                        onChange={(e) => setCapaForm({ ...capaForm, preventiveAction: e.target.value })}
                        placeholder="Design / QC / Production checklist update to prevent recurrence..."
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                        Effectiveness Verification &amp; Closure Notes
                      </label>
                      <textarea
                        rows={2}
                        value={capaForm.verificationNotes}
                        onChange={(e) => setCapaForm({ ...capaForm, verificationNotes: e.target.value })}
                        placeholder="Verification evidence & customer sign-off confirmation..."
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-orange-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 3: MOM / Service Report PDF Attachments */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="text-[11px] font-black uppercase tracking-wider text-orange-600">
                    3. MOM &amp; Service Report Attachments (PDF)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                        Report Type
                      </label>
                      <SmartSelect
                        value={capaDocType}
                        onChange={(e) => setCapaDocType(e.target.value as 'SERVICE_REPORT' | 'MOM')}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-semibold"
                      >
                        <option value="SERVICE_REPORT">Service Report</option>
                        <option value="MOM">MOM (Minutes of Meeting)</option>
                      </SmartSelect>
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                        Title / Note (Optional)
                      </label>
                      <input
                        type="text"
                        value={capaDocTitle}
                        onChange={(e) => setCapaDocTitle(e.target.value)}
                        placeholder="e.g. Field Visit Service Report"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs cursor-pointer transition-all">
                        {isUploadingCapaDoc ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Uploading...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-3.5 h-3.5" />
                            <span>Attach PDF</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={(e) => handleUploadCapaReportPdf(e)}
                          disabled={isUploadingCapaDoc}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {Array.isArray(capaForm.reportDocuments) && capaForm.reportDocuments.length > 0 && (
                    <div className="space-y-2">
                      {capaForm.reportDocuments.map((doc: any) => {
                        const href = resolveS3DocumentHref(doc);
                        const isMom = String(doc.reportType || '').toUpperCase() === 'MOM';
                        return (
                          <div
                            key={doc.id || doc.key}
                            className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 text-red-600 shrink-0" />
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border shrink-0 ${
                                  isMom
                                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {isMom ? 'MOM' : 'Service Report'}
                              </span>
                              <span className="font-bold text-slate-800 truncate">
                                {doc.title || doc.fileName}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {href && (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold"
                                >
                                  See PDF
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setCapaForm((prev) => ({
                                    ...prev,
                                    reportDocuments: (prev.reportDocuments || []).filter(
                                      (d: any) => String(d.id) !== String(doc.id)
                                    )
                                  }))
                                }
                                className="p-1 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsCapaModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingTicket || isUpdatingTicket}
                  className="px-5 py-2 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isCreatingTicket || isUpdatingTicket
                    ? 'Saving...'
                    : editingCapa
                    ? 'Save CAPA Changes'
                    : 'Log Complaint & CAPA'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* PREVIEW DOSSIER 1: WARRANTY                                       */}
      {/* ================================================================= */}
      {previewWarranty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                  Warranty Dossier — {previewWarranty.warrantyNumber}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const w = previewWarranty;
                    setPreviewWarranty(null);
                    handleOpenAddCapa(w);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Log CAPA</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const w = previewWarranty;
                    setPreviewWarranty(null);
                    handleOpenEditWarranty(w);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-orange-500 hover:bg-orange-600 text-white rounded-xl cursor-pointer"
                >
                  <Edit2 size={13} />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewWarranty(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Work Order</div>
                  <div className="font-mono font-bold text-orange-600 mt-0.5">{previewWarranty.projectId}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Customer</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {formatCustomerLabel(previewWarranty.customerCode, previewWarranty.customerName) ||
                      previewWarranty.customerName}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Machine / Serial</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {previewWarranty.machineModel || '—'}
                    {previewWarranty.machineSerialNo ? ` (${previewWarranty.machineSerialNo})` : ''}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Status</div>
                  <div className="mt-1">
                    {renderWarrantyStatusBadge(previewWarranty.computedStatus, previewWarranty.daysRemaining)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Commissioned On</div>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {formatDate(previewWarranty.commissioningDate)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Warranty Period</div>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {formatDate(previewWarranty.warrantyStartDate)} → {formatDate(previewWarranty.warrantyEndDate)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Duration</div>
                  <div className="font-semibold text-slate-800 mt-0.5">{previewWarranty.warrantyMonths} Months</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">AMC Status</div>
                  <div className="font-semibold text-slate-800 mt-0.5">{previewWarranty.amcStatus || 'NONE'}</div>
                </div>
              </div>

              {previewWarranty.coverageTerms && (
                <div className="p-4 rounded-xl border border-slate-200 bg-white">
                  <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Coverage Terms</div>
                  <p className="text-slate-700 whitespace-pre-wrap">{previewWarranty.coverageTerms}</p>
                </div>
              )}

              {/* Linked CAPAs for this Work Order */}
              <div className="space-y-2">
                <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                  Complaints &amp; CAPAs for {previewWarranty.projectId}
                </h4>
                {(() => {
                  const linked = tickets.filter((t: any) => t.projectId === previewWarranty.projectId);
                  if (linked.length === 0) {
                    return (
                      <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-slate-400">
                        No complaints or CAPAs logged for this Work Order.
                      </div>
                    );
                  }
                  return (
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">CAPA #</th>
                            <th className="px-3 py-2">Complaint</th>
                            <th className="px-3 py-2">Owner</th>
                            <th className="px-3 py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {linked.map((t: any) => (
                            <tr key={t.id} className="hover:bg-slate-50">
                              <td className="px-3 py-2 font-mono font-bold text-orange-600">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewWarranty(null);
                                    setPreviewCapa(t);
                                  }}
                                  className="hover:underline cursor-pointer"
                                >
                                  {t.capaNumber || t.ticketNumber}
                                </button>
                              </td>
                              <td className="px-3 py-2 font-semibold text-slate-800">{t.title}</td>
                              <td className="px-3 py-2 text-slate-600">{t.capaOwnerName || '—'}</td>
                              <td className="px-3 py-2">{renderCapaStatusBadge(t.capaStatus || 'OPEN')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>

              {/* Dual-Card Audit Trail */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Created By</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewWarranty.createdByName || 'System'}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{formatDateTime(previewWarranty.createdAt)}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Last Updated By</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewWarranty.updatedByName || 'System'}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{formatDateTime(previewWarranty.updatedAt)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* PREVIEW DOSSIER 2: COMPLAINT & CAPA                               */}
      {/* ================================================================= */}
      {previewCapa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                  CAPA Dossier — {previewCapa.capaNumber || previewCapa.ticketNumber}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const c = previewCapa;
                    setPreviewCapa(null);
                    handleOpenEditCapa(c);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-orange-500 hover:bg-orange-600 text-white rounded-xl cursor-pointer"
                >
                  <Edit2 size={13} />
                  <span>Update CAPA</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewCapa(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Work Order</div>
                  <div className="font-mono font-bold text-orange-600 mt-0.5">{previewCapa.projectId}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Customer</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {formatCustomerLabel(previewCapa.customerCode, previewCapa.customerName) || previewCapa.customerName}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Category / Severity</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {(previewCapa.complaintCategory || 'MECHANICAL').replace(/_/g, ' ')} • {previewCapa.severity}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">CAPA Status</div>
                  <div className="mt-1">{renderCapaStatusBadge(previewCapa.capaStatus || 'OPEN')}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Reported On</div>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {formatDate(previewCapa.reportedDate || previewCapa.createdAt)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">CAPA Owner</div>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {previewCapa.capaOwnerName || previewCapa.fieldEngineerName || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Target Closure</div>
                  <div className="font-semibold text-slate-800 mt-0.5">{formatDate(previewCapa.targetClosureDate)}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Warranty</div>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {(previewCapa.warrantyStatus || 'OUT_OF_WARRANTY').replace(/_/g, ' ')}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1">
                <div className="text-[10px] font-bold uppercase text-slate-400">Complaint Summary</div>
                <div className="text-sm font-extrabold text-slate-900">{previewCapa.title}</div>
                {previewCapa.description && (
                  <p className="text-slate-600 whitespace-pre-wrap pt-1">{previewCapa.description}</p>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <div className="text-[10px] font-black uppercase text-amber-700 mb-1">Immediate Containment Action</div>
                  <p className="text-slate-700 whitespace-pre-wrap">{previewCapa.containmentAction || '—'}</p>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <div className="text-[10px] font-black uppercase text-orange-700 mb-1">Root Cause Analysis (RCA)</div>
                  <p className="text-slate-700 whitespace-pre-wrap">{previewCapa.rootCauseAnalysis || '—'}</p>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <div className="text-[10px] font-black uppercase text-sky-700 mb-1">Corrective Action</div>
                  <p className="text-slate-700 whitespace-pre-wrap">{previewCapa.correctiveAction || '—'}</p>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <div className="text-[10px] font-black uppercase text-emerald-700 mb-1">Preventive Action</div>
                  <p className="text-slate-700 whitespace-pre-wrap">{previewCapa.preventiveAction || '—'}</p>
                </div>
              </div>

              {previewCapa.verificationNotes && (
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50">
                  <div className="text-[10px] font-black uppercase text-emerald-700 mb-1">
                    Effectiveness Verification &amp; Closure Notes
                  </div>
                  <p className="text-slate-800 whitespace-pre-wrap">{previewCapa.verificationNotes}</p>
                </div>
              )}

              {/* MOM & Service Report PDFs Section */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-orange-500" />
                    <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                      MOM &amp; Service Reports (PDF)
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="w-36">
                      <SmartSelect
                        value={capaDocType}
                        onChange={(e) => setCapaDocType(e.target.value as 'SERVICE_REPORT' | 'MOM')}
                        className="w-full px-2.5 py-1.5 text-[11px] bg-white border border-slate-200 rounded-xl font-bold"
                      >
                        <option value="SERVICE_REPORT">Service Report</option>
                        <option value="MOM">MOM</option>
                      </SmartSelect>
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold shadow-xs cursor-pointer transition-all">
                      {isUploadingCapaDoc ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Uploading...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>Attach PDF</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={(e) => handleUploadCapaReportPdf(e, previewCapa)}
                        disabled={isUploadingCapaDoc}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {!Array.isArray(previewCapa.reportDocuments) || previewCapa.reportDocuments.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No MOM or Service Report PDF attached yet.</p>
                ) : (
                  <div className="space-y-2">
                    {previewCapa.reportDocuments.map((doc: any) => {
                      const href = resolveS3DocumentHref(doc);
                      const isMom = String(doc.reportType || '').toUpperCase() === 'MOM';
                      return (
                        <div
                          key={doc.id || doc.key}
                          className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="w-4 h-4 text-red-600 shrink-0" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                                    isMom
                                      ? 'bg-sky-50 text-sky-700 border-sky-200'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                                >
                                  {isMom ? 'MOM' : 'Service Report'}
                                </span>
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {doc.title || doc.fileName}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-500 truncate">{doc.fileName}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {href && (
                              <>
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold"
                                >
                                  <ExternalLink className="w-3 h-3 text-orange-500" />
                                  <span>See PDF</span>
                                </a>
                                <a
                                  href={href}
                                  download={doc.fileName || 'Report.pdf'}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Download PDF</span>
                                </a>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemovePreviewCapaDoc(doc.id)}
                              title="Remove PDF"
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Dual-Card Audit Trail */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Created By</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewCapa.createdByName || 'System'}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{formatDateTime(previewCapa.createdAt)}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Last Updated By</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewCapa.updatedByName || 'System'}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{formatDateTime(previewCapa.updatedAt)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* FRIENDLY CONFIRMATION DIALOGS (Zero window.confirm)               */}
      {/* ================================================================= */}
      {deletingWarranty && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Remove this warranty?</h3>
              <button
                type="button"
                onClick={() => setDeletingWarranty(null)}
                className="text-slate-400 hover:text-slate-800 p-1 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 text-xs text-slate-600">
              Delete warranty <span className="font-mono font-bold text-slate-900">{deletingWarranty.warrantyNumber}</span>{' '}
              for <span className="font-mono font-bold text-slate-900">{deletingWarranty.projectId}</span>? Once removed, you
              won&apos;t be able to recover this record.
            </div>
            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingWarranty(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                Keep it
              </button>
              <button
                type="button"
                disabled={isDeletingWarranty}
                onClick={handleConfirmDeleteWarranty}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-50"
              >
                {isDeletingWarranty ? 'Removing...' : 'Yes, delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deletingCapa && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Remove this CAPA record?</h3>
              <button
                type="button"
                onClick={() => setDeletingCapa(null)}
                className="text-slate-400 hover:text-slate-800 p-1 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 text-xs text-slate-600">
              Delete{' '}
              <span className="font-mono font-bold text-slate-900">
                {deletingCapa.capaNumber || deletingCapa.ticketNumber}
              </span>
              ? Once removed, you won&apos;t be able to recover this complaint &amp; CAPA record.
            </div>
            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingCapa(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                Keep it
              </button>
              <button
                type="button"
                disabled={isDeletingTicket}
                onClick={handleConfirmDeleteCapa}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-50"
              >
                {isDeletingTicket ? 'Removing...' : 'Yes, delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
