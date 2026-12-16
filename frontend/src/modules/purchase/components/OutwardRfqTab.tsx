'use client';

import React, { useState, useMemo } from 'react';
import { useAppSelector } from '../../../store/hooks';
import {
  Inbox,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Building2,
  FileText,
  X,
  Send,
  RotateCcw,
  BarChart3,
  Eye,
  Calendar,
  Users,
  Check,
  Package,
  Layers,
  Tag,
  Trash2,
  AlertCircle,
  Download,
  Edit2,
  Lock
} from 'lucide-react';
import {
  useGetVendorsQuery,
  useGetRfqsQuery,
  useCreateRfqMutation,
  useUpdateRfqMutation,
  useDeleteRfqMutation
} from '../api/purchaseApi';
import { useGetProjectsQuery } from '../../project-setup/api/projectApi';
import { useGetBomsQuery, useGetFgItemsQuery } from '../../design/api/designApi';
import ExcelColumnFilter, { DistinctValueItem } from '../../../components/ui/ExcelColumnFilter';
import SmartSelect from '../../../components/ui/SmartSelect';
import { formatCustomerLabel } from '../../../utils/customerDisplay';

const DESIGN_PART_CATEGORIES = [
  'Fabrication & Laser cuts Parts',
  'Bought Out Parts',
  'Machining Parts'
] as const;

const normalizeDesignCategory = (rawCategory?: string): string => {
  const val = String(rawCategory || '').trim().toLowerCase();
  if (!val) return 'Bought Out Parts';
  if (val.includes('fabricat') || val.includes('laser') || val.includes('sheet') || val.includes('weld')) {
    return 'Fabrication & Laser cuts Parts';
  }
  if (val.includes('machin') || val.includes('cnc') || val.includes('turn') || val.includes('mill')) {
    return 'Machining Parts';
  }
  if (val.includes('bought') || val.includes('bo') || val.includes('electr') || val.includes('pneum') || val.includes('bearing') || val.includes('motor')) {
    return 'Bought Out Parts';
  }
  return rawCategory || 'Bought Out Parts';
};

interface RfqLineItem {
  itemCode: string;
  itemName?: string;
  revision?: string;
  description: string;
  make?: string;
  category?: string;
  classification?: string;
  qty: number;
  uom: string;
}

interface RfqItem {
  id: string;
  rfqNumber: string;
  projectId: string;
  title: string;
  vendorCount: number;
  itemCount: number;
  submissionDeadline: string;
  status: 'DRAFT' | 'SENT' | 'PARTIALLY_QUOTED' | 'CLOSED';
  items?: any;
  vendors?: any;
  notes?: string;
  createdById?: string;
  createdByName?: string;
  updatedById?: string;
  updatedByName?: string;
  createdAt: string;
  updatedAt?: string;
}

const MONTHS = [
  { value: '01', label: 'Jan' },
  { value: '02', label: 'Feb' },
  { value: '03', label: 'Mar' },
  { value: '04', label: 'Apr' },
  { value: '05', label: 'May' },
  { value: '06', label: 'Jun' },
  { value: '07', label: 'Jul' },
  { value: '08', label: 'Aug' },
  { value: '09', label: 'Sep' },
  { value: '10', label: 'Oct' },
  { value: '11', label: 'Nov' },
  { value: '12', label: 'Dec' }
];

export default function OutwardRfqTab() {
  const { activeProjectId } = useAppSelector((state) => state.ui);
  const { data: vendorData } = useGetVendorsQuery({});
  const { data: rfqData, isLoading } = useGetRfqsQuery({});
  const [createRfqMutation, { isLoading: isCreating }] = useCreateRfqMutation();
  const [updateRfqMutation, { isLoading: isUpdating }] = useUpdateRfqMutation();
  const [deleteRfqMutation, { isLoading: isDeleting }] = useDeleteRfqMutation();

  const vendors = vendorData?.vendors || [];
  const rfqs: RfqItem[] = rfqData?.rfqs || [];
  const rfqTimePolicy = rfqData?.timePolicy || {
    editHours: 12,
    deleteHours: 6,
    label: 'RFQ & Quotation'
  };

  const formatRemainingTime = (ms: number) => {
    const totalMins = Math.max(1, Math.floor(ms / 60000));
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hrs > 0) return `${hrs}h ${mins}m left`;
    return `${mins}m left`;
  };

  const evaluateRfqPolicy = (rfq: RfqItem) => {
    const createdMs = rfq.createdAt ? new Date(rfq.createdAt).getTime() : Date.now();
    const elapsedMs = Math.max(0, Date.now() - createdMs);
    const editHours = Number(rfqTimePolicy.editHours);
    const deleteHours = Number(rfqTimePolicy.deleteHours);

    let canEdit = false;
    let editTooltip = 'Editing is locked by Purchase Master Time Policy';
    if (editHours === -1) {
      canEdit = true;
      editTooltip = 'Edit RFQ (Unlimited window)';
    } else if (editHours > 0) {
      const remMs = editHours * 3600000 - elapsedMs;
      if (remMs > 0) {
        canEdit = true;
        editTooltip = `Edit RFQ (${formatRemainingTime(remMs)})`;
      } else {
        editTooltip = `Edit locked — ${editHours}h Master Time Policy window expired`;
      }
    }

    let canDelete = false;
    let deleteTooltip = 'Deletion is locked by Purchase Master Time Policy';
    if (deleteHours === -1) {
      canDelete = true;
      deleteTooltip = 'Delete RFQ (Unlimited window)';
    } else if (deleteHours > 0) {
      const remMs = deleteHours * 3600000 - elapsedMs;
      if (remMs > 0) {
        canDelete = true;
        deleteTooltip = `Delete RFQ (${formatRemainingTime(remMs)})`;
      } else {
        deleteTooltip = `Delete locked — ${deleteHours}h Master Time Policy window expired`;
      }
    }

    return { canEdit, editTooltip, canDelete, deleteTooltip };
  };

  // Filter & Toolbar States
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [disciplineFilter, setDisciplineFilter] = useState<'ALL' | 'MECHANICAL' | 'ELECTRICAL' | 'AUTOMATION'>('ALL');
  const [showMetrics, setShowMetrics] = useState(false);

  const resolveRfqDiscipline = (rfq: any): 'MECHANICAL' | 'ELECTRICAL' | 'AUTOMATION' | null => {
    const items = Array.isArray(rfq?.items) ? rfq.items : [];
    const itemDisc = items.find((it: any) => it?.sourceDiscipline)?.sourceDiscipline;
    if (itemDisc) {
      const up = String(itemDisc).toUpperCase();
      if (up === 'ELECTRICAL' || up === 'AUTOMATION' || up === 'MECHANICAL') return up;
    }
    const text = `${rfq?.title || ''} ${rfq?.notes || ''}`.toLowerCase();
    if (text.includes('electrical design') || text.includes('[electrical')) return 'ELECTRICAL';
    if (text.includes('automation design') || text.includes('[automation')) return 'AUTOMATION';
    if (text.includes('mechanical design') || text.includes('[mechanical')) return 'MECHANICAL';
    return null;
  };

  // Column Filters State
  const [columnFilters, setColumnFilters] = useState<{
    rfqNumber: string[] | null;
    projectId: string[] | null;
    title: string[] | null;
    status: string[] | null;
    createdByName: string[] | null;
    updatedByName: string[] | null;
  }>({
    rfqNumber: null,
    projectId: null,
    title: null,
    status: null,
    createdByName: null,
    updatedByName: null
  });

  // Sorting State
  const [sortField, setSortField] = useState<string>('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRfq, setEditingRfq] = useState<RfqItem | null>(null);
  const [deleteConfirmRfq, setDeleteConfirmRfq] = useState<RfqItem | null>(null);
  const [selectedRfqDetails, setSelectedRfqDetails] = useState<RfqItem | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4500);
  };

  // Lazy-loaded masters for Create Outward RFQ Modal
  const { data: projectsData } = useGetProjectsQuery({}, { skip: !isModalOpen });
  const { data: bomsData } = useGetBomsQuery({}, { skip: !isModalOpen });
  const { data: fgItemsData } = useGetFgItemsQuery({}, { skip: !isModalOpen });

  const projects: any[] = projectsData?.projects || [];
  const boms: any[] = bomsData?.boms || [];
  const fgItems: any[] = fgItemsData?.items || [];

  // Modal Form State
  const [formData, setFormData] = useState({
    title: '',
    projectId: activeProjectId || '',
    submissionDeadline: '',
    status: 'SENT' as RfqItem['status'],
    selectedVendors: [] as string[],
    notes: '',
    items: [] as RfqLineItem[]
  });

  // Vendor & Item Picker States inside Create RFQ Modal
  const [vendorSearch, setVendorSearch] = useState('');
  const [itemSourceTab, setItemSourceTab] = useState<'BOM' | 'DESIGN_MASTER'>('BOM');
  const [bomCategoryFilter, setBomCategoryFilter] = useState<string>('ALL');
  const [bomItemSearch, setBomItemSearch] = useState('');
  const [selectedBomKeys, setSelectedBomKeys] = useState<Record<string, boolean>>({});
  const [selectedDesignItemId, setSelectedDesignItemId] = useState('');
  const [designItemQty, setDesignItemQty] = useState('1');
  const [designItemUom, setDesignItemUom] = useState('Nos');

  // Design Master lookup map
  const fgItemByIdOrCode = useMemo(() => {
    const map = new Map<string, any>();
    fgItems.forEach((it: any) => {
      if (it.id) map.set(String(it.id), it);
      if (it.itemCode) map.set(String(it.itemCode).trim().toUpperCase(), it);
      if (it.drawingNumber) map.set(String(it.drawingNumber).trim().toUpperCase(), it);
    });
    return map;
  }, [fgItems]);

  // Selected Work Order object
  const selectedWorkOrder = useMemo(() => {
    if (!formData.projectId) return null;
    const target = formData.projectId.trim().toUpperCase();
    return (
      projects.find(
        (p: any) =>
          String(p.workOrderNumber || '').toUpperCase() === target ||
          String(p.projectId || '').toUpperCase() === target ||
          String(p.id || '').toUpperCase() === target
      ) || null
    );
  }, [projects, formData.projectId]);

  // Flatten items from the selected Work Order's attached BOM
  const attachedBomItems = useMemo(() => {
    if (!selectedWorkOrder) return [] as Array<RfqLineItem & { key: string }>;

    const woNumber = String(selectedWorkOrder.workOrderNumber || '').trim().toUpperCase();
    const projId = String(selectedWorkOrder.id || '').trim();
    const machineQty = Math.max(1, Number(selectedWorkOrder.quantity) || 1);

    // 1. Find attached BOM record
    const matchedBom =
      boms.find((b: any) => selectedWorkOrder.designBomId && b.id === selectedWorkOrder.designBomId) ||
      boms.find((b: any) => selectedWorkOrder.bomId && b.id === selectedWorkOrder.bomId) ||
      boms.find((b: any) => b.projectId && String(b.projectId) === projId) ||
      boms.find((b: any) => b.workOrderNumber && String(b.workOrderNumber).trim().toUpperCase() === woNumber) ||
      null;

    // 2. Also check direct Design Master assembly if linked on project
    const directAssembly =
      (selectedWorkOrder.designItemId && fgItemByIdOrCode.get(String(selectedWorkOrder.designItemId))) ||
      (selectedWorkOrder.fgItemId && fgItemByIdOrCode.get(String(selectedWorkOrder.fgItemId))) ||
      null;

    const rootEntries: any[] = [];
    if (matchedBom && Array.isArray(matchedBom.items) && matchedBom.items.length > 0) {
      rootEntries.push(...matchedBom.items);
    } else if (directAssembly && Array.isArray(directAssembly.bomComponents) && directAssembly.bomComponents.length > 0) {
      rootEntries.push(...directAssembly.bomComponents);
    }

    const flattened: Array<RfqLineItem & { key: string }> = [];
    const seenKeys = new Map<string, number>();

    const walkNodes = (nodes: any[], parentMultiplier: number, visited: Set<string>) => {
      nodes.forEach((node: any, idx: number) => {
        if (!node) return;
        // Skip legacy RM-BO entries
        const rawType = String(node.itemType || node.type || '').trim().toUpperCase();
        if (rawType === 'RM-BO' || rawType === 'RM_BO') return;

        const linkedFg =
          (node.fgItemId && fgItemByIdOrCode.get(String(node.fgItemId))) ||
          (node.componentId && fgItemByIdOrCode.get(String(node.componentId))) ||
          (node.itemCode && fgItemByIdOrCode.get(String(node.itemCode).trim().toUpperCase())) ||
          (node.drawingNumber && fgItemByIdOrCode.get(String(node.drawingNumber).trim().toUpperCase())) ||
          null;

        const nodeQty = Math.max(1, Number(node.quantity ?? node.qty ?? 1) || 1);
        const effectiveQty = nodeQty * parentMultiplier;

        const childList: any[] =
          (Array.isArray(node.children) && node.children.length > 0 && node.children) ||
          (linkedFg && Array.isArray(linkedFg.bomComponents) && linkedFg.bomComponents.length > 0 && linkedFg.bomComponents) ||
          [];

        const code = String(
          node.drawingNumber ||
            node.itemCode ||
            linkedFg?.drawingNumber ||
            linkedFg?.itemCode ||
            node.partNumber ||
            `BOM-ITEM-${idx + 1}`
        ).trim();
        const name = String(node.itemName || node.name || linkedFg?.itemName || code).trim();
        const rev = String(node.revision || linkedFg?.revision || '').trim();
        const desc = String(node.description || linkedFg?.description || name).trim();
        const make = String(node.make || linkedFg?.make || 'Standard').trim();
        const category = normalizeDesignCategory(node.category || linkedFg?.category);
        const classification = String(
          node.classification ||
            linkedFg?.classification ||
            (childList.length > 0 ? 'Sub-Assembly' : 'Component')
        ).trim();
        const uom = String(node.uom || linkedFg?.uom || 'Nos').trim();

        const key = `${code.toUpperCase()}__${rev.toUpperCase()}`;

        if (childList.length > 0 && !visited.has(key)) {
          const nextVisited = new Set(visited);
          nextVisited.add(key);
          walkNodes(childList, effectiveQty, nextVisited);
          return;
        }

        if (seenKeys.has(key)) {
          const existingIdx = seenKeys.get(key)!;
          flattened[existingIdx].qty += effectiveQty;
        } else {
          seenKeys.set(key, flattened.length);
          flattened.push({
            key,
            itemCode: code,
            itemName: name,
            revision: rev,
            description: desc,
            make,
            category,
            classification,
            qty: effectiveQty,
            uom
          });
        }
      });
    };

    walkNodes(rootEntries, machineQty, new Set());
    return flattened;
  }, [selectedWorkOrder, boms, fgItemByIdOrCode]);

  const filteredAttachedBomItems = useMemo(() => {
    return attachedBomItems.filter((it) => {
      if (bomCategoryFilter !== 'ALL' && it.category !== bomCategoryFilter) return false;
      if (bomItemSearch.trim()) {
        const q = bomItemSearch.trim().toLowerCase();
        return (
          it.itemCode.toLowerCase().includes(q) ||
          (it.itemName || '').toLowerCase().includes(q) ||
          (it.make || '').toLowerCase().includes(q) ||
          (it.category || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [attachedBomItems, bomCategoryFilter, bomItemSearch]);

  const filteredModalVendors = useMemo(() => {
    if (!vendorSearch.trim()) return vendors;
    const q = vendorSearch.trim().toLowerCase();
    return vendors.filter(
      (v: any) =>
        v.name?.toLowerCase().includes(q) ||
        v.vendorCode?.toLowerCase().includes(q) ||
        v.email?.toLowerCase().includes(q) ||
        v.city?.toLowerCase().includes(q)
    );
  }, [vendors, vendorSearch]);

  // Available Years
  const availableYears = useMemo(() => {
    const years = new Set<string>();
    rfqs.forEach((r) => {
      if (r.createdAt) {
        years.add(new Date(r.createdAt).getFullYear().toString());
      }
    });
    return Array.from(years).sort().reverse();
  }, [rfqs]);

  // Distinct Values for Header Excel Column Filters
  const distinctRfqNumbers = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    rfqs.forEach((r) => {
      const code = String(r.rfqNumber || '(Blanks)').trim();
      counts.set(code, (counts.get(code) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  }, [rfqs]);

  const distinctProjects = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    rfqs.forEach((r) => {
      const p = String(r.projectId || '(Blanks)').trim();
      counts.set(p, (counts.get(p) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  }, [rfqs]);

  const distinctTitles = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    rfqs.forEach((r) => {
      const t = String(r.title || '(Blanks)').trim();
      counts.set(t, (counts.get(t) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  }, [rfqs]);

  const distinctStatuses = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    rfqs.forEach((r) => {
      const s = String(r.status || '(Blanks)').trim();
      counts.set(s, (counts.get(s) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  }, [rfqs]);

  const distinctCreatedBy = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    rfqs.forEach((r) => {
      const u = String(r.createdByName || 'System').trim();
      counts.set(u, (counts.get(u) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  }, [rfqs]);

  const distinctUpdatedBy = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    rfqs.forEach((r) => {
      const u = String(r.updatedByName || r.createdByName || 'System').trim();
      counts.set(u, (counts.get(u) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  }, [rfqs]);

  const handleSortChange = (field: string, direction: 'asc' | 'desc') => {
    setSortField(field);
    setSortDirection(direction);
  };

  // Filtered & Sorted RFQs
  const filteredRfqs = useMemo(() => {
    let result = rfqs.filter((r) => {
      // 0. Discipline filter (Mechanical / Electrical / Automation)
      if (disciplineFilter !== 'ALL') {
        if (resolveRfqDiscipline(r) !== disciplineFilter) return false;
      }

      // 1. Month & Year filter
      if (selectedYear !== 'ALL' || selectedMonth !== 'ALL') {
        const d = r.createdAt ? new Date(r.createdAt) : null;
        if (!d) return false;
        if (selectedYear !== 'ALL' && d.getFullYear().toString() !== selectedYear) return false;
        if (selectedMonth !== 'ALL') {
          const mStr = String(d.getMonth() + 1).padStart(2, '0');
          if (mStr !== selectedMonth) return false;
        }
      }

      // 2. Keyword Search
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const matchesCode = r.rfqNumber?.toLowerCase().includes(q);
        const matchesTitle = r.title?.toLowerCase().includes(q);
        const matchesProj = r.projectId?.toLowerCase().includes(q);
        const matchesCreator = r.createdByName?.toLowerCase().includes(q);
        const matchesEditor = r.updatedByName?.toLowerCase().includes(q);
        if (!matchesCode && !matchesTitle && !matchesProj && !matchesCreator && !matchesEditor) return false;
      }

      // 3. Column Filters
      if (columnFilters.rfqNumber && !columnFilters.rfqNumber.includes(r.rfqNumber || '(Blanks)')) return false;
      if (columnFilters.projectId && !columnFilters.projectId.includes(r.projectId || '(Blanks)')) return false;
      if (columnFilters.title && !columnFilters.title.includes(r.title || '(Blanks)')) return false;
      if (columnFilters.status && !columnFilters.status.includes(r.status || '(Blanks)')) return false;
      if (
        columnFilters.createdByName &&
        !columnFilters.createdByName.includes(String(r.createdByName || 'System').trim())
      ) {
        return false;
      }
      if (
        columnFilters.updatedByName &&
        !columnFilters.updatedByName.includes(String(r.updatedByName || r.createdByName || 'System').trim())
      ) {
        return false;
      }

      return true;
    });

    // Sorting
    result.sort((a: any, b: any) => {
      let va = a[sortField];
      let vb = b[sortField];
      if (typeof va === 'string') va = va.toLowerCase();
      if (typeof vb === 'string') vb = vb.toLowerCase();
      if (va < vb) return sortDirection === 'asc' ? -1 : 1;
      if (va > vb) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [rfqs, disciplineFilter, selectedYear, selectedMonth, searchTerm, columnFilters, sortField, sortDirection]);

  // Check if any filter is active
  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    selectedYear !== 'ALL' ||
    selectedMonth !== 'ALL' ||
    Object.values(columnFilters).some((f) => f !== null);

  const handleResetFilters = () => {
    setSearchTerm('');
    setSelectedYear('ALL');
    setSelectedMonth('ALL');
    setColumnFilters({
      rfqNumber: null,
      projectId: null,
      title: null,
      status: null,
      createdByName: null,
      updatedByName: null
    });
  };

  // Resolve full vendor details by merging saved vendor snapshot with live Vendor Master
  const resolveVendorDetails = (vItem: any) => {
    if (!vItem) return null;
    if (typeof vItem === 'string') {
      const found = vendors.find((v: any) => v.id === vItem || v.vendorCode === vItem);
      return (
        found || {
          id: vItem,
          name: vItem,
          vendorCode: '',
          address: '',
          contactPerson: '',
          email: '',
          phone: '',
          gstin: ''
        }
      );
    }
    const found = vendors.find(
      (v: any) =>
        (vItem.id && v.id === vItem.id) ||
        (vItem.vendorCode && v.vendorCode === vItem.vendorCode)
    );
    return {
      id: vItem.id || found?.id || '',
      name: found?.name || vItem.name || 'Approved Vendor',
      vendorCode: found?.vendorCode || vItem.vendorCode || '',
      address: found?.address || vItem.address || '',
      contactPerson: found?.contactPerson || vItem.contactPerson || '',
      email: found?.email || vItem.email || '',
      phone: found?.phone || vItem.phone || '',
      gstin: found?.gstin || vItem.gstin || ''
    };
  };

  // Confidential Per-Vendor, Price-Free Outward RFQ PDF Download / Print (Popup-Blocker-Safe Hidden Iframe)
  const handleDownloadVendorRfqPdf = (rfq: RfqItem, rawVendor: any | null) => {
    const escapeHtml = (val: unknown) =>
      String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const rfqItemsList: any[] = Array.isArray(rfq.items) ? rfq.items : [];
    const targetVendor = rawVendor ? resolveVendorDetails(rawVendor) : null;
    const companyProfile = vendorData?.companyProfile || {};
    const logoUrl = String(companyProfile.logoUrl || '').trim();
    const iconUrl = String(companyProfile.iconUrl || '').trim();
    const companyLegalName = String(
      companyProfile.legalEntityName || 'MACHINE HOUSE - WINDING TECHNOLOGIES'
    ).trim();
    const companyTagline = String(companyProfile.tagline || '').trim();
    const companyRegOffice = String(companyProfile.registeredOffice || '').trim();
    const companyPlant = String(companyProfile.unit1Plant || '').trim();
    const companyCin = String(companyProfile.cin || '').trim();
    const companyPan = String(companyProfile.pan || '').trim();
    const companyGstin = String(companyProfile.gstin || '').trim();
    const companyEmail = String(companyProfile.purchaseEmail || companyProfile.billingEmail || '').trim();
    const companyPhone = String(companyProfile.phone || '').trim();

    const docTitleSuffix = targetVendor
      ? `_${targetVendor.vendorCode || targetVendor.name}`.replace(/[^a-zA-Z0-9_-]+/g, '_')
      : '';

    const vendorBoxHtml = targetVendor
      ? `
        <div style="border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px 11px; background: #f8fafc;">
          <div style="font-size: 9px; font-weight: 800; text-transform: uppercase; color: #64748b; margin-bottom: 4px;">To (Supplier Details)</div>
          <div style="font-size: 11.5px; font-weight: 900; color: #0f172a;">
            ${escapeHtml(targetVendor.name)}
            ${targetVendor.vendorCode ? `<span style="font-family: monospace; font-size: 9.5px; font-weight: 700; color: #c2410c; background: #fff7ed; border: 1px solid #fed7aa; padding: 1px 5px; border-radius: 4px; margin-left: 4px;">${escapeHtml(targetVendor.vendorCode)}</span>` : ''}
          </div>
          ${targetVendor.address ? `<div style="margin-top: 3px; color: #334155;">${escapeHtml(targetVendor.address)}</div>` : ''}
          ${targetVendor.contactPerson ? `<div style="margin-top: 2px;"><strong>Attn:</strong> ${escapeHtml(targetVendor.contactPerson)}</div>` : ''}
          <div style="margin-top: 2px; color: #334155;">
            ${targetVendor.phone ? `<strong>Phone:</strong> ${escapeHtml(targetVendor.phone)}` : ''}
            ${targetVendor.phone && targetVendor.email ? ' &nbsp;|&nbsp; ' : ''}
            ${targetVendor.email ? `<strong>Email:</strong> ${escapeHtml(targetVendor.email)}` : ''}
          </div>
          ${targetVendor.gstin ? `<div style="margin-top: 2px; font-family: monospace; font-size: 9.5px;"><strong>GSTIN:</strong> ${escapeHtml(targetVendor.gstin)}</div>` : ''}
        </div>
      `
      : `
        <div style="border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px 11px; background: #f8fafc;">
          <div style="font-size: 9px; font-weight: 800; text-transform: uppercase; color: #64748b; margin-bottom: 4px;">To (Supplier Details)</div>
          <div style="font-size: 10.5px; color: #475569;">Valued Supplier</div>
        </div>
      `;

    const itemsRowsHtml =
      rfqItemsList.length > 0
        ? rfqItemsList
            .map((it: any, idx: number) => {
              const rawCode = String(it.itemCode || '').trim();
              let cleanName = String(it.itemName || rawCode || '—').trim();
              let cleanDesc = String(it.description || '').trim();
              const rev = String(it.revision || '').trim();

              // Split concatenated "NAME — DESCRIPTION" if itemName had description appended
              if (cleanName.includes(' — ')) {
                const [leftPart, ...rightParts] = cleanName.split(' — ');
                const extractedDesc = rightParts.join(' — ').trim();
                cleanName = leftPart.trim() || rawCode || cleanName;
                if (!cleanDesc || cleanDesc.toLowerCase() === String(it.itemName || '').trim().toLowerCase()) {
                  cleanDesc = extractedDesc;
                }
              }

              // Strip leading name/code or trailing [Rev ...] from description to prevent repetition
              if (cleanDesc) {
                if (rev) {
                  cleanDesc = cleanDesc
                    .replace(new RegExp(`\\[\\s*${rev.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\]`, 'ig'), '')
                    .trim();
                }
                const lowerDesc = cleanDesc.toLowerCase();
                if (
                  lowerDesc === cleanName.toLowerCase() ||
                  (rawCode && lowerDesc === rawCode.toLowerCase())
                ) {
                  cleanDesc = '';
                } else if (cleanDesc.toLowerCase().startsWith(`${cleanName.toLowerCase()} — `)) {
                  cleanDesc = cleanDesc.slice(cleanName.length + 3).trim();
                } else if (cleanDesc.toLowerCase().startsWith(`${cleanName.toLowerCase()} - `)) {
                  cleanDesc = cleanDesc.slice(cleanName.length + 3).trim();
                }
              }

              return `
              <tr>
                <td style="padding: 6px 8px; border: 1px solid #cbd5e1; text-align: center; font-family: monospace; color: #475569;">${idx + 1}</td>
                <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">
                  <div style="font-weight: 700; color: #0f172a;">
                    ${escapeHtml(cleanName)}${rev ? ` <span style="font-family: monospace; font-size: 8.5px; font-weight: 700; color: #475569; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 1px 4px; border-radius: 4px; margin-left: 4px;">${escapeHtml(rev)}</span>` : ''}
                  </div>
                </td>
                <td style="padding: 6px 8px; border: 1px solid #cbd5e1; color: #334155;">${escapeHtml(cleanDesc || '—')}</td>
                <td style="padding: 6px 8px; border: 1px solid #cbd5e1; text-align: right; font-family: monospace; font-weight: 800; color: #0f172a;">${escapeHtml(it.qty ?? 1)}</td>
                <td style="padding: 6px 8px; border: 1px solid #cbd5e1; text-align: center; font-family: monospace; color: #475569;">${escapeHtml(it.uom || 'Nos')}</td>
                <td style="padding: 6px 8px; border: 1px solid #cbd5e1; background: #fffbeb;"></td>
                <td style="padding: 6px 8px; border: 1px solid #cbd5e1; background: #fffbeb;"></td>
              </tr>`;
            })
            .join('')
        : `<tr><td colspan="7" style="padding: 12px; border: 1px solid #cbd5e1; text-align: center; color: #64748b;">No line items attached.</td></tr>`;

    const fullHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${escapeHtml(rfq.rfqNumber)}${escapeHtml(docTitleSuffix)}</title>
          <style>
            @page { size: A4 portrait; margin: 12mm; }
            body {
              font-family: 'Segoe UI', Arial, sans-serif;
              color: #0f172a;
              margin: 0;
              padding: 0;
              background: #ffffff;
              font-size: 10.5px;
              line-height: 1.4;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
          </style>
        </head>
        <body>
          <div style="border-top: 4px solid #f59e0b; padding-top: 10px;">
            <!-- Header -->
            <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px;">
              <div style="max-width: 62%;">
                ${
                  logoUrl || iconUrl
                    ? `<div style="display: flex; align-items: center; gap: 10px; margin-bottom: 4px;">
                  ${logoUrl ? `<img src="${logoUrl}" alt="Company Logo" style="height: 42px; width: auto; object-fit: contain;" onerror="this.style.display='none'" />` : ''}
                  ${iconUrl ? `<img src="${iconUrl}" alt="Company Icon" style="height: 34px; width: 34px; object-fit: contain;" onerror="this.style.display='none'" />` : ''}
                </div>`
                    : ''
                }
                <div style="font-size: 13px; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: -0.01em;">${escapeHtml(companyLegalName)}</div>
                ${companyTagline ? `<div style="font-size: 10px; font-weight: 700; color: #ea580c; font-style: italic; margin-top: 1px;">${escapeHtml(companyTagline)}</div>` : ''}
                ${companyRegOffice ? `<div style="font-size: 9.5px; color: #334155; margin-top: 3px;">${escapeHtml(companyRegOffice)}</div>` : ''}
                ${companyPlant ? `<div style="font-size: 9.5px; color: #334155; margin-top: 1px;"><strong>Plant:</strong> ${escapeHtml(companyPlant)}</div>` : ''}
                ${
                  companyCin || companyPan || companyGstin
                    ? `<div style="font-family: monospace; font-size: 9.5px; color: #0f172a; margin-top: 2px;">
                  ${[
                    companyGstin ? `<strong>GSTIN:</strong> ${escapeHtml(companyGstin)}` : '',
                    companyPan ? `<strong>PAN:</strong> ${escapeHtml(companyPan)}` : '',
                    companyCin ? `<strong>CIN:</strong> ${escapeHtml(companyCin)}` : ''
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </div>`
                    : ''
                }
                ${
                  companyEmail || companyPhone
                    ? `<div style="font-size: 9.5px; color: #475569; margin-top: 1px;">
                  ${[
                    companyEmail ? `Email: ${escapeHtml(companyEmail)}` : '',
                    companyPhone ? `Phone: ${escapeHtml(companyPhone)}` : ''
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </div>`
                    : ''
                }
              </div>
              <div style="text-align: right;">
                <div style="display: inline-block; background: #ff6a00; color: #ffffff; font-weight: 900; font-size: 12px; padding: 4px 12px; border-radius: 6px; letter-spacing: 0.04em;">
                  REQUEST FOR QUOTATION (RFQ)
                </div>
                <div style="margin-top: 6px; font-family: monospace; font-size: 13px; font-weight: 900; color: #0f172a;">${escapeHtml(rfq.rfqNumber)}</div>
                <div style="font-size: 9.5px; color: #475569;">Issued: ${escapeHtml(formatDateTime(rfq.createdAt))}</div>
              </div>
            </div>

            <!-- Vendor-Specific Addressee + RFQ Details Grid (Strictly Confidential — Single Vendor Only) -->
            <div style="display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 10px; margin-bottom: 12px;">
              ${vendorBoxHtml}
              <div style="border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px 11px; background: #f8fafc;">
                <div style="font-size: 9px; font-weight: 800; text-transform: uppercase; color: #64748b; margin-bottom: 4px;">RFQ Package &amp; Schedule</div>
                <div><strong>Package Title:</strong> ${escapeHtml(rfq.title)}</div>
                <div><strong>Work Order Ref:</strong> <span style="font-family: monospace; font-weight: 700;">${escapeHtml(rfq.projectId || 'Standalone / General')}</span></div>
                <div><strong>Submission Deadline:</strong> <span style="font-family: monospace; font-weight: 800; color: #c2410c;">${escapeHtml(formatDate(rfq.submissionDeadline))}</span></div>
                <div><strong>Total Line Items:</strong> <span style="font-family: monospace; font-weight: 700;">${rfqItemsList.length || rfq.itemCount || 0}</span></div>
              </div>
            </div>

            <!-- Price-Free Sourced Items Table -->
            <div style="margin-bottom: 12px;">
              <div style="font-size: 9.5px; font-weight: 800; text-transform: uppercase; color: #0f172a; margin-bottom: 6px;">
                Technical Sourcing Schedule (Please Quote Unit Rate &amp; Delivery Lead Time)
              </div>
              <table style="width: 100%; border-collapse: collapse; font-size: 9.5px;">
                <thead>
                  <tr style="background: #f1f5f9; color: #0f172a; text-transform: uppercase; font-size: 8.5px; font-weight: 800;">
                    <th style="padding: 6px 6px; border: 1px solid #cbd5e1; width: 24px; text-align: center;">#</th>
                    <th style="padding: 6px 8px; border: 1px solid #cbd5e1; text-align: left;">Item Name</th>
                    <th style="padding: 6px 8px; border: 1px solid #cbd5e1; text-align: left;">Description</th>
                    <th style="padding: 6px 8px; border: 1px solid #cbd5e1; text-align: right; width: 48px;">Qty</th>
                    <th style="padding: 6px 6px; border: 1px solid #cbd5e1; text-align: center; width: 40px;">UOM</th>
                    <th style="padding: 6px 8px; border: 1px solid #cbd5e1; text-align: center; width: 84px; background: #fef3c7;">Unit Rate (₹)</th>
                    <th style="padding: 6px 8px; border: 1px solid #cbd5e1; text-align: center; width: 78px; background: #fef3c7;">Lead Time</th>
                  </tr>
                </thead>
                <tbody>
                  ${itemsRowsHtml}
                </tbody>
              </table>
            </div>

            ${
              rfq.notes
                ? `<div style="border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #f8fafc; margin-bottom: 14px;">
                    <div style="font-size: 9px; font-weight: 800; text-transform: uppercase; color: #475569; margin-bottom: 3px;">Commercial Terms &amp; Technical Instructions</div>
                    <div style="font-size: 10px; color: #1e293b; white-space: pre-wrap;">${escapeHtml(rfq.notes)}</div>
                  </div>`
                : ''
            }

            <!-- Footer & Signatory -->
            <div style="border-top: 2px solid #0f172a; padding-top: 10px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 9.5px;">
              <div>
                <div style="color: #64748b;">Created By: <strong style="color: #0f172a;">${escapeHtml(rfq.createdByName || 'Procurement Team')}</strong></div>
              </div>
              <div style="text-align: right;">
                <div style="font-weight: 900; text-transform: uppercase; color: #0f172a;">For ${escapeHtml(companyLegalName)}</div>
                <div style="margin-top: 24px; border-top: 1px dashed #94a3b8; padding-top: 4px; color: #475569;">Authorized Procurement Officer</div>
              </div>
            </div>
          </div>
        </body>
      </html>
    `;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      showToast('Could not open print preview. Please try again.', 'error');
      return;
    }

    doc.open();
    doc.write(fullHtml);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }, 350);
  };

  // Dynamic Metrics computed live from filteredRfqs
  const dynamicMetrics = useMemo(() => {
    const total = filteredRfqs.length;
    const sent = filteredRfqs.filter((r) => r.status === 'SENT').length;
    const partiallyQuoted = filteredRfqs.filter((r) => r.status === 'PARTIALLY_QUOTED').length;
    const closed = filteredRfqs.filter((r) => r.status === 'CLOSED').length;
    return { total, sent, partiallyQuoted, closed };
  }, [filteredRfqs]);

  // Open Edit Modal (checks Master Time Policy)
  const handleOpenEditRfq = (rfq: RfqItem) => {
    const policy = evaluateRfqPolicy(rfq);
    if (!policy.canEdit) {
      showToast(policy.editTooltip, 'error');
      return;
    }

    const vendorIds: string[] = Array.isArray(rfq.vendors)
      ? rfq.vendors
          .map((vItem: any) => {
            if (typeof vItem === 'string') return vItem;
            if (vItem?.id) return String(vItem.id);
            const matched = vendors.find((v: any) => vItem?.vendorCode && v.vendorCode === vItem.vendorCode);
            return matched?.id || '';
          })
          .filter(Boolean)
      : [];

    const existingItems: RfqLineItem[] = Array.isArray(rfq.items)
      ? rfq.items.map((it: any) => ({
          itemCode: String(it.itemCode || '').trim(),
          itemName: String(it.itemName || it.itemCode || '').trim(),
          revision: String(it.revision || '').trim(),
          description: String(it.description || it.itemName || it.itemCode || '').trim(),
          make: String(it.make || 'Standard').trim(),
          category: normalizeDesignCategory(it.category),
          classification: String(it.classification || 'Component').trim(),
          qty: Number(it.qty) || 1,
          uom: String(it.uom || 'Nos').trim()
        }))
      : [];

    let deadlineStr = '';
    if (rfq.submissionDeadline) {
      const parsed = new Date(rfq.submissionDeadline);
      deadlineStr = !isNaN(parsed.getTime())
        ? parsed.toISOString().split('T')[0]
        : String(rfq.submissionDeadline).slice(0, 10);
    }

    setEditingRfq(rfq);
    setFormData({
      title: rfq.title || '',
      projectId: rfq.projectId || '',
      submissionDeadline: deadlineStr,
      status: rfq.status || 'SENT',
      selectedVendors: vendorIds,
      notes: rfq.notes || '',
      items: existingItems
    });
    setSelectedBomKeys({});
    setVendorSearch('');
    setBomItemSearch('');
    setBomCategoryFilter('ALL');
    setSelectedDesignItemId('');
    setIsModalOpen(true);
  };

  // Handle Confirm Delete RFQ
  const handleConfirmDeleteRfq = async () => {
    if (!deleteConfirmRfq) return;
    try {
      await deleteRfqMutation(deleteConfirmRfq.id).unwrap();
      showToast(`Outward RFQ ${deleteConfirmRfq.rfqNumber} deleted successfully.`, 'success');
      if (selectedRfqDetails?.id === deleteConfirmRfq.id) {
        setSelectedRfqDetails(null);
      }
      setDeleteConfirmRfq(null);
    } catch (err: any) {
      showToast(err?.data?.message || 'We could not delete this RFQ right now.', 'error');
      setDeleteConfirmRfq(null);
    }
  };

  // Handle Create / Update RFQ submit
  const handleCreateRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      showToast('Please enter an RFQ package title first.', 'error');
      return;
    }
    if (formData.selectedVendors.length === 0) {
      showToast('Please select at least one vendor to receive this RFQ.', 'error');
      return;
    }
    if (formData.items.length === 0) {
      showToast('Please add at least one item from the attached BOM or Design Master.', 'error');
      return;
    }

    const selectedVendorObjects = vendors
      .filter((v: any) => formData.selectedVendors.includes(v.id))
      .map((v: any) => ({
        id: v.id,
        name: v.name,
        vendorCode: v.vendorCode || '',
        email: v.email || ''
      }));

    const payload = {
      title: formData.title.trim(),
      projectId: formData.projectId || '',
      submissionDeadline: formData.submissionDeadline,
      status: formData.status || 'SENT',
      vendors: selectedVendorObjects,
      items: formData.items.map((it) => ({
        itemCode: it.itemCode,
        itemName: it.itemName || it.itemCode,
        revision: it.revision || '',
        description: it.description || it.itemName || it.itemCode,
        make: it.make || 'Standard',
        category: it.category || 'Bought Out Parts',
        classification: it.classification || 'Component',
        qty: Number(it.qty) || 1,
        uom: it.uom || 'Nos'
      })),
      notes: formData.notes
    };

    try {
      if (editingRfq) {
        const res = await updateRfqMutation({ id: editingRfq.id, ...payload }).unwrap();
        showToast(`Great! Outward RFQ ${editingRfq.rfqNumber} updated successfully.`, 'success');
        if (selectedRfqDetails?.id === editingRfq.id && res?.rfq) {
          setSelectedRfqDetails(res.rfq);
        }
      } else {
        await createRfqMutation(payload).unwrap();
        showToast(`All set! Outward RFQ dispatched to ${selectedVendorObjects.length} vendor(s).`, 'success');
      }

      setFormData({
        title: '',
        projectId: activeProjectId || '',
        submissionDeadline: '',
        status: 'SENT',
        selectedVendors: [],
        notes: '',
        items: []
      });
      setEditingRfq(null);
      setSelectedBomKeys({});
      setVendorSearch('');
      setBomItemSearch('');
      setBomCategoryFilter('ALL');
      setSelectedDesignItemId('');
      setIsModalOpen(false);
    } catch (err: any) {
      showToast(
        err?.data?.message ||
          (editingRfq
            ? 'We could not update this RFQ right now. Please try again.'
            : 'We could not dispatch this RFQ right now. Please try again.'),
        'error'
      );
    }
  };

  const mergeItemsIntoForm = (incoming: RfqLineItem[]) => {
    if (incoming.length === 0) return;
    setFormData((prev) => {
      const next = [...prev.items];
      incoming.forEach((inc) => {
        const key = `${inc.itemCode.trim().toUpperCase()}__${(inc.revision || '').trim().toUpperCase()}`;
        const existingIdx = next.findIndex(
          (x) => `${x.itemCode.trim().toUpperCase()}__${(x.revision || '').trim().toUpperCase()}` === key
        );
        if (existingIdx >= 0) {
          next[existingIdx] = {
            ...next[existingIdx],
            qty: Number(next[existingIdx].qty || 0) + Number(inc.qty || 1)
          };
        } else {
          next.push({ ...inc });
        }
      });
      return { ...prev, items: next };
    });
  };

  const handleAddSelectedBomItems = () => {
    const picked = filteredAttachedBomItems.filter((it) => selectedBomKeys[it.key]);
    if (picked.length === 0) {
      showToast('Select at least one BOM item first.', 'error');
      return;
    }
    mergeItemsIntoForm(
      picked.map(({ key: _k, ...rest }) => rest)
    );
    setSelectedBomKeys({});
    showToast(`Added ${picked.length} BOM item(s) to the RFQ list.`, 'success');
  };

  const handleAddAllBomItems = () => {
    if (filteredAttachedBomItems.length === 0) return;
    mergeItemsIntoForm(
      filteredAttachedBomItems.map(({ key: _k, ...rest }) => rest)
    );
    setSelectedBomKeys({});
    showToast(`Added all ${filteredAttachedBomItems.length} BOM item(s) to the RFQ list.`, 'success');
  };

  const handleAddDesignMasterItem = () => {
    if (!selectedDesignItemId) return;
    const item = fgItems.find((x: any) => x.id === selectedDesignItemId);
    if (!item) return;

    mergeItemsIntoForm([
      {
        itemCode: String(item.drawingNumber || item.itemCode || item.itemName).trim(),
        itemName: String(item.itemName || item.itemCode || '').trim(),
        revision: String(item.revision || '').trim(),
        description: String(item.description || item.itemName || item.itemCode || '').trim(),
        make: String(item.make || 'Standard').trim(),
        category: normalizeDesignCategory(item.category),
        classification: String(item.classification || 'Component').trim(),
        qty: Math.max(1, parseFloat(designItemQty) || 1),
        uom: designItemUom || item.uom || 'Nos'
      }
    ]);
    setSelectedDesignItemId('');
    setDesignItemQty('1');
    setDesignItemUom('Nos');
  };

  const handleUpdateFormItemQty = (idx: number, qtyVal: string) => {
    const parsed = parseFloat(qtyVal);
    setFormData((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, qty: isNaN(parsed) || parsed <= 0 ? 1 : parsed } : it))
    }));
  };

  const handleRemoveItemFromForm = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx)
    }));
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '—';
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
    if (!dateStr) return '—';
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

  const getStatusBadge = (status: RfqItem['status']) => {
    switch (status) {
      case 'SENT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
            <Clock size={10} /> Active Sent
          </span>
        );
      case 'PARTIALLY_QUOTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock size={10} /> Partially Quoted
          </span>
        );
      case 'CLOSED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 size={10} /> Closed
          </span>
        );
      case 'DRAFT':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            Draft
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      {/* Design Discipline Filter Pills (All / Mechanical / Electrical / Automation) */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: 'ALL', label: 'All Outward RFQs' },
            { key: 'MECHANICAL', label: 'Mechanical' },
            { key: 'ELECTRICAL', label: 'Electrical' },
            { key: 'AUTOMATION', label: 'Automation' }
          ] as const
        ).map((pill) => {
          const isActive = disciplineFilter === pill.key;
          const cnt =
            pill.key === 'ALL'
              ? rfqs.length
              : rfqs.filter((r: any) => resolveRfqDiscipline(r) === pill.key).length;
          return (
            <button
              key={pill.key}
              type="button"
              onClick={() => setDisciplineFilter(pill.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                isActive
                  ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span>{pill.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-extrabold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {cnt}
              </span>
            </button>
          );
        })}
      </div>

      {/* Dynamic Dashboard (Hidden by default, toggleable via BarChart3) */}
      {showMetrics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total RFQs</div>
              <div className="text-xl font-extrabold text-slate-900 mt-0.5 font-mono">
                {dynamicMetrics.total}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 border border-orange-200/60 flex items-center justify-center shrink-0">
              <Inbox size={20} />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Active Sent</div>
              <div className="text-xl font-extrabold text-sky-600 mt-0.5 font-mono">
                {dynamicMetrics.sent}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-200/60 flex items-center justify-center shrink-0">
              <Clock size={20} />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Partially Quoted</div>
              <div className="text-xl font-extrabold text-amber-600 mt-0.5 font-mono">
                {dynamicMetrics.partiallyQuoted}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/60 flex items-center justify-center shrink-0">
              <FileText size={20} />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Closed / Converted</div>
              <div className="text-xl font-extrabold text-emerald-600 mt-0.5 font-mono">
                {dynamicMetrics.closed}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center shrink-0">
              <CheckCircle2 size={20} />
            </div>
          </div>
        </div>
      )}

      {/* Top Dedicated In-Line Table Toolbar */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Left Side: Dedicated Search Bar */}
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search RFQ number, title, project..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-hidden focus:border-orange-500 font-medium text-slate-800"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Center: Month & Year Selector */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <SmartSelect
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className={`text-xs px-2.5 py-2 rounded-xl border font-bold transition-all cursor-pointer focus:outline-hidden ${
              selectedYear !== 'ALL'
                ? 'bg-orange-50 border-orange-300 text-orange-900 shadow-2xs'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <option value="ALL">All Years</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </SmartSelect>

          <SmartSelect
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className={`text-xs px-2.5 py-2 rounded-xl border font-bold transition-all cursor-pointer focus:outline-hidden ${
              selectedMonth !== 'ALL'
                ? 'bg-orange-50 border-orange-300 text-orange-900 shadow-2xs'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <option value="ALL">Whole Year</option>
            {MONTHS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </SmartSelect>
        </div>

        {/* Right Side: Metrics Toggle + Primary Add Button + Reset Filters */}
        <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setShowMetrics((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer shadow-2xs ${
              showMetrics
                ? 'bg-orange-50 border-orange-300 text-orange-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
            title="Toggle Dynamic KPI Metrics"
          >
            <BarChart3 size={14} className={showMetrics ? 'text-orange-600' : 'text-slate-500'} />
            <span className="hidden sm:inline">{showMetrics ? 'Hide Metrics' : 'Show Metrics'}</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-all cursor-pointer shadow-2xs"
              title="Reset all active filters"
            >
              <RotateCcw size={13} className="text-slate-500" />
              <span className="hidden sm:inline">Reset Filters</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setEditingRfq(null);
              setFormData({
                title: '',
                projectId: activeProjectId || '',
                submissionDeadline: '',
                status: 'SENT',
                selectedVendors: [],
                notes: '',
                items: []
              });
              setSelectedBomKeys({});
              setVendorSearch('');
              setBomItemSearch('');
              setBomCategoryFilter('ALL');
              setSelectedDesignItemId('');
              setIsModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white shadow-xs shadow-orange-500/20 transition-all cursor-pointer"
          >
            <Plus size={15} />
            <span>Create Outward RFQ</span>
          </button>
        </div>
      </div>

      {/* RFQ Data Table with ExcelColumnFilter */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-extrabold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-3 text-center w-12 font-mono text-slate-400">#</th>
                <th className="py-3 px-4">
                  <ExcelColumnFilter
                    title="RFQ Number"
                    columnKey="rfqNumber"
                    distinctValues={distinctRfqNumbers}
                    selectedValues={columnFilters.rfqNumber}
                    onFilterChange={(selected) =>
                      setColumnFilters((prev) => ({ ...prev, rfqNumber: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                  />
                </th>
                <th className="py-3 px-4">
                  <ExcelColumnFilter
                    title="Work Order / Project"
                    columnKey="projectId"
                    distinctValues={distinctProjects}
                    selectedValues={columnFilters.projectId}
                    onFilterChange={(selected) =>
                      setColumnFilters((prev) => ({ ...prev, projectId: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                  />
                </th>
                <th className="py-3 px-4">
                  <ExcelColumnFilter
                    title="RFQ Package Title"
                    columnKey="title"
                    distinctValues={distinctTitles}
                    selectedValues={columnFilters.title}
                    onFilterChange={(selected) =>
                      setColumnFilters((prev) => ({ ...prev, title: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                  />
                </th>
                <th className="py-3 px-4 text-center">Items</th>
                <th className="py-3 px-4 text-center">Vendors</th>
                <th className="py-3 px-4">Submission Deadline</th>
                <th className="py-3 px-4 text-center">
                  <ExcelColumnFilter
                    title="Status"
                    columnKey="status"
                    distinctValues={distinctStatuses}
                    selectedValues={columnFilters.status}
                    onFilterChange={(selected) =>
                      setColumnFilters((prev) => ({ ...prev, status: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                  />
                </th>
                <th className="py-3 px-4">
                  <ExcelColumnFilter
                    title="Created By"
                    columnKey="createdByName"
                    distinctValues={distinctCreatedBy}
                    selectedValues={columnFilters.createdByName}
                    onFilterChange={(selected) =>
                      setColumnFilters((prev) => ({ ...prev, createdByName: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                  />
                </th>
                <th className="py-3 px-4">
                  <ExcelColumnFilter
                    title="Edited By"
                    columnKey="updatedByName"
                    distinctValues={distinctUpdatedBy}
                    selectedValues={columnFilters.updatedByName}
                    onFilterChange={(selected) =>
                      setColumnFilters((prev) => ({ ...prev, updatedByName: selected }))
                    }
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={handleSortChange}
                  />
                </th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    Loading outward RFQ records...
                  </td>
                </tr>
              ) : filteredRfqs.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <div className="max-w-sm mx-auto space-y-2">
                      <Inbox size={32} className="mx-auto text-slate-300" />
                      <p className="text-xs font-bold text-slate-700">No Outward RFQs match criteria.</p>
                      <p className="text-[11px] text-slate-400">
                        {hasActiveFilters
                          ? 'Try resetting your month/year or column filters.'
                          : 'Click "Create Outward RFQ" above to dispatch your first request.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRfqs.map((rfq, idx) => (
                  <tr
                    key={rfq.id || idx}
                    className="hover:bg-slate-50/70 transition-colors group cursor-pointer"
                    onClick={() => setSelectedRfqDetails(rfq)}
                  >
                    <td className="py-3.5 px-3 text-center font-mono text-slate-400 text-[11px]">
                      {idx + 1}
                    </td>

                    {/* Clickable RFQ Identifier */}
                    <td className="py-3.5 px-4 font-mono font-bold text-orange-600 group-hover:underline">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedRfqDetails(rfq);
                        }}
                        className="text-left font-mono font-bold text-orange-600 hover:text-orange-700 cursor-pointer"
                      >
                        {rfq.rfqNumber}
                      </button>
                    </td>

                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-900">
                      {rfq.projectId || '—'}
                    </td>

                    <td className="py-3.5 px-4 font-semibold text-slate-900 max-w-xs truncate">
                      {rfq.title}
                    </td>

                    <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-800">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                        {rfq.itemCount || (Array.isArray(rfq.items) ? rfq.items.length : 1)}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-800">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                        {rfq.vendorCount || (Array.isArray(rfq.vendors) ? rfq.vendors.length : 1)}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 font-mono text-slate-600">
                      {formatDate(rfq.submissionDeadline)}
                    </td>

                    <td className="py-3.5 px-4 text-center">{getStatusBadge(rfq.status)}</td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-800 text-xs">
                        {rfq.createdByName || 'System'}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                        {formatDateTime(rfq.createdAt)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-800 text-xs">
                        {rfq.updatedByName || rfq.createdByName || 'System'}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                        {formatDateTime(rfq.updatedAt || rfq.createdAt)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      {(() => {
                        const policy = evaluateRfqPolicy(rfq);
                        return (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedRfqDetails(rfq)}
                              className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer shadow-2xs"
                              title="View RFQ Preview Dossier"
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditRfq(rfq)}
                              disabled={!policy.canEdit}
                              className={`p-1.5 rounded-xl border transition-colors shadow-2xs ${
                                policy.canEdit
                                  ? 'border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-700 cursor-pointer'
                                  : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                              }`}
                              title={policy.editTooltip}
                            >
                              {policy.canEdit ? <Edit2 size={14} /> : <Lock size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!policy.canDelete) {
                                  showToast(policy.deleteTooltip, 'error');
                                  return;
                                }
                                setDeleteConfirmRfq(rfq);
                              }}
                              disabled={!policy.canDelete}
                              className={`p-1.5 rounded-xl border transition-colors shadow-2xs ${
                                policy.canDelete
                                  ? 'border-red-200 bg-red-50/70 hover:bg-red-100 text-red-600 cursor-pointer'
                                  : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                              }`}
                              title={policy.deleteTooltip}
                            >
                              {policy.canDelete ? <Trash2 size={14} /> : <Lock size={13} />}
                            </button>
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View RFQ Preview Dossier Modal with Audit Trail */}
      {selectedRfqDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[94vw] xl:max-w-6xl 2xl:max-w-7xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Crisp White Header Ribbon with Amber Top Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Inbox size={18} />
                </div>
                <div>
                  <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                    {selectedRfqDetails.rfqNumber}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">Outward Request for Quotation</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRfqDetails(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Dossier Body */}
            <div className="p-6 space-y-6 max-h-[78vh] overflow-y-auto text-xs">
              {/* Specification Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider block">
                    RFQ Details
                  </span>
                  <div className="space-y-1.5">
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-500">Package Title:</span>
                      <span className="font-bold text-slate-900 text-right">{selectedRfqDetails.title}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-500">Work Order Ref:</span>
                      <span className="font-mono font-bold text-slate-900">
                        {selectedRfqDetails.projectId || '—'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-500">Submission Deadline:</span>
                      <span className="font-mono font-bold text-slate-900">
                        {formatDate(selectedRfqDetails.submissionDeadline)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500">Status:</span>
                      <span>{getStatusBadge(selectedRfqDetails.status)}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider block">
                    Distribution Scope
                  </span>
                  <div className="space-y-1.5">
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-500">Vendors Invited:</span>
                      <span className="font-mono font-bold text-slate-900">
                        {selectedRfqDetails.vendorCount || 1} Suppliers
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-500">Line Items Sourced:</span>
                      <span className="font-mono font-bold text-slate-900">
                        {selectedRfqDetails.itemCount || 1} Items
                      </span>
                    </div>
                    {selectedRfqDetails.notes && (
                      <div className="pt-1">
                        <span className="text-slate-500 block mb-1">Notes / Instructions:</span>
                        <p className="text-slate-700 italic bg-white p-2 rounded-lg border border-slate-200/60">
                          {selectedRfqDetails.notes}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Per-Vendor Confidential PDF Downloads */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                    Invited Vendors ({Array.isArray(selectedRfqDetails.vendors) ? selectedRfqDetails.vendors.length : 0})
                  </h4>
                  <span className="text-[11px] font-medium text-slate-500">
                    Each PDF includes only that vendor&apos;s details
                  </span>
                </div>

                {Array.isArray(selectedRfqDetails.vendors) && selectedRfqDetails.vendors.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedRfqDetails.vendors.map((vItem: any, vIdx: number) => {
                      const resolved = resolveVendorDetails(vItem);
                      if (!resolved) return null;
                      return (
                        <div
                          key={resolved.id || vIdx}
                          className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Building2 size={13} className="text-orange-600 shrink-0" />
                              <span className="font-bold text-slate-900 text-xs truncate">
                                {resolved.name}
                              </span>
                              {resolved.vendorCode && (
                                <span className="font-mono text-[10px] font-bold text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded-md border border-orange-200 shrink-0">
                                  {resolved.vendorCode}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 font-medium truncate mt-1">
                              {[resolved.contactPerson, resolved.phone, resolved.email]
                                .filter(Boolean)
                                .join(' • ') || 'Approved Supplier'}
                            </div>
                            {resolved.gstin && (
                              <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                                GSTIN: {resolved.gstin}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDownloadVendorRfqPdf(selectedRfqDetails, resolved)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white transition-all cursor-pointer shadow-xs shadow-orange-500/20 shrink-0"
                            title={`Download confidential RFQ PDF for ${resolved.name}`}
                          >
                            <Download size={12} />
                            <span>Download PDF</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 font-medium">
                      No specific vendor linked to this legacy RFQ.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDownloadVendorRfqPdf(selectedRfqDetails, null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white transition-all cursor-pointer shadow-xs"
                    >
                      <Download size={12} />
                      <span>Download General PDF</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Items List Table */}
              {Array.isArray(selectedRfqDetails.items) && selectedRfqDetails.items.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                    Sourced Items Checklist
                  </h4>
                  <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3 w-10 text-center">#</th>
                          <th className="py-2 px-3">Item Name &amp; Code</th>
                          <th className="py-2 px-3">Make</th>
                          <th className="py-2 px-3">Category</th>
                          <th className="py-2 px-3">Description</th>
                          <th className="py-2 px-3 text-right">Required Qty</th>
                          <th className="py-2 px-3 text-center">UOM</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedRfqDetails.items.map((it: any, iIdx: number) => (
                          <tr key={iIdx} className="hover:bg-slate-50/60">
                            <td className="py-2 px-3 text-center font-mono text-slate-400">{iIdx + 1}</td>
                            <td className="py-2 px-3">
                              <div className="font-bold text-slate-900">{it.itemName || it.itemCode}</div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {it.itemCode}
                                {it.revision ? ` • ${it.revision}` : ''}
                              </div>
                            </td>
                            <td className="py-2 px-3">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                {it.make || 'Standard'}
                              </span>
                            </td>
                            <td className="py-2 px-3">
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                                {it.category || 'Bought Out Parts'}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-slate-700">{it.description || '—'}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                              {it.qty}
                            </td>
                            <td className="py-2 px-3 text-center font-mono text-slate-600">{it.uom || 'Nos'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Mandatory Universal Action Tracking / Complete Audit Section */}
              <div className="border-t border-slate-200 pt-4">
                <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-3">
                  Audit Trail
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                      <CheckCircle2 size={16} />
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-bold text-slate-400">Created By</p>
                      <p className="text-xs font-bold text-slate-800">
                        {selectedRfqDetails.createdByName || 'Procurement Team'}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {formatDateTime(selectedRfqDetails.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                      <Calendar size={16} />
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-bold text-slate-400">Last Updated By</p>
                      <p className="text-xs font-bold text-slate-800">
                        {selectedRfqDetails.updatedByName || selectedRfqDetails.createdByName || 'System'}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {formatDateTime(selectedRfqDetails.updatedAt || selectedRfqDetails.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex items-center justify-between gap-2">
              {(() => {
                const policy = evaluateRfqPolicy(selectedRfqDetails);
                return (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedRfqDetails;
                        setSelectedRfqDetails(null);
                        handleOpenEditRfq(target);
                      }}
                      disabled={!policy.canEdit}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition-all shadow-2xs ${
                        policy.canEdit
                          ? 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 cursor-pointer'
                          : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-70'
                      }`}
                      title={policy.editTooltip}
                    >
                      {policy.canEdit ? <Edit2 size={13} /> : <Lock size={13} />}
                      <span>{policy.canEdit ? 'Edit RFQ' : 'Edit Locked'}</span>
                    </button>
                  </div>
                );
              })()}
              <button
                type="button"
                onClick={() => setSelectedRfqDetails(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition-all cursor-pointer shadow-2xs"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create RFQ Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[96vw] xl:max-w-[1520px] 2xl:max-w-[1680px] max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header Ribbon Standard */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Inbox size={18} />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                  {editingRfq ? `Edit Outward RFQ — ${editingRfq.rfqNumber}` : 'Create Outward RFQ'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingRfq(null);
                  setIsModalOpen(false);
                }}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form Body */}
            <form onSubmit={handleCreateRfq} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 pb-36 space-y-5 overflow-y-auto flex-1">
                {/* 1. Work Order, Deadline & Title */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-5">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Work Order / Project Reference
                    </label>
                    <SmartSelect
                      value={formData.projectId}
                      onChange={(e) => {
                        const val = e.target.value;
                        const matched = projects.find(
                          (p: any) => (p.workOrderNumber || p.projectId || p.id) === val
                        );
                        setFormData((prev) => ({
                          ...prev,
                          projectId: val,
                          title:
                            !prev.title.trim() && matched
                              ? `Sourcing RFQ — ${matched.workOrderNumber || val}`
                              : prev.title
                        }));
                        setSelectedBomKeys({});
                        setBomCategoryFilter('ALL');
                        if (val) setItemSourceTab('BOM');
                      }}
                      placeholder="Select Work Order or leave standalone..."
                      className="w-full"
                    >
                      <option value="">Standalone / General Stock RFQ</option>
                      {projects.map((p: any) => {
                        const wo = p.workOrderNumber || p.projectId || p.id;
                        const custLabel = formatCustomerLabel(p.customerCode, p.customerName);
                        return (
                          <option key={p.id || wo} value={wo}>
                            {wo}
                            {custLabel ? ` — ${custLabel}` : ''}
                            {p.machineModel ? ` • ${p.machineModel}` : ''}
                          </option>
                        );
                      })}
                    </SmartSelect>
                  </div>

                  <div className="md:col-span-4">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      RFQ Package Title <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="RFQ package title"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-orange-500 font-medium"
                      required
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Submission Deadline <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={formData.submissionDeadline}
                      onChange={(e) => setFormData({ ...formData, submissionDeadline: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-orange-500 font-mono font-medium"
                      required
                    />
                  </div>
                </div>

                {/* 2. Multi-Vendor Selection Panel */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                        Target Vendors ({formData.selectedVendors.length} Selected)
                      </span>
                      <span className="text-red-500 text-xs font-bold">*</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative w-48 sm:w-60">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          placeholder="Search vendors..."
                          value={vendorSearch}
                          onChange={(e) => setVendorSearch(e.target.value)}
                          className="w-full pl-7 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-orange-500 font-medium"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (formData.selectedVendors.length === vendors.length && vendors.length > 0) {
                            setFormData((prev) => ({ ...prev, selectedVendors: [] }));
                          } else {
                            setFormData((prev) => ({ ...prev, selectedVendors: vendors.map((v: any) => v.id) }));
                          }
                        }}
                        className="text-xs font-bold text-orange-600 hover:text-orange-700 cursor-pointer whitespace-nowrap px-2.5 py-1.5 bg-orange-50 rounded-xl border border-orange-200 transition-colors"
                      >
                        {formData.selectedVendors.length === vendors.length && vendors.length > 0
                          ? 'Clear Selection'
                          : 'Select All'}
                      </button>
                    </div>
                  </div>

                  {filteredModalVendors.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400 font-medium bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      No approved vendors found.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto p-0.5">
                      {filteredModalVendors.map((v: any) => {
                        const isChecked = formData.selectedVendors.includes(v.id);
                        return (
                          <label
                            key={v.id}
                            className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                              isChecked
                                ? 'border-orange-300 bg-orange-50/70 shadow-2xs'
                                : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/60'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                setFormData((prev) => ({
                                  ...prev,
                                  selectedVendors: prev.selectedVendors.includes(v.id)
                                    ? prev.selectedVendors.filter((id) => id !== v.id)
                                    : [...prev.selectedVendors, v.id]
                                }));
                              }}
                              className="w-4 h-4 mt-0.5 rounded-md border-slate-300 text-orange-500 focus:ring-orange-400 cursor-pointer shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-bold text-slate-900 text-xs truncate">{v.name}</span>
                                {v.vendorCode && (
                                  <span className="font-mono text-[9px] text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded-md shrink-0">
                                    {v.vendorCode}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500 font-medium truncate mt-0.5">
                                {v.email || v.phone || v.city || 'Approved Supplier'}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 3. Item Source Selector (Attached Work Order BOM / Design Master — Strictly Price-Free) */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setItemSourceTab('BOM')}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          itemSourceTab === 'BOM'
                            ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <Layers size={13} />
                        <span>Attached Work Order BOM ({attachedBomItems.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setItemSourceTab('DESIGN_MASTER')}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          itemSourceTab === 'DESIGN_MASTER'
                            ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <Package size={13} />
                        <span>Design Master ({fgItems.length})</span>
                      </button>
                    </div>

                    <span className="text-[11px] font-bold text-slate-500">
                      Price-Blind Quote Request
                    </span>
                  </div>

                  {/* TAB A: Attached Work Order BOM */}
                  {itemSourceTab === 'BOM' && (
                    <div className="space-y-3">
                      {!selectedWorkOrder ? (
                        <div className="p-5 bg-white border border-dashed border-slate-200 rounded-xl text-center space-y-2">
                          <p className="text-xs font-semibold text-slate-600">
                            Select a Work Order above to load its attached BOM components, or switch to Design Master.
                          </p>
                          <button
                            type="button"
                            onClick={() => setItemSourceTab('DESIGN_MASTER')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100 cursor-pointer"
                          >
                            <Package size={13} />
                            <span>Browse Design Master</span>
                          </button>
                        </div>
                      ) : attachedBomItems.length === 0 ? (
                        <div className="p-5 bg-white border border-dashed border-slate-200 rounded-xl text-center space-y-2">
                          <p className="text-xs font-semibold text-slate-600">
                            No BOM items attached to <span className="font-mono font-bold text-slate-900">{selectedWorkOrder.workOrderNumber}</span> yet.
                          </p>
                          <button
                            type="button"
                            onClick={() => setItemSourceTab('DESIGN_MASTER')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100 cursor-pointer"
                          >
                            <Package size={13} />
                            <span>Pick Items from Design Master</span>
                          </button>
                        </div>
                      ) : (
                        <>
                          {/* Category Pills + Search + Bulk Add Buttons */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(['ALL', ...DESIGN_PART_CATEGORIES] as const).map((cat) => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => setBomCategoryFilter(cat)}
                                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                                    bomCategoryFilter === cat
                                      ? 'bg-orange-500 text-white shadow-xs'
                                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  {cat === 'ALL' ? 'All Categories' : cat}
                                </button>
                              ))}
                            </div>

                            <div className="flex items-center gap-2">
                              <div className="relative w-44">
                                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                  type="text"
                                  placeholder="Filter BOM items..."
                                  value={bomItemSearch}
                                  onChange={(e) => setBomItemSearch(e.target.value)}
                                  className="w-full pl-7 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-white focus:outline-hidden focus:border-orange-500"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={handleAddSelectedBomItems}
                                disabled={Object.values(selectedBomKeys).filter(Boolean).length === 0}
                                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white transition-colors cursor-pointer"
                              >
                                Add Selected ({Object.values(selectedBomKeys).filter(Boolean).length})
                              </button>
                              <button
                                type="button"
                                onClick={handleAddAllBomItems}
                                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-orange-200 text-orange-700 hover:bg-orange-50 transition-colors cursor-pointer"
                              >
                                Add All ({filteredAttachedBomItems.length})
                              </button>
                            </div>
                          </div>

                          {/* Attached BOM Items Checklist Table */}
                          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden max-h-52 overflow-y-auto">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500 sticky top-0">
                                <tr>
                                  <th className="py-2 px-3 w-9 text-center">
                                    <input
                                      type="checkbox"
                                      checked={
                                        filteredAttachedBomItems.length > 0 &&
                                        filteredAttachedBomItems.every((it) => selectedBomKeys[it.key])
                                      }
                                      onChange={(e) => {
                                        const checked = e.target.checked;
                                        const next = { ...selectedBomKeys };
                                        filteredAttachedBomItems.forEach((it) => {
                                          next[it.key] = checked;
                                        });
                                        setSelectedBomKeys(next);
                                      }}
                                      className="w-3.5 h-3.5 rounded-sm border-slate-300 text-orange-500 focus:ring-orange-400 cursor-pointer"
                                    />
                                  </th>
                                  <th className="py-2 px-3">Item Name &amp; Drawing No.</th>
                                  <th className="py-2 px-3">Make</th>
                                  <th className="py-2 px-3">Category</th>
                                  <th className="py-2 px-3 text-right">BOM Qty</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {filteredAttachedBomItems.map((it) => {
                                  const isChecked = !!selectedBomKeys[it.key];
                                  return (
                                    <tr
                                      key={it.key}
                                      onClick={() =>
                                        setSelectedBomKeys((prev) => ({ ...prev, [it.key]: !prev[it.key] }))
                                      }
                                      className={`cursor-pointer transition-colors ${
                                        isChecked ? 'bg-orange-50/60' : 'hover:bg-slate-50'
                                      }`}
                                    >
                                      <td className="py-2 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={(e) =>
                                            setSelectedBomKeys((prev) => ({ ...prev, [it.key]: e.target.checked }))
                                          }
                                          className="w-3.5 h-3.5 rounded-sm border-slate-300 text-orange-500 focus:ring-orange-400 cursor-pointer"
                                        />
                                      </td>
                                      <td className="py-2 px-3">
                                        <div className="font-bold text-slate-900">{it.itemName}</div>
                                        <div className="text-[10px] font-mono text-slate-500">
                                          {it.itemCode}
                                          {it.revision ? ` • ${it.revision}` : ''}
                                        </div>
                                      </td>
                                      <td className="py-2 px-3">
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                          <Tag size={10} className="text-slate-400" />
                                          {it.make}
                                        </span>
                                      </td>
                                      <td className="py-2 px-3">
                                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                                          {it.category}
                                        </span>
                                      </td>
                                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                                        {it.qty} <span className="text-[10px] text-slate-500 font-normal">{it.uom}</span>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* TAB B: Design Master (Design & Drawing Components) */}
                  {itemSourceTab === 'DESIGN_MASTER' && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-white p-3.5 rounded-xl border border-slate-200">
                      <div className="sm:col-span-7">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Design &amp; Drawing Component
                        </label>
                        <SmartSelect
                          value={selectedDesignItemId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setSelectedDesignItemId(id);
                            const found = fgItems.find((x: any) => x.id === id);
                            if (found?.uom) setDesignItemUom(found.uom);
                          }}
                          placeholder="Search by item code, drawing no., name, or make..."
                          className="w-full"
                        >
                          <option value="">Select component from Design Master...</option>
                          {fgItems.map((it: any) => {
                            const code = it.drawingNumber || it.itemCode || '';
                            const cat = normalizeDesignCategory(it.category);
                            return (
                              <option key={it.id} value={it.id}>
                                {code ? `${code} — ` : ''}
                                {it.itemName}
                                {it.make ? ` • ${it.make}` : ''}
                                {` • ${cat}`}
                              </option>
                            );
                          })}
                        </SmartSelect>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Qty</label>
                        <input
                          type="number"
                          min="1"
                          step="any"
                          value={designItemQty}
                          onChange={(e) => setDesignItemQty(e.target.value)}
                          className="w-full px-2.5 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:border-orange-500 font-mono font-bold"
                        />
                      </div>

                      <div className="sm:col-span-3 flex items-end gap-1.5">
                        <div className="flex-1">
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">UOM</label>
                          <SmartSelect
                            value={designItemUom}
                            onChange={(e) => setDesignItemUom(e.target.value)}
                            className="w-full"
                          >
                            <option value="Nos">Nos</option>
                            <option value="Kg">Kg</option>
                            <option value="Set">Set</option>
                            <option value="Mtr">Mtr</option>
                            <option value="Pcs">Pcs</option>
                            <option value="Ltr">Ltr</option>
                          </SmartSelect>
                        </div>
                        <button
                          type="button"
                          onClick={handleAddDesignMasterItem}
                          disabled={!selectedDesignItemId}
                          className="px-3.5 py-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white font-bold rounded-xl text-xs cursor-pointer shrink-0 flex items-center gap-1"
                        >
                          <Plus size={13} />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Selected RFQ Line Items Table (Strictly Price-Free) */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                        Items Included in RFQ ({formData.items.length})
                      </span>
                      {formData.items.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, items: [] }))}
                          className="text-[11px] font-bold text-red-600 hover:text-red-700 cursor-pointer"
                        >
                          Clear All Items
                        </button>
                      )}
                    </div>

                    {formData.items.length === 0 ? (
                      <div className="py-5 text-center text-xs text-slate-400 font-medium bg-white rounded-xl border border-dashed border-slate-200">
                        No items added yet. Pick items from the attached Work Order BOM or Design Master above.
                      </div>
                    ) : (
                      <div className="border border-slate-200 bg-white rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500 sticky top-0">
                            <tr>
                              <th className="py-2 px-3 w-9 text-center">#</th>
                              <th className="py-2 px-3">Item Name &amp; Code</th>
                              <th className="py-2 px-3">Make</th>
                              <th className="py-2 px-3">Category</th>
                              <th className="py-2 px-3 text-right w-28">Required Qty</th>
                              <th className="py-2 px-3 text-center w-16">UOM</th>
                              <th className="py-2 px-3 w-10 text-center"></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {formData.items.map((it, idx) => (
                              <tr key={`${it.itemCode}-${idx}`} className="hover:bg-slate-50/60">
                                <td className="py-2 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                                <td className="py-2 px-3">
                                  <div className="font-bold text-slate-900">{it.itemName || it.itemCode}</div>
                                  <div className="text-[10px] font-mono text-slate-500">
                                    {it.itemCode}
                                    {it.revision ? ` • ${it.revision}` : ''}
                                  </div>
                                </td>
                                <td className="py-2 px-3">
                                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                    {it.make || 'Standard'}
                                  </span>
                                </td>
                                <td className="py-2 px-3">
                                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                                    {it.category || 'Bought Out Parts'}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right">
                                  <input
                                    type="number"
                                    min="1"
                                    step="any"
                                    value={it.qty}
                                    onChange={(e) => handleUpdateFormItemQty(idx, e.target.value)}
                                    className="w-20 px-2 py-1 text-right text-xs font-mono font-bold rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-orange-500"
                                  />
                                </td>
                                <td className="py-2 px-3 text-center font-mono text-slate-600">{it.uom}</td>
                                <td className="py-2 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveItemFromForm(idx)}
                                    className="text-slate-400 hover:text-red-600 p-1 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                                    title="Remove item"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. Notes / Technical Instructions */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Notes / Technical Instructions (Optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Delivery destination, quality cert requirements, or commercial terms..."
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-orange-500"
                  />
                </div>
              </div>

              {/* Sticky Footer Actions */}
              <div className="px-6 py-3.5 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
                <div className="text-xs text-slate-600 font-medium">
                  Sending <strong className="text-slate-900">{formData.items.length} item(s)</strong> to{' '}
                  <strong className="text-orange-600">{formData.selectedVendors.length} vendor(s)</strong>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRfq(null);
                      setIsModalOpen(false);
                    }}
                    className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      isCreating ||
                      isUpdating ||
                      formData.selectedVendors.length === 0 ||
                      formData.items.length === 0
                    }
                    className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-orange-500 text-white hover:bg-orange-600 active:bg-orange-700 transition-colors shadow-xs shadow-orange-500/20 cursor-pointer disabled:opacity-50"
                  >
                    <Send size={14} />
                    <span>
                      {editingRfq
                        ? isUpdating
                          ? 'Saving...'
                          : 'Save Changes'
                        : isCreating
                        ? 'Dispatching...'
                        : 'Dispatch Outward RFQ'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog (Custom MH Modal — Zero Native Popups) */}
      {deleteConfirmRfq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Trash2 size={18} />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">Delete Outward RFQ?</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirmRfq(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6 text-xs text-slate-600 space-y-2">
              <p>
                Delete <strong className="font-mono text-slate-900">{deleteConfirmRfq.rfqNumber}</strong> (
                <strong className="text-slate-900">{deleteConfirmRfq.title}</strong>)? Once removed, you won&apos;t be
                able to recover this record.
              </p>
            </div>
            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmRfq(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
              >
                Keep it
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteRfq}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white transition-colors shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Yes, delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-2xl border text-xs font-bold animate-in fade-in slide-in-from-bottom-4 duration-200 ${
            toast.type === 'error'
              ? 'bg-red-50 text-red-800 border-red-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
          }`}
        >
          {toast.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
