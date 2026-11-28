'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useAppSelector } from '../../../store/hooks';
import {
  FileSpreadsheet,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Building2,
  X,
  TrendingDown,
  Award,
  RotateCcw,
  BarChart3,
  Eye,
  Calendar,
  Layers,
  FileText,
  IndianRupee,
  Edit2,
  Trash2,
  Lock,
  Upload,
  ExternalLink,
  Download,
  AlertCircle,
  Scale,
  Users,
  ShoppingCart
} from 'lucide-react';
import {
  useGetQuotationsQuery,
  useCreateQuotationMutation,
  useUpdateQuotationMutation,
  useAwardL1QuotationMutation,
  useDeleteQuotationMutation,
  useUploadDirectToS3Mutation,
  useGetVendorsQuery,
  useGetRfqsQuery,
  useGetPurchaseOrdersQuery
} from '../api/purchaseApi';
import { useGetProjectsQuery } from '../../project-setup/api/projectApi';
import { useGetCustomersQuery } from '../../crm/api/crmApi';
import ExcelColumnFilter, { DistinctValueItem } from '../../../components/ui/ExcelColumnFilter';
import SmartSelect from '../../../components/ui/SmartSelect';
import OutwardPurchaseOrderModal from './OutwardPurchaseOrderModal';
import { formatCustomerLabel } from '../../../utils/customerDisplay';

interface QuoteLineItem {
  itemCode: string;
  itemName?: string;
  revision?: string;
  description: string;
  uom: string;
  qty: number;
  unitRate: number;
  total: number;
  leadTimeDays?: number;
}

interface VendorQuote {
  id: string;
  quoteNumber: string;
  rfqNumber: string;
  projectId?: string;
  vendorId?: string | null;
  vendorCode?: string;
  vendorName: string;
  customerId?: string | null;
  customerCode?: string;
  customerName?: string;
  vendorQuoteRef?: string;
  subtotalAmount?: number;
  freightCharges?: number;
  gstPercent?: number;
  quotedAmount: number;
  leadTimeDays: number;
  paymentTerms: string;
  status: 'RECEIVED' | 'UNDER_REVIEW' | 'ACCEPTED_L1' | 'REJECTED' | string;
  receivedDate: string;
  items?: QuoteLineItem[];
  attachmentUrl?: string;
  attachmentName?: string;
  linkedPoId?: string | null;
  linkedPoNumber?: string;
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

const PAYMENT_TERMS_OPTIONS = [
  '100% Advance',
  '50% Advance / 50% Against Delivery',
  'Immediate on Delivery',
  '15 Days Net',
  '30 Days Net',
  '45 Days Net',
  '60 Days Net',
  '90 Days Net'
];

const GST_OPTIONS = [0, 5, 12, 18, 28];

export default function InwardQuotationTab() {
  const { activeProjectId } = useAppSelector((state) => state.ui);
  const { data: quoteData, isLoading } = useGetQuotationsQuery({});
  const { data: vendorData } = useGetVendorsQuery({});
  const { data: rfqData } = useGetRfqsQuery({});
  const { data: projectsData } = useGetProjectsQuery({});
  const { data: customersData } = useGetCustomersQuery({});
  const { data: poData } = useGetPurchaseOrdersQuery({});

  const [createQuotationMutation, { isLoading: isCreating }] = useCreateQuotationMutation();
  const [updateQuotationMutation, { isLoading: isUpdating }] = useUpdateQuotationMutation();
  const [awardL1Mutation, { isLoading: isAwarding }] = useAwardL1QuotationMutation();
  const [deleteQuotationMutation, { isLoading: isDeleting }] = useDeleteQuotationMutation();
  const [uploadDirectToS3, { isLoading: isUploadingPdf }] = useUploadDirectToS3Mutation();

  const quotes: VendorQuote[] = quoteData?.quotations || [];
  const vendors: any[] = vendorData?.vendors || [];
  const rfqs: any[] = rfqData?.rfqs || [];
  const projects: any[] = projectsData?.projects || [];
  const customers: any[] = customersData?.customers || [];
  const existingPos: any[] = poData?.purchaseOrders || [];

  const quoteTimePolicy = quoteData?.timePolicy || {
    editHours: 24,
    deleteHours: 12,
    label: 'Inward Vendor Quotation'
  };

  // View Mode Switcher (Button-Type Tabs)
  const [activeView, setActiveView] = useState<'REGISTER' | 'COMPARE'>('REGISTER');
  const [selectedCompareRfq, setSelectedCompareRfq] = useState<string>('');

  // Filter & Toolbar States
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [showMetrics, setShowMetrics] = useState(false);

  // Column Filters State
  const [columnFilters, setColumnFilters] = useState<{
    quoteNumber: string[] | null;
    rfqNumber: string[] | null;
    customerName: string[] | null;
    vendorName: string[] | null;
    rank: string[] | null;
    linkedPoNumber: string[] | null;
    status: string[] | null;
    createdByName: string[] | null;
    updatedByName: string[] | null;
  }>({
    quoteNumber: null,
    rfqNumber: null,
    customerName: null,
    vendorName: null,
    rank: null,
    linkedPoNumber: null,
    status: null,
    createdByName: null,
    updatedByName: null
  });

  // Sorting State
  const [sortField, setSortField] = useState<string>('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Modals & Toast
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingQuote, setEditingQuote] = useState<VendorQuote | null>(null);
  const [deleteConfirmQuote, setDeleteConfirmQuote] = useState<VendorQuote | null>(null);
  const [selectedQuoteForPreview, setSelectedQuoteForPreview] = useState<VendorQuote | null>(null);
  const [poSourceQuote, setPoSourceQuote] = useState<VendorQuote | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4500);
  };

  // Form State
  const [formData, setFormData] = useState({
    rfqNumber: '',
    projectId: activeProjectId || '',
    customerId: '',
    customerCode: '',
    customerName: '',
    vendorId: '',
    vendorCode: '',
    vendorName: '',
    vendorQuoteRef: '',
    receivedDate: new Date().toISOString().split('T')[0],
    leadTimeDays: '14',
    paymentTerms: '30 Days Net',
    freightCharges: '0',
    gstPercent: '18',
    status: 'RECEIVED',
    attachmentUrl: '',
    attachmentName: '',
    notes: '',
    items: [] as QuoteLineItem[]
  });

  // Manual line item adder (for standalone / extra items)
  const [newItemName, setNewItemName] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemQty, setNewItemQty] = useState('1');
  const [newItemUom, setNewItemUom] = useState('Nos');
  const [newItemRate, setNewItemRate] = useState('');

  // Formatting Helpers
  const formatCurrency = (amt?: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2
    }).format(Number(amt) || 0);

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

  // Master Time Policy Evaluator (inwardQuote)
  const formatRemainingTime = (ms: number) => {
    const totalMins = Math.max(1, Math.floor(ms / 60000));
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return hrs > 0 ? `${hrs}h ${mins}m left` : `${mins}m left`;
  };

  const evaluateQuotePolicy = (q: VendorQuote) => {
    const createdMs = q.createdAt ? new Date(q.createdAt).getTime() : Date.now();
    const elapsedMs = Math.max(0, Date.now() - createdMs);
    const editHours = Number(quoteTimePolicy.editHours);
    const deleteHours = Number(quoteTimePolicy.deleteHours);

    let canEdit = false;
    let editTooltip = 'Editing is locked by Purchase Master Time Policy';
    if (editHours === -1) {
      canEdit = true;
      editTooltip = 'Edit Quotation (Unlimited window)';
    } else if (editHours > 0) {
      const remMs = editHours * 3600000 - elapsedMs;
      if (remMs > 0) {
        canEdit = true;
        editTooltip = `Edit Quotation (${formatRemainingTime(remMs)})`;
      } else {
        editTooltip = `Edit locked — ${editHours}h Master Time Policy window expired`;
      }
    }

    let canDelete = false;
    let deleteTooltip = 'Deletion is locked by Purchase Master Time Policy';
    if (deleteHours === -1) {
      canDelete = true;
      deleteTooltip = 'Delete Quotation (Unlimited window)';
    } else if (deleteHours > 0) {
      const remMs = deleteHours * 3600000 - elapsedMs;
      if (remMs > 0) {
        canDelete = true;
        deleteTooltip = `Delete Quotation (${formatRemainingTime(remMs)})`;
      } else {
        deleteTooltip = `Delete locked — ${deleteHours}h Master Time Policy window expired`;
      }
    }

    return { canEdit, editTooltip, canDelete, deleteTooltip };
  };

  // Resolve Customer for any Project / Work Order
  const findProjectByCode = (projRef?: string) => {
    if (!projRef) return null;
    const norm = projRef.trim().toUpperCase();
    return (
      projects.find(
        (p: any) =>
          String(p.workOrderNumber || '').trim().toUpperCase() === norm ||
          String(p.projectId || '').trim().toUpperCase() === norm ||
          String(p.id || '').trim().toUpperCase() === norm
      ) || null
    );
  };

  const resolveCustomerForQuote = (q: VendorQuote) => {
    if (q.customerCode || q.customerName) {
      return { code: q.customerCode || '', name: q.customerName || '' };
    }
    const proj = findProjectByCode(q.projectId);
    if (proj) {
      return { code: proj.customerCode || '', name: proj.customerName || '' };
    }
    if (q.rfqNumber) {
      const rfq = rfqs.find((r: any) => r.rfqNumber === q.rfqNumber);
      if (rfq?.projectId) {
        const rfqProj = findProjectByCode(rfq.projectId);
        if (rfqProj) return { code: rfqProj.customerCode || '', name: rfqProj.customerName || '' };
      }
    }
    return { code: '', name: '' };
  };

  // Live L1 / L2 / L3 Ranking Map (Ranked by Landed Grand Total per RFQ)
  const quoteRankMap = useMemo(() => {
    const byRfq = new Map<string, VendorQuote[]>();
    quotes.forEach((q) => {
      if (!q.rfqNumber) return;
      const key = q.rfqNumber.trim().toUpperCase();
      if (!byRfq.has(key)) byRfq.set(key, []);
      byRfq.get(key)!.push(q);
    });

    const rankMap = new Map<
      string,
      {
        rank: number;
        label: string;
        totalInRfq: number;
        l1Amount: number;
        highestAmount: number;
        deltaVsL1: number;
        deltaPctVsL1: number;
      }
    >();

    byRfq.forEach((group) => {
      const sorted = [...group].sort((a, b) => {
        const amtDiff = (Number(a.quotedAmount) || 0) - (Number(b.quotedAmount) || 0);
        if (amtDiff !== 0) return amtDiff;
        return (Number(a.leadTimeDays) || 999) - (Number(b.leadTimeDays) || 999);
      });
      const l1Amount = Number(sorted[0]?.quotedAmount) || 0;
      const highestAmount = Number(sorted[sorted.length - 1]?.quotedAmount) || 0;
      sorted.forEach((q, idx) => {
        const amt = Number(q.quotedAmount) || 0;
        const deltaVsL1 = Math.max(0, amt - l1Amount);
        const deltaPctVsL1 = l1Amount > 0 ? (deltaVsL1 / l1Amount) * 100 : 0;
        rankMap.set(q.id, {
          rank: idx + 1,
          label: `L${idx + 1}`,
          totalInRfq: sorted.length,
          l1Amount,
          highestAmount,
          deltaVsL1,
          deltaPctVsL1
        });
      });
    });

    return rankMap;
  }, [quotes]);

  // RFQs that have at least 1 quotation (for Comparison Matrix dropdown)
  const comparableRfqs = useMemo(() => {
    const counts = new Map<string, number>();
    quotes.forEach((q) => {
      if (q.rfqNumber) {
        const k = q.rfqNumber.trim().toUpperCase();
        counts.set(k, (counts.get(k) || 0) + 1);
      }
    });
    return Array.from(counts.entries())
      .map(([rfqNo, count]) => {
        const rfqObj = rfqs.find((r: any) => String(r.rfqNumber || '').toUpperCase() === rfqNo);
        const proj = findProjectByCode(rfqObj?.projectId);
        return {
          rfqNumber: rfqNo,
          title: rfqObj?.title || 'Outward Sourcing RFQ',
          projectId: rfqObj?.projectId || '',
          customerCode: proj?.customerCode || '',
          customerName: proj?.customerName || '',
          count,
          rfqObj
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [quotes, rfqs, projects]);

  const activeCompareRfqNumber = useMemo(() => {
    if (selectedCompareRfq && comparableRfqs.some((r) => r.rfqNumber === selectedCompareRfq)) {
      return selectedCompareRfq;
    }
    return comparableRfqs[0]?.rfqNumber || '';
  }, [selectedCompareRfq, comparableRfqs]);

  // Sorted quotations for the active RFQ in Comparison Matrix
  const compareQuotes = useMemo(() => {
    if (!activeCompareRfqNumber) return [];
    return quotes
      .filter((q) => String(q.rfqNumber || '').trim().toUpperCase() === activeCompareRfqNumber)
      .sort((a, b) => {
        const amtDiff = (Number(a.quotedAmount) || 0) - (Number(b.quotedAmount) || 0);
        if (amtDiff !== 0) return amtDiff;
        return (Number(a.leadTimeDays) || 999) - (Number(b.leadTimeDays) || 999);
      });
  }, [quotes, activeCompareRfqNumber]);

  const activeCompareRfqMeta = useMemo(
    () => comparableRfqs.find((r) => r.rfqNumber === activeCompareRfqNumber) || null,
    [comparableRfqs, activeCompareRfqNumber]
  );

  // Union of items for Item-by-Item Comparison Matrix
  const compareItemRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        itemCode: string;
        itemName: string;
        revision: string;
        description: string;
        qty: number;
        uom: string;
      }
    >();

    const rfqItems: any[] = Array.isArray(activeCompareRfqMeta?.rfqObj?.items)
      ? activeCompareRfqMeta!.rfqObj.items
      : [];
    rfqItems.forEach((it: any, idx: number) => {
      const code = String(it.itemCode || it.itemName || `ITEM-${idx + 1}`).trim();
      const rev = String(it.revision || '').trim();
      const key = `${code.toUpperCase()}__${rev.toUpperCase()}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          itemCode: code,
          itemName: String(it.itemName || code).trim(),
          revision: rev,
          description: String(it.description || '').trim(),
          qty: Number(it.qty) || 1,
          uom: String(it.uom || 'Nos').trim()
        });
      }
    });

    compareQuotes.forEach((q) => {
      (Array.isArray(q.items) ? q.items : []).forEach((it: any, idx: number) => {
        const code = String(it.itemCode || it.itemName || `ITEM-${idx + 1}`).trim();
        const rev = String(it.revision || '').trim();
        const key = `${code.toUpperCase()}__${rev.toUpperCase()}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            itemCode: code,
            itemName: String(it.itemName || code).trim(),
            revision: rev,
            description: String(it.description || '').trim(),
            qty: Number(it.qty) || 1,
            uom: String(it.uom || 'Nos').trim()
          });
        }
      });
    });

    return Array.from(map.values());
  }, [activeCompareRfqMeta, compareQuotes]);

  // Live Form Financials
  const formFinancials = useMemo(() => {
    const itemsSubtotal = formData.items.reduce((sum, it) => sum + (Number(it.total) || 0), 0);
    const freight = Math.max(0, parseFloat(formData.freightCharges) || 0);
    const gstPct = Math.max(0, parseFloat(formData.gstPercent) || 0);
    const taxable = itemsSubtotal + freight;
    const gstAmount = (taxable * gstPct) / 100;
    const landedTotal = taxable + gstAmount;
    return { itemsSubtotal, freight, gstPct, gstAmount, landedTotal };
  }, [formData.items, formData.freightCharges, formData.gstPercent]);

  // Invited Vendors for selected RFQ in Form
  const selectedRfqObjForForm = useMemo(() => {
    if (!formData.rfqNumber) return null;
    return rfqs.find((r: any) => String(r.rfqNumber || '').toUpperCase() === formData.rfqNumber.toUpperCase()) || null;
  }, [rfqs, formData.rfqNumber]);

  const invitedVendorIdsForForm = useMemo(() => {
    const set = new Set<string>();
    const raw = selectedRfqObjForForm?.vendors;
    if (Array.isArray(raw)) {
      raw.forEach((v: any) => {
        if (typeof v === 'string') set.add(v);
        else if (v?.id) set.add(String(v.id));
      });
    }
    return set;
  }, [selectedRfqObjForForm]);

  const sortedVendorsForForm = useMemo(() => {
    return [...vendors].sort((a: any, b: any) => {
      const aInv = invitedVendorIdsForForm.has(a.id) ? 0 : 1;
      const bInv = invitedVendorIdsForForm.has(b.id) ? 0 : 1;
      if (aInv !== bInv) return aInv - bInv;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }, [vendors, invitedVendorIdsForForm]);

  // Available Years & Distinct Values for Excel Filters
  const availableYears = useMemo(() => {
    const years = new Set<string>();
    quotes.forEach((q) => {
      const dateStr = q.receivedDate || q.createdAt;
      if (dateStr) years.add(new Date(dateStr).getFullYear().toString());
    });
    return Array.from(years).sort().reverse();
  }, [quotes]);

  const buildDistinct = (extractor: (q: VendorQuote) => string): DistinctValueItem[] => {
    const counts = new Map<string, number>();
    quotes.forEach((q) => {
      const val = extractor(q).trim() || '(Blanks)';
      counts.set(val, (counts.get(val) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  };

  const distinctQuoteNumbers = useMemo(() => buildDistinct((q) => q.quoteNumber || ''), [quotes]);
  const distinctRfqRefs = useMemo(() => buildDistinct((q) => q.rfqNumber || 'Standalone'), [quotes]);
  const distinctCustomers = useMemo(
    () =>
      buildDistinct((q) => {
        const c = resolveCustomerForQuote(q);
        return formatCustomerLabel(c.code, c.name) || 'General';
      }),
    [quotes, projects, rfqs]
  );
  const distinctVendors = useMemo(() => buildDistinct((q) => q.vendorName || ''), [quotes]);
  const distinctRanks = useMemo(
    () => buildDistinct((q) => quoteRankMap.get(q.id)?.label || 'Unranked'),
    [quotes, quoteRankMap]
  );
  const distinctLinkedPos = useMemo(
    () => buildDistinct((q) => q.linkedPoNumber || 'Not Generated'),
    [quotes]
  );
  const distinctStatuses = useMemo(() => buildDistinct((q) => q.status || ''), [quotes]);
  const distinctCreatedBy = useMemo(() => buildDistinct((q) => q.createdByName || 'System'), [quotes]);
  const distinctUpdatedBy = useMemo(
    () => buildDistinct((q) => q.updatedByName || q.createdByName || 'System'),
    [quotes]
  );

  // Filtered & Sorted Quotations
  const filteredQuotes = useMemo(() => {
    const result = quotes.filter((q) => {
      if (selectedYear !== 'ALL' || selectedMonth !== 'ALL') {
        const dStr = q.receivedDate || q.createdAt;
        const d = dStr ? new Date(dStr) : null;
        if (!d) return false;
        if (selectedYear !== 'ALL' && d.getFullYear().toString() !== selectedYear) return false;
        if (selectedMonth !== 'ALL') {
          const mStr = String(d.getMonth() + 1).padStart(2, '0');
          if (mStr !== selectedMonth) return false;
        }
      }

      const cust = resolveCustomerForQuote(q);
      const custLabel = formatCustomerLabel(cust.code, cust.name) || 'General';
      const rankLabel = quoteRankMap.get(q.id)?.label || 'Unranked';

      if (searchTerm.trim()) {
        const s = searchTerm.toLowerCase().trim();
        const hay = [
          q.quoteNumber,
          q.rfqNumber,
          q.projectId,
          cust.code,
          cust.name,
          q.vendorCode,
          q.vendorName,
          q.vendorQuoteRef,
          q.linkedPoNumber,
          rankLabel,
          q.createdByName,
          q.updatedByName
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(s)) return false;
      }

      if (columnFilters.quoteNumber && !columnFilters.quoteNumber.includes(q.quoteNumber || '(Blanks)')) return false;
      if (columnFilters.rfqNumber && !columnFilters.rfqNumber.includes(q.rfqNumber || 'Standalone')) return false;
      if (columnFilters.customerName && !columnFilters.customerName.includes(custLabel)) return false;
      if (columnFilters.vendorName && !columnFilters.vendorName.includes(q.vendorName || '(Blanks)')) return false;
      if (columnFilters.rank && !columnFilters.rank.includes(rankLabel)) return false;
      if (
        columnFilters.linkedPoNumber &&
        !columnFilters.linkedPoNumber.includes(q.linkedPoNumber || 'Not Generated')
      )
        return false;
      if (columnFilters.status && !columnFilters.status.includes(q.status || '(Blanks)')) return false;
      if (columnFilters.createdByName && !columnFilters.createdByName.includes(q.createdByName || 'System'))
        return false;
      if (
        columnFilters.updatedByName &&
        !columnFilters.updatedByName.includes(q.updatedByName || q.createdByName || 'System')
      )
        return false;

      return true;
    });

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
  }, [quotes, selectedYear, selectedMonth, searchTerm, columnFilters, sortField, sortDirection, quoteRankMap, projects, rfqs]);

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
      quoteNumber: null,
      rfqNumber: null,
      customerName: null,
      vendorName: null,
      rank: null,
      linkedPoNumber: null,
      status: null,
      createdByName: null,
      updatedByName: null
    });
  };

  const handleSortChange = (field: string, direction: 'asc' | 'desc') => {
    setSortField(field);
    setSortDirection(direction);
  };

  const dynamicMetrics = useMemo(() => {
    const total = filteredQuotes.length;
    const l1Approved = filteredQuotes.filter((q) => q.status === 'ACCEPTED_L1').length;
    const linkedRfqs = new Set(filteredQuotes.map((q) => q.rfqNumber).filter(Boolean)).size;
    const avgLeadTime =
      total > 0 ? Math.round(filteredQuotes.reduce((s, q) => s + (Number(q.leadTimeDays) || 0), 0) / total) : 0;
    return { total, l1Approved, linkedRfqs, avgLeadTime };
  }, [filteredQuotes]);

  // Apply RFQ selection -> auto-fill Work Order, Customer & RFQ Line Items
  const handleSelectRfqInForm = (rfqNo: string, forceReloadItems = false) => {
    const matchedRfq = rfqs.find((r: any) => String(r.rfqNumber || '').toUpperCase() === rfqNo.toUpperCase());
    const proj = matchedRfq?.projectId ? findProjectByCode(matchedRfq.projectId) : null;

    const loadedItems: QuoteLineItem[] =
      matchedRfq && Array.isArray(matchedRfq.items)
        ? matchedRfq.items.map((it: any) => ({
            itemCode: String(it.itemCode || it.itemName || '').trim(),
            itemName: String(it.itemName || it.itemCode || '').trim(),
            revision: String(it.revision || '').trim(),
            description: String(it.description || '').trim(),
            uom: String(it.uom || 'Nos').trim(),
            qty: Number(it.qty) || 1,
            unitRate: 0,
            total: 0,
            leadTimeDays: Number(formData.leadTimeDays) || 14
          }))
        : [];

    setFormData((prev) => ({
      ...prev,
      rfqNumber: rfqNo,
      projectId: matchedRfq?.projectId || prev.projectId,
      customerId: proj?.customerId || prev.customerId,
      customerCode: proj?.customerCode || prev.customerCode,
      customerName: proj?.customerName || prev.customerName,
      items: !editingQuote || forceReloadItems || prev.items.length === 0 ? loadedItems : prev.items
    }));
  };

  // Open Create Modal (optionally pre-linked to an RFQ)
  const handleOpenCreateModal = (prelinkRfqNumber = '') => {
    setEditingQuote(null);
    setFormData({
      rfqNumber: '',
      projectId: activeProjectId || '',
      customerId: '',
      customerCode: '',
      customerName: '',
      vendorId: '',
      vendorCode: '',
      vendorName: '',
      vendorQuoteRef: '',
      receivedDate: new Date().toISOString().split('T')[0],
      leadTimeDays: '14',
      paymentTerms: '30 Days Net',
      freightCharges: '0',
      gstPercent: '18',
      status: 'RECEIVED',
      attachmentUrl: '',
      attachmentName: '',
      notes: '',
      items: []
    });
    setIsModalOpen(true);
    if (prelinkRfqNumber) {
      setTimeout(() => handleSelectRfqInForm(prelinkRfqNumber, true), 0);
    }
  };

  // Open Edit Modal (Master Time Policy checked)
  const handleOpenEditModal = (q: VendorQuote) => {
    const policy = evaluateQuotePolicy(q);
    if (!policy.canEdit) {
      showToast(policy.editTooltip, 'error');
      return;
    }

    const cust = resolveCustomerForQuote(q);
    const matchedVendor = vendors.find(
      (v: any) =>
        (q.vendorId && v.id === q.vendorId) ||
        (q.vendorCode && v.vendorCode === q.vendorCode) ||
        v.name?.toLowerCase() === q.vendorName?.toLowerCase()
    );

    const normalizedItems: QuoteLineItem[] = (Array.isArray(q.items) ? q.items : []).map((it: any) => {
      const qty = Number(it.qty) || 1;
      const unitRate = Number(it.unitRate ?? it.rate) || 0;
      return {
        itemCode: String(it.itemCode || it.itemName || '').trim(),
        itemName: String(it.itemName || it.itemCode || '').trim(),
        revision: String(it.revision || '').trim(),
        description: String(it.description || '').trim(),
        uom: String(it.uom || 'Nos').trim(),
        qty,
        unitRate,
        total: Number((qty * unitRate).toFixed(2)),
        leadTimeDays: Number(it.leadTimeDays) || Number(q.leadTimeDays) || 14
      };
    });

    setEditingQuote(q);
    setFormData({
      rfqNumber: q.rfqNumber || '',
      projectId: q.projectId || '',
      customerId: q.customerId || '',
      customerCode: cust.code,
      customerName: cust.name,
      vendorId: matchedVendor?.id || q.vendorId || '',
      vendorCode: matchedVendor?.vendorCode || q.vendorCode || '',
      vendorName: q.vendorName || '',
      vendorQuoteRef: q.vendorQuoteRef || '',
      receivedDate: q.receivedDate || new Date().toISOString().split('T')[0],
      leadTimeDays: String(q.leadTimeDays || 14),
      paymentTerms: q.paymentTerms || '30 Days Net',
      freightCharges: String(q.freightCharges || 0),
      gstPercent: String(q.gstPercent ?? 18),
      status: q.status || 'RECEIVED',
      attachmentUrl: q.attachmentUrl || '',
      attachmentName: q.attachmentName || '',
      notes: q.notes || '',
      items: normalizedItems
    });
    setIsModalOpen(true);
  };

  // Upload Vendor Quote PDF to S3 (dedicated subfolder)
  const handleUploadQuotePdf = async (file: File | null) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      showToast('File is too large. Please upload a file under 15 MB.', 'error');
      return;
    }
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      const slug = (formData.rfqNumber || formData.vendorName || 'quote')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
      const key = `purchase/inward-quotations/${slug || 'general'}/${Date.now()}_${cleanName}`;

      const res = await uploadDirectToS3({
        key,
        contentType: file.type || 'application/pdf',
        base64Data
      }).unwrap();

      const uploadedUrl = res.permanentUrl || res.url || res.s3Url || '';
      if (!uploadedUrl) {
        showToast('Upload succeeded but no file link was returned.', 'error');
        return;
      }
      setFormData((prev) => ({ ...prev, attachmentUrl: uploadedUrl, attachmentName: file.name }));
      showToast('Vendor quotation document uploaded!', 'success');
    } catch {
      showToast('Could not upload the PDF right now. Please try again.', 'error');
    }
  };

  // Update item rate / qty / lead time inline
  const handleUpdateLineItem = (idx: number, patch: Partial<QuoteLineItem>) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        next.total = Number(((Number(next.qty) || 0) * (Number(next.unitRate) || 0)).toFixed(2));
        return next;
      })
    }));
  };

  const handleAddManualLineItem = () => {
    if (!newItemName.trim()) return;
    const qty = Math.max(1, parseFloat(newItemQty) || 1);
    const unitRate = Math.max(0, parseFloat(newItemRate) || 0);
    setFormData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          itemCode: newItemName.trim(),
          itemName: newItemName.trim(),
          revision: '',
          description: newItemDesc.trim() || newItemName.trim(),
          uom: newItemUom,
          qty,
          unitRate,
          total: Number((qty * unitRate).toFixed(2)),
          leadTimeDays: Number(prev.leadTimeDays) || 14
        }
      ]
    }));
    setNewItemName('');
    setNewItemDesc('');
    setNewItemQty('1');
    setNewItemRate('');
  };

  const handleRemoveLineItem = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx)
    }));
  };

  // Submit Create or Edit Quotation
  const handleSaveQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.vendorName.trim()) {
      showToast('Please select a vendor first.', 'error');
      return;
    }
    if (formData.items.length === 0) {
      showToast('Please link an RFQ or add at least one quoted item.', 'error');
      return;
    }

    const payload = {
      rfqNumber: formData.rfqNumber,
      projectId: formData.projectId,
      customerId: formData.customerId || null,
      customerCode: formData.customerCode,
      customerName: formData.customerName,
      vendorId: formData.vendorId || null,
      vendorCode: formData.vendorCode,
      vendorName: formData.vendorName,
      vendorQuoteRef: formData.vendorQuoteRef,
      receivedDate: formData.receivedDate,
      leadTimeDays: parseInt(formData.leadTimeDays, 10) || 14,
      paymentTerms: formData.paymentTerms,
      freightCharges: parseFloat(formData.freightCharges) || 0,
      gstPercent: parseFloat(formData.gstPercent) || 0,
      quotedAmount: formFinancials.landedTotal,
      status: formData.status,
      attachmentUrl: formData.attachmentUrl,
      attachmentName: formData.attachmentName,
      notes: formData.notes,
      items: formData.items
    };

    try {
      if (editingQuote) {
        const res = await updateQuotationMutation({ id: editingQuote.id, ...payload }).unwrap();
        showToast(`Great! Quotation ${editingQuote.quoteNumber} updated.`, 'success');
        if (selectedQuoteForPreview?.id === editingQuote.id && res?.quotation) {
          setSelectedQuoteForPreview(res.quotation);
        }
      } else {
        await createQuotationMutation(payload).unwrap();
        showToast('All set! Inward vendor quotation saved.', 'success');
      }
      setEditingQuote(null);
      setIsModalOpen(false);
    } catch (err: any) {
      showToast(err?.data?.message || 'We could not save this quotation right now. Please try again.', 'error');
    }
  };

  const handleConfirmDeleteQuote = async () => {
    if (!deleteConfirmQuote) return;
    try {
      await deleteQuotationMutation(deleteConfirmQuote.id).unwrap();
      showToast(`Quotation ${deleteConfirmQuote.quoteNumber} deleted.`, 'success');
      if (selectedQuoteForPreview?.id === deleteConfirmQuote.id) setSelectedQuoteForPreview(null);
      setDeleteConfirmQuote(null);
    } catch (err: any) {
      showToast(err?.data?.message || 'We could not delete this quotation right now.', 'error');
      setDeleteConfirmQuote(null);
    }
  };

  const handleAwardL1 = async (q: VendorQuote) => {
    try {
      const res = await awardL1Mutation(q.id).unwrap();
      showToast(res?.message || `${q.vendorName} marked as L1 Approved!`, 'success');
      if (selectedQuoteForPreview?.id === q.id && res?.quotation) {
        setSelectedQuoteForPreview(res.quotation);
      }
    } catch (err: any) {
      showToast(err?.data?.message || 'Could not update L1 status right now.', 'error');
    }
  };

  const getRankBadge = (q: VendorQuote) => {
    const info = quoteRankMap.get(q.id);
    if (!info) {
      return <span className="text-[10px] font-mono text-slate-400">—</span>;
    }
    if (info.rank === 1) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <Award size={10} /> L1 Lowest
        </span>
      );
    }
    if (info.rank === 2) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
          L2
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
        {info.label}
      </span>
    );
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ACCEPTED_L1':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Award size={10} /> L1 Approved
          </span>
        );
      case 'UNDER_REVIEW':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock size={10} /> Under Review
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
            Rejected
          </span>
        );
      case 'RECEIVED':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
            <CheckCircle2 size={10} /> Received
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      {/* Button-Type View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveView('REGISTER')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeView === 'REGISTER'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <FileSpreadsheet size={14} />
            <span>Quotations Register ({quotes.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('COMPARE')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeView === 'COMPARE'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Scale size={14} />
            <span>L1 / L2 / L3 Comparison Matrix ({comparableRfqs.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleOpenCreateModal(activeView === 'COMPARE' ? activeCompareRfqNumber : '')}
          className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white shadow-xs shadow-orange-500/20 transition-all cursor-pointer"
        >
          <Plus size={15} />
          <span>Record Inward Quotation</span>
        </button>
      </div>

      {/* VIEW 1: QUOTATIONS REGISTER */}
      {activeView === 'REGISTER' && (
        <>
          {showMetrics && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total Quotes</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-0.5 font-mono">{dynamicMetrics.total}</div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 border border-orange-200/60 flex items-center justify-center shrink-0">
                  <FileSpreadsheet size={20} />
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">L1 Approved</div>
                  <div className="text-xl font-extrabold text-emerald-600 mt-0.5 font-mono">
                    {dynamicMetrics.l1Approved}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center shrink-0">
                  <Award size={20} />
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Linked RFQs</div>
                  <div className="text-xl font-extrabold text-sky-600 mt-0.5 font-mono">
                    {dynamicMetrics.linkedRfqs}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-200/60 flex items-center justify-center shrink-0">
                  <Layers size={20} />
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Avg Lead Time</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-0.5 font-mono">
                    {dynamicMetrics.avgLeadTime}d
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/60 flex items-center justify-center shrink-0">
                  <Clock size={20} />
                </div>
              </div>
            </div>
          )}

          {/* Top Dedicated In-Line Table Toolbar */}
          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search quote no, RFQ, customer, vendor..."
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

            <div className="flex items-center gap-1.5 flex-wrap">
              <SmartSelect
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="text-xs"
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
                className="text-xs"
              >
                <option value="ALL">Whole Year</option>
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </SmartSelect>
            </div>

            <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setShowMetrics((prev) => !prev)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer shadow-2xs ${
                  showMetrics
                    ? 'bg-orange-50 border-orange-300 text-orange-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <BarChart3 size={14} className={showMetrics ? 'text-orange-600' : 'text-slate-500'} />
                <span className="hidden sm:inline">{showMetrics ? 'Hide Metrics' : 'Show Metrics'}</span>
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-all cursor-pointer shadow-2xs"
                >
                  <RotateCcw size={13} className="text-slate-500" />
                  <span className="hidden sm:inline">Reset Filters</span>
                </button>
              )}
            </div>
          </div>

          {/* Quotations Data Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-extrabold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-3 text-center w-10 font-mono text-slate-400">#</th>
                    <th className="py-3 px-3">
                      <ExcelColumnFilter
                        title="Quote No."
                        columnKey="quoteNumber"
                        distinctValues={distinctQuoteNumbers}
                        selectedValues={columnFilters.quoteNumber}
                        onFilterChange={(s) => setColumnFilters((p) => ({ ...p, quoteNumber: s }))}
                        currentSortField={sortField}
                        currentSortDirection={sortDirection}
                        onSortChange={handleSortChange}
                      />
                    </th>
                    <th className="py-3 px-3">
                      <ExcelColumnFilter
                        title="Linked RFQ"
                        columnKey="rfqNumber"
                        distinctValues={distinctRfqRefs}
                        selectedValues={columnFilters.rfqNumber}
                        onFilterChange={(s) => setColumnFilters((p) => ({ ...p, rfqNumber: s }))}
                        currentSortField={sortField}
                        currentSortDirection={sortDirection}
                        onSortChange={handleSortChange}
                      />
                    </th>
                    <th className="py-3 px-3">
                      <ExcelColumnFilter
                        title="Customer"
                        columnKey="customerName"
                        distinctValues={distinctCustomers}
                        selectedValues={columnFilters.customerName}
                        onFilterChange={(s) => setColumnFilters((p) => ({ ...p, customerName: s }))}
                        currentSortField={sortField}
                        currentSortDirection={sortDirection}
                        onSortChange={handleSortChange}
                      />
                    </th>
                    <th className="py-3 px-3">
                      <ExcelColumnFilter
                        title="Vendor"
                        columnKey="vendorName"
                        distinctValues={distinctVendors}
                        selectedValues={columnFilters.vendorName}
                        onFilterChange={(s) => setColumnFilters((p) => ({ ...p, vendorName: s }))}
                        currentSortField={sortField}
                        currentSortDirection={sortDirection}
                        onSortChange={handleSortChange}
                      />
                    </th>
                    <th className="py-3 px-3 text-center">
                      <ExcelColumnFilter
                        title="Rank"
                        columnKey="rank"
                        distinctValues={distinctRanks}
                        selectedValues={columnFilters.rank}
                        onFilterChange={(s) => setColumnFilters((p) => ({ ...p, rank: s }))}
                        currentSortField={sortField}
                        currentSortDirection={sortDirection}
                        onSortChange={handleSortChange}
                      />
                    </th>
                    <th className="py-3 px-3 text-right">Landed Total</th>
                    <th className="py-3 px-3 text-center">Lead Time</th>
                    <th className="py-3 px-3 text-center">
                      <ExcelColumnFilter
                        title="Linked PO"
                        columnKey="linkedPoNumber"
                        distinctValues={distinctLinkedPos}
                        selectedValues={columnFilters.linkedPoNumber}
                        onFilterChange={(s) => setColumnFilters((p) => ({ ...p, linkedPoNumber: s }))}
                        currentSortField={sortField}
                        currentSortDirection={sortDirection}
                        onSortChange={handleSortChange}
                      />
                    </th>
                    <th className="py-3 px-3 text-center">
                      <ExcelColumnFilter
                        title="Status"
                        columnKey="status"
                        distinctValues={distinctStatuses}
                        selectedValues={columnFilters.status}
                        onFilterChange={(s) => setColumnFilters((p) => ({ ...p, status: s }))}
                        currentSortField={sortField}
                        currentSortDirection={sortDirection}
                        onSortChange={handleSortChange}
                      />
                    </th>
                    <th className="py-3 px-3">
                      <ExcelColumnFilter
                        title="Created By"
                        columnKey="createdByName"
                        distinctValues={distinctCreatedBy}
                        selectedValues={columnFilters.createdByName}
                        onFilterChange={(s) => setColumnFilters((p) => ({ ...p, createdByName: s }))}
                        currentSortField={sortField}
                        currentSortDirection={sortDirection}
                        onSortChange={handleSortChange}
                      />
                    </th>
                    <th className="py-3 px-3">
                      <ExcelColumnFilter
                        title="Edited By"
                        columnKey="updatedByName"
                        distinctValues={distinctUpdatedBy}
                        selectedValues={columnFilters.updatedByName}
                        onFilterChange={(s) => setColumnFilters((p) => ({ ...p, updatedByName: s }))}
                        currentSortField={sortField}
                        currentSortDirection={sortDirection}
                        onSortChange={handleSortChange}
                      />
                    </th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {isLoading ? (
                    <tr>
                      <td colSpan={13} className="py-12 text-center text-slate-400">
                        Loading inward vendor quotations...
                      </td>
                    </tr>
                  ) : filteredQuotes.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="py-12 text-center text-slate-400">
                        <div className="max-w-sm mx-auto space-y-2">
                          <FileSpreadsheet size={32} className="mx-auto text-slate-300" />
                          <p className="text-xs font-bold text-slate-700">No inward quotations recorded yet.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredQuotes.map((q, idx) => {
                      const cust = resolveCustomerForQuote(q);
                      const policy = evaluateQuotePolicy(q);
                      return (
                        <tr
                          key={q.id || idx}
                          className="hover:bg-slate-50/70 transition-colors group cursor-pointer"
                          onClick={() => setSelectedQuoteForPreview(q)}
                        >
                          <td className="py-3 px-3 text-center font-mono text-slate-400 text-[11px]">{idx + 1}</td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedQuoteForPreview(q);
                              }}
                              className="font-mono font-bold text-orange-600 hover:underline cursor-pointer text-left"
                            >
                              {q.quoteNumber}
                            </button>
                            {q.vendorQuoteRef && (
                              <div className="text-[10px] font-mono text-slate-400">Ref: {q.vendorQuoteRef}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {q.rfqNumber ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCompareRfq(q.rfqNumber.toUpperCase());
                                  setActiveView('COMPARE');
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 font-mono font-bold text-[11px] hover:bg-sky-100 cursor-pointer"
                                title="Open L1/L2/L3 Comparison for this RFQ"
                              >
                                <Scale size={10} />
                                {q.rfqNumber}
                              </button>
                            ) : (
                              <span className="text-slate-400 text-[11px]">Standalone</span>
                            )}
                            {q.projectId && (
                              <div className="text-[10px] font-mono text-slate-400 mt-0.5">{q.projectId}</div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            {cust.code || cust.name ? (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {cust.code && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold">
                                    {cust.code}
                                  </span>
                                )}
                                <span className="font-semibold text-slate-800">{cust.name}</span>
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-900">{q.vendorName}</div>
                            {q.vendorCode && (
                              <div className="text-[10px] font-mono text-slate-400">{q.vendorCode}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">{getRankBadge(q)}</td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="font-mono font-extrabold text-slate-900">
                              {formatCurrency(q.quotedAmount)}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              Incl. {q.gstPercent ?? 18}% GST
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-semibold text-slate-700 whitespace-nowrap">
                            {q.leadTimeDays}d
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            {q.linkedPoNumber ? (
                              <Link
                                href="/purchase/orders"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold text-[11px] hover:bg-emerald-100"
                                title="View in Purchase Orders"
                              >
                                <ShoppingCart size={10} />
                                {q.linkedPoNumber}
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPoSourceQuote(q)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-[11px] font-bold transition-colors cursor-pointer"
                                title="Generate Purchase Order from this quotation"
                              >
                                <ShoppingCart size={11} />
                                <span>Generate PO</span>
                              </button>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">{getStatusBadge(q.status)}</td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-800 text-xs">{q.createdByName || 'System'}</div>
                            <div className="text-[10px] font-mono text-slate-400">{formatDateTime(q.createdAt)}</div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-800 text-xs">
                              {q.updatedByName || q.createdByName || 'System'}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400">
                              {formatDateTime(q.updatedAt || q.createdAt)}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setSelectedQuoteForPreview(q)}
                                className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer shadow-2xs"
                                title="Preview Quotation Dossier"
                              >
                                <Eye size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(q)}
                                disabled={!policy.canEdit}
                                className={`p-1.5 rounded-xl border transition-colors shadow-2xs ${
                                  policy.canEdit
                                    ? 'border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-700 cursor-pointer'
                                    : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                                }`}
                                title={policy.editTooltip}
                              >
                                {policy.canEdit ? <Edit2 size={13} /> : <Lock size={12} />}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!policy.canDelete) {
                                    showToast(policy.deleteTooltip, 'error');
                                    return;
                                  }
                                  setDeleteConfirmQuote(q);
                                }}
                                disabled={!policy.canDelete}
                                className={`p-1.5 rounded-xl border transition-colors shadow-2xs ${
                                  policy.canDelete
                                    ? 'border-red-200 bg-red-50/70 hover:bg-red-100 text-red-600 cursor-pointer'
                                    : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                                }`}
                                title={policy.deleteTooltip}
                              >
                                {policy.canDelete ? <Trash2 size={13} /> : <Lock size={12} />}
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
        </>
      )}

      {/* VIEW 2: L1 / L2 / L3 COMMERCIAL COMPARISON MATRIX */}
      {activeView === 'COMPARE' && (
        <div className="space-y-4">
          {/* RFQ Selector Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex-1 max-w-2xl">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Select Outward RFQ for L1 / L2 / L3 Comparison
              </label>
              <SmartSelect
                value={activeCompareRfqNumber}
                onChange={(e) => setSelectedCompareRfq(e.target.value)}
                placeholder="Choose an RFQ with vendor quotations..."
                className="w-full"
              >
                {comparableRfqs.length === 0 ? (
                  <option value="">No RFQs have received quotations yet</option>
                ) : (
                  comparableRfqs.map((r) => (
                    <option key={r.rfqNumber} value={r.rfqNumber}>
                      {r.rfqNumber} • {r.title}
                      {r.customerCode || r.customerName
                        ? ` — ${formatCustomerLabel(r.customerCode, r.customerName)}`
                        : ''}
                      {` (${r.count} Quote${r.count > 1 ? 's' : ''})`}
                    </option>
                  ))
                )}
              </SmartSelect>
            </div>

            {activeCompareRfqMeta && (
              <div className="flex items-center gap-3 flex-wrap">
                {(activeCompareRfqMeta.customerCode || activeCompareRfqMeta.customerName) && (
                  <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center gap-1.5">
                    <Users size={13} className="text-slate-400" />
                    {activeCompareRfqMeta.customerCode && (
                      <span className="px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold">
                        {activeCompareRfqMeta.customerCode}
                      </span>
                    )}
                    <span className="font-bold text-slate-800">{activeCompareRfqMeta.customerName}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenCreateModal(activeCompareRfqNumber)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100 cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Add Vendor Quote</span>
                </button>
              </div>
            )}
          </div>

          {compareQuotes.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <Scale size={36} className="mx-auto text-slate-300" />
              <p className="text-sm font-bold text-slate-800">No vendor quotations linked to an RFQ yet</p>
              <button
                type="button"
                onClick={() => handleOpenCreateModal('')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-orange-500 hover:bg-orange-600 text-white cursor-pointer"
              >
                <Plus size={14} />
                <span>Record First Vendor Quotation</span>
              </button>
            </div>
          ) : (
            <>
              {/* L1 / L2 / L3 Ranking Podium Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {compareQuotes.map((q, idx) => {
                  const rank = idx + 1;
                  const l1Amt = Number(compareQuotes[0]?.quotedAmount) || 0;
                  const highestAmt = Number(compareQuotes[compareQuotes.length - 1]?.quotedAmount) || 0;
                  const amt = Number(q.quotedAmount) || 0;
                  const deltaVsL1 = Math.max(0, amt - l1Amt);
                  const deltaPct = l1Amt > 0 ? (deltaVsL1 / l1Amt) * 100 : 0;
                  const savingsVsHigh = Math.max(0, highestAmt - amt);
                  const isL1 = rank === 1;
                  const isAwarded = q.status === 'ACCEPTED_L1';

                  return (
                    <div
                      key={q.id}
                      className={`rounded-2xl border p-5 bg-white shadow-xs flex flex-col justify-between gap-4 transition-all ${
                        isL1
                          ? 'border-emerald-300 ring-2 ring-emerald-500/15'
                          : rank === 2
                          ? 'border-amber-200'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-1 rounded-xl text-xs font-extrabold font-mono ${
                                isL1
                                  ? 'bg-emerald-600 text-white'
                                  : rank === 2
                                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}
                            >
                              L{rank}
                            </span>
                            <div>
                              <div className="text-sm font-extrabold text-slate-900">{q.vendorName}</div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {q.quoteNumber}
                                {q.vendorCode ? ` • ${q.vendorCode}` : ''}
                              </div>
                            </div>
                          </div>
                          {getStatusBadge(q.status)}
                        </div>

                        <div
                          className={`p-3.5 rounded-xl border ${
                            isL1 ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="text-[10px] font-bold uppercase text-slate-500">Landed Grand Total</div>
                          <div
                            className={`text-2xl font-extrabold font-mono mt-0.5 ${
                              isL1 ? 'text-emerald-700' : 'text-slate-900'
                            }`}
                          >
                            {formatCurrency(amt)}
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-[11px]">
                            {isL1 && compareQuotes.length > 1 ? (
                              <span className="font-bold text-emerald-700 inline-flex items-center gap-1">
                                <TrendingDown size={12} /> Saves {formatCurrency(savingsVsHigh)} vs highest
                              </span>
                            ) : !isL1 ? (
                              <span className="font-bold text-amber-700 font-mono">
                                +{formatCurrency(deltaVsL1)} (+{deltaPct.toFixed(1)}% vs L1)
                              </span>
                            ) : (
                              <span className="text-slate-500">Only quote received so far</span>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-[11px]">
                          <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="text-[9px] uppercase font-bold text-slate-400">Lead Time</div>
                            <div className="font-mono font-bold text-slate-900 mt-0.5">{q.leadTimeDays} Days</div>
                          </div>
                          <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="text-[9px] uppercase font-bold text-slate-400">GST</div>
                            <div className="font-mono font-bold text-slate-900 mt-0.5">{q.gstPercent ?? 18}%</div>
                          </div>
                          <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="text-[9px] uppercase font-bold text-slate-400">Terms</div>
                            <div className="font-bold text-slate-800 mt-0.5 truncate" title={q.paymentTerms}>
                              {q.paymentTerms}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedQuoteForPreview(q)}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                          >
                            Preview
                          </button>
                          {q.attachmentUrl && (
                            <a
                              href={q.attachmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-bold text-sky-700"
                            >
                              <ExternalLink size={11} />
                              <span>PDF</span>
                            </a>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap justify-end">
                          {q.linkedPoNumber ? (
                            <Link
                              href="/purchase/orders"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-[11px] font-extrabold hover:bg-emerald-100"
                            >
                              <ShoppingCart size={12} />
                              <span>{q.linkedPoNumber}</span>
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPoSourceQuote(q)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs cursor-pointer"
                            >
                              <ShoppingCart size={12} />
                              <span>Generate PO</span>
                            </button>
                          )}

                          {isAwarded ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-extrabold">
                              <CheckCircle2 size={12} /> L1
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isAwarding}
                              onClick={() => handleAwardL1(q)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50 ${
                                isL1
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                              }`}
                            >
                              <Award size={12} />
                              <span>Accept L1</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Side-by-Side Item-by-Item Commercial Comparison Matrix */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                    Item-by-Item Commercial Comparison Matrix ({compareItemRows.length} Items)
                  </h4>
                  <span className="text-[11px] font-semibold text-emerald-700">
                    Lowest unit rate per item highlighted in Emerald
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-600">
                        <th className="py-3 px-3 w-9 text-center">#</th>
                        <th className="py-3 px-3 min-w-[210px]">Item Name &amp; Rev</th>
                        <th className="py-3 px-3 text-right w-20">Qty</th>
                        <th className="py-3 px-3 text-center w-16">UOM</th>
                        {compareQuotes.map((q, idx) => (
                          <th
                            key={q.id}
                            className={`py-3 px-3 text-right min-w-[175px] border-l border-slate-200 ${
                              idx === 0 ? 'bg-emerald-50/60 text-emerald-900' : ''
                            }`}
                          >
                            <div className="flex items-center justify-end gap-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] ${
                                  idx === 0 ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                L{idx + 1}
                              </span>
                              <span className="truncate max-w-[130px]">{q.vendorName}</span>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {compareItemRows.map((row, rIdx) => {
                        const ratesForRow = compareQuotes.map((q) => {
                          const match = (Array.isArray(q.items) ? q.items : []).find(
                            (it: any) =>
                              `${String(it.itemCode || it.itemName || '').trim().toUpperCase()}__${String(
                                it.revision || ''
                              )
                                .trim()
                                .toUpperCase()}` === row.key
                          );
                          return match ? { rate: Number(match.unitRate) || 0, total: Number(match.total) || 0 } : null;
                        });
                        const positiveRates = ratesForRow.filter((r) => r && r.rate > 0).map((r) => r!.rate);
                        const minRate = positiveRates.length > 0 ? Math.min(...positiveRates) : null;

                        return (
                          <tr key={row.key} className="hover:bg-slate-50/50">
                            <td className="py-2.5 px-3 text-center font-mono text-slate-400">{rIdx + 1}</td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-900">
                                {row.itemName}
                                {row.revision && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 font-mono text-[9px]">
                                    {row.revision}
                                  </span>
                                )}
                              </div>
                              {row.description && row.description !== row.itemName && (
                                <div className="text-[10px] text-slate-500 truncate max-w-xs">{row.description}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">{row.qty}</td>
                            <td className="py-2.5 px-3 text-center font-mono text-slate-500">{row.uom}</td>
                            {ratesForRow.map((cell, cIdx) => {
                              const isLowestItem = minRate !== null && cell && cell.rate === minRate;
                              return (
                                <td
                                  key={compareQuotes[cIdx].id}
                                  className={`py-2.5 px-3 text-right border-l border-slate-100 font-mono ${
                                    isLowestItem ? 'bg-emerald-50/70' : ''
                                  }`}
                                >
                                  {cell && cell.rate > 0 ? (
                                    <div>
                                      <div
                                        className={`font-bold ${
                                          isLowestItem ? 'text-emerald-800' : 'text-slate-900'
                                        }`}
                                      >
                                        {formatCurrency(cell.rate)}
                                        {isLowestItem && (
                                          <span className="ml-1 px-1 py-0.2 rounded-sm bg-emerald-600 text-white text-[8px] uppercase">
                                            Best
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[10px] text-slate-500">
                                        Total: {formatCurrency(cell.total)}
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}

                      {/* Summary Footer Rows */}
                      <tr className="bg-slate-50/80 font-semibold border-t-2 border-slate-200">
                        <td colSpan={4} className="py-2.5 px-3 text-right text-slate-600 uppercase text-[10px] font-bold">
                          Items Subtotal
                        </td>
                        {compareQuotes.map((q) => (
                          <td key={q.id} className="py-2.5 px-3 text-right font-mono border-l border-slate-200">
                            {formatCurrency(q.subtotalAmount)}
                          </td>
                        ))}
                      </tr>
                      <tr className="bg-slate-50/50">
                        <td colSpan={4} className="py-2 px-3 text-right text-slate-600 uppercase text-[10px] font-bold">
                          Freight / Packing
                        </td>
                        {compareQuotes.map((q) => (
                          <td key={q.id} className="py-2 px-3 text-right font-mono border-l border-slate-200">
                            {formatCurrency(q.freightCharges)}
                          </td>
                        ))}
                      </tr>
                      <tr className="bg-slate-50/50">
                        <td colSpan={4} className="py-2 px-3 text-right text-slate-600 uppercase text-[10px] font-bold">
                          GST (%)
                        </td>
                        {compareQuotes.map((q) => (
                          <td key={q.id} className="py-2 px-3 text-right font-mono border-l border-slate-200">
                            {q.gstPercent ?? 18}%
                          </td>
                        ))}
                      </tr>
                      <tr className="bg-slate-100/90 border-t border-slate-300">
                        <td
                          colSpan={4}
                          className="py-3 px-3 text-right text-slate-900 uppercase text-xs font-extrabold"
                        >
                          Landed Grand Total (L1 / L2 / L3 Basis)
                        </td>
                        {compareQuotes.map((q, idx) => (
                          <td
                            key={q.id}
                            className={`py-3 px-3 text-right font-mono text-sm font-extrabold border-l border-slate-200 ${
                              idx === 0 ? 'bg-emerald-100/70 text-emerald-900' : 'text-slate-900'
                            }`}
                          >
                            {formatCurrency(q.quotedAmount)}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* PREVIEW QUOTATION DOSSIER MODAL */}
      {selectedQuoteForPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[94vw] xl:max-w-6xl 2xl:max-w-7xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <FileSpreadsheet size={18} />
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-slate-900 text-base font-extrabold tracking-tight font-mono">
                    {selectedQuoteForPreview.quoteNumber}
                  </h3>
                  {getRankBadge(selectedQuoteForPreview)}
                  {getStatusBadge(selectedQuoteForPreview.status)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQuoteForPreview(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
              {/* Top Info Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="text-[10px] font-extrabold uppercase text-slate-400">RFQ &amp; Customer</div>
                  <div className="font-mono font-bold text-slate-900">
                    RFQ: {selectedQuoteForPreview.rfqNumber || 'Standalone'}
                  </div>
                  {selectedQuoteForPreview.projectId && (
                    <div className="font-mono text-slate-600">WO: {selectedQuoteForPreview.projectId}</div>
                  )}
                  {(() => {
                    const cust = resolveCustomerForQuote(selectedQuoteForPreview);
                    return cust.code || cust.name ? (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        {cust.code && (
                          <span className="px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold">
                            {cust.code}
                          </span>
                        )}
                        <span className="font-bold text-slate-800">{cust.name}</span>
                      </div>
                    ) : null;
                  })()}
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="text-[10px] font-extrabold uppercase text-slate-400">Vendor Details</div>
                  <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Building2 size={13} className="text-orange-600" />
                    <span>{selectedQuoteForPreview.vendorName}</span>
                  </div>
                  {selectedQuoteForPreview.vendorCode && (
                    <div className="font-mono text-slate-500">{selectedQuoteForPreview.vendorCode}</div>
                  )}
                  {selectedQuoteForPreview.vendorQuoteRef && (
                    <div className="font-mono text-slate-600">Vendor Ref: {selectedQuoteForPreview.vendorQuoteRef}</div>
                  )}
                  <div className="text-slate-600">
                    Lead Time: <strong>{selectedQuoteForPreview.leadTimeDays} Days</strong> •{' '}
                    {selectedQuoteForPreview.paymentTerms}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                  <div className="text-[10px] font-extrabold uppercase text-emerald-700">Landed Valuation</div>
                  <div className="text-2xl font-extrabold font-mono text-emerald-800">
                    {formatCurrency(selectedQuoteForPreview.quotedAmount)}
                  </div>
                  <div className="text-[11px] font-mono text-emerald-900/80">
                    Subtotal: {formatCurrency(selectedQuoteForPreview.subtotalAmount)} • Freight:{' '}
                    {formatCurrency(selectedQuoteForPreview.freightCharges)} • GST:{' '}
                    {selectedQuoteForPreview.gstPercent ?? 18}%
                  </div>
                </div>
              </div>

              {/* Vendor Quotation PDF Card */}
              {selectedQuoteForPreview.attachmentUrl && (
                <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-white border border-sky-200 text-sky-600 flex items-center justify-center shrink-0">
                      <FileText size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-bold text-sky-700">Vendor Quotation Document</div>
                      <div className="font-bold text-slate-900 truncate">
                        {selectedQuoteForPreview.attachmentName || 'Vendor_Quotation.pdf'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={selectedQuoteForPreview.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-sky-200 hover:bg-sky-100 text-sky-700 font-bold text-xs"
                    >
                      <ExternalLink size={13} />
                      <span>See PDF</span>
                    </a>
                    <a
                      href={selectedQuoteForPreview.attachmentUrl}
                      download={selectedQuoteForPreview.attachmentName || `${selectedQuoteForPreview.quoteNumber}.pdf`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs"
                    >
                      <Download size={13} />
                      <span>Download PDF</span>
                    </a>
                  </div>
                </div>
              )}

              {/* Line Items Pricing Table */}
              {Array.isArray(selectedQuoteForPreview.items) && selectedQuoteForPreview.items.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500">
                      <tr>
                        <th className="py-2.5 px-3 w-10 text-center">#</th>
                        <th className="py-2.5 px-3">Item Name</th>
                        <th className="py-2.5 px-3">Description</th>
                        <th className="py-2.5 px-3 text-right">Qty</th>
                        <th className="py-2.5 px-3 text-center">UOM</th>
                        <th className="py-2.5 px-3 text-right">Unit Rate (₹)</th>
                        <th className="py-2.5 px-3 text-right">Line Total (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedQuoteForPreview.items.map((it, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="py-2 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                          <td className="py-2 px-3 font-bold text-slate-900">
                            {it.itemName || it.itemCode}
                            {it.revision && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[9px]">
                                {it.revision}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-slate-600">{it.description || '—'}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">{it.qty}</td>
                          <td className="py-2 px-3 text-center font-mono text-slate-500">{it.uom || 'Nos'}</td>
                          <td className="py-2 px-3 text-right font-mono text-slate-800">
                            {formatCurrency(it.unitRate)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                            {formatCurrency(it.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {selectedQuoteForPreview.notes && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Commercial Remarks</div>
                  <div className="text-slate-700 whitespace-pre-wrap">{selectedQuoteForPreview.notes}</div>
                </div>
              )}

              {/* Universal Audit Trail */}
              <div className="border-t border-slate-200 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                    <CheckCircle2 size={15} />
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-slate-400">Created By</p>
                    <p className="text-xs font-bold text-slate-800">
                      {selectedQuoteForPreview.createdByName || 'System'}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {formatDateTime(selectedQuoteForPreview.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                    <Calendar size={15} />
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-slate-400">Last Updated By</p>
                    <p className="text-xs font-bold text-slate-800">
                      {selectedQuoteForPreview.updatedByName || selectedQuoteForPreview.createdByName || 'System'}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {formatDateTime(selectedQuoteForPreview.updatedAt || selectedQuoteForPreview.createdAt)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                {(() => {
                  const policy = evaluateQuotePolicy(selectedQuoteForPreview);
                  return (
                    <button
                      type="button"
                      disabled={!policy.canEdit}
                      onClick={() => {
                        const target = selectedQuoteForPreview;
                        setSelectedQuoteForPreview(null);
                        handleOpenEditModal(target);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition-all ${
                        policy.canEdit
                          ? 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 cursor-pointer'
                          : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-70'
                      }`}
                      title={policy.editTooltip}
                    >
                      {policy.canEdit ? <Edit2 size={13} /> : <Lock size={13} />}
                      <span>{policy.canEdit ? 'Edit Quotation' : 'Edit Locked'}</span>
                    </button>
                  );
                })()}
                {selectedQuoteForPreview.rfqNumber && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCompareRfq(selectedQuoteForPreview.rfqNumber.toUpperCase());
                      setSelectedQuoteForPreview(null);
                      setActiveView('COMPARE');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 cursor-pointer"
                  >
                    <Scale size={13} />
                    <span>Compare L1 / L2 / L3</span>
                  </button>
                )}
                {selectedQuoteForPreview.linkedPoNumber ? (
                  <Link
                    href="/purchase/orders"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono hover:bg-emerald-100"
                  >
                    <ShoppingCart size={13} />
                    <span>Linked PO: {selectedQuoteForPreview.linkedPoNumber}</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedQuoteForPreview;
                      setSelectedQuoteForPreview(null);
                      setPoSourceQuote(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-xs shadow-orange-500/20 cursor-pointer"
                  >
                    <ShoppingCart size={13} />
                    <span>Generate PO</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedQuoteForPreview(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RECORD / EDIT INWARD QUOTATION MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[96vw] xl:max-w-[1520px] 2xl:max-w-[1680px] max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <FileSpreadsheet size={18} />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                  {editingQuote ? `Edit Inward Quotation — ${editingQuote.quoteNumber}` : 'Record Inward Vendor Quotation'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingQuote(null);
                  setIsModalOpen(false);
                }}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveQuotation} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 pb-36 space-y-5 overflow-y-auto flex-1">
                {/* 1. RFQ, Customer & Vendor Linking */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-4">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Linked Outward RFQ
                    </label>
                    <SmartSelect
                      value={formData.rfqNumber}
                      onChange={(e) => handleSelectRfqInForm(e.target.value)}
                      placeholder="Select Outward RFQ..."
                      className="w-full"
                    >
                      <option value="">Standalone Quotation (No RFQ)</option>
                      {rfqs.map((r: any) => {
                        const proj = findProjectByCode(r.projectId);
                        const custText = proj ? formatCustomerLabel(proj.customerCode, proj.customerName) : '';
                        return (
                          <option key={r.id || r.rfqNumber} value={r.rfqNumber}>
                            {r.rfqNumber} — {r.title}
                            {custText ? ` • ${custText}` : ''}
                          </option>
                        );
                      })}
                    </SmartSelect>
                  </div>

                  <div className="md:col-span-4">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Customer (Auto-Linked from RFQ / Selectable)
                    </label>
                    <SmartSelect
                      value={formData.customerCode || formData.customerName}
                      onChange={(e) => {
                        const val = e.target.value;
                        const found = customers.find(
                          (c: any) => c.customerCode === val || c.companyName === val
                        );
                        setFormData((prev) => ({
                          ...prev,
                          customerId: found?.id || '',
                          customerCode: found?.customerCode || '',
                          customerName: found?.companyName || val
                        }));
                      }}
                      placeholder="Select Customer..."
                      className="w-full"
                    >
                      <option value="">No specific customer</option>
                      {customers.map((c: any) => (
                        <option key={c.id} value={c.customerCode || c.companyName}>
                          {formatCustomerLabel(c.customerCode, c.companyName)}
                        </option>
                      ))}
                    </SmartSelect>
                  </div>

                  <div className="md:col-span-4">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Supplier / Vendor <span className="text-red-500">*</span>
                    </label>
                    <SmartSelect
                      value={formData.vendorId || formData.vendorName}
                      onChange={(e) => {
                        const val = e.target.value;
                        const found = vendors.find((v: any) => v.id === val || v.name === val);
                        setFormData((prev) => ({
                          ...prev,
                          vendorId: found?.id || '',
                          vendorCode: found?.vendorCode || '',
                          vendorName: found?.name || val,
                          paymentTerms: found?.paymentTerm || prev.paymentTerms
                        }));
                      }}
                      placeholder="Select Vendor..."
                      className="w-full"
                    >
                      <option value="">Select Approved Vendor...</option>
                      {sortedVendorsForForm.map((v: any) => {
                        const isInvited = invitedVendorIdsForForm.has(v.id);
                        return (
                          <option key={v.id} value={v.id}>
                            {isInvited ? '[Invited] ' : ''}
                            {v.vendorCode ? `${v.vendorCode} — ` : ''}
                            {v.name}
                          </option>
                        );
                      })}
                    </SmartSelect>
                  </div>
                </div>

                {/* 2. Commercial Terms & PDF Upload */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Vendor Quote Ref</label>
                    <input
                      type="text"
                      placeholder="Vendor quote no."
                      value={formData.vendorQuoteRef}
                      onChange={(e) => setFormData({ ...formData, vendorQuoteRef: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-orange-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Received Date</label>
                    <input
                      type="date"
                      value={formData.receivedDate}
                      onChange={(e) => setFormData({ ...formData, receivedDate: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-orange-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Lead Time (Days)</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.leadTimeDays}
                      onChange={(e) => setFormData({ ...formData, leadTimeDays: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-orange-500 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Payment Terms</label>
                    <SmartSelect
                      value={formData.paymentTerms}
                      onChange={(e) => setFormData({ ...formData, paymentTerms: e.target.value })}
                      className="w-full"
                    >
                      {PAYMENT_TERMS_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </SmartSelect>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Freight / Packing (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={formData.freightCharges}
                      onChange={(e) => setFormData({ ...formData, freightCharges: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-orange-500 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">GST (%)</label>
                    <SmartSelect
                      value={formData.gstPercent}
                      onChange={(e) => setFormData({ ...formData, gstPercent: e.target.value })}
                      className="w-full"
                    >
                      {GST_OPTIONS.map((g) => (
                        <option key={g} value={String(g)}>
                          {g}% GST
                        </option>
                      ))}
                    </SmartSelect>
                  </div>
                </div>

                {/* 3. Item-Wise Pricing Schedule */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      Quoted Line Items ({formData.items.length})
                    </span>
                    {formData.rfqNumber && (
                      <button
                        type="button"
                        onClick={() => handleSelectRfqInForm(formData.rfqNumber, true)}
                        className="text-[11px] font-bold text-orange-600 hover:text-orange-700 cursor-pointer"
                      >
                        Reload Items from {formData.rfqNumber}
                      </button>
                    )}
                  </div>

                  {/* Manual / Extra Item Adder */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        placeholder="Item Name / Code"
                        value={newItemName}
                        onChange={(e) => setNewItemName(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:border-orange-500"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        placeholder="Description"
                        value={newItemDesc}
                        onChange={(e) => setNewItemDesc(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:border-orange-500"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min="1"
                        placeholder="Qty"
                        value={newItemQty}
                        onChange={(e) => setNewItemQty(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:border-orange-500 font-mono font-bold"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Unit Rate (₹)"
                        value={newItemRate}
                        onChange={(e) => setNewItemRate(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:border-orange-500 font-mono font-bold"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-center gap-1">
                      <SmartSelect
                        value={newItemUom}
                        onChange={(e) => setNewItemUom(e.target.value)}
                        className="flex-1"
                      >
                        <option value="Nos">Nos</option>
                        <option value="Kg">Kg</option>
                        <option value="Set">Set</option>
                        <option value="Mtr">Mtr</option>
                      </SmartSelect>
                      <button
                        type="button"
                        onClick={handleAddManualLineItem}
                        disabled={!newItemName.trim()}
                        className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white font-bold rounded-lg text-xs cursor-pointer shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  </div>

                  {formData.items.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                      Select an Outward RFQ above to auto-load its items, or add items manually.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500 sticky top-0">
                          <tr>
                            <th className="py-2 px-3 w-9 text-center">#</th>
                            <th className="py-2 px-3">Item Name</th>
                            <th className="py-2 px-3">Description</th>
                            <th className="py-2 px-3 text-right w-24">Qty</th>
                            <th className="py-2 px-3 text-center w-16">UOM</th>
                            <th className="py-2 px-3 text-right w-32">Unit Rate (₹)</th>
                            <th className="py-2 px-3 text-right w-32">Line Total (₹)</th>
                            <th className="py-2 px-3 w-10"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {formData.items.map((it, idx) => (
                            <tr key={`${it.itemCode}-${idx}`} className="hover:bg-slate-50/50">
                              <td className="py-2 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                              <td className="py-2 px-3 font-bold text-slate-900">
                                {it.itemName || it.itemCode}
                                {it.revision && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[9px]">
                                    {it.revision}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-slate-600">{it.description || '—'}</td>
                              <td className="py-2 px-3 text-right">
                                <input
                                  type="number"
                                  min="1"
                                  step="any"
                                  value={it.qty}
                                  onChange={(e) =>
                                    handleUpdateLineItem(idx, { qty: Math.max(0, parseFloat(e.target.value) || 0) })
                                  }
                                  className="w-20 px-2 py-1 text-right text-xs font-mono font-bold rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-orange-500 focus:outline-hidden"
                                />
                              </td>
                              <td className="py-2 px-3 text-center font-mono text-slate-500">{it.uom}</td>
                              <td className="py-2 px-3 text-right">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={it.unitRate}
                                  onChange={(e) =>
                                    handleUpdateLineItem(idx, {
                                      unitRate: Math.max(0, parseFloat(e.target.value) || 0)
                                    })
                                  }
                                  className="w-28 px-2 py-1 text-right text-xs font-mono font-bold rounded-lg border border-orange-200 bg-orange-50/40 focus:bg-white focus:border-orange-500 focus:outline-hidden"
                                />
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-extrabold text-slate-900">
                                {formatCurrency(it.total)}
                              </td>
                              <td className="py-2 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveLineItem(idx)}
                                  className="text-slate-400 hover:text-red-600 p-1 rounded-lg hover:bg-red-50 cursor-pointer"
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

                  {/* Live Totals Bar */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Items Subtotal</div>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">
                        {formatCurrency(formFinancials.itemsSubtotal)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Freight / Packing</div>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">
                        {formatCurrency(formFinancials.freight)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        GST ({formFinancials.gstPct}%)
                      </div>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">
                        {formatCurrency(formFinancials.gstAmount)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                      <div className="text-[10px] font-bold uppercase text-emerald-700">Landed Grand Total</div>
                      <div className="font-mono font-extrabold text-emerald-800 text-base mt-0.5">
                        {formatCurrency(formFinancials.landedTotal)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Optional Vendor Quotation PDF Upload + Remarks */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                    <label className="block text-xs font-bold text-slate-800">
                      Vendor Quotation PDF / Scan (Optional)
                    </label>
                    {formData.attachmentUrl ? (
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-sky-200">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText size={15} className="text-sky-600 shrink-0" />
                          <span className="text-xs font-bold text-slate-800 truncate">
                            {formData.attachmentName || 'Uploaded Quotation PDF'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={formData.attachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-bold text-sky-700 hover:underline"
                          >
                            See PDF
                          </a>
                          <button
                            type="button"
                            onClick={() => setFormData((prev) => ({ ...prev, attachmentUrl: '', attachmentName: '' }))}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-300 bg-white hover:border-orange-400 cursor-pointer text-xs font-bold text-slate-600">
                        <Upload size={14} className="text-orange-500" />
                        <span>{isUploadingPdf ? 'Uploading PDF...' : 'Upload Vendor Quote PDF'}</span>
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          className="hidden"
                          disabled={isUploadingPdf}
                          onChange={(e) => handleUploadQuotePdf(e.target.files?.[0] || null)}
                        />
                      </label>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">Commercial Remarks (Optional)</label>
                    <textarea
                      rows={3}
                      placeholder="Warranty, validity, delivery terms, or special notes..."
                      value={formData.notes}
                      onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-orange-500"
                    />
                  </div>
                </div>
              </div>

              {/* Sticky Footer */}
              <div className="px-6 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0">
                <div className="text-xs text-slate-600 font-medium">
                  Landed Total:{' '}
                  <strong className="font-mono text-emerald-700">{formatCurrency(formFinancials.landedTotal)}</strong>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingQuote(null);
                      setIsModalOpen(false);
                    }}
                    className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCreating || isUpdating || isUploadingPdf}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-xs shadow-orange-500/20 cursor-pointer disabled:opacity-50"
                  >
                    <IndianRupee size={13} />
                    <span>
                      {editingQuote
                        ? isUpdating
                          ? 'Saving...'
                          : 'Save Changes'
                        : isCreating
                        ? 'Saving...'
                        : 'Save Inward Quotation'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION DIALOG */}
      {deleteConfirmQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Trash2 size={18} />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">Delete Inward Quotation?</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirmQuote(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6 text-xs text-slate-600">
              Delete <strong className="font-mono text-slate-900">{deleteConfirmQuote.quoteNumber}</strong> from{' '}
              <strong className="text-slate-900">{deleteConfirmQuote.vendorName}</strong>? Once removed, you won&apos;t
              be able to recover this record.
            </div>
            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmQuote(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                Keep it
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteQuote}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Yes, delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GENERATE OUTWARD PURCHASE ORDER FROM QUOTATION MODAL */}
      {poSourceQuote && (
        <OutwardPurchaseOrderModal
          isOpen={Boolean(poSourceQuote)}
          onClose={() => setPoSourceQuote(null)}
          initialProjectId={poSourceQuote.projectId || ''}
          initialVendorId={poSourceQuote.vendorId || ''}
          initialVendorName={poSourceQuote.vendorName || ''}
          initialQuotationId={poSourceQuote.id}
          initialQuotationNumber={poSourceQuote.quoteNumber}
          initialFreight={Number(poSourceQuote.freightCharges) || 0}
          initialGstPercent={Number(poSourceQuote.gstPercent ?? 18)}
          initialPaymentTerms={poSourceQuote.paymentTerms || '30 Days Net'}
          initialNotes={
            poSourceQuote.notes ||
            `Generated from Inward Quotation ${poSourceQuote.quoteNumber}${
              poSourceQuote.rfqNumber ? ` (RFQ: ${poSourceQuote.rfqNumber})` : ''
            }`
          }
          initialItems={(Array.isArray(poSourceQuote.items) ? poSourceQuote.items : []).map((it) => {
            const rawCode = String(it.itemCode || '').trim();
            let cleanName = String(it.itemName || rawCode || '').trim();
            let cleanDesc = String(it.description || '').trim();
            if (cleanName.includes(' — ')) {
              const [leftPart, ...rightParts] = cleanName.split(' — ');
              const extractedDesc = rightParts.join(' — ').trim();
              const fullOriginal = cleanName;
              cleanName = leftPart.trim() || rawCode || cleanName;
              if (!cleanDesc || cleanDesc.toLowerCase() === fullOriginal.toLowerCase()) {
                cleanDesc = extractedDesc;
              }
            }
            return {
              itemCode: rawCode || cleanName,
              itemName: cleanName,
              revision: it.revision || '',
              description: cleanDesc,
              uom: it.uom || 'Nos',
              quantity: Number(it.qty) || 1,
              rate: Number(it.unitRate) || 0
            };
          })}
          existingPos={existingPos}
          onPoCreated={(newPo) => {
            const poNum = newPo?.poNumber || '';
            showToast(
              poNum
                ? `All set! Purchase Order ${poNum} generated and linked to ${poSourceQuote.quoteNumber}.`
                : `All set! Purchase Order generated and linked to ${poSourceQuote.quoteNumber}.`,
              'success'
            );
            setPoSourceQuote(null);
          }}
        />
      )}

      {/* FLOATING TOAST */}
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
          <button type="button" onClick={() => setToast(null)} className="ml-1 opacity-60 hover:opacity-100 cursor-pointer">
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
