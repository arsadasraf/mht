'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { printMhHtmlDocument } from '../../../utils/mhPdfEngine';
import {
  Inbox,
  Search,
  Filter,
  Plus,
  Upload,
  Kanban,
  Table as TableIcon,
  Phone,
  Mail,
  Building2,
  Calendar,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  X,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  CheckCheck,
  CreditCard,
  ShieldCheck,
  Clock,
  UserCheck,
  Download,
  Edit,
  Trash2,
  ExternalLink,
  Loader2,
  MapPin,
  Cpu,
  Layers,
  Sparkles,
  Send,
  FileText,
  MessageSquarePlus,
  History,
  ArrowRightLeft,
  Printer,
  Copy,
  Eye,
  RotateCcw,
  Lock,
  Image as ImageIcon,
  ZoomIn,
  Paperclip
} from 'lucide-react';
import { useAppSelector } from '../../../store/hooks';
import {
  useGetLeadsQuery,
  useCreateLeadMutation,
  useUpdateLeadMutation,
  useUpdateLeadStageMutation,
  useAddLeadFollowUpNoteMutation,
  useDeleteLeadMutation,
  useGetCrmMastersQuery,
  useGetQuotationsQuery,
  useCreateQuotationMutation,
  useUpdateQuotationMutation,
  useDeleteQuotationMutation,
  useCreateQuotationRevisionMutation,
  useLazyGetQuotationRevisionsQuery,
  useLazyGetS3PresignedUploadQuery
} from '../api/crmApi';
import ExcelColumnFilter from '../../../components/ui/ExcelColumnFilter';
import TablePagination from '../../../components/ui/TablePagination';
import BulkImportModal from './BulkImportModal';
import {
  CompanyBillingInfo,
  OrderAcceptanceBankDetails,
  OrderAcceptanceSignatory,
  MachineCatalogProduct
} from '../types';
import { resolveCompanyPdfInfo } from '../utils/resolveCompanyPdfInfo';
import SmartSelect from '../../../components/ui/SmartSelect';

interface LeadsInquiryTabProps {
  initialViewMode?: 'table' | 'kanban' | 'quotations';
}

const KANBAN_STAGES = [
  { id: 'NEW', title: 'New Inquiries', color: 'bg-blue-500', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  { id: 'TECHNICAL_REVIEW', title: 'Technical Review', color: 'bg-sky-500', bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200' },
  { id: 'QUOTE_PREPARED', title: 'Quote Sent', color: 'bg-amber-500', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  { id: 'NEGOTIATION', title: 'Negotiation', color: 'bg-purple-500', bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
  { id: 'WON', title: 'PO Received (Won)', color: 'bg-emerald-500', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  { id: 'IN_PRODUCTION', title: 'In Production', color: 'bg-orange-500', bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' },
  { id: 'DISPATCHED', title: 'Dispatched', color: 'bg-teal-600', bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200' },
  { id: 'LOST', title: 'Lost Deals', color: 'bg-slate-400', bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200' }
];

const formatINR = (amt: any) => {
  const num = Number(amt || 0);
  if (num === 0) return '₹ -';
  return `₹ ${num.toLocaleString('en-IN')}`;
};

const formatDateDDMMYYYY = (dateStr: any) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
};

const amountToWordsINR = (num: number): string => {
  if (!num || isNaN(num) || num <= 0) return 'Zero Rupees Only';
  const a = [
    '', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ',
    'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const convertGroup = (n: number): string => {
    let str = '';
    if (n > 99) {
      str += a[Math.floor(n / 100)] + 'Hundred ';
      n %= 100;
    }
    if (n > 19) {
      str += b[Math.floor(n / 10)] + ' ' + a[n % 10];
    } else if (n > 0) {
      str += a[n];
    }
    return str;
  };

  const integerPart = Math.floor(num);
  const crore = Math.floor(integerPart / 10000000);
  const lakh = Math.floor((integerPart % 10000000) / 100000);
  const thousand = Math.floor((integerPart % 100000) / 1000);
  const remainder = integerPart % 1000;

  let words = '';
  if (crore > 0) words += convertGroup(crore) + 'Crore ';
  if (lakh > 0) words += convertGroup(lakh) + 'Lakh ';
  if (thousand > 0) words += convertGroup(thousand) + 'Thousand ';
  if (remainder > 0) words += convertGroup(remainder);

  return `${words.trim()} Rupees Only`;
};

export const DEFAULT_QUOTE_TERMS = {
  priceBasis: 'Ex-Works Bangalore',
  tax: 'GST - 18% Extra',
  delivery: '8 weeks from the date of P.O. along with advance',
  paymentTerms: '50% Advance along with purchase order\n50% Before dispatch',
  installationAndCommissioning: 'Inclusive',
  freight: 'To buyer / At Actuals',
  packaging: 'Inclusive',
  insurance: 'To buyer',
  validity: '30 Days',
  warranty: '12 Months from the date of supply/commissioning'
};

export const DEFAULT_OA_BANK: OrderAcceptanceBankDetails = {
  accountName: 'Machine House Technologies',
  bankName: 'HDFC',
  branch: 'Hulimavu Branch',
  accountNo: '50200017432572',
  ifscCode: 'HDFC0004117',
  gstNo: '29AENPR8339C1ZZ'
};

export const DEFAULT_OA_SIGNATORY: OrderAcceptanceSignatory = {
  forCompany: 'Machine House Technologies',
  signatoryName: 'Roshan M P',
  signatoryPhone: '9845444962',
  companyAddress:
    '#3 Muniyappa Building, Hommadevanahalli, Kempegowda Road, Basavanapura, Gottigere Post, Bangalore – 560083',
  companyPhone: '+91 98454 44962',
  companyEmail: 'marketing@machinehousetechnologies.com',
  companyWebsite: 'www.machinehousewindingtechnologies.com'
};

export default function LeadsInquiryTab({ initialViewMode = 'table' }: LeadsInquiryTabProps) {
  const [viewMode, setViewMode] = useState<'table' | 'kanban' | 'quotations'>(initialViewMode);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSource, setSelectedSource] = useState('');
  const [selectedPriority, setSelectedPriority] = useState('');
  const [selectedStage, setSelectedStage] = useState('');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isAddLeadModalOpen, setIsAddLeadModalOpen] = useState(false);

  // Active Quotation Modal (Create R0, Edit In-Place, or Revise R1, R2...)
  const [activeQuoteModal, setActiveQuoteModal] = useState<{
    isOpen: boolean;
    mode: 'CREATE' | 'EDIT' | 'REVISE';
    lead?: any;
    targetQuote?: any;
  } | null>(null);
  const [deletingQuote, setDeletingQuote] = useState<any | null>(null);
  const [highlightedQuoteId, setHighlightedQuoteId] = useState<string | null>(null);

  // Form State for Quotation
  const [quoteCustomerName, setQuoteCustomerName] = useState('');
  const [quoteCompanyName, setQuoteCompanyName] = useState('');
  const [quoteContactEmail, setQuoteContactEmail] = useState('');
  const [quoteContactPhone, setQuoteContactPhone] = useState('');
  const [quoteBillingAddress, setQuoteBillingAddress] = useState('');
  const [quoteShippingAddress, setQuoteShippingAddress] = useState('');
  const [quoteGstin, setQuoteGstin] = useState('');
  const [quoteMachineModel, setQuoteMachineModel] = useState('');
  const [quoteRevisionNotes, setQuoteRevisionNotes] = useState('');
  const [quoteItems, setQuoteItems] = useState<any[]>([]);

  // Commercial Pricing & Taxation
  const [quotePackingType, setQuotePackingType] = useState<'INCLUDED' | 'PERCENT' | 'FIXED'>('INCLUDED');
  const [quotePackingValue, setQuotePackingValue] = useState<number>(0);
  const [quoteIsPackingGstApplicable, setQuoteIsPackingGstApplicable] = useState(true);
  const [quoteTransportationType, setQuoteTransportationType] = useState<'BUYER_ACTUALS' | 'INCLUDED' | 'FIXED'>('BUYER_ACTUALS');
  const [quoteTransportationValue, setQuoteTransportationValue] = useState<number>(0);
  const [quoteIsTransportationGstApplicable, setQuoteIsTransportationGstApplicable] = useState(true);
  const [quoteGstCategory, setQuoteGstCategory] = useState<'INTRA_STATE' | 'INTER_STATE'>('INTRA_STATE');
  const [quoteTaxRate, setQuoteTaxRate] = useState<number>(18);
  const [quoteIsGstIncluded, setQuoteIsGstIncluded] = useState<boolean>(false);
  const [quoteCurrency, setQuoteCurrency] = useState('INR');

  // Terms & Conditions
  const [quoteDeliveryWeeks, setQuoteDeliveryWeeks] = useState(8);
  const [quotePaymentTerms, setQuotePaymentTerms] = useState(DEFAULT_QUOTE_TERMS.paymentTerms);
  const [quotePriceBasis, setQuotePriceBasis] = useState(DEFAULT_QUOTE_TERMS.priceBasis);
  const [quoteTermsText, setQuoteTermsText] = useState('');
  const [quoteValidUntilDate, setQuoteValidUntilDate] = useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]
  );
  const [quoteValidityDays, setQuoteValidityDays] = useState(30);
  const [quoteWarrantyMonths, setQuoteWarrantyMonths] = useState(12);
  const [quoteInstallation, setQuoteInstallation] = useState('Inclusive');
  const [quoteInsurance, setQuoteInsurance] = useState('To buyer');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [quoteSuccessMsg, setQuoteSuccessMsg] = useState('');
  const [quoteErrorMsg, setQuoteErrorMsg] = useState('');

  // Toast State
  const [toastMsg, setToastMsg] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');
  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMsg(msg);
    setToastType(type);
    setTimeout(() => setToastMsg(''), 4500);
  };

  // Stage Transition Note Modal State
  const [stageTransitionLead, setStageTransitionLead] = useState<any>(null);
  const [targetStage, setTargetStage] = useState('');
  const [transitionNote, setTransitionNote] = useState('');
  const [lossReason, setLossReason] = useState('');

  // Follow-Up Notes & Stage History Modal State
  const [notesModalLead, setNotesModalLead] = useState<any>(null);
  const [newFollowUpNote, setNewFollowUpNote] = useState('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');

  // Quotation Preview & Revision History Modal State
  const [previewQuote, setPreviewQuote] = useState<any>(null);
  const [revisionHistoryList, setRevisionHistoryList] = useState<any[]>([]);

  // Server-Side Pagination & Debounced Search State (Default 50 rows/page)
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [leadPage, setLeadPage] = useState(1);
  const [leadPageSize, setLeadPageSize] = useState(50);
  const [quotePage, setQuotePage] = useState(1);
  const [quotePageSize, setQuotePageSize] = useState(50);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    setLeadPage(1);
  }, [debouncedSearch, selectedSource, selectedPriority, selectedStage, leadPageSize]);

  useEffect(() => {
    setQuotePage(1);
  }, [debouncedSearch, quotePageSize]);

  // API Queries & Mutations
  const {
    data: leadsData,
    isLoading,
    isFetching: isFetchingLeads,
    refetch
  } = useGetLeadsQuery({
    source: selectedSource || undefined,
    priority: selectedPriority || undefined,
    stage: selectedStage || undefined,
    search: debouncedSearch || undefined,
    page: viewMode === 'kanban' ? 1 : leadPage,
    limit: viewMode === 'kanban' ? 200 : leadPageSize
  });

  const {
    data: quotationsData,
    isFetching: isFetchingQuotations,
    refetch: refetchQuotations
  } = useGetQuotationsQuery({
    page: quotePage,
    limit: quotePageSize,
    search: viewMode === 'quotations' && debouncedSearch ? debouncedSearch : undefined
  });
  const quotations = quotationsData?.quotations || [];
  const totalLeadsCount = leadsData?.total ?? 0;
  const totalQuotationsCount = quotationsData?.total ?? quotations.length;

  const { data: mastersData } = useGetCrmMastersQuery();
  const machinePresets = (mastersData?.masters?.machines || []) as any[];
  const masterCategories = useMemo(
    () =>
      (((mastersData as any)?.masters?.categories || (mastersData as any)?.categories || []) as any[]).filter(
        (c: any) => c.isActive !== false
      ),
    [mastersData]
  );
  const companyBilling = mastersData?.masters?.companyBillingInfo;

  const resolvedQuoteCompany = useMemo(
    () =>
      resolveCompanyPdfInfo({
        mode: 'LATEST',
        master: companyBilling,
        snapshot: previewQuote?.companySnapshot,
        bankDetails: previewQuote?.bankDetails,
        signatory: previewQuote?.signatory
      }),
    [companyBilling, previewQuote]
  );

  const [createLead, { isLoading: isCreatingLead }] = useCreateLeadMutation();
  const [updateLead, { isLoading: isUpdatingLead }] = useUpdateLeadMutation();
  const [triggerGetUploadUrl] = useLazyGetS3PresignedUploadQuery();
  const [createQuotation, { isLoading: isCreatingQuote }] = useCreateQuotationMutation();
  const [updateQuotation, { isLoading: isUpdatingQuote }] = useUpdateQuotationMutation();
  const [deleteQuotation, { isLoading: isDeletingQuote }] = useDeleteQuotationMutation();
  const [createQuotationRevision, { isLoading: isCreatingRevision }] = useCreateQuotationRevisionMutation();
  const [triggerGetRevisions] = useLazyGetQuotationRevisionsQuery();
  const [updateLeadStage, { isLoading: isUpdatingStage }] = useUpdateLeadStageMutation();
  const [addLeadFollowUpNote, { isLoading: isAddingNote }] = useAddLeadFollowUpNoteMutation();
  const [deleteLead, { isLoading: isDeletingLead }] = useDeleteLeadMutation();

  // Live 1-second tick for CRM Master Time Policy countdown badges
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const quoteTimePolicy = (quotationsData as any)?.timePolicy || {
    editHours: 12,
    deleteHours: 6
  };

  // Map each Lead ID -> Latest Quotation so we hide "Send Quote" & route to the generated quote
  const quotationsByLeadId = useMemo(() => {
    const map: Record<string, any> = {};
    (quotations || []).forEach((q: any) => {
      const lid = typeof q.leadId === 'object' ? q.leadId?._id || q.leadId?.id : q.leadId;
      if (lid && !map[lid]) {
        map[lid] = q;
      }
    });
    return map;
  }, [quotations]);

  const handleJumpToQuote = (q: any) => {
    if (!q) return;
    setViewMode('quotations');
    setHighlightedQuoteId(q._id || q.id);
    setTimeout(() => setHighlightedQuoteId(null), 5000);
  };

  const getQuoteEditPermission = (q: any) => {
    const lockedByPo = Boolean(q?.convertedProjectId || q?.status === 'CONVERTED_TO_PO');
    if (lockedByPo) {
      return { allowed: false, reason: 'Locked because this quotation is already converted to a Customer PO', countdown: 'PO Locked', isUnlimited: false };
    }
    const editHours = Number(quoteTimePolicy.editHours ?? 12);
    if (editHours < 0) {
      return { allowed: true, reason: 'Edit Quotation (Unlimited Time Policy)', countdown: 'Unlimited', isUnlimited: true };
    }
    if (editHours === 0) {
      return { allowed: false, reason: 'Editing quotations is disabled in CRM Master Time Policies', countdown: 'Locked', isUnlimited: false };
    }
    const expiresAt = new Date(q.createdAt).getTime() + editHours * 3600 * 1000;
    const remainingMs = expiresAt - nowMs;
    if (remainingMs <= 0) {
      return { allowed: false, reason: `Edit window expired (${editHours}h CRM Master Time Policy) — use Revise instead`, countdown: 'Expired', isUnlimited: false };
    }
    const cd = formatCountdown(remainingMs);
    return { allowed: true, reason: `Edit Quotation (${cd} left in ${editHours}h window)`, countdown: cd, isUnlimited: false };
  };

  const getQuoteDeletePermission = (q: any) => {
    const lockedByPo = Boolean(q?.convertedProjectId || q?.status === 'CONVERTED_TO_PO');
    if (lockedByPo) {
      return { allowed: false, reason: 'Locked because this quotation is already converted to a Customer PO', countdown: 'PO Locked', isUnlimited: false };
    }
    const deleteHours = Number(quoteTimePolicy.deleteHours ?? 6);
    if (deleteHours < 0) {
      return { allowed: true, reason: 'Delete Quotation (Unlimited Time Policy)', countdown: 'Unlimited', isUnlimited: true };
    }
    if (deleteHours === 0) {
      return { allowed: false, reason: 'Deleting quotations is disabled in CRM Master Time Policies', countdown: 'Locked', isUnlimited: false };
    }
    const expiresAt = new Date(q.createdAt).getTime() + deleteHours * 3600 * 1000;
    const remainingMs = expiresAt - nowMs;
    if (remainingMs <= 0) {
      return { allowed: false, reason: `Delete window expired (${deleteHours}h CRM Master Time Policy)`, countdown: 'Expired', isUnlimited: false };
    }
    const cd = formatCountdown(remainingMs);
    return { allowed: true, reason: `Delete Quotation (${cd} left in ${deleteHours}h window)`, countdown: cd, isUnlimited: false };
  };

  const handleConfirmDeleteQuote = async () => {
    if (!deletingQuote) return;
    try {
      await deleteQuotation(deletingQuote._id || deletingQuote.id).unwrap();
      showToast(`Quotation ${deletingQuote.quoteNumber} removed.`, 'success');
      if (previewQuote?._id === deletingQuote._id) setPreviewQuote(null);
      setDeletingQuote(null);
      refetchQuotations();
      refetch();
    } catch (err: any) {
      showToast(err?.data?.message || 'We could not delete this quotation right now.', 'error');
    }
  };

  const leadTimePolicy = (leadsData as any)?.timePolicy || {
    editHours: 48,
    deleteHours: 24
  };

  const formatCountdown = (remainingMs: number) => {
    if (remainingMs <= 0) return 'Expired';
    const totalSec = Math.floor(remainingMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (days > 0) return `${days}d ${hrs}h ${mins}m`;
    if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
    return `${mins}m ${secs}s`;
  };

  const getLeadEditPermission = (ld: any) => {
    const lockedByPo = Boolean(ld?.isLocked || ['WON', 'IN_PRODUCTION', 'DISPATCHED'].includes(ld?.stage));
    if (lockedByPo) {
      return { allowed: false, reason: 'Locked because a PO is already received', countdown: 'PO Locked', isUnlimited: false };
    }
    const editHours = Number(leadTimePolicy.editHours ?? 48);
    if (editHours < 0) {
      return { allowed: true, reason: 'Edit Enquiry (Unlimited Time Policy)', countdown: 'Unlimited', isUnlimited: true };
    }
    if (editHours === 0) {
      return { allowed: false, reason: 'Editing disabled in CRM Master Time Policies', countdown: 'Locked', isUnlimited: false };
    }
    const expiresAt = new Date(ld.createdAt).getTime() + editHours * 3600 * 1000;
    const remainingMs = expiresAt - nowMs;
    if (remainingMs <= 0) {
      return { allowed: false, reason: `Edit window expired (${editHours}h CRM Master Time Policy)`, countdown: 'Expired', isUnlimited: false };
    }
    const cd = formatCountdown(remainingMs);
    return { allowed: true, reason: `Edit Enquiry (${cd} left in ${editHours}h window)`, countdown: cd, isUnlimited: false };
  };

  const getLeadDeletePermission = (ld: any) => {
    const lockedByPo = Boolean(ld?.isLocked || ['WON', 'IN_PRODUCTION', 'DISPATCHED'].includes(ld?.stage));
    if (lockedByPo) {
      return { allowed: false, reason: 'Locked because a PO is already received', countdown: 'PO Locked', isUnlimited: false };
    }
    const deleteHours = Number(leadTimePolicy.deleteHours ?? 24);
    if (deleteHours < 0) {
      return { allowed: true, reason: 'Delete Enquiry (Unlimited Time Policy)', countdown: 'Unlimited', isUnlimited: true };
    }
    if (deleteHours === 0) {
      return { allowed: false, reason: 'Deleting disabled in CRM Master Time Policies', countdown: 'Locked', isUnlimited: false };
    }
    const expiresAt = new Date(ld.createdAt).getTime() + deleteHours * 3600 * 1000;
    const remainingMs = expiresAt - nowMs;
    if (remainingMs <= 0) {
      return { allowed: false, reason: `Delete window expired (${deleteHours}h CRM Master Time Policy)`, countdown: 'Expired', isUnlimited: false };
    }
    const cd = formatCountdown(remainingMs);
    return { allowed: true, reason: `Delete Enquiry (${cd} left in ${deleteHours}h window)`, countdown: cd, isUnlimited: false };
  };

  // Edit / Preview / Delete Modal States
  const [editingLead, setEditingLead] = useState<any | null>(null);
  const [previewLead, setPreviewLead] = useState<any | null>(null);
  const [deletingLead, setDeletingLead] = useState<any | null>(null);
  const [leadFormSubmitted, setLeadFormSubmitted] = useState(false);
  const [uploadingAttachmentKey, setUploadingAttachmentKey] = useState<string | null>(null);
  const [zoomedPhoto, setZoomedPhoto] = useState<{ url: string; name: string } | null>(null);
  const [activePreviewPhotoIdx, setActivePreviewPhotoIdx] = useState<Record<number, number>>({});
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  // Leads Table Excel-Style Column Filters & Sorting
  const [leadColumnFilters, setLeadColumnFilters] = useState<{
    leadNumber: string[] | null;
    companyName: string[] | null;
    zone: string[] | null;
    category: string[] | null;
    requirement: string[] | null;
    source: string[] | null;
    stage: string[] | null;
  }>({
    leadNumber: null,
    companyName: null,
    zone: null,
    category: null,
    requirement: null,
    source: null,
    stage: null
  });
  const [leadSortField, setLeadSortField] = useState<string>('createdAt');
  const [leadSortDirection, setLeadSortDirection] = useState<'asc' | 'desc'>('desc');

  // Quotations Table Excel-Style Column Filters & Sorting
  const [quoteColumnFilters, setQuoteColumnFilters] = useState<{
    quoteNumber: string[] | null;
    companyName: string[] | null;
    grandTotal: string[] | null;
    deliveryTerms: string[] | null;
    status: string[] | null;
    createdByName: string[] | null;
  }>({
    quoteNumber: null,
    companyName: null,
    grandTotal: null,
    deliveryTerms: null,
    status: null,
    createdByName: null
  });
  const [quoteSortField, setQuoteSortField] = useState<string>('createdAt');
  const [quoteSortDirection, setQuoteSortDirection] = useState<'asc' | 'desc'>('desc');

  const EMPTY_PRODUCT_ROW = {
    categoryId: '',
    categoryCode: '',
    categoryName: '',
    modelCode: '',
    modelName: '',
    quantity: 1,
    unitPrice: 0,
    currency: 'INR',
    specifications: '',
    remark: '',
    customToolingNotes: '',
    photos: [] as Array<{ url: string; name: string }>,
    pdfs: [] as Array<{ url: string; name: string }>,
    excels: [] as Array<{ url: string; name: string }>
  };

  // Multi-Product Form State for Manual Entry & Editing
  const [newLead, setNewLead] = useState({
    customerName: '',
    companyName: '',
    contactEmail: '',
    contactPhone: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    country: 'India',
    zone: '',
    gstin: '',
    source: 'DIRECT_SALES',
    priority: 'MEDIUM',
    notes: '',
    products: [{ ...EMPTY_PRODUCT_ROW }]
  });

  const leads = leadsData?.leads || [];

  const getLeadCategoryLabels = (ld: any): string[] => {
    const prods = Array.isArray(ld.products) ? ld.products : [];
    const labels = prods
      .map((p: any) =>
        p?.categoryCode && p?.categoryName
          ? `[${p.categoryCode}] ${p.categoryName}`
          : p?.categoryName || p?.categoryCode || ''
      )
      .filter(Boolean);
    return Array.from(new Set(labels));
  };

  const getLeadRequirementSummary = (ld: any): string => {
    const prods = Array.isArray(ld.products) ? ld.products : [];
    if (prods.length > 0) {
      return prods.map((p: any) => p.modelName || p.modelCode || 'Custom Requirement').join(', ');
    }
    return (ld as any).machineModel || '—';
  };

  const buildLeadDistinct = (values: string[]) => {
    const map = new Map<string, number>();
    values.forEach((v) => {
      const key = v || '—';
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries()).map(([value, count]) => ({ value, count }));
  };

  const formatLeadZone = (z?: string): string => {
    const clean = String(z || '').trim().toUpperCase();
    if (clean === 'NORTH') return 'North';
    if (clean === 'EAST') return 'East';
    if (clean === 'WEST') return 'West';
    if (clean === 'SOUTH') return 'South';
    return '—';
  };

  const getZoneBadgeClass = (z?: string): string => {
    const clean = String(z || '').trim().toUpperCase();
    if (clean === 'NORTH') return 'bg-sky-50 text-sky-700 border-sky-200';
    if (clean === 'EAST') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (clean === 'WEST') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (clean === 'SOUTH') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    return 'bg-slate-50 text-slate-400 border-slate-200';
  };

  const distinctLeadNumbers = useMemo(() => buildLeadDistinct(leads.map((l) => l.leadNumber || '—')), [leads]);
  const distinctLeadCompanies = useMemo(() => buildLeadDistinct(leads.map((l) => l.companyName || '—')), [leads]);
  const distinctLeadZones = useMemo(() => buildLeadDistinct(leads.map((l) => formatLeadZone(l.zone))), [leads]);
  const distinctLeadCategories = useMemo(() => {
    const all: string[] = [];
    leads.forEach((l) => {
      const cats = getLeadCategoryLabels(l);
      if (cats.length === 0) all.push('Uncategorized');
      else cats.forEach((c) => all.push(c));
    });
    return buildLeadDistinct(all);
  }, [leads]);
  const distinctLeadRequirements = useMemo(
    () => buildLeadDistinct(leads.map((l) => getLeadRequirementSummary(l))),
    [leads]
  );
  const distinctLeadSources = useMemo(() => buildLeadDistinct(leads.map((l) => l.source || 'DIRECT_SALES')), [leads]);
  const distinctLeadStages = useMemo(
    () =>
      buildLeadDistinct(
        leads.map((l) => (KANBAN_STAGES.find((s) => s.id === l.stage)?.title || l.stage || 'New'))
      ),
    [leads]
  );

  const hasActiveLeadTableFilters = Boolean(
    searchTerm.trim() ||
      selectedSource ||
      leadColumnFilters.leadNumber ||
      leadColumnFilters.companyName ||
      leadColumnFilters.zone ||
      leadColumnFilters.category ||
      leadColumnFilters.requirement ||
      leadColumnFilters.source ||
      leadColumnFilters.stage
  );

  const resetAllLeadFilters = () => {
    setSearchTerm('');
    setSelectedSource('');
    setLeadColumnFilters({
      leadNumber: null,
      companyName: null,
      zone: null,
      category: null,
      requirement: null,
      source: null,
      stage: null
    });
  };

  // Filtered & Sorted Leads
  const filteredLeads = useMemo(() => {
    return leads
      .filter((ld) => {
        const cats = getLeadCategoryLabels(ld);
        const catDisplay = cats.length > 0 ? cats : ['Uncategorized'];
        const reqSummary = getLeadRequirementSummary(ld);
        const stageTitle = KANBAN_STAGES.find((s) => s.id === ld.stage)?.title || ld.stage || 'New';
        const srcVal = ld.source || 'DIRECT_SALES';
        const zoneLabel = formatLeadZone(ld.zone);

        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const match =
            ld.leadNumber?.toLowerCase().includes(q) ||
            ld.customerName?.toLowerCase().includes(q) ||
            ld.companyName?.toLowerCase().includes(q) ||
            zoneLabel.toLowerCase().includes(q) ||
            reqSummary.toLowerCase().includes(q) ||
            catDisplay.some((c) => c.toLowerCase().includes(q));
          if (!match) return false;
        }
        if (leadColumnFilters.leadNumber && !leadColumnFilters.leadNumber.includes(ld.leadNumber || '—')) return false;
        if (leadColumnFilters.companyName && !leadColumnFilters.companyName.includes(ld.companyName || '—')) return false;
        if (leadColumnFilters.zone && !leadColumnFilters.zone.includes(zoneLabel)) return false;
        if (leadColumnFilters.category && !catDisplay.some((c) => leadColumnFilters.category!.includes(c))) return false;
        if (leadColumnFilters.requirement && !leadColumnFilters.requirement.includes(reqSummary)) return false;
        if (leadColumnFilters.source && !leadColumnFilters.source.includes(srcVal)) return false;
        if (leadColumnFilters.stage && !leadColumnFilters.stage.includes(stageTitle)) return false;
        return true;
      })
      .sort((a, b) => {
        let va = '';
        let vb = '';
        if (leadSortField === 'leadNumber') {
          va = a.leadNumber || '';
          vb = b.leadNumber || '';
        } else if (leadSortField === 'companyName') {
          va = a.companyName || '';
          vb = b.companyName || '';
        } else if (leadSortField === 'zone') {
          va = formatLeadZone(a.zone);
          vb = formatLeadZone(b.zone);
        } else if (leadSortField === 'category') {
          va = getLeadCategoryLabels(a)[0] || '';
          vb = getLeadCategoryLabels(b)[0] || '';
        } else if (leadSortField === 'requirement') {
          va = getLeadRequirementSummary(a);
          vb = getLeadRequirementSummary(b);
        } else if (leadSortField === 'source') {
          va = a.source || '';
          vb = b.source || '';
        } else if (leadSortField === 'stage') {
          va = KANBAN_STAGES.find((s) => s.id === a.stage)?.title || a.stage || '';
          vb = KANBAN_STAGES.find((s) => s.id === b.stage)?.title || b.stage || '';
        } else {
          va = a.createdAt || '';
          vb = b.createdAt || '';
        }
        return leadSortDirection === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      });
  }, [leads, searchTerm, leadColumnFilters, leadSortField, leadSortDirection]);

  // Quotations Table Distinct Values, Filtering & Sorting
  const getQuoteTotalLabel = (q: any) =>
    `₹${Number(q.grandTotalINR || q.totalAmount?.baseAmountINR || 0).toLocaleString('en-IN')}`;
  const getQuoteDeliveryLabel = (q: any) => `${q.deliveryWeeks || 8} Weeks`;

  const distinctQuoteNumbers = useMemo(
    () => buildLeadDistinct(quotations.map((q: any) => q.quoteNumber || '—')),
    [quotations]
  );
  const distinctQuoteCompanies = useMemo(
    () => buildLeadDistinct(quotations.map((q: any) => q.companyName || '—')),
    [quotations]
  );
  const distinctQuoteTotals = useMemo(
    () => buildLeadDistinct(quotations.map((q: any) => getQuoteTotalLabel(q))),
    [quotations]
  );
  const distinctQuoteDeliveries = useMemo(
    () => buildLeadDistinct(quotations.map((q: any) => getQuoteDeliveryLabel(q))),
    [quotations]
  );
  const distinctQuoteStatuses = useMemo(
    () => buildLeadDistinct(quotations.map((q: any) => q.status || 'SENT')),
    [quotations]
  );
  const distinctQuotePreparedBy = useMemo(
    () => buildLeadDistinct(quotations.map((q: any) => q.createdByName || 'Sales Engineer')),
    [quotations]
  );

  const hasActiveQuoteTableFilters = Boolean(
    searchTerm.trim() ||
      quoteColumnFilters.quoteNumber ||
      quoteColumnFilters.companyName ||
      quoteColumnFilters.grandTotal ||
      quoteColumnFilters.deliveryTerms ||
      quoteColumnFilters.status ||
      quoteColumnFilters.createdByName
  );

  const resetAllQuoteFilters = () => {
    setSearchTerm('');
    setQuoteColumnFilters({
      quoteNumber: null,
      companyName: null,
      grandTotal: null,
      deliveryTerms: null,
      status: null,
      createdByName: null
    });
    setQuoteSortField('createdAt');
    setQuoteSortDirection('desc');
  };

  const filteredQuotations = useMemo(() => {
    return quotations
      .filter((q: any) => {
        const qNum = q.quoteNumber || '—';
        const qComp = q.companyName || '—';
        const qTotal = getQuoteTotalLabel(q);
        const qDeliv = getQuoteDeliveryLabel(q);
        const qStatus = q.status || 'SENT';
        const qPrep = q.createdByName || 'Sales Engineer';

        if (searchTerm.trim()) {
          const term = searchTerm.toLowerCase();
          const match =
            qNum.toLowerCase().includes(term) ||
            String(q.revisionCode || '').toLowerCase().includes(term) ||
            qComp.toLowerCase().includes(term) ||
            String(q.customerCode || '').toLowerCase().includes(term) ||
            String(q.customerName || '').toLowerCase().includes(term) ||
            String(q.paymentTerms || '').toLowerCase().includes(term) ||
            qStatus.toLowerCase().includes(term) ||
            qPrep.toLowerCase().includes(term);
          if (!match) return false;
        }
        if (quoteColumnFilters.quoteNumber && !quoteColumnFilters.quoteNumber.includes(qNum)) return false;
        if (quoteColumnFilters.companyName && !quoteColumnFilters.companyName.includes(qComp)) return false;
        if (quoteColumnFilters.grandTotal && !quoteColumnFilters.grandTotal.includes(qTotal)) return false;
        if (quoteColumnFilters.deliveryTerms && !quoteColumnFilters.deliveryTerms.includes(qDeliv)) return false;
        if (quoteColumnFilters.status && !quoteColumnFilters.status.includes(qStatus)) return false;
        if (quoteColumnFilters.createdByName && !quoteColumnFilters.createdByName.includes(qPrep)) return false;
        return true;
      })
      .sort((a: any, b: any) => {
        if (quoteSortField === 'grandTotal') {
          const na = Number(a.grandTotalINR || a.totalAmount?.baseAmountINR || 0);
          const nb = Number(b.grandTotalINR || b.totalAmount?.baseAmountINR || 0);
          return quoteSortDirection === 'asc' ? na - nb : nb - na;
        }
        if (quoteSortField === 'deliveryTerms') {
          const na = Number(a.deliveryWeeks || 8);
          const nb = Number(b.deliveryWeeks || 8);
          return quoteSortDirection === 'asc' ? na - nb : nb - na;
        }
        let va = '';
        let vb = '';
        if (quoteSortField === 'quoteNumber') {
          va = a.quoteNumber || '';
          vb = b.quoteNumber || '';
        } else if (quoteSortField === 'companyName') {
          va = a.companyName || '';
          vb = b.companyName || '';
        } else if (quoteSortField === 'status') {
          va = a.status || 'SENT';
          vb = b.status || 'SENT';
        } else if (quoteSortField === 'createdByName') {
          va = a.createdByName || 'Sales Engineer';
          vb = b.createdByName || 'Sales Engineer';
        } else {
          va = a.createdAt || '';
          vb = b.createdAt || '';
        }
        return quoteSortDirection === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      });
  }, [quotations, searchTerm, quoteColumnFilters, quoteSortField, quoteSortDirection]);

  // S3 File Uploader for Per-Requirement Photos, PDFs & Excel Files (Dedicated S3 Subfolder Separation)
  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleUploadRequirementFiles = async (
    rowIndex: number,
    kind: 'photos' | 'pdfs' | 'excels',
    fileList: FileList | null
  ) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const subfolder = kind === 'photos' ? 'photos' : kind === 'pdfs' ? 'documents' : 'spreadsheets';
    const rawSlug = (newLead.companyName || 'enquiry').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'enquiry';

    setUploadingAttachmentKey(`${rowIndex}-${kind}`);
    try {
      const uploaded: Array<{ url: string; name: string }> = [];
      for (const file of files) {
        const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const s3Key = `crm/enquiries/${subfolder}/${rawSlug}/${Date.now()}_${cleanFileName}`;
        let finalUrl = '';

        try {
          const res = await triggerGetUploadUrl({
            key: s3Key,
            contentType: file.type || 'application/octet-stream'
          }).unwrap();

          if (res?.url && !(res as any).isMock && !res.url.startsWith('/api/')) {
            const putRes = await fetch(res.url, {
              method: 'PUT',
              headers: { 'Content-Type': file.type || 'application/octet-stream' },
              body: file
            });
            if (putRes.ok) {
              finalUrl = `https://${res.bucket || 'aws-mht'}.s3.${process.env.NEXT_PUBLIC_AWS_REGION || 'ap-south-2'}.amazonaws.com/${s3Key}`;
            }
          }
        } catch {
          // Fallback to DataURL if S3 is unavailable in local dev
        }

        if (!finalUrl) {
          finalUrl = await readFileAsDataUrl(file);
        }
        uploaded.push({ url: finalUrl, name: file.name });
      }

      setNewLead((prev) => ({
        ...prev,
        products: prev.products.map((row, idx) =>
          idx === rowIndex
            ? { ...row, [kind]: [...(Array.isArray((row as any)[kind]) ? (row as any)[kind] : []), ...uploaded] }
            : row
        )
      }));
      showToast(`Uploaded ${uploaded.length} file(s) successfully.`, 'success');
    } catch {
      showToast('We could not upload that file right now. Please try again.', 'error');
    } finally {
      setUploadingAttachmentKey(null);
    }
  };

  const handleRemoveRequirementFile = (rowIndex: number, kind: 'photos' | 'pdfs' | 'excels', fileIdx: number) => {
    setNewLead((prev) => ({
      ...prev,
      products: prev.products.map((row, idx) =>
        idx === rowIndex
          ? {
              ...row,
              [kind]: (Array.isArray((row as any)[kind]) ? (row as any)[kind] : []).filter(
                (_: any, i: number) => i !== fileIdx
              )
            }
          : row
      )
    }));
  };

  const handleExportLeadsExcel = async () => {
    if (filteredLeads.length === 0) {
      showToast('There are no enquiries to export with the current filters.', 'error');
      return;
    }
    setIsExportingExcel(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('mht_access_token') : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const leadIds = filteredLeads.map((l: any) => l.id || l._id).filter(Boolean);
      const resp = await fetch('/api/v1/crm/leads/export-excel', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ leadIds })
      });
      if (!resp.ok) throw new Error('Export failed');

      const blob = await resp.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStamp = new Date().toISOString().split('T')[0];
      a.href = url;
      a.download = `MHT_Leads_Enquiries_${dateStamp}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      showToast(`All set! Exported ${filteredLeads.length} enquiries to Excel (3 sheets).`, 'success');
    } catch {
      showToast('We could not export the enquiries Excel right now. Please try again.', 'error');
    } finally {
      setIsExportingExcel(false);
    }
  };

  // Handle Multi-Product Row Add (100% Custom Entry)
  const handleAddProductRow = () => {
    setNewLead((prev) => ({
      ...prev,
      products: [...prev.products, { ...EMPTY_PRODUCT_ROW }]
    }));
  };

  // Handle Multi-Product Row Remove
  const handleRemoveProductRow = (index: number) => {
    setNewLead((prev) => ({
      ...prev,
      products: prev.products.filter((_, i) => i !== index)
    }));
  };

  // Handle Multi-Product Change (Immutable Update)
  const handleProductChange = (index: number, field: string, value: any) => {
    setNewLead((prev) => ({
      ...prev,
      products: prev.products.map((row, idx) => {
        if (idx !== index) return row;
        if (field === 'modelName') {
          return { ...row, modelName: value, modelCode: value };
        }
        if (field === 'categoryId') {
          const matchedCat = masterCategories.find((c: any) => c.id === value || c._id === value);
          return {
            ...row,
            categoryId: value,
            categoryCode: matchedCat?.code || '',
            categoryName: matchedCat?.name || ''
          };
        }
        return { ...row, [field]: value };
      })
    }));
  };

  // Open Create Enquiry Modal
  const handleOpenCreateLead = () => {
    setEditingLead(null);
    setLeadFormSubmitted(false);
    setNewLead({
      customerName: '',
      companyName: '',
      contactEmail: '',
      contactPhone: '',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      zone: '',
      gstin: '',
      source: 'DIRECT_SALES',
      priority: 'MEDIUM',
      notes: '',
      products: [{ ...EMPTY_PRODUCT_ROW }]
    });
    setIsAddLeadModalOpen(true);
  };

  // Open Edit Enquiry Modal
  const handleOpenEditLead = (ld: any) => {
    setLeadFormSubmitted(false);
    const existingProducts =
      Array.isArray(ld.products) && ld.products.length > 0
        ? ld.products.map((p: any) => {
            const matchedCat = masterCategories.find(
              (c: any) =>
                (p.categoryId && (c.id === p.categoryId || c._id === p.categoryId)) ||
                (p.categoryCode && c.code && c.code.toUpperCase() === String(p.categoryCode).toUpperCase()) ||
                (p.categoryName && c.name && c.name.toLowerCase() === String(p.categoryName).toLowerCase())
            );
            return {
              categoryId: matchedCat?.id || matchedCat?._id || p.categoryId || '',
              categoryCode: matchedCat?.code || p.categoryCode || '',
              categoryName: matchedCat?.name || p.categoryName || '',
              modelCode: p.modelCode || p.modelName || '',
              modelName: p.modelName || p.modelCode || '',
              quantity: Number(p.quantity) || 1,
              unitPrice: Number(p.unitPrice?.amount ?? p.unitPrice ?? 0),
              currency: p.currency || 'INR',
              specifications: p.specifications || '',
              remark: p.remark || '',
              customToolingNotes: p.customToolingNotes || '',
              photos: Array.isArray(p.photos) ? p.photos : [],
              pdfs: Array.isArray(p.pdfs) ? p.pdfs : [],
              excels: Array.isArray(p.excels) ? p.excels : []
            };
          })
        : [
          {
            ...EMPTY_PRODUCT_ROW,
            modelCode: ld.machineModel || '',
            modelName: ld.machineModel || '',
            specifications: ld.machineRequirement || ''
          }
        ];

    setEditingLead(ld);
    setNewLead({
      customerName: ld.customerName || '',
      companyName: ld.companyName || '',
      contactEmail: ld.contactEmail || ld.email || '',
      contactPhone: ld.contactPhone || ld.phone || '',
      city: ld.city || 'Bengaluru',
      state: ld.state || 'Karnataka',
      country: ld.country || 'India',
      zone: ld.zone || '',
      gstin: ld.gstin || '',
      source: ld.source || 'DIRECT_SALES',
      priority: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(ld.priority) ? ld.priority : 'MEDIUM',
      notes: ld.notes || '',
      products: existingProducts
    });
    setIsAddLeadModalOpen(true);
  };

  // Compute Total Estimate for Lead Form
  const computedLeadTotal = useMemo(() => {
    return newLead.products.reduce((acc, p) => acc + Number(p.quantity || 1) * Number(p.unitPrice || 0), 0);
  }, [newLead.products]);

  // Submit Create or Edit Lead
  const handleCreateLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadFormSubmitted(true);

    if (!newLead.customerName.trim() || !newLead.companyName.trim() || !newLead.contactPhone.trim() || !newLead.zone) {
      showToast('Please fill in all required fields marked with * (including Zone).', 'error');
      return;
    }

    const cleanProducts = newLead.products
      .map((p) => {
        const matchedCat = masterCategories.find(
          (c: any) =>
            (p.categoryId && (c.id === p.categoryId || c._id === p.categoryId)) ||
            (p.categoryCode && c.code && c.code.toUpperCase() === String(p.categoryCode).toUpperCase()) ||
            (p.categoryName && c.name && c.name.toLowerCase() === String(p.categoryName).toLowerCase())
        );
        return {
          categoryId: matchedCat?.id || matchedCat?._id || p.categoryId || '',
          categoryCode: matchedCat?.code || p.categoryCode || '',
          categoryName: matchedCat?.name || p.categoryName || '',
          modelCode: String(p.modelName || p.modelCode || '').trim(),
          modelName: String(p.modelName || p.modelCode || '').trim(),
          quantity: Math.max(1, Number(p.quantity) || 1),
          unitPrice: 0,
          currency: p.currency || 'INR',
          specifications: String(p.specifications || '').trim(),
          remark: String((p as any).remark || '').trim(),
          customToolingNotes: String(p.customToolingNotes || '').trim(),
          photos: Array.isArray((p as any).photos) ? (p as any).photos : [],
          pdfs: Array.isArray((p as any).pdfs) ? (p as any).pdfs : [],
          excels: Array.isArray((p as any).excels) ? (p as any).excels : []
        };
      })
      .filter((p) => p.modelName || p.specifications);

    if (cleanProducts.length === 0) {
      showToast('Please add at least one Customer Requirement.', 'error');
      return;
    }

    if (masterCategories.length > 0 && cleanProducts.some((p) => !p.categoryId)) {
      showToast('Please select a Category for each Customer Requirement.', 'error');
      return;
    }

    try {
      const payload = {
        ...newLead,
        gstin: '',
        products: cleanProducts,
        machineModel: cleanProducts[0]?.modelName || '',
        machineRequirement: cleanProducts
          .map((p) => `${p.quantity > 1 ? `${p.quantity}x ` : ''}${p.modelName}`)
          .join(', '),
        estimatedValue: {
          currency: 'INR',
          amount: 0,
          exchangeRate: 1.0,
          baseAmountINR: 0
        }
      };

      if (editingLead) {
        await updateLead({ id: editingLead._id || editingLead.id, ...(payload as any) }).unwrap();
        showToast(`Great! Enquiry ${editingLead.leadNumber} updated.`, 'success');
      } else {
        await createLead(payload as any).unwrap();
        showToast('All set! New customer enquiry recorded.', 'success');
      }

      setIsAddLeadModalOpen(false);
      setEditingLead(null);
      refetch();
      setEditingLead(null);
      refetch();
    } catch (err: any) {
      showToast(err?.data?.message || 'We could not save this enquiry right now.', 'error');
    }
  };

  // Confirm Delete Enquiry
  const handleConfirmDeleteLead = async () => {
    if (!deletingLead) return;
    try {
      await deleteLead(deletingLead._id || deletingLead.id).unwrap();
      showToast(`Enquiry ${deletingLead.leadNumber} removed.`, 'success');
      if (previewLead?._id === deletingLead._id) setPreviewLead(null);
      setDeletingLead(null);
      refetch();
    } catch (err: any) {
      showToast(err?.data?.message || 'We could not delete this enquiry right now.', 'error');
    }
  };

  // Open Stage Transition Modal
  const handleOpenStageTransition = (lead: any, nextStage?: string) => {
    setStageTransitionLead(lead);
    const defaultNext =
      nextStage ||
      KANBAN_STAGES[(KANBAN_STAGES.findIndex((s) => s.id === lead.stage) + 1) % KANBAN_STAGES.length]?.id ||
      'TECHNICAL_REVIEW';
    setTargetStage(defaultNext);
    setTransitionNote('');
    setLossReason('');
  };

  // Submit Stage Transition with Note
  const handleConfirmStageTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageTransitionLead || !targetStage) return;
    if (!transitionNote.trim()) {
      showToast('Please enter a transition note before moving stages.', 'error');
      return;
    }
    try {
      await updateLeadStage({
        id: stageTransitionLead._id,
        stage: targetStage,
        transitionNote: transitionNote.trim(),
        notes: transitionNote.trim(),
        lossReason: targetStage === 'LOST' ? lossReason : undefined
      }).unwrap();
      showToast(`Moved ${stageTransitionLead.leadNumber} to ${targetStage}!`, 'success');
      setStageTransitionLead(null);
      setTransitionNote('');
      refetch();
    } catch (err: any) {
      showToast(err?.data?.message || 'Could not update stage right now.', 'error');
    }
  };

  // Submit In-Stage Follow-Up Note
  const handleAddFollowUpNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notesModalLead || !newFollowUpNote.trim()) return;
    try {
      const res = await addLeadFollowUpNote({
        id: notesModalLead._id,
        note: newFollowUpNote.trim(),
        nextFollowUpDate: nextFollowUpDate || undefined
      }).unwrap();
      setNotesModalLead(res.lead);
      setNewFollowUpNote('');
      setNextFollowUpDate('');
      showToast('Follow-up note added!', 'success');
      refetch();
    } catch (err: any) {
      showToast(err?.data?.message || 'Could not add follow-up note.', 'error');
    }
  };

  // Quotation Line Item Handlers
  const handleAddLineItem = (qtyType: 'NUMERIC' | 'EXTRA' | 'INCLUDED' = 'NUMERIC') => {
    setQuoteItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}-${prev.length + 1}`,
        slNo: prev.length + 1,
        itemCode: qtyType === 'EXTRA' ? 'EXTRA-ACC' : `ITEM-${prev.length + 1}`,
        modelCode: '',
        description: qtyType === 'EXTRA' ? 'Optional Extra Accessory / Attachment' : '',
        specifications: '',
        hsnCode: '8479',
        qtyType,
        quantity: qtyType === 'EXTRA' ? 0 : 1,
        uom: qtyType === 'EXTRA' ? '' : 'No.',
        unitPrice: 0,
        totalAmount: 0
      }
    ]);
  };

  const handleLineItemChange = (id: string, field: string, val: any) => {
    setQuoteItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const updated = { ...it, [field]: val };
        if (field === 'quantity' || field === 'unitPrice' || field === 'qtyType') {
          const q = updated.qtyType === 'EXTRA' ? 0 : Number(updated.quantity) || 0;
          const p = Number(updated.unitPrice) || 0;
          updated.totalAmount = Math.round(q * p * 100) / 100;
        }
        return updated;
      })
    );
  };

  const handleRemoveLineItem = (id: string) => {
    if (quoteItems.length <= 1) {
      showToast('At least one item is required in the quotation.', 'info');
      return;
    }
    setQuoteItems((prev) =>
      prev
        .filter((it) => it.id !== id)
        .map((it, idx) => ({ ...it, slNo: idx + 1 }))
    );
  };

  // Computed Financials for Quotation (PO-Style Commercial Breakdown)
  const quoteComputedTotals = useMemo(() => {
    const itemsSubtotal = quoteItems.reduce((acc, it) => {
      if (it.qtyType === 'EXTRA') return acc;
      return acc + (Number(it.quantity || 1) * Number(it.unitPrice || 0));
    }, 0);

    let packingAmount = 0;
    if (quotePackingType === 'PERCENT') {
      packingAmount = Math.round(((itemsSubtotal * Number(quotePackingValue || 0)) / 100) * 100) / 100;
    } else if (quotePackingType === 'FIXED') {
      packingAmount = Number(quotePackingValue || 0);
    }

    let transportationAmount = 0;
    if (quoteTransportationType === 'FIXED') {
      transportationAmount = Number(quoteTransportationValue || 0);
    }

    const taxablePacking = quoteIsPackingGstApplicable ? packingAmount : 0;
    const taxableFreight = quoteIsTransportationGstApplicable ? transportationAmount : 0;

    let taxableAmount = itemsSubtotal + taxablePacking + taxableFreight;
    let tax = 0;
    let grandTotal = 0;

    if (quoteIsGstIncluded) {
      const gross = itemsSubtotal + packingAmount + transportationAmount;
      taxableAmount = Math.round((gross / (1 + Number(quoteTaxRate) / 100)) * 100) / 100;
      tax = Math.round((gross - taxableAmount) * 100) / 100;
      grandTotal = gross;
    } else {
      tax = Math.round(((taxableAmount * Number(quoteTaxRate)) / 100) * 100) / 100;
      grandTotal = Math.round((itemsSubtotal + packingAmount + transportationAmount + tax) * 100) / 100;
    }

    const cgstAmount = quoteGstCategory === 'INTRA_STATE' ? Math.round((tax / 2) * 100) / 100 : 0;
    const sgstAmount = quoteGstCategory === 'INTRA_STATE' ? Math.round((tax - cgstAmount) * 100) / 100 : 0;
    const igstAmount = quoteGstCategory === 'INTER_STATE' ? tax : 0;

    return {
      itemsSubtotal,
      packingAmount,
      transportationAmount,
      taxableAmount,
      tax,
      cgstAmount,
      sgstAmount,
      igstAmount,
      grandTotal
    };
  }, [
    quoteItems,
    quotePackingType,
    quotePackingValue,
    quoteIsPackingGstApplicable,
    quoteTransportationType,
    quoteTransportationValue,
    quoteIsTransportationGstApplicable,
    quoteGstCategory,
    quoteTaxRate,
    quoteIsGstIncluded
  ]);

  // Open "Send Quote" Modal for a specific lead (Initial R0)
  const handleOpenSendQuote = (lead: any) => {
    setActiveQuoteModal({ isOpen: true, mode: 'CREATE', lead });
    setQuoteCustomerName(lead.customerName || '');
    setQuoteCompanyName(lead.companyName || '');
    setQuoteContactEmail(lead.contactEmail || '');
    setQuoteContactPhone(lead.contactPhone || '');
    setQuoteBillingAddress(lead.address || '');
    setQuoteShippingAddress(lead.address || '');
    setQuoteGstin(lead.gstin || '');
    setQuoteMachineModel(lead.machineModel || '');
    setQuoteRevisionNotes('Initial Commercial Quotation (R0)');

    let items: any[] = [];
    if (lead.products && lead.products.length > 0) {
      items = lead.products.map((p: any, idx: number) => ({
        id: `item-${Date.now()}-${idx}`,
        slNo: idx + 1,
        itemCode: p.modelCode || `ITEM-${idx + 1}`,
        modelCode: p.modelCode || '',
        description: p.modelName ? `${p.modelName} — ${p.modelCode}` : (p.description || lead.machineModel || 'Precision Winding Machine'),
        specifications: p.specifications || '',
        hsnCode: '8479',
        qtyType: 'NUMERIC',
        quantity: Number(p.quantity || 1),
        uom: 'No.',
        unitPrice: Number(p.unitPrice?.amount || p.unitPrice || 250000),
        totalAmount: Number(p.quantity || 1) * Number(p.unitPrice?.amount || p.unitPrice || 250000)
      }));
    } else {
      items = [
        {
          id: `item-${Date.now()}-1`,
          slNo: 1,
          itemCode: lead.machineModel || 'MHT-2100',
          modelCode: lead.machineModel || 'MHT-2100',
          description: `${lead.machineModel || 'Precision Winding Machine'} — Base Automated Assembly`,
          specifications: '',
          hsnCode: '8479',
          qtyType: 'NUMERIC',
          quantity: 1,
          uom: 'No.',
          unitPrice: Number(lead.estimatedValue?.amount || lead.estimatedValue || 250000),
          totalAmount: Number(lead.estimatedValue?.amount || lead.estimatedValue || 250000)
        }
      ];
    }
    setQuoteItems(items);
    setQuotePackingType('INCLUDED');
    setQuotePackingValue(0);
    setQuoteIsPackingGstApplicable(true);
    setQuoteTransportationType('BUYER_ACTUALS');
    setQuoteTransportationValue(0);
    setQuoteIsTransportationGstApplicable(true);
    setQuoteGstCategory('INTRA_STATE');
    setQuoteTaxRate(18);
    setQuoteIsGstIncluded(false);
    setQuoteCurrency(lead.estimatedValue?.currency || 'INR');
    setQuoteDeliveryWeeks(8);
    setQuotePaymentTerms(DEFAULT_QUOTE_TERMS.paymentTerms);
    setQuotePriceBasis(DEFAULT_QUOTE_TERMS.priceBasis);
    setQuoteValidityDays(30);
    setQuoteValidUntilDate(new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]);
    setQuoteWarrantyMonths(12);
    setQuoteInstallation('Inclusive');
    setQuoteInsurance('To buyer');
    setQuoteTermsText(String(mastersData?.masters?.companyBillingInfo?.standardTerms || '').trim());
    setQuoteNotes('');
    setQuoteErrorMsg('');
    setQuoteSuccessMsg('');
  };

  // Open "Edit Quotation" (In-Place within Time Policy) or "Revise Quotation" (R1, R2...)
  const populateQuoteModalFromExisting = (q: any, mode: 'EDIT' | 'REVISE') => {
    setActiveQuoteModal({ isOpen: true, mode, targetQuote: q });
    setQuoteCustomerName(q.customerName || '');
    setQuoteCompanyName(q.companyName || '');
    setQuoteContactEmail(q.contactEmail || '');
    setQuoteContactPhone(q.contactPhone || '');
    setQuoteBillingAddress(q.billingAddress || '');
    setQuoteShippingAddress(q.shippingAddress || q.billingAddress || '');
    setQuoteGstin(q.gstin || '');
    setQuoteMachineModel(q.machineModel || '');
    setQuoteRevisionNotes(mode === 'EDIT' ? q.revisionNotes || '' : '');

    const items = (q.items || []).map((it: any, idx: number) => ({
      id: `item-${Date.now()}-${idx}`,
      slNo: idx + 1,
      itemCode: it.itemCode || `ITEM-${idx + 1}`,
      modelCode: it.modelCode || '',
      description: it.description || it.modelName || 'Machine Item',
      specifications: it.specifications || '',
      hsnCode: it.hsnCode || '8479',
      qtyType: it.qtyType || 'NUMERIC',
      quantity: it.qtyType === 'EXTRA' ? 0 : Number(it.quantity || 1),
      uom: it.qtyType === 'EXTRA' ? '' : (it.uom || 'No.'),
      unitPrice: Number(it.unitPrice?.amount ?? it.unitPrice ?? 0),
      totalAmount: it.qtyType === 'EXTRA' ? 0 : (Number(it.quantity || 1) * Number(it.unitPrice?.amount ?? it.unitPrice ?? 0))
    }));
    setQuoteItems(items.length > 0 ? items : [
      {
        id: `item-${Date.now()}-1`,
        slNo: 1,
        itemCode: 'ITEM-1',
        modelCode: '',
        description: 'Machine Item',
        specifications: '',
        hsnCode: '8479',
        qtyType: 'NUMERIC',
        quantity: 1,
        uom: 'No.',
        unitPrice: 0,
        totalAmount: 0
      }
    ]);

    setQuotePackingType(q.packingType || 'INCLUDED');
    setQuotePackingValue(Number(q.packingValue || 0));
    setQuoteIsPackingGstApplicable(q.isPackingGstApplicable !== false);
    setQuoteTransportationType(q.transportationType || 'BUYER_ACTUALS');
    setQuoteTransportationValue(Number(q.transportationValue || 0));
    setQuoteIsTransportationGstApplicable(q.isTransportationGstApplicable !== false);
    setQuoteGstCategory(q.gstCategory || 'INTRA_STATE');
    setQuoteTaxRate(Number(q.taxRatePercent ?? 18));
    setQuoteIsGstIncluded(Boolean(q.isGstIncluded));
    setQuoteCurrency(q.currency || 'INR');
    setQuoteDeliveryWeeks(Number(q.deliveryWeeks ?? 8));
    setQuotePaymentTerms(q.termsAndConditions?.paymentTerms || q.paymentTerms || DEFAULT_QUOTE_TERMS.paymentTerms);
    setQuotePriceBasis(q.termsAndConditions?.priceBasis || DEFAULT_QUOTE_TERMS.priceBasis);
    setQuoteValidityDays(Number(q.validityDays ?? 30));
    setQuoteValidUntilDate(
      q.validUntil
        ? new Date(q.validUntil).toISOString().split('T')[0]
        : new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]
    );
    setQuoteWarrantyMonths(Number(q.warrantyMonths ?? 12));
    setQuoteInstallation(q.termsAndConditions?.installationAndCommissioning || 'Inclusive');
    setQuoteInsurance(q.termsAndConditions?.insurance || 'To buyer');
    if (q.termsAndConditions && typeof q.termsAndConditions.customText === 'string') {
      setQuoteTermsText(q.termsAndConditions.customText);
    } else if (q.termsAndConditions && typeof q.termsAndConditions === 'object') {
      const legacyLines = [
        q.termsAndConditions.priceBasis ? `Price Basis: ${q.termsAndConditions.priceBasis}` : '',
        q.termsAndConditions.tax ? `Taxes & Duties: ${q.termsAndConditions.tax}` : '',
        q.termsAndConditions.delivery ? `Delivery: ${q.termsAndConditions.delivery}` : '',
        q.termsAndConditions.paymentTerms ? `Payment Terms: ${q.termsAndConditions.paymentTerms}` : '',
        q.termsAndConditions.installationAndCommissioning
          ? `Installation & Commissioning: ${q.termsAndConditions.installationAndCommissioning}`
          : '',
        q.termsAndConditions.freight ? `Freight: ${q.termsAndConditions.freight}` : '',
        q.termsAndConditions.packaging ? `Packaging: ${q.termsAndConditions.packaging}` : '',
        q.termsAndConditions.insurance ? `Insurance: ${q.termsAndConditions.insurance}` : '',
        q.termsAndConditions.validity ? `Validity: ${q.termsAndConditions.validity}` : '',
        q.termsAndConditions.warranty ? `Warranty: ${q.termsAndConditions.warranty}` : ''
      ].filter(Boolean);
      setQuoteTermsText(
        legacyLines.length > 0
          ? legacyLines.join('\n')
          : String(mastersData?.masters?.companyBillingInfo?.standardTerms || '').trim()
      );
    } else {
      setQuoteTermsText(String(mastersData?.masters?.companyBillingInfo?.standardTerms || '').trim());
    }
    setQuoteNotes(q.notes || '');
    setQuoteErrorMsg('');
    setQuoteSuccessMsg('');
  };

  const handleOpenEditQuote = (q: any) => populateQuoteModalFromExisting(q, 'EDIT');
  const handleOpenReviseQuote = (q: any) => populateQuoteModalFromExisting(q, 'REVISE');

  // Submit Save Quotation (R0 or Revision R1, R2...)
  const handleSaveQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuoteModal) return;

    if (!quoteCompanyName.trim() || !quoteCustomerName.trim()) {
      setQuoteErrorMsg('Please provide Customer Name and Company Name.');
      return;
    }

    if (activeQuoteModal.mode === 'REVISE' && !quoteRevisionNotes.trim()) {
      setQuoteErrorMsg('Please enter revision notes explaining what changed in this revision.');
      return;
    }

    if (quoteItems.some((it) => !it.description.trim())) {
      setQuoteErrorMsg('Please provide description for all line items.');
      return;
    }

    try {
      const billingInfo: Partial<CompanyBillingInfo> = mastersData?.masters?.companyBillingInfo || {};
      const mappedBankDetails: OrderAcceptanceBankDetails = {
        accountName: billingInfo.companyName || DEFAULT_OA_BANK.accountName,
        bankName: billingInfo.bankName || DEFAULT_OA_BANK.bankName,
        branch: billingInfo.bankBranch || DEFAULT_OA_BANK.branch,
        accountNo: billingInfo.accountNumber || DEFAULT_OA_BANK.accountNo,
        ifscCode: billingInfo.ifscCode || DEFAULT_OA_BANK.ifscCode,
        gstNo: billingInfo.gstin || DEFAULT_OA_BANK.gstNo
      };

      const mappedSignatory: OrderAcceptanceSignatory = {
        forCompany: billingInfo.companyName || DEFAULT_OA_SIGNATORY.forCompany,
        signatoryName: billingInfo.authorizedSignatory || DEFAULT_OA_SIGNATORY.signatoryName,
        signatoryPhone: billingInfo.phone || DEFAULT_OA_SIGNATORY.signatoryPhone,
        companyAddress: billingInfo.worksAddress || DEFAULT_OA_SIGNATORY.companyAddress,
        companyPhone: billingInfo.phone || DEFAULT_OA_SIGNATORY.companyPhone,
        companyEmail: billingInfo.email || DEFAULT_OA_SIGNATORY.companyEmail,
        companyWebsite: billingInfo.website || DEFAULT_OA_SIGNATORY.companyWebsite
      };

      const mappedTerms = {
        customText: quoteTermsText.trim()
      };

      const payload = {
        customerName: quoteCustomerName.trim(),
        companyName: quoteCompanyName.trim(),
        contactEmail: quoteContactEmail.trim(),
        contactPhone: quoteContactPhone.trim(),
        billingAddress: quoteBillingAddress.trim(),
        shippingAddress: (quoteShippingAddress || quoteBillingAddress).trim(),
        gstin: quoteGstin.trim().toUpperCase(),
        machineModel: quoteMachineModel || quoteItems[0]?.modelCode || quoteItems[0]?.itemCode || 'MHT-2100',
        items: quoteItems.map((it, idx) => ({
          slNo: idx + 1,
          itemCode: it.itemCode || `ITEM-${idx + 1}`,
          modelCode: it.modelCode || '',
          description: it.description,
          specifications: it.specifications || '',
          hsnCode: it.hsnCode || '8479',
          qtyType: it.qtyType,
          quantity: it.qtyType === 'EXTRA' ? 0 : Number(it.quantity) || 1,
          qtyLabel: it.qtyType === 'EXTRA' ? 'Extra' : it.qtyType === 'INCLUDED' ? 'Included' : String(it.quantity || 1),
          uom: it.qtyType === 'EXTRA' ? '' : it.uom || 'No.',
          unitPrice: Number(it.unitPrice) || 0,
          totalAmount: Number(it.totalAmount) || 0
        })),
        currency: quoteCurrency,
        exchangeRate: quoteCurrency === 'INR' ? 1.0 : 85.0,
        taxRatePercent: Number(quoteTaxRate),
        gstCategory: quoteGstCategory,
        isGstIncluded: quoteIsGstIncluded,
        packingType: quotePackingType,
        packingValue: quotePackingValue,
        isPackingGstApplicable: quoteIsPackingGstApplicable,
        transportationType: quoteTransportationType,
        transportationValue: quoteTransportationValue,
        isTransportationGstApplicable: quoteIsTransportationGstApplicable,
        deliveryWeeks: Number(quoteDeliveryWeeks),
        paymentTerms: quotePaymentTerms,
        validUntil: quoteValidUntilDate
          ? new Date(quoteValidUntilDate)
          : new Date(Date.now() + quoteValidityDays * 24 * 60 * 60 * 1000),
        notes: quoteNotes.trim(),
        termsAndConditions: mappedTerms,
        bankDetails: mappedBankDetails,
        signatory: mappedSignatory
      };

      if (activeQuoteModal.mode === 'CREATE') {
        const createPayload = {
          ...payload,
          leadId: activeQuoteModal.lead?._id,
          revisionNotes: 'Initial Commercial Quotation (R0)'
        };
        const res: any = await createQuotation(createPayload as any).unwrap();
        showToast(`All set! Quotation ${res.quotation?.quoteNumber} (R0) created successfully!`, 'success');
        setActiveQuoteModal(null);
        refetch();
        refetchQuotations();
      } else if (activeQuoteModal.mode === 'EDIT') {
        const editPayload = {
          ...payload,
          id: activeQuoteModal.targetQuote._id,
          subtotal: quoteComputedTotals.itemsSubtotal,
          taxAmount: quoteComputedTotals.tax,
          totalAmount: quoteComputedTotals.grandTotal,
          packingAmount: { currency: quoteCurrency, amount: quoteComputedTotals.packingAmount, exchangeRate: 1.0, baseAmountINR: quoteComputedTotals.packingAmount },
          transportationAmount: { currency: quoteCurrency, amount: quoteComputedTotals.transportationAmount, exchangeRate: 1.0, baseAmountINR: quoteComputedTotals.transportationAmount }
        };
        const res: any = await updateQuotation(editPayload as any).unwrap();
        showToast(`Great! Quotation ${res.quotation?.quoteNumber} updated.`, 'success');
        setActiveQuoteModal(null);
        refetchQuotations();
        refetch();
      } else {
        const revisePayload = {
          ...payload,
          id: activeQuoteModal.targetQuote._id,
          revisionNotes: quoteRevisionNotes.trim()
        };
        const res: any = await createQuotationRevision(revisePayload as any).unwrap();
        showToast(`All set! Revision ${res.quotation?.quoteNumber} (${res.quotation?.revisionCode}) created!`, 'success');
        setActiveQuoteModal(null);
        refetchQuotations();
        refetch();
      }
    } catch (err: any) {
      setQuoteErrorMsg(err?.data?.message || err?.message || 'Could not save quotation.');
    }
  };

  // Open Quotation PDF Preview & Load All Revisions
  const handleOpenQuotePreview = async (q: any) => {
    setPreviewQuote(q);
    setRevisionHistoryList(q.revisions || [q]);
    try {
      const res = await triggerGetRevisions(q._id).unwrap();
      if (res?.revisions?.length) {
        setRevisionHistoryList(res.revisions);
      }
    } catch {
      // Keep local list
    }
  };

  // Isolated Iframe Print Generator for Pixel-Perfect Quotation PDF (waits for S3 images)
  const handlePrintQuotation = (quote: any) => {
    const printableElement = document.getElementById('quote-printable-document');
    if (!printableElement) return;

    printMhHtmlDocument({
      documentTitle: `MH_Quotation_${quote.quoteNumber || 'Quotation'}`,
      bodyHtml: printableElement.outerHTML,
      orientation: 'portrait',
      marginMm: 8,
      copyParentStyles: true,
      extraCss: `
        .quote-printable-page {
          width: 100% !important;
          max-width: 100% !important;
          box-shadow: none !important;
          border: 1px solid #cbd5e1 !important;
          margin-bottom: 0 !important;
        }
        .quote-page-break {
          page-break-before: always;
          break-before: page;
          margin-top: 8mm;
        }
      `
    });
  };

  return (
    <div className="space-y-4">
      {toastMsg && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl text-white text-xs font-semibold shadow-2xl flex items-center gap-2 ${toastType === 'error' ? 'bg-red-600' : toastType === 'info' ? 'bg-slate-800' : 'bg-emerald-600'
            }`}
        >
          <CheckCircle2 size={15} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 1. Focused Single-Line Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-2.5">

        {/* Search Input */}
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by Lead #, Customer, Company, Machine..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:bg-white focus:border-orange-500 transition-all font-medium"
          />
        </div>

        {/* Right Action Controls: Filters, View Toggle, Import & Add Lead */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Stage Filter */}
          <SmartSelect
            value={selectedStage}
            onChange={(e) => setSelectedStage(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 focus:outline-hidden focus:border-orange-500 transition-all cursor-pointer"
          >
            <option value="">All Stages</option>
            {KANBAN_STAGES.map((s) => (
              <option key={s.id} value={s.id}>{s.title}</option>
            ))}
          </SmartSelect>

          {/* Source Filter */}
          <SmartSelect
            value={selectedSource}
            onChange={(e) => setSelectedSource(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 focus:outline-hidden focus:border-orange-500 transition-all cursor-pointer"
          >
            <option value="">All Sources</option>
            <option value="DIRECT_SALES">Direct Sales</option>
            <option value="INDIAMART">IndiaMART</option>
            <option value="TRADEINDIA">TradeIndia</option>
            <option value="EXHIBITION">Exhibition</option>
            <option value="WEBSITE">Website Portal</option>
          </SmartSelect>

          {/* View Switcher: Table vs Kanban vs Quotations & Revisions (Button Pills) */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${viewMode === 'table'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
                }`}
              title="Table View"
            >
              <TableIcon size={13} />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${viewMode === 'kanban'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
                }`}
              title="Kanban Board View (Enquiry to Dispatch)"
            >
              <Kanban size={13} />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('quotations')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${viewMode === 'quotations'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
                }`}
              title="Quotations & Revisions (R0, R1, R2...)"
            >
              <FileText size={13} />
              <span>Quotations ({totalQuotationsCount})</span>
            </button>
          </div>

          {/* Reset Filters Button (Auto-shown when any column filter or search is active) */}
          {(viewMode === 'quotations' ? hasActiveQuoteTableFilters : hasActiveLeadTableFilters) && (
            <button
              type="button"
              onClick={viewMode === 'quotations' ? resetAllQuoteFilters : resetAllLeadFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>Reset Filters</span>
            </button>
          )}

          {/* Export Branded 3-Sheet Excel Button */}
          <button
            type="button"
            disabled={isExportingExcel || filteredLeads.length === 0}
            onClick={handleExportLeadsExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
            title={`Export ${filteredLeads.length} filtered enquiry record(s) to 3-sheet Excel`}
          >
            {isExportingExcel ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
            <span>{isExportingExcel ? 'Exporting...' : 'Export Excel'}</span>
          </button>

          {/* Excel Import Button */}
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:border-orange-300 bg-slate-50 hover:bg-white text-slate-700 hover:text-orange-600 text-xs font-bold shadow-xs transition-all cursor-pointer"
          >
            <Upload size={14} className="text-slate-500" />
            <span>Import (Excel)</span>
          </button>

          {/* Manual Entry Button */}
          <button
            type="button"
            onClick={handleOpenCreateLead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <Plus size={15} />
            <span>Add Lead</span>
          </button>
        </div>

      </div>

      {/* 3. Main Content: Table View, Kanban View, or Quotations & Revisions View */}
      {viewMode === 'table' ? (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-extrabold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Lead #"
                      columnKey="leadNumber"
                      distinctValues={distinctLeadNumbers}
                      selectedValues={leadColumnFilters.leadNumber}
                      onFilterChange={(vals) => setLeadColumnFilters((p) => ({ ...p, leadNumber: vals }))}
                      currentSortField={leadSortField}
                      currentSortDirection={leadSortDirection}
                      onSortChange={(f, d) => {
                        setLeadSortField(f);
                        setLeadSortDirection(d);
                      }}
                    />
                  </th>
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Customer & Company"
                      columnKey="companyName"
                      distinctValues={distinctLeadCompanies}
                      selectedValues={leadColumnFilters.companyName}
                      onFilterChange={(vals) => setLeadColumnFilters((p) => ({ ...p, companyName: vals }))}
                      currentSortField={leadSortField}
                      currentSortDirection={leadSortDirection}
                      onSortChange={(f, d) => {
                        setLeadSortField(f);
                        setLeadSortDirection(d);
                      }}
                    />
                  </th>
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Zone"
                      columnKey="zone"
                      distinctValues={distinctLeadZones}
                      selectedValues={leadColumnFilters.zone}
                      onFilterChange={(vals) => setLeadColumnFilters((p) => ({ ...p, zone: vals }))}
                      currentSortField={leadSortField}
                      currentSortDirection={leadSortDirection}
                      onSortChange={(f, d) => {
                        setLeadSortField(f);
                        setLeadSortDirection(d);
                      }}
                    />
                  </th>
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Category"
                      columnKey="category"
                      distinctValues={distinctLeadCategories}
                      selectedValues={leadColumnFilters.category}
                      onFilterChange={(vals) => setLeadColumnFilters((p) => ({ ...p, category: vals }))}
                      currentSortField={leadSortField}
                      currentSortDirection={leadSortDirection}
                      onSortChange={(f, d) => {
                        setLeadSortField(f);
                        setLeadSortDirection(d);
                      }}
                    />
                  </th>
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Customer Requirement"
                      columnKey="requirement"
                      distinctValues={distinctLeadRequirements}
                      selectedValues={leadColumnFilters.requirement}
                      onFilterChange={(vals) => setLeadColumnFilters((p) => ({ ...p, requirement: vals }))}
                      currentSortField={leadSortField}
                      currentSortDirection={leadSortDirection}
                      onSortChange={(f, d) => {
                        setLeadSortField(f);
                        setLeadSortDirection(d);
                      }}
                    />
                  </th>
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Source"
                      columnKey="source"
                      distinctValues={distinctLeadSources}
                      selectedValues={leadColumnFilters.source}
                      onFilterChange={(vals) => setLeadColumnFilters((p) => ({ ...p, source: vals }))}
                      currentSortField={leadSortField}
                      currentSortDirection={leadSortDirection}
                      onSortChange={(f, d) => {
                        setLeadSortField(f);
                        setLeadSortDirection(d);
                      }}
                    />
                  </th>
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Stage"
                      columnKey="stage"
                      distinctValues={distinctLeadStages}
                      selectedValues={leadColumnFilters.stage}
                      onFilterChange={(vals) => setLeadColumnFilters((p) => ({ ...p, stage: vals }))}
                      currentSortField={leadSortField}
                      currentSortDirection={leadSortDirection}
                      onSortChange={(f, d) => {
                        setLeadSortField(f);
                        setLeadSortDirection(d);
                      }}
                      align="right"
                    />
                  </th>
                  <th className="py-3 px-4 text-right">Actions &amp; Stage Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      <Loader2 size={20} className="animate-spin mx-auto mb-2 text-orange-500" />
                      <span>Loading inquiries...</span>
                    </td>
                  </tr>
                ) : filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No customer leads found matching criteria.
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((ld) => {
                    const stageObj = KANBAN_STAGES.find((s) => s.id === ld.stage) || KANBAN_STAGES[0];
                    const hasMultiple = ld.products && ld.products.length > 0;
                    const noteCount = (ld.followUpNotes?.length || 0) + (ld.stageHistory?.length || 0);
                    const editPerm = getLeadEditPermission(ld);
                    const deletePerm = getLeadDeletePermission(ld);
                    return (
                      <tr key={ld._id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          <button
                            type="button"
                            onClick={() => setPreviewLead(ld)}
                            className="text-orange-600 hover:underline bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md text-[11px] cursor-pointer"
                          >
                            {ld.leadNumber}
                          </button>
                          <div className="text-[10px] text-slate-400 font-sans font-normal mt-0.5">
                            {new Date(ld.createdAt).toLocaleDateString()}
                          </div>
                          {(!editPerm.isUnlimited || !deletePerm.isUnlimited) && (
                            <div className="flex items-center gap-1 mt-1 flex-wrap font-mono text-[9px]">
                              {!editPerm.isUnlimited && (
                                <span
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border font-bold ${editPerm.allowed
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                    }`}
                                  title={editPerm.reason}
                                >
                                  <Clock size={9} />
                                  <span>E: {editPerm.countdown}</span>
                                </span>
                              )}
                              {!deletePerm.isUnlimited && (
                                <span
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border font-bold ${deletePerm.allowed
                                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                    }`}
                                  title={deletePerm.reason}
                                >
                                  <Clock size={9} />
                                  <span>D: {deletePerm.countdown}</span>
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setPreviewLead(ld)}
                            className="font-bold text-slate-900 hover:text-orange-600 hover:underline text-left block cursor-pointer"
                          >
                            {ld.companyName}
                          </button>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                            <span>{ld.customerName}</span>
                            <span>•</span>
                            <span>{ld.city || 'India'}</span>
                          </div>
                        </td>
                        {/* Zone Column */}
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${getZoneBadgeClass(
                              ld.zone
                            )}`}
                          >
                            {formatLeadZone(ld.zone)}
                          </span>
                        </td>
                        {/* Category Column */}
                        <td className="py-3 px-4">
                          {(() => {
                            const cats = getLeadCategoryLabels(ld);
                            if (cats.length === 0) return <span className="text-slate-400 text-[11px]">—</span>;
                            return (
                              <div className="flex flex-wrap gap-1">
                                {cats.map((c, i) => (
                                  <span
                                    key={i}
                                    className="inline-flex px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold"
                                  >
                                    {c}
                                  </span>
                                ))}
                              </div>
                            );
                          })()}
                        </td>
                        {/* Customer Requirement Column */}
                        <td className="py-3 px-4">
                          {hasMultiple ? (
                            <div className="flex flex-wrap gap-1">
                              {ld.products.map((p: any, idx: number) => {
                                const attCount =
                                  (Array.isArray(p.photos) ? p.photos.length : 0) +
                                  (Array.isArray(p.pdfs) ? p.pdfs.length : 0) +
                                  (Array.isArray(p.excels) ? p.excels.length : 0);
                                return (
                                  <button
                                    type="button"
                                    key={idx}
                                    onClick={() => setPreviewLead(ld)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-800 text-[10px] font-mono font-bold transition-colors cursor-pointer"
                                    title="Click to view requirement details & attachments"
                                  >
                                    {Number(p.quantity) > 1 && <span>{p.quantity}x</span>}
                                    <span>{p.modelName || p.modelCode || 'Custom Requirement'}</span>
                                    {attCount > 0 && <Paperclip size={10} className="text-orange-600" />}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPreviewLead(ld)}
                              className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-mono font-bold transition-colors cursor-pointer"
                              title="Click to view requirement details"
                            >
                              {(ld as any).machineModel || '—'}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                            {ld.source || 'DIRECT'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${stageObj.bg} ${stageObj.text} ${stageObj.border}`}>
                            {stageObj.title}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-nowrap whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setPreviewLead(ld)}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-all cursor-pointer"
                              title="Preview Enquiry Dossier"
                            >
                              <Eye size={13} />
                            </button>
                            <button
                              type="button"
                              disabled={!editPerm.allowed}
                              onClick={() => handleOpenEditLead(ld)}
                              className={`p-1.5 rounded-lg border transition-all ${editPerm.allowed
                                ? 'border-slate-200 bg-white hover:border-orange-300 text-slate-600 hover:text-orange-600 cursor-pointer'
                                : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                                }`}
                              title={editPerm.reason}
                            >
                              {editPerm.allowed ? <Edit size={13} /> : <Lock size={13} />}
                            </button>
                            <button
                              type="button"
                              disabled={!deletePerm.allowed}
                              onClick={() => setDeletingLead(ld)}
                              className={`p-1.5 rounded-lg border transition-all ${deletePerm.allowed
                                ? 'border-slate-200 bg-white hover:border-red-300 text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer'
                                : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                                }`}
                              title={deletePerm.reason}
                            >
                              <Trash2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setNotesModalLead(ld)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-[11px] transition-all cursor-pointer"
                              title="Follow-Up Notes & Stage History"
                            >
                              <MessageSquarePlus size={12} className="text-orange-500" />
                              <span>Notes ({noteCount})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenStageTransition(ld)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-orange-300 text-slate-700 hover:text-orange-600 font-bold text-[11px] transition-all cursor-pointer"
                              title="Move Stage with Transition Note"
                            >
                              <ArrowRightLeft size={12} />
                              <span>Move Stage</span>
                            </button>
                            {quotationsByLeadId[ld._id || (ld as any).id || ''] ? (
                              <button
                                type="button"
                                onClick={() => handleJumpToQuote(quotationsByLeadId[ld._id || (ld as any).id || ''])}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-bold text-xs shadow-2xs transition-all cursor-pointer"
                                title={`Open Quotation ${quotationsByLeadId[ld._id || (ld as any).id || ''].quoteNumber}`}
                              >
                                <CheckCircle2 size={12} />
                                <span>Quote Generated</span>
                                <ExternalLink size={11} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenSendQuote(ld)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
                              >
                                <Send size={12} />
                                <span>Send Quote</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={leadPage}
            pageSize={leadPageSize}
            total={totalLeadsCount}
            onPageChange={setLeadPage}
            onPageSizeChange={(nextSize) => {
              setLeadPageSize(nextSize);
              setLeadPage(1);
            }}
            isFetching={isFetchingLeads}
            itemLabel="leads"
          />
        </div>
      ) : viewMode === 'kanban' ? (
        /* Kanban View (Enquiry -> Technical Review -> Quote Sent -> Negotiation -> Won -> In Production -> Dispatched) */
        <div className="flex gap-3.5 overflow-x-auto pb-3">
          {KANBAN_STAGES.map((col) => {
            const colLeads = filteredLeads.filter((l) => (l.stage || 'NEW') === col.id);
            return (
              <div key={col.id} className="min-w-[270px] w-[270px] shrink-0 bg-slate-100/70 border border-slate-200 rounded-2xl p-3 flex flex-col space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${col.color}`}></span>
                    <span className="text-xs font-bold text-slate-800">{col.title}</span>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                    {colLeads.length}
                  </span>
                </div>

                <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[620px]">
                  {colLeads.map((ld) => {
                    const latestFollowUp = ld.followUpNotes?.[0];
                    const latestTransition = ld.stageHistory?.[0];
                    return (
                      <div
                        key={ld._id}
                        className="p-3 bg-white border border-slate-200 rounded-xl shadow-2xs hover:border-orange-300 transition-all space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-bold text-slate-400">{ld.leadNumber}</span>
                          <span className="text-xs font-mono font-black text-slate-900">
                            {formatINR((ld as any).estimatedValue?.baseAmountINR || (ld as any).estimatedValueINR || (ld as any).estimatedValue?.amount)}
                          </span>
                        </div>

                        <div>
                          <div className="text-xs font-bold text-slate-900 leading-tight">{ld.companyName}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{ld.customerName}</div>
                        </div>

                        {/* Products requested pills */}
                        <div className="flex flex-wrap gap-1">
                          {ld.products && ld.products.length > 0 ? (
                            ld.products.map((p, idx) => (
                              <span key={idx} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-orange-50 text-orange-800 border border-orange-200">
                                {p.quantity}x {p.modelCode}
                              </span>
                            ))
                          ) : (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                              {(ld as any).machineModel || 'SPM'}
                            </span>
                          )}
                        </div>

                        {/* Latest Stage / Follow-Up Note Preview */}
                        {(latestFollowUp || latestTransition) && (
                          <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80 text-[10px] text-slate-600">
                            <span className="font-bold text-slate-800 block truncate">
                              {latestFollowUp ? `Note: ${latestFollowUp.note}` : `Moved: ${latestTransition?.transitionNote}`}
                            </span>
                            <span className="text-[9px] text-slate-400">
                              {latestFollowUp?.createdByName || latestTransition?.createdByName || 'Sales'}
                            </span>
                          </div>
                        )}

                        {/* Kanban Card Actions: Notes, Move Stage, Send Quote */}
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setNotesModalLead(ld)}
                            className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[10px] font-bold transition-all cursor-pointer"
                          >
                            <MessageSquarePlus size={11} className="text-orange-500" />
                            <span>Notes ({(ld.followUpNotes?.length || 0) + (ld.stageHistory?.length || 0)})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenStageTransition(ld)}
                            className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-slate-200 bg-white hover:border-orange-300 text-slate-700 hover:text-orange-600 text-[10px] font-bold transition-all cursor-pointer"
                          >
                            <ArrowRightLeft size={11} />
                            <span>Move Stage</span>
                          </button>
                        </div>

                        {quotationsByLeadId[ld._id || (ld as any).id || ''] ? (
                          <button
                            type="button"
                            onClick={() => handleJumpToQuote(quotationsByLeadId[ld._id || (ld as any).id || ''])}
                            className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-bold transition-all cursor-pointer"
                          >
                            <CheckCircle2 size={11} />
                            <span>Quote Generated ({quotationsByLeadId[ld._id || (ld as any).id || ''].quoteNumber})</span>
                            <ExternalLink size={10} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenSendQuote(ld)}
                            className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold transition-all shadow-2xs cursor-pointer"
                          >
                            <Send size={11} />
                            <span>Send Quote</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Quotations & Immutable Revision History View (R0, R1, R2...) */
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-extrabold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Quote # & Revision"
                      columnKey="quoteNumber"
                      distinctValues={distinctQuoteNumbers}
                      selectedValues={quoteColumnFilters.quoteNumber}
                      onFilterChange={(vals) => setQuoteColumnFilters((p) => ({ ...p, quoteNumber: vals }))}
                      currentSortField={quoteSortField}
                      currentSortDirection={quoteSortDirection}
                      onSortChange={(f, d) => {
                        setQuoteSortField(f);
                        setQuoteSortDirection(d);
                      }}
                    />
                  </th>
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Customer & Company"
                      columnKey="companyName"
                      distinctValues={distinctQuoteCompanies}
                      selectedValues={quoteColumnFilters.companyName}
                      onFilterChange={(vals) => setQuoteColumnFilters((p) => ({ ...p, companyName: vals }))}
                      currentSortField={quoteSortField}
                      currentSortDirection={quoteSortDirection}
                      onSortChange={(f, d) => {
                        setQuoteSortField(f);
                        setQuoteSortDirection(d);
                      }}
                    />
                  </th>
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Grand Total (INR)"
                      columnKey="grandTotal"
                      distinctValues={distinctQuoteTotals}
                      selectedValues={quoteColumnFilters.grandTotal}
                      onFilterChange={(vals) => setQuoteColumnFilters((p) => ({ ...p, grandTotal: vals }))}
                      currentSortField={quoteSortField}
                      currentSortDirection={quoteSortDirection}
                      onSortChange={(f, d) => {
                        setQuoteSortField(f);
                        setQuoteSortDirection(d);
                      }}
                    />
                  </th>
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Delivery & Payment"
                      columnKey="deliveryTerms"
                      distinctValues={distinctQuoteDeliveries}
                      selectedValues={quoteColumnFilters.deliveryTerms}
                      onFilterChange={(vals) => setQuoteColumnFilters((p) => ({ ...p, deliveryTerms: vals }))}
                      currentSortField={quoteSortField}
                      currentSortDirection={quoteSortDirection}
                      onSortChange={(f, d) => {
                        setQuoteSortField(f);
                        setQuoteSortDirection(d);
                      }}
                    />
                  </th>
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Status"
                      columnKey="status"
                      distinctValues={distinctQuoteStatuses}
                      selectedValues={quoteColumnFilters.status}
                      onFilterChange={(vals) => setQuoteColumnFilters((p) => ({ ...p, status: vals }))}
                      currentSortField={quoteSortField}
                      currentSortDirection={quoteSortDirection}
                      onSortChange={(f, d) => {
                        setQuoteSortField(f);
                        setQuoteSortDirection(d);
                      }}
                    />
                  </th>
                  <th className="py-3 px-4">
                    <ExcelColumnFilter
                      title="Prepared By"
                      columnKey="createdByName"
                      align="right"
                      distinctValues={distinctQuotePreparedBy}
                      selectedValues={quoteColumnFilters.createdByName}
                      onFilterChange={(vals) => setQuoteColumnFilters((p) => ({ ...p, createdByName: vals }))}
                      currentSortField={quoteSortField}
                      currentSortDirection={quoteSortDirection}
                      onSortChange={(f, d) => {
                        setQuoteSortField(f);
                        setQuoteSortDirection(d);
                      }}
                    />
                  </th>
                  <th className="py-3 px-4 text-right">Revision &amp; PDF Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredQuotations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      {quotations.length === 0
                        ? 'No quotations generated yet. Click "Send Quote" on any enquiry to generate R0.'
                        : 'No quotations match your current search or column filters.'}
                    </td>
                  </tr>
                ) : (
                  filteredQuotations.map((q: any) => {
                    const qEditPerm = getQuoteEditPermission(q);
                    const qDeletePerm = getQuoteDeletePermission(q);
                    const isHighlighted = highlightedQuoteId === (q._id || q.id);
                    return (
                      <tr
                        key={q._id}
                        className={`transition-colors ${isHighlighted ? 'bg-emerald-50/70 ring-2 ring-inset ring-emerald-400' : 'hover:bg-slate-50/60'
                          }`}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900">{q.quoteNumber}</span>
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 font-mono text-[10px] font-extrabold">
                              {q.revisionCode || `R${q.revisionNumber ?? 0}`}
                            </span>
                            {(q.revisionCount || 1) > 1 && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                {q.revisionCount} Revs
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {new Date(q.createdAt).toLocaleDateString('en-IN')}
                          </div>
                          {(!qEditPerm.isUnlimited || !qDeletePerm.isUnlimited) && (
                            <div className="flex items-center gap-1 mt-1 flex-wrap font-mono text-[9px]">
                              {!qEditPerm.isUnlimited && (
                                <span
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border font-bold ${qEditPerm.allowed
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                    }`}
                                  title={qEditPerm.reason}
                                >
                                  <Clock size={9} />
                                  <span>E: {qEditPerm.countdown}</span>
                                </span>
                              )}
                              {!qDeletePerm.isUnlimited && (
                                <span
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border font-bold ${qDeletePerm.allowed
                                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                    }`}
                                  title={qDeletePerm.reason}
                                >
                                  <Clock size={9} />
                                  <span>D: {qDeletePerm.countdown}</span>
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{q.companyName}</div>
                          <div className="text-[11px] text-slate-500">{q.customerName}</div>
                        </td>
                        <td className="py-3 px-4 font-mono font-extrabold text-orange-600">
                          ₹{Number(q.grandTotalINR || q.totalAmount?.baseAmountINR || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800">{q.deliveryWeeks || 8} Weeks</div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[200px]">{q.paymentTerms}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {q.status || 'SENT'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600">
                          <div className="font-semibold text-slate-800">{q.createdByName || 'Sales Engineer'}</div>
                          {q.revisionNotes && (
                            <div className="text-[10px] text-slate-400 truncate max-w-[160px]" title={q.revisionNotes}>
                              {q.revisionNotes}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5 flex-nowrap whitespace-nowrap">
                            <button
                              type="button"
                              disabled={!qEditPerm.allowed}
                              onClick={() => handleOpenEditQuote(q)}
                              className={`p-1.5 rounded-lg border transition-all ${qEditPerm.allowed
                                ? 'border-slate-200 bg-white hover:border-orange-300 text-slate-600 hover:text-orange-600 cursor-pointer'
                                : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                                }`}
                              title={qEditPerm.reason}
                            >
                              {qEditPerm.allowed ? <Edit size={13} /> : <Lock size={13} />}
                            </button>
                            <button
                              type="button"
                              disabled={!qDeletePerm.allowed}
                              onClick={() => setDeletingQuote(q)}
                              className={`p-1.5 rounded-lg border transition-all ${qDeletePerm.allowed
                                ? 'border-slate-200 bg-white hover:border-red-300 text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer'
                                : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                                }`}
                              title={qDeletePerm.reason}
                            >
                              <Trash2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenQuotePreview(q)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
                            >
                              <Eye size={12} className="text-orange-500" />
                              <span>PDF &amp; History</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenReviseQuote(q)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-bold text-[11px] shadow-xs cursor-pointer"
                            >
                              <Copy size={12} />
                              <span>Revise (R{(q.revisionNumber ?? 0) + 1})</span>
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
          <TablePagination
            page={quotePage}
            pageSize={quotePageSize}
            total={totalQuotationsCount}
            onPageChange={setQuotePage}
            onPageSizeChange={(nextSize) => {
              setQuotePageSize(nextSize);
              setQuotePage(1);
            }}
            isFetching={isFetchingQuotations}
            itemLabel="quotations"
          />
        </div>
      )}

      {/* 4. Modal: Create / Edit Customer Enquiry with Customer Requirement Details */}
      {isAddLeadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-6xl xl:max-w-7xl 2xl:max-w-[1560px] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Inbox size={18} />
                </div>
                <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                  {editingLead ? `Edit Customer Enquiry — ${editingLead.leadNumber}` : 'New Customer Enquiry'}
                </h3>
              </div>
              <div className="flex items-center gap-3">
                <span className="px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-[11px] font-bold text-red-700">
                  <span className="text-red-600 font-extrabold">*</span> Required fields
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddLeadModalOpen(false);
                    setEditingLead(null);
                  }}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateLeadSubmit} noValidate className="flex flex-col flex-1 min-h-0">
              <div className="p-6 pb-44 space-y-6 overflow-y-auto flex-1">
                {/* Customer Information Grid (No GSTIN — Compulsory Fields Marked with Red * & Highlight) */}
                <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-2">
                    Customer &amp; Enquiry Details
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Customer / Contact Name <span className="text-red-500 font-bold ml-0.5">*</span>
                      </label>
                      <input
                        type="text"
                        value={newLead.customerName}
                        onChange={(e) => setNewLead({ ...newLead, customerName: e.target.value })}
                        className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium border focus:outline-none transition-all ${
                          leadFormSubmitted && !newLead.customerName.trim()
                            ? 'border-red-400 bg-red-50/60 text-red-950'
                            : !newLead.customerName.trim()
                            ? 'bg-white border-slate-200 border-l-2 border-l-red-400 focus:border-orange-500'
                            : 'bg-white border-slate-200 focus:border-orange-500'
                        }`}
                        placeholder="Contact name"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Company / Organization <span className="text-red-500 font-bold ml-0.5">*</span>
                      </label>
                      <input
                        type="text"
                        value={newLead.companyName}
                        onChange={(e) => setNewLead({ ...newLead, companyName: e.target.value })}
                        className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium border focus:outline-none transition-all ${
                          leadFormSubmitted && !newLead.companyName.trim()
                            ? 'border-red-400 bg-red-50/60 text-red-950'
                            : !newLead.companyName.trim()
                            ? 'bg-white border-slate-200 border-l-2 border-l-red-400 focus:border-orange-500'
                            : 'bg-white border-slate-200 focus:border-orange-500'
                        }`}
                        placeholder="Company name"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Contact Phone / WhatsApp <span className="text-red-500 font-bold ml-0.5">*</span>
                      </label>
                      <input
                        type="text"
                        value={newLead.contactPhone}
                        onChange={(e) => setNewLead({ ...newLead, contactPhone: e.target.value })}
                        className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-mono font-medium border focus:outline-none transition-all ${
                          leadFormSubmitted && !newLead.contactPhone.trim()
                            ? 'border-red-400 bg-red-50/60 text-red-950'
                            : !newLead.contactPhone.trim()
                            ? 'bg-white border-slate-200 border-l-2 border-l-red-400 focus:border-orange-500'
                            : 'bg-white border-slate-200 focus:border-orange-500'
                        }`}
                        placeholder="+91 ..."
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Contact Email
                      </label>
                      <input
                        type="email"
                        value={newLead.contactEmail}
                        onChange={(e) => setNewLead({ ...newLead, contactEmail: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-orange-500"
                        placeholder="email@company.com"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Inquiry Source <span className="text-red-500 font-bold ml-0.5">*</span>
                      </label>
                      <SmartSelect
                        value={newLead.source}
                        onChange={(e) => setNewLead({ ...newLead, source: e.target.value })}
                        className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium"
                      >
                        <option value="DIRECT_SALES">Direct Sales</option>
                        <option value="INDIAMART">IndiaMART</option>
                        <option value="TRADEINDIA">TradeIndia</option>
                        <option value="EXHIBITION">Exhibition</option>
                        <option value="WEBSITE">Website Portal</option>
                      </SmartSelect>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">Priority</label>
                      <SmartSelect
                        value={newLead.priority}
                        onChange={(e) => setNewLead({ ...newLead, priority: e.target.value })}
                        className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium"
                      >
                        <option value="LOW">Low Priority</option>
                        <option value="MEDIUM">Medium Priority</option>
                        <option value="HIGH">High Priority</option>
                        <option value="URGENT">Urgent Priority</option>
                      </SmartSelect>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Zone <span className="text-red-500 font-bold ml-0.5">*</span>
                      </label>
                      <SmartSelect
                        value={newLead.zone}
                        onChange={(e) => setNewLead({ ...newLead, zone: e.target.value })}
                        className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold border transition-all ${
                          leadFormSubmitted && !newLead.zone
                            ? 'border-red-400 bg-red-50/60 text-red-950'
                            : !newLead.zone
                            ? 'bg-white border-slate-200 border-l-2 border-l-red-400'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <option value="">Select Zone...</option>
                        <option value="NORTH">North</option>
                        <option value="EAST">East</option>
                        <option value="WEST">West</option>
                        <option value="SOUTH">South</option>
                      </SmartSelect>
                      {leadFormSubmitted && !newLead.zone && (
                        <p className="text-[11px] text-red-600 font-semibold mt-1">Please select a Zone.</p>
                      )}
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">City, State &amp; Country</label>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={newLead.city}
                          onChange={(e) => setNewLead({ ...newLead, city: e.target.value })}
                          className="px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs"
                          placeholder="City"
                        />
                        <input
                          type="text"
                          value={newLead.state}
                          onChange={(e) => setNewLead({ ...newLead, state: e.target.value })}
                          className="px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs"
                          placeholder="State"
                        />
                        <input
                          type="text"
                          value={newLead.country}
                          onChange={(e) => setNewLead({ ...newLead, country: e.target.value })}
                          className="px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs"
                          placeholder="Country"
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-2 lg:col-span-4">
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">General Enquiry Notes</label>
                      <input
                        type="text"
                        value={newLead.notes}
                        onChange={(e) => setNewLead({ ...newLead, notes: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-orange-500"
                        placeholder="Delivery expectation / remarks"
                      />
                    </div>
                  </div>
                </div>

                {/* Customer Requirement Details Section */}
                <div className="border border-slate-200 rounded-2xl p-5 bg-slate-50/70 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <Cpu size={16} className="text-orange-500" />
                      <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                        Customer Requirement Details ({newLead.products.length})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddProductRow}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Add Requirement</span>
                    </button>
                  </div>

                  <div className="space-y-4">
                    {newLead.products.map((prod, idx) => (
                      <div
                        key={idx}
                        className="p-4 sm:p-5 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-3.5"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-end">
                          {/* Category (From CRM Masters -> Categories) */}
                          <div className="sm:col-span-4">
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                              Category <span className="text-red-500 font-bold ml-0.5">*</span>
                            </label>
                            <SmartSelect
                              value={prod.categoryId || ''}
                              onChange={(e) => handleProductChange(idx, 'categoryId', e.target.value)}
                              className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold border transition-all ${
                                leadFormSubmitted && masterCategories.length > 0 && !prod.categoryId
                                  ? 'border-red-400 bg-red-50/60 text-red-950'
                                  : !prod.categoryId
                                  ? 'bg-white border-slate-200 border-l-2 border-l-red-400'
                                  : 'bg-white border-slate-200'
                              }`}
                            >
                              <option value="">
                                {masterCategories.length > 0
                                  ? 'Select Category...'
                                  : 'No categories yet — add in CRM Masters > Categories'}
                              </option>
                              {masterCategories.map((cat: any) => (
                                <option key={cat.id || cat._id} value={cat.id || cat._id}>
                                  {cat.code ? `[${cat.code}] ` : ''}
                                  {cat.name}
                                </option>
                              ))}
                            </SmartSelect>
                          </div>

                          {/* Customer Requirement */}
                          <div className="sm:col-span-5">
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                              Customer Requirement <span className="text-red-500 font-bold ml-0.5">*</span>
                            </label>
                            <input
                              type="text"
                              value={prod.modelName || prod.modelCode}
                              onChange={(e) => handleProductChange(idx, 'modelName', e.target.value)}
                              placeholder="Enter customer requirement / machine description"
                              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold border focus:outline-none transition-all ${
                                leadFormSubmitted && !(prod.modelName || prod.modelCode).trim()
                                  ? 'border-red-400 bg-red-50/60 text-red-950'
                                  : !(prod.modelName || prod.modelCode).trim()
                                  ? 'bg-white border-slate-200 border-l-2 border-l-red-400 focus:border-orange-500'
                                  : 'bg-white border-slate-200 focus:border-orange-500'
                              }`}
                            />
                          </div>

                          {/* Quantity */}
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                              Qty <span className="text-red-500 font-bold ml-0.5">*</span>
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={prod.quantity}
                              onChange={(e) => handleProductChange(idx, 'quantity', Number(e.target.value) || 1)}
                              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold focus:border-orange-500 focus:outline-none"
                            />
                          </div>

                          {/* Delete Row */}
                          <div className="sm:col-span-1 flex justify-end">
                            {newLead.products.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveProductRow(idx)}
                                className="p-2.5 rounded-xl text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                                title="Remove Requirement"
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                              Technical Specifications &amp; Details
                            </label>
                            <textarea
                              rows={3}
                              placeholder="Enter detailed specifications, wire range, spindles, automation/tooling requirements..."
                              value={prod.specifications}
                              onChange={(e) => handleProductChange(idx, 'specifications', e.target.value)}
                              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs placeholder:text-slate-400 focus:bg-white focus:border-orange-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                              Remark
                            </label>
                            <textarea
                              rows={3}
                              placeholder="Add specific remarks, delivery notes, or special instructions for this requirement..."
                              value={(prod as any).remark || ''}
                              onChange={(e) => handleProductChange(idx, 'remark', e.target.value)}
                              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs placeholder:text-slate-400 focus:bg-white focus:border-orange-500 focus:outline-none"
                            />
                          </div>
                        </div>

                        {/* Per-Requirement Attachments: Photos, PDFs & Excel Files */}
                        <div className="pt-3 border-t border-slate-100 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mr-1">
                              Attachments:
                            </span>

                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-[11px] font-bold cursor-pointer transition-colors">
                              {uploadingAttachmentKey === `${idx}-photos` ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <ImageIcon size={12} />
                              )}
                              <span>Upload Photos</span>
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                className="hidden"
                                onChange={(e) => {
                                  handleUploadRequirementFiles(idx, 'photos', e.target.files);
                                  e.target.value = '';
                                }}
                              />
                            </label>

                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[11px] font-bold cursor-pointer transition-colors">
                              {uploadingAttachmentKey === `${idx}-pdfs` ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <FileText size={12} />
                              )}
                              <span>Upload PDF</span>
                              <input
                                type="file"
                                accept="application/pdf,.pdf"
                                multiple
                                className="hidden"
                                onChange={(e) => {
                                  handleUploadRequirementFiles(idx, 'pdfs', e.target.files);
                                  e.target.value = '';
                                }}
                              />
                            </label>

                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-bold cursor-pointer transition-colors">
                              {uploadingAttachmentKey === `${idx}-excels` ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <FileSpreadsheet size={12} />
                              )}
                              <span>Upload Excel</span>
                              <input
                                type="file"
                                accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                                multiple
                                className="hidden"
                                onChange={(e) => {
                                  handleUploadRequirementFiles(idx, 'excels', e.target.files);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          </div>

                          {/* Uploaded Thumbnails & File Pills */}
                          {((Array.isArray((prod as any).photos) && (prod as any).photos.length > 0) ||
                            (Array.isArray((prod as any).pdfs) && (prod as any).pdfs.length > 0) ||
                            (Array.isArray((prod as any).excels) && (prod as any).excels.length > 0)) && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {Array.isArray((prod as any).photos) &&
                                (prod as any).photos.map((ph: any, fIdx: number) => (
                                  <div
                                    key={`ph-${fIdx}`}
                                    className="relative group w-14 h-14 rounded-xl border border-slate-200 overflow-hidden bg-slate-100 shrink-0"
                                  >
                                    <img src={ph.url} alt={ph.name} className="w-full h-full object-cover" />
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveRequirementFile(idx, 'photos', fIdx)}
                                      className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center opacity-90 hover:opacity-100 cursor-pointer"
                                      title="Remove photo"
                                    >
                                      <X size={10} />
                                    </button>
                                  </div>
                                ))}

                              {Array.isArray((prod as any).pdfs) &&
                                (prod as any).pdfs.map((doc: any, fIdx: number) => (
                                  <div
                                    key={`pdf-${fIdx}`}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-red-50 border border-red-200 text-[11px] font-semibold text-red-800 max-w-[220px]"
                                  >
                                    <FileText size={12} className="shrink-0" />
                                    <span className="truncate">{doc.name}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveRequirementFile(idx, 'pdfs', fIdx)}
                                      className="text-red-500 hover:text-red-700 cursor-pointer shrink-0"
                                    >
                                      <X size={12} />
                                    </button>
                                  </div>
                                ))}

                              {Array.isArray((prod as any).excels) &&
                                (prod as any).excels.map((xl: any, fIdx: number) => (
                                  <div
                                    key={`xl-${fIdx}`}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800 max-w-[220px]"
                                  >
                                    <FileSpreadsheet size={12} className="shrink-0" />
                                    <span className="truncate">{xl.name}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveRequirementFile(idx, 'excels', fIdx)}
                                      className="text-emerald-600 hover:text-emerald-800 cursor-pointer shrink-0"
                                    >
                                      <X size={12} />
                                    </button>
                                  </div>
                                ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="bg-slate-50 px-6 py-3.5 flex items-center justify-end gap-2.5 border-t border-slate-200 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddLeadModalOpen(false);
                    setEditingLead(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingLead || isUpdatingLead}
                  className="px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isCreatingLead || isUpdatingLead
                    ? 'Saving...'
                    : editingLead
                      ? 'Save Enquiry Changes'
                      : 'Save Customer Enquiry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4B. Clickable Enquiry Preview Dossier */}
      {previewLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl xl:max-w-7xl 2xl:max-w-[1560px] max-h-[94vh] flex flex-col overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Inbox size={18} />
                </div>
                <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                  Enquiry Dossier — {previewLead.leadNumber}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {getLeadEditPermission(previewLead).allowed && (
                  <button
                    type="button"
                    onClick={() => {
                      const ld = previewLead;
                      setPreviewLead(null);
                      handleOpenEditLead(ld);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl cursor-pointer"
                  >
                    <Edit size={13} />
                    <span>Edit</span>
                  </button>
                )}
                {quotationsByLeadId[previewLead._id || previewLead.id] ? (
                  <button
                    type="button"
                    onClick={() => {
                      const q = quotationsByLeadId[previewLead._id || previewLead.id];
                      setPreviewLead(null);
                      handleJumpToQuote(q);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl cursor-pointer"
                  >
                    <CheckCircle2 size={13} />
                    <span>Quote Generated ({quotationsByLeadId[previewLead._id || previewLead.id].quoteNumber})</span>
                    <ExternalLink size={11} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const ld = previewLead;
                      setPreviewLead(null);
                      handleOpenSendQuote(ld);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-orange-500 hover:bg-orange-600 text-white rounded-xl cursor-pointer"
                  >
                    <Send size={13} />
                    <span>Send Quote</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewLead(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
              {/* Customer & Contact Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Company</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewLead.companyName || '—'}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Contact Person</div>
                  <div className="font-semibold text-slate-800 mt-0.5">{previewLead.customerName || '—'}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Phone</div>
                  <div className="font-mono font-semibold text-slate-800 mt-0.5">
                    {previewLead.contactPhone || previewLead.phone || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Email</div>
                  <div className="font-semibold text-slate-800 mt-0.5 truncate">
                    {previewLead.contactEmail || previewLead.email || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Location &amp; Zone</div>
                  <div className="font-semibold text-slate-800 mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span>
                      {[previewLead.city, previewLead.state, previewLead.country].filter(Boolean).join(', ') || '—'}
                    </span>
                    {previewLead.zone && (
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${getZoneBadgeClass(
                          previewLead.zone
                        )}`}
                      >
                        {formatLeadZone(previewLead.zone)} Zone
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Source / Priority</div>
                  <div className="font-bold text-slate-800 mt-0.5">
                    {previewLead.source || 'DIRECT_SALES'} • {previewLead.priority || 'MEDIUM'}
                  </div>
                </div>
              </div>

              {/* Customer Requirement Details — Modern 2-Column Split Cards (Photos & Files on Left, Details on Right) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <Cpu size={14} className="text-orange-500" />
                    <span>
                      Customer Requirement Details ({Array.isArray(previewLead.products) ? previewLead.products.length : 0})
                    </span>
                  </h4>
                </div>

                {Array.isArray(previewLead.products) && previewLead.products.length > 0 ? (
                  <div className="space-y-4">
                    {previewLead.products.map((p: any, i: number) => {
                      const qty = Number(p.quantity) || 1;
                      const photos = Array.isArray(p.photos) ? p.photos : [];
                      const pdfs = Array.isArray(p.pdfs) ? p.pdfs : [];
                      const excels = Array.isArray(p.excels) ? p.excels : [];
                      const hasAnyAttachment = photos.length > 0 || pdfs.length > 0 || excels.length > 0;
                      const selectedPhotoIndex = Math.min(activePreviewPhotoIdx[i] || 0, Math.max(0, photos.length - 1));
                      const heroPhoto = photos[selectedPhotoIndex];

                      return (
                        <div
                          key={i}
                          className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-12"
                        >
                          {/* LEFT PANEL (lg:col-span-5): Photos & Attached Files (PDF / Excel) */}
                          <div className="lg:col-span-5 bg-slate-50/80 border-b lg:border-b-0 lg:border-r border-slate-200 p-4 sm:p-5 flex flex-col gap-4">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                                <Paperclip size={12} className="text-orange-500" />
                                <span>Photos &amp; Documents</span>
                              </span>
                              {hasAnyAttachment && (
                                <span className="text-[10px] font-mono font-bold text-slate-500">
                                  {photos.length + pdfs.length + excels.length} file(s)
                                </span>
                              )}
                            </div>

                            {!hasAnyAttachment ? (
                              <div className="flex-1 min-h-[120px] rounded-xl border border-dashed border-slate-200 bg-white/70 flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                                <ImageIcon size={22} className="text-slate-300 mb-1.5" />
                                <span className="text-[11px] font-semibold">No photos or files attached</span>
                              </div>
                            ) : (
                              <>
                                {/* Featured Photo Showcase + Thumbnail Strip */}
                                {photos.length > 0 && heroPhoto && (
                                  <div className="space-y-2.5">
                                    <div className="group relative rounded-xl border border-slate-200 bg-white overflow-hidden aspect-[16/10] flex items-center justify-center shadow-2xs">
                                      <img
                                        src={heroPhoto.url}
                                        alt={heroPhoto.name || 'Requirement Photo'}
                                        onClick={() =>
                                          setZoomedPhoto({ url: heroPhoto.url, name: heroPhoto.name || 'Photo' })
                                        }
                                        className="w-full h-full object-contain cursor-pointer transition-transform duration-200 group-hover:scale-[1.02]"
                                      />
                                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 opacity-95">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setZoomedPhoto({ url: heroPhoto.url, name: heroPhoto.name || 'Photo' })
                                          }
                                          title="Enlarge Photo"
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/95 hover:bg-white border border-slate-200 text-slate-800 font-bold text-[10px] shadow-xs cursor-pointer"
                                        >
                                          <ZoomIn size={12} className="text-orange-600" />
                                          <span>Zoom</span>
                                        </button>
                                        <a
                                          href={heroPhoto.url}
                                          download={heroPhoto.name || 'photo.png'}
                                          title="Download Photo"
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-bold text-[10px] shadow-xs"
                                        >
                                          <Download size={12} />
                                        </a>
                                      </div>
                                      {heroPhoto.name && (
                                        <div className="absolute inset-x-0 bottom-0 bg-white/90 border-t border-slate-200/80 px-3 py-1 text-[10px] font-semibold text-slate-700 truncate">
                                          {heroPhoto.name}
                                        </div>
                                      )}
                                    </div>

                                    {photos.length > 1 && (
                                      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                                        {photos.map((ph: any, pIdx: number) => (
                                          <button
                                            key={pIdx}
                                            type="button"
                                            onClick={() =>
                                              setActivePreviewPhotoIdx((prev) => ({ ...prev, [i]: pIdx }))
                                            }
                                            className={`relative w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 bg-white transition-all cursor-pointer ${
                                              selectedPhotoIndex === pIdx
                                                ? 'border-orange-500 ring-2 ring-orange-500/20'
                                                : 'border-slate-200 hover:border-slate-300 opacity-80 hover:opacity-100'
                                            }`}
                                          >
                                            <img
                                              src={ph.url}
                                              alt={ph.name || `Photo ${pIdx + 1}`}
                                              className="w-full h-full object-cover"
                                            />
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* PDF Documents List */}
                                {pdfs.length > 0 && (
                                  <div className="space-y-1.5">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                      PDF Documents ({pdfs.length})
                                    </div>
                                    {pdfs.map((doc: any, dIdx: number) => (
                                      <div
                                        key={dIdx}
                                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-red-200/90 shadow-2xs text-[11px]"
                                      >
                                        <div className="flex items-center gap-2 font-semibold text-slate-800 min-w-0">
                                          <div className="w-7 h-7 rounded-lg bg-red-50 text-red-600 border border-red-200 flex items-center justify-center shrink-0">
                                            <FileText size={13} />
                                          </div>
                                          <span className="truncate">{doc.name || 'Document.pdf'}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <a
                                            href={doc.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-bold text-[10px]"
                                          >
                                            <ExternalLink size={11} />
                                            <span>See PDF</span>
                                          </a>
                                          <a
                                            href={doc.url}
                                            download={doc.name || 'document.pdf'}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[10px]"
                                            title="Download PDF"
                                          >
                                            <Download size={11} />
                                          </a>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {/* Excel Spreadsheets List */}
                                {excels.length > 0 && (
                                  <div className="space-y-1.5">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                      Excel Files ({excels.length})
                                    </div>
                                    {excels.map((xl: any, xIdx: number) => (
                                      <div
                                        key={xIdx}
                                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-emerald-200/90 shadow-2xs text-[11px]"
                                      >
                                        <div className="flex items-center gap-2 font-semibold text-slate-800 min-w-0">
                                          <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shrink-0">
                                            <FileSpreadsheet size={13} />
                                          </div>
                                          <span className="truncate">{xl.name || 'Spreadsheet.xlsx'}</span>
                                        </div>
                                        <a
                                          href={xl.url}
                                          download={xl.name || 'spreadsheet.xlsx'}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] shrink-0"
                                        >
                                          <Download size={11} />
                                          <span>Download</span>
                                        </a>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </>
                            )}
                          </div>

                          {/* RIGHT PANEL (lg:col-span-7): Category, Requirement Name, Qty, Specifications & Remark */}
                          <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col gap-4 bg-white">
                            {/* Top Meta Row: Index + Category Badge + Qty Pill */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 font-mono text-[11px] font-extrabold">
                                  #{i + 1}
                                </span>
                                {p.categoryName || p.categoryCode ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-orange-50 text-orange-700 border border-orange-200 text-[11px] font-bold">
                                    {p.categoryCode && <span className="font-mono">[{p.categoryCode}]</span>}
                                    <span>{p.categoryName || 'Category'}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex px-2.5 py-1 rounded-xl bg-slate-100 text-slate-500 text-[11px] font-semibold">
                                    Uncategorized
                                  </span>
                                )}
                              </div>

                              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-900/5 border border-slate-200 text-slate-800 text-xs font-extrabold font-mono">
                                <span className="text-[10px] font-sans uppercase text-slate-500">Qty:</span>
                                <span>{qty}</span>
                              </div>
                            </div>

                            {/* Customer Requirement Heading */}
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                                Customer Requirement
                              </div>
                              <h5 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug">
                                {p.modelName || p.modelCode || 'Custom Requirement'}
                              </h5>
                            </div>

                            {/* Technical Specifications & Details */}
                            <div className="flex-1">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                                Technical Specifications &amp; Details
                              </div>
                              {p.specifications ? (
                                <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                                  {p.specifications}
                                </div>
                              ) : (
                                <div className="p-3 rounded-xl bg-slate-50/50 border border-dashed border-slate-200 text-[11px] text-slate-400">
                                  No technical specifications entered.
                                </div>
                              )}
                            </div>

                            {/* Remark Callout */}
                            {p.remark && (
                              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 leading-relaxed">
                                <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 mb-1">
                                  Remark
                                </div>
                                <div className="whitespace-pre-wrap font-medium">{p.remark}</div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-5 rounded-2xl border border-dashed border-slate-200 text-slate-500 text-center">
                    {previewLead.machineRequirement || previewLead.machineModel || 'No customer requirements attached.'}
                  </div>
                )}
              </div>

              {/* Notes & Follow-Up History */}
              {previewLead.notes && (
                <div className="p-4 rounded-xl border border-slate-200 bg-white">
                  <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Enquiry Notes</div>
                  <p className="text-slate-700 whitespace-pre-wrap">{previewLead.notes}</p>
                </div>
              )}

              {/* Dual-Card Audit Trail */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Created By</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewLead.createdByName || 'System'}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {previewLead.createdAt ? new Date(previewLead.createdAt).toLocaleString('en-IN') : '—'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Last Updated By</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewLead.updatedByName || 'System'}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {previewLead.updatedAt ? new Date(previewLead.updatedAt).toLocaleString('en-IN') : '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4C. Friendly Delete Confirmation Dialog (Zero window.confirm) */}
      {deletingLead && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Delete this enquiry?</h3>
              <button
                type="button"
                onClick={() => setDeletingLead(null)}
                className="text-slate-400 hover:text-slate-800 p-1 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 text-xs text-slate-600">
              Remove enquiry <span className="font-mono font-bold text-slate-900">{deletingLead.leadNumber}</span> for{' '}
              <span className="font-bold text-slate-900">{deletingLead.companyName}</span>? Once removed, you won&apos;t be
              able to recover this record.
            </div>
            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingLead(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                Keep it
              </button>
              <button
                type="button"
                disabled={isDeletingLead}
                onClick={handleConfirmDeleteLead}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-50"
              >
                {isDeletingLead ? 'Deleting...' : 'Yes, delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Modal: Expansive Quotation Builder Form (R0 Initial or Revision R1, R2...) */}
      {activeQuoteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4 md:p-6 overflow-y-auto">
          <div className="w-full max-w-6xl xl:max-w-7xl 2xl:max-w-[1440px] max-h-[92vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            {/* Header Ribbon */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  {activeQuoteModal.mode === 'REVISE' ? (
                    <Copy size={18} />
                  ) : activeQuoteModal.mode === 'EDIT' ? (
                    <Edit size={18} />
                  ) : (
                    <FileText size={18} />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                      {activeQuoteModal.mode === 'REVISE'
                        ? `Create Quotation Revision — ${activeQuoteModal.targetQuote?.quoteNumber || 'Quotation'}`
                        : activeQuoteModal.mode === 'EDIT'
                          ? `Edit Quotation — ${activeQuoteModal.targetQuote?.quoteNumber || 'Quotation'}`
                          : `Generate Official Quotation (R0) — ${activeQuoteModal.lead?.leadNumber || 'Inquiry'}`}
                    </h3>
                    <span className="px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-red-600 text-[10px] font-bold">
                      * Required fields
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveQuoteModal(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveQuotation} className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">

                {/* Alert Banners */}
                {quoteErrorMsg && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2.5">
                    <AlertCircle size={16} className="text-red-600 flex-shrink-0" />
                    <span className="font-medium">{quoteErrorMsg}</span>
                  </div>
                )}
                {quoteSuccessMsg && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5">
                    <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0" />
                    <span className="font-medium">{quoteSuccessMsg}</span>
                  </div>
                )}

                {/* Mandatory Revision Notes Card (For Revisions) */}
                {activeQuoteModal.mode === 'REVISE' && (
                  <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                        <History size={14} className="text-amber-600" />
                        <span>
                          Revision Notes / Commercial Changes
                          <span className="text-red-500 font-bold ml-0.5">*</span>
                        </span>
                      </label>
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white text-amber-700 border border-amber-300">
                        Targeting R{(activeQuoteModal.targetQuote?.revisionNumber ?? 0) + 1}
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      required
                      value={quoteRevisionNotes}
                      onChange={(e) => setQuoteRevisionNotes(e.target.value)}
                      placeholder="Describe commercial or technical changes for this revision..."
                      className={`w-full px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs text-slate-900 focus:outline-hidden focus:border-orange-500 ${
                        !quoteRevisionNotes.trim() ? 'border-l-2 border-l-red-400' : ''
                      }`}
                    />
                  </div>
                )}

                {/* Section 1: Customer Profile, Kind Attn & Valid Up To Date */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                      <Building2 size={14} className="text-orange-500" />
                      <span>Customer Profile, Kind Attn &amp; Validity</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Company / Organization<span className="text-red-500 font-bold ml-0.5">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={quoteCompanyName}
                        onChange={(e) => setQuoteCompanyName(e.target.value)}
                        placeholder="Company name"
                        className={`w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-hidden focus:border-orange-500 ${
                          !quoteCompanyName.trim() ? 'border-l-2 border-l-red-400' : ''
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Kind Attn<span className="text-red-500 font-bold ml-0.5">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={quoteCustomerName}
                        onChange={(e) => setQuoteCustomerName(e.target.value)}
                        placeholder="Contact person name"
                        className={`w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-hidden focus:border-orange-500 ${
                          !quoteCustomerName.trim() ? 'border-l-2 border-l-red-400' : ''
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Mobile</label>
                      <input
                        type="text"
                        value={quoteContactPhone}
                        onChange={(e) => setQuoteContactPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-hidden focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">E-mail</label>
                      <input
                        type="email"
                        value={quoteContactEmail}
                        onChange={(e) => setQuoteContactEmail(e.target.value)}
                        placeholder="client@company.com"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-hidden focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Valid Up To Date</label>
                      <input
                        type="date"
                        value={quoteValidUntilDate}
                        onChange={(e) => setQuoteValidUntilDate(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-800 focus:outline-hidden focus:border-orange-500"
                      />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-5">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Complete Address</label>
                      <textarea
                        rows={2}
                        value={quoteBillingAddress}
                        onChange={(e) => {
                          setQuoteBillingAddress(e.target.value);
                          setQuoteShippingAddress(e.target.value);
                        }}
                        placeholder="Complete company / site address..."
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-hidden focus:border-orange-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 2: Machine Line Items & Pricing */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900 block">
                      Line Items &amp; Technical Scope ({quoteItems.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAddLineItem('NUMERIC')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold shadow-xs cursor-pointer"
                      >
                        <Plus size={13} className="text-orange-600" />
                        <span>Add Machine Item</span>
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-2xl shadow-xs">
                    <table className="w-full text-left text-xs bg-white">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase">
                        <tr>
                          <th className="py-2.5 px-3 w-10 text-center">#</th>
                          <th className="py-2.5 px-3 w-[26%] min-w-[230px]">Machine Model</th>
                          <th className="py-2.5 px-3 w-[26%] min-w-[230px]">
                            Machine Specification<span className="text-red-500 font-bold ml-0.5">*</span>
                          </th>
                          <th className="py-2.5 px-3 w-24">HSN</th>
                          <th className="py-2.5 px-3 w-20 text-center">
                            Qty<span className="text-red-500 font-bold ml-0.5">*</span>
                          </th>
                          <th className="py-2.5 px-3 w-20">UOM</th>
                          <th className="py-2.5 px-3 w-36 text-right">
                            Unit Price (₹)<span className="text-red-500 font-bold ml-0.5">*</span>
                          </th>
                          <th className="py-2.5 px-3 w-36 text-right">Line Total (₹)</th>
                          <th className="py-2.5 px-3 w-10 text-center"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {quoteItems.map((item, idx) => (
                          <tr key={item.id || idx} className="hover:bg-slate-50/60 transition-colors">
                            <td className="py-2 px-3 text-center font-mono text-slate-400 font-bold">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3">
                              <textarea
                                rows={2}
                                value={item.modelCode || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  handleLineItemChange(item.id, 'modelCode', val);
                                  handleLineItemChange(item.id, 'itemCode', val);
                                }}
                                placeholder="Machine model..."
                                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:border-orange-500 focus:outline-hidden"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <textarea
                                rows={2}
                                required
                                value={item.description}
                                onChange={(e) => handleLineItemChange(item.id, 'description', e.target.value)}
                                placeholder="Machine model & technical specifications..."
                                className={`w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-orange-500 focus:outline-hidden ${
                                  !String(item.description || '').trim() ? 'border-l-2 border-l-red-400' : ''
                                }`}
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="text"
                                value={item.hsnCode || '8479'}
                                onChange={(e) => handleLineItemChange(item.id, 'hsnCode', e.target.value)}
                                className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                required
                                min={1}
                                value={item.quantity || 1}
                                onChange={(e) => handleLineItemChange(item.id, 'quantity', Number(e.target.value))}
                                className={`w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-center focus:bg-white focus:border-orange-500 focus:outline-hidden ${
                                  !item.quantity || Number(item.quantity) <= 0 ? 'border-l-2 border-l-red-400' : ''
                                }`}
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="text"
                                value={item.uom || 'No.'}
                                onChange={(e) => handleLineItemChange(item.id, 'uom', e.target.value)}
                                className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-center"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                required
                                min={0}
                                value={item.unitPrice}
                                onChange={(e) => handleLineItemChange(item.id, 'unitPrice', Number(e.target.value))}
                                className={`w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold text-right text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-hidden ${
                                  item.unitPrice === undefined || item.unitPrice === null || Number(item.unitPrice) < 0
                                    ? 'border-l-2 border-l-red-400'
                                    : ''
                                }`}
                              />
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-extrabold text-orange-600">
                              {`₹${(Number(item.quantity || 1) * Number(item.unitPrice || 0)).toLocaleString('en-IN')}`}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveLineItem(item.id)}
                                className="text-slate-400 hover:text-red-600 p-1 rounded-lg transition-colors cursor-pointer"
                                title="Remove item"
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Section 3: Commercial Pricing & Taxation Setup (Simple, Clear, Human-Understandable) */}
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                      <CreditCard size={14} className="text-orange-500" />
                      <span>Commercial Pricing &amp; Taxation Setup</span>
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Standardized packaging, freight options, and GST calculation.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Card A: Packaging & Forwarding */}
                    <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">Packaging &amp; Forwarding</span>
                        <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {quotePackingType}
                        </span>
                      </div>
                      <SmartSelect
                        value={quotePackingType}
                        onChange={(e) => setQuotePackingType(e.target.value as any)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                      >
                        <option value="INCLUDED">Inclusive in Machine Price</option>
                        <option value="PERCENT">Percentage (%) of Machine Base</option>
                        <option value="FIXED">Fixed Lump-Sum Amount (₹)</option>
                      </SmartSelect>

                      {quotePackingType !== 'INCLUDED' && (
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            {quotePackingType === 'PERCENT' ? 'Packaging Rate (%)' : 'Packaging Charge (₹)'}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={quotePackingValue}
                            onChange={(e) => setQuotePackingValue(Number(e.target.value))}
                            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold"
                          />
                        </div>
                      )}

                      <div className="pt-1 flex items-center justify-between border-t border-slate-100">
                        <span className="text-[11px] text-slate-600">GST on Packing:</span>
                        <button
                          type="button"
                          onClick={() => setQuoteIsPackingGstApplicable(!quoteIsPackingGstApplicable)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${quoteIsPackingGstApplicable
                            ? 'bg-orange-500 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                          {quoteIsPackingGstApplicable ? 'GST Applicable' : 'No Tax'}
                        </button>
                      </div>
                    </div>

                    {/* Card B: Transportation / Freight */}
                    <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">Transportation / Freight</span>
                        <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {quoteTransportationType}
                        </span>
                      </div>
                      <SmartSelect
                        value={quoteTransportationType}
                        onChange={(e) => setQuoteTransportationType(e.target.value as any)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                      >
                        <option value="BUYER_ACTUALS">To Buyer's Account (Pay at Delivery / Actuals)</option>
                        <option value="INCLUDED">Inclusive (Free Delivery by MH)</option>
                        <option value="FIXED">Fixed Freight Added on Invoice (₹)</option>
                      </SmartSelect>

                      {quoteTransportationType === 'FIXED' && (
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Freight Charge (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={quoteTransportationValue}
                            onChange={(e) => setQuoteTransportationValue(Number(e.target.value))}
                            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold"
                          />
                        </div>
                      )}

                      <div className="pt-1 flex items-center justify-between border-t border-slate-100">
                        <span className="text-[11px] text-slate-600">GST on Freight:</span>
                        <button
                          type="button"
                          onClick={() => setQuoteIsTransportationGstApplicable(!quoteIsTransportationGstApplicable)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${quoteIsTransportationGstApplicable
                            ? 'bg-orange-500 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                          {quoteIsTransportationGstApplicable ? 'GST Applicable' : 'No Tax'}
                        </button>
                      </div>
                    </div>

                    {/* Card C: Goods & Services Tax (GST) */}
                    <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">GST Jurisdiction &amp; Rate</span>
                        <span className="text-[10px] font-mono font-bold text-orange-600">
                          {quoteGstCategory === 'INTRA_STATE' ? 'CGST+SGST' : 'IGST'} ({quoteTaxRate}%)
                        </span>
                      </div>

                      {/* Intra vs Inter-State Segmented Buttons */}
                      <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setQuoteGstCategory('INTRA_STATE')}
                          className={`py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${quoteGstCategory === 'INTRA_STATE'
                            ? 'bg-orange-500 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          Intra-State (CGST+SGST)
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuoteGstCategory('INTER_STATE')}
                          className={`py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${quoteGstCategory === 'INTER_STATE'
                            ? 'bg-orange-500 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          Inter-State (IGST)
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">GST Rate (%)</label>
                          <SmartSelect
                            value={quoteTaxRate}
                            onChange={(e) => setQuoteTaxRate(Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold"
                          >
                            <option value={18}>18% (Standard)</option>
                            <option value={12}>12% (Concession)</option>
                            <option value={5}>5%</option>
                            <option value={0}>0% (Export/SEZ)</option>
                          </SmartSelect>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">GST Mode</label>
                          <button
                            type="button"
                            onClick={() => setQuoteIsGstIncluded(!quoteIsGstIncluded)}
                            className={`w-full py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${quoteIsGstIncluded
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              }`}
                          >
                            {quoteIsGstIncluded ? 'GST Included' : 'GST Extra'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Financial Summary Breakdown Slip */}
                  <div className="flex justify-end pt-2">
                    <div className="w-full sm:w-96 p-4 rounded-xl bg-orange-50/70 border border-orange-200 space-y-2 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Items Subtotal:</span>
                        <span className="font-mono font-bold text-slate-900">
                          ₹{quoteComputedTotals.itemsSubtotal.toLocaleString('en-IN')}
                        </span>
                      </div>
                      {quoteComputedTotals.packingAmount > 0 && (
                        <div className="flex justify-between text-slate-600">
                          <span>Packaging &amp; Forwarding:</span>
                          <span className="font-mono font-bold text-slate-900">
                            ₹{quoteComputedTotals.packingAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                      )}
                      {quoteComputedTotals.transportationAmount > 0 && (
                        <div className="flex justify-between text-slate-600">
                          <span>Transportation / Freight:</span>
                          <span className="font-mono font-bold text-slate-900">
                            ₹{quoteComputedTotals.transportationAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-slate-600 pt-1 border-t border-orange-200/60">
                        <span>Taxable Amount:</span>
                        <span className="font-mono font-bold text-slate-900">
                          ₹{quoteComputedTotals.taxableAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      {quoteGstCategory === 'INTRA_STATE' ? (
                        <>
                          <div className="flex justify-between text-slate-600">
                            <span>CGST ({(quoteTaxRate / 2).toFixed(1)}%):</span>
                            <span className="font-mono font-bold text-slate-900">
                              ₹{quoteComputedTotals.cgstAmount.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="flex justify-between text-slate-600">
                            <span>SGST ({(quoteTaxRate / 2).toFixed(1)}%):</span>
                            <span className="font-mono font-bold text-slate-900">
                              ₹{quoteComputedTotals.sgstAmount.toLocaleString('en-IN')}
                            </span>
                          </div>
                        </>
                      ) : (
                        <div className="flex justify-between text-slate-600">
                          <span>IGST ({quoteTaxRate}%):</span>
                          <span className="font-mono font-bold text-slate-900">
                            ₹{quoteComputedTotals.igstAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between pt-2 border-t-2 border-orange-300 text-sm font-extrabold text-orange-950">
                        <span>Grand Total:</span>
                        <span className="font-mono text-base font-black text-orange-700">
                          ₹{quoteComputedTotals.grandTotal.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="text-[10px] text-orange-800/80 font-medium italic pt-0.5">
                        {amountToWordsINR(quoteComputedTotals.grandTotal)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 4: Commercial Terms & Conditions (Single Master-Driven Editable Textarea) */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                      <ShieldCheck size={14} className="text-orange-500" />
                      <span>Commercial Terms &amp; Conditions</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setQuoteTermsText(
                            String(mastersData?.masters?.companyBillingInfo?.standardTerms || '').trim()
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        <RotateCcw size={12} />
                        <span>Reset to Master</span>
                      </button>
                      {quoteTermsText.trim() && (
                        <button
                          type="button"
                          onClick={() => setQuoteTermsText('')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <Trash2 size={12} />
                          <span>Clear All</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <textarea
                    rows={7}
                    value={quoteTermsText}
                    onChange={(e) => setQuoteTermsText(e.target.value)}
                    placeholder="Terms & Conditions (auto-loaded from CRM Master — edit or clear for this customer)..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 leading-relaxed focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                  />
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Special Notes / Technical Clarifications
                    </label>
                    <textarea
                      rows={2}
                      value={quoteNotes}
                      onChange={(e) => setQuoteNotes(e.target.value)}
                      placeholder="Additional technical clarifications..."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>

              </div>

              {/* Sticky Footer */}
              <div className="bg-white border-t border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0 shadow-xs">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 uppercase">Grand Total:</span>
                  <span className="text-xl font-mono font-black text-orange-600">
                    ₹{quoteComputedTotals.grandTotal.toLocaleString('en-IN')}
                  </span>
                  <span className="text-xs text-slate-400 font-medium hidden sm:inline">
                    ({quoteItems.length} {quoteItems.length === 1 ? 'Item' : 'Items'})
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveQuoteModal(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingQuote || isUpdatingQuote || isCreatingRevision}
                    className="inline-flex items-center gap-2 px-6 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-md transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {activeQuoteModal.mode === 'REVISE' ? (
                      <>
                        <Copy size={14} />
                        <span>
                          {isCreatingRevision
                            ? 'Saving Revision...'
                            : `Save Revision R${(activeQuoteModal.targetQuote?.revisionNumber ?? 0) + 1}`}
                        </span>
                      </>
                    ) : activeQuoteModal.mode === 'EDIT' ? (
                      <>
                        <Edit size={14} />
                        <span>{isUpdatingQuote ? 'Saving Changes...' : 'Save Quotation Changes'}</span>
                      </>
                    ) : (
                      <>
                        <Send size={14} />
                        <span>{isCreatingQuote ? 'Generating Quotation...' : 'Confirm & Generate Quotation (R0)'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5B. Friendly Delete Quotation Confirmation Dialog */}
      {deletingQuote && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Delete this quotation?</h3>
              <button
                type="button"
                onClick={() => setDeletingQuote(null)}
                className="text-slate-400 hover:text-slate-800 p-1 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 text-xs text-slate-600">
              Remove quotation <span className="font-mono font-bold text-slate-900">{deletingQuote.quoteNumber}</span> for{' '}
              <span className="font-bold text-slate-900">{deletingQuote.companyName}</span>? Once removed, you won&apos;t be
              able to recover this record.
            </div>
            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingQuote(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                Keep it
              </button>
              <button
                type="button"
                disabled={isDeletingQuote}
                onClick={handleConfirmDeleteQuote}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-50"
              >
                {isDeletingQuote ? 'Deleting...' : 'Yes, delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Modal: Stage Transition Note (Mandatory Note on Stage Move) */}
      {stageTransitionLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <ArrowRightLeft size={18} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                    Move Enquiry Stage — {stageTransitionLead.leadNumber}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {stageTransitionLead.companyName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStageTransitionLead(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmStageTransition} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Target Pipeline Stage *</label>
                <SmartSelect
                  value={targetStage}
                  onChange={(e) => setTargetStage(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-hidden focus:border-orange-500"
                >
                  {KANBAN_STAGES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.id})
                    </option>
                  ))}
                </SmartSelect>
              </div>

              {targetStage === 'LOST' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Reason for Loss</label>
                  <input
                    type="text"
                    value={lossReason}
                    onChange={(e) => setLossReason(e.target.value)}
                    placeholder="e.g. Price variation / Lead time constraint"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Stage Transition / Handover Note *
                </label>
                <textarea
                  rows={3}
                  required
                  value={transitionNote}
                  onChange={(e) => setTransitionNote(e.target.value)}
                  placeholder="Enter summary of discussion, technical clearance, or handover remarks..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-hidden focus:border-orange-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setStageTransitionLead(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingStage}
                  className="px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  {isUpdatingStage ? 'Moving Stage...' : 'Save Note & Move Stage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. Modal: Follow-Up Notes, Stage History & Audit Dossier */}
      {notesModalLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-8">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <MessageSquarePlus size={18} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                    Enquiry Notes &amp; Stage History — {notesModalLead.leadNumber}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {notesModalLead.companyName} • Current Stage: {notesModalLead.stage}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNotesModalLead(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* Add In-Stage Follow-Up Note Form */}
              <form onSubmit={handleAddFollowUpNoteSubmit} className="p-4 rounded-xl bg-orange-50/50 border border-orange-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-orange-800">
                    Add In-Stage Follow-Up Note
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white text-orange-700 border border-orange-200">
                    Stage: {notesModalLead.stage}
                  </span>
                </div>
                <textarea
                  rows={2}
                  required
                  value={newFollowUpNote}
                  onChange={(e) => setNewFollowUpNote(e.target.value)}
                  placeholder="Log customer call summary, technical query, or follow-up update..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-hidden focus:border-orange-500"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-semibold text-slate-600">Next Follow-Up Date:</label>
                    <input
                      type="date"
                      value={nextFollowUpDate}
                      onChange={(e) => setNextFollowUpDate(e.target.value)}
                      className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isAddingNote || !newFollowUpNote.trim()}
                    className="px-4 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isAddingNote ? 'Saving Note...' : 'Add Follow-Up Note'}
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Follow-Up Notes List */}
                <div className="space-y-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 block">
                    Follow-Up Notes ({notesModalLead.followUpNotes?.length || 0})
                  </span>
                  {(!notesModalLead.followUpNotes || notesModalLead.followUpNotes.length === 0) ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-400">
                      No follow-up notes recorded yet.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {notesModalLead.followUpNotes.map((n: any, idx: number) => (
                        <div key={n.id || idx} className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-bold text-orange-600 font-mono">{n.stageAtNote}</span>
                            <span className="text-slate-400 font-mono">
                              {new Date(n.createdAt).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <p className="text-xs text-slate-800 font-medium">{n.note}</p>
                          <div className="text-[10px] text-slate-500 flex items-center justify-between pt-1">
                            <span>By: <strong>{n.createdByName || 'Sales'}</strong></span>
                            {n.nextFollowUpDate && (
                              <span className="text-amber-700 font-semibold">
                                Next: {new Date(n.nextFollowUpDate).toLocaleDateString('en-IN')}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Stage Transition History List */}
                <div className="space-y-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 block">
                    Stage Transition Log ({notesModalLead.stageHistory?.length || 0})
                  </span>
                  {(!notesModalLead.stageHistory || notesModalLead.stageHistory.length === 0) ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-400">
                      No stage transitions recorded yet.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {notesModalLead.stageHistory.map((h: any, idx: number) => (
                        <div key={h.id || idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-mono font-bold text-slate-800">
                              {h.fromStage ? `${h.fromStage} → ${h.toStage}` : `Created in ${h.toStage}`}
                            </span>
                            <span className="text-slate-400 font-mono">
                              {new Date(h.createdAt || h.changedAt).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700">{h.transitionNote}</p>
                          <div className="text-[10px] text-slate-500">
                            By: <strong>{h.createdByName || h.changedByName || 'Sales'}</strong>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Universal Action Tracking Audit Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Created By</span>
                  <span className="text-xs font-bold text-slate-900">{notesModalLead.createdByName || 'System Admin'}</span>
                  <span className="text-[10px] font-mono text-slate-500 block">
                    {new Date(notesModalLead.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Last Updated By</span>
                  <span className="text-xs font-bold text-slate-900">{notesModalLead.updatedByName || notesModalLead.createdByName || 'System Admin'}</span>
                  <span className="text-[10px] font-mono text-slate-500 block">
                    {new Date(notesModalLead.updatedAt).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 9. Modal: Branded Quotation Dossier & Independent PDF Generator */}
      {previewQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4 md:p-6 overflow-y-auto">
          <div className="w-full max-w-6xl xl:max-w-7xl 2xl:max-w-[1440px] max-h-[94vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            {/* Header Ribbon */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <FileText size={18} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                    Quotation {previewQuote.quoteNumber} ({previewQuote.revisionCode || 'R0'})
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {previewQuote.companyName} • Immutable Revision Dossier &amp; Independent A4 Printable Sheet
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenReviseQuote(previewQuote)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold shadow-xs cursor-pointer"
                >
                  <Copy size={13} />
                  <span>Revise (R{(previewQuote.revisionNumber ?? 0) + 1})</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintQuotation(previewQuote)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-md cursor-pointer transition-all"
                >
                  <Printer size={13} />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewQuote(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-6 overflow-y-auto flex-1 bg-slate-100/70">

              {/* Revision Switcher Bar */}
              {revisionHistoryList.length > 0 && (
                <div className="flex items-center justify-between flex-wrap gap-2 p-3 rounded-2xl bg-white border border-slate-200 shadow-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5 mr-1">
                      <History size={14} className="text-orange-500" />
                      <span>Revision History ({revisionHistoryList.length}):</span>
                    </span>
                    {revisionHistoryList.map((rev: any) => {
                      const active = rev._id === previewQuote._id || rev.quoteNumber === previewQuote.quoteNumber;
                      const revCode = rev.revisionCode || `R${rev.revisionNumber ?? 0}`;
                      const totalVal = Number(rev.grandTotalINR || rev.totalAmount?.baseAmountINR || 0);
                      return (
                        <button
                          key={rev._id || rev.quoteNumber}
                          type="button"
                          onClick={() => setPreviewQuote(rev)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer ${active
                            ? 'bg-orange-500 text-white shadow-xs'
                            : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
                            }`}
                        >
                          <span>{revCode}</span>
                          <span className={active ? 'text-orange-100' : 'text-slate-500'}>
                            — ₹{totalVal.toLocaleString('en-IN')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {previewQuote.revisionNotes && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-xl max-w-md truncate">
                      <strong>Notes:</strong> {previewQuote.revisionNotes}
                    </div>
                  )}
                </div>
              )}

              {/* Two-Page Calibrated A4 Printable Document Container */}
              <div id="quote-printable-document" className="space-y-6 max-w-5xl mx-auto">

                {/* PAGE 1: Commercial Quotation & Financial Slip */}
                <div className="quote-printable-page bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">

                  {/* Letterhead */}
                  <div className="flex items-start justify-between pb-5 border-b-2 border-slate-900 gap-4">
                    <div className="flex items-start gap-4">
                      <div className="shrink-0 flex flex-col items-start gap-1.5">
                        <img
                          src={resolvedQuoteCompany.headerLogoUrl}
                          alt={resolvedQuoteCompany.companyName}
                          className="h-14 max-w-[200px] object-contain"
                        />
                      </div>
                      <div>
                        <h2 className="text-lg font-black text-slate-900 tracking-tight uppercase">
                          {resolvedQuoteCompany.companyName}
                        </h2>
                        {resolvedQuoteCompany.tagline && (
                          <div className="text-xs font-bold text-orange-600 uppercase tracking-widest">
                            {resolvedQuoteCompany.tagline}
                          </div>
                        )}
                        {resolvedQuoteCompany.worksAddress && (
                          <p className="text-[11px] text-slate-600 max-w-lg mt-1 leading-snug whitespace-pre-line">
                            {resolvedQuoteCompany.worksAddress}
                          </p>
                        )}
                        <div className="text-[11px] font-mono text-slate-600 mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          {resolvedQuoteCompany.phone && <span>Ph: {resolvedQuoteCompany.phone}</span>}
                          {resolvedQuoteCompany.email && <span>• Email: {resolvedQuoteCompany.email}</span>}
                          {resolvedQuoteCompany.website && <span>• Web: {resolvedQuoteCompany.website}</span>}
                        </div>
                        <div className="text-[11px] font-mono font-semibold text-slate-700 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          {resolvedQuoteCompany.gstin && <span>GSTIN: {resolvedQuoteCompany.gstin}</span>}
                          {resolvedQuoteCompany.pan && <span>• PAN: {resolvedQuoteCompany.pan}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="inline-block px-3 py-1 rounded-lg bg-orange-500 text-white font-extrabold text-xs uppercase tracking-wider mb-1.5">
                        Commercial Quotation
                      </div>
                      <div className="font-mono text-xs space-y-0.5">
                        <div className="font-extrabold text-slate-900 text-sm">{previewQuote.quoteNumber}</div>
                        <div className="text-orange-600 font-bold">Revision: {previewQuote.revisionCode || 'R0'}</div>
                        <div className="text-slate-500">Date: {formatDateDDMMYYYY(previewQuote.createdAt)}</div>
                        <div className="text-slate-500">Valid Until: {formatDateDDMMYYYY(previewQuote.validUntil || Date.now() + 30 * 86400000)}</div>
                      </div>
                    </div>
                  </div>

                  {/* Client & Kind Attn Metadata Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                        Quotation To
                      </span>
                      <div className="font-extrabold text-slate-900 text-sm">{previewQuote.companyName}</div>
                      {previewQuote.billingAddress && (
                        <div className="text-slate-600 text-[11px] whitespace-pre-line leading-relaxed">
                          {previewQuote.billingAddress}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                      <table className="w-full text-xs">
                        <tbody className="divide-y divide-amber-200/50">
                          <tr>
                            <td className="py-1 pr-3 w-24 font-extrabold text-slate-900">Kind Attn</td>
                            <td className="py-1 font-semibold text-slate-900">{previewQuote.customerName || '—'}</td>
                          </tr>
                          <tr>
                            <td className="py-1 pr-3 font-extrabold text-slate-900">Mobile</td>
                            <td className="py-1 font-mono text-slate-800">{previewQuote.contactPhone || '—'}</td>
                          </tr>
                          <tr>
                            <td className="py-1 pr-3 font-extrabold text-slate-900">E-mail</td>
                            <td className="py-1">
                              {previewQuote.contactEmail ? (
                                <span className="text-blue-700 underline font-medium break-all">
                                  {previewQuote.contactEmail}
                                </span>
                              ) : (
                                <span className="text-slate-500">—</span>
                              )}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Items Table */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3 w-10 text-center">#</th>
                          <th className="py-2.5 px-3">Item / Machine Description</th>
                          <th className="py-2.5 px-3 w-20 font-mono text-center">HSN</th>
                          <th className="py-2.5 px-3 w-20 text-center">Qty</th>
                          <th className="py-2.5 px-3 w-28 text-right">Unit Price</th>
                          <th className="py-2.5 px-3 w-32 text-right">Line Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(previewQuote.items || []).map((it: any, idx: number) => {
                          const uPrice = Number(it.unitPrice?.amount ?? it.unitPrice ?? 0);
                          const isExtra = it.qtyType === 'EXTRA';
                          const isIncluded = it.qtyType === 'INCLUDED';
                          const lTotal = isExtra
                            ? 0
                            : Number(it.lineTotal?.amount ?? it.totalPrice ?? it.totalAmount ?? uPrice * Number(it.quantity || 1));
                          return (
                            <tr key={idx} className="hover:bg-slate-50/50">
                              <td className="py-2.5 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                              <td className="py-2.5 px-3">
                                {(it.modelCode || it.itemCode) && (
                                  <div className="font-extrabold text-[13px] text-slate-950 leading-snug">
                                    {it.modelCode || it.itemCode}
                                  </div>
                                )}
                                <div className="text-[11px] font-normal text-slate-700 whitespace-pre-line mt-0.5">
                                  {it.description || it.modelName}
                                </div>
                                {it.specifications && (
                                  <div className="text-[10px] text-slate-500 italic mt-0.5">{it.specifications}</div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono text-slate-600">{it.hsnCode || '8479'}</td>
                              <td className="py-2.5 px-3 text-center font-mono font-bold">
                                {isExtra ? (
                                  <span className="text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded">Optional</span>
                                ) : isIncluded ? (
                                  <span className="text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded">Included</span>
                                ) : (
                                  `${it.quantity} ${it.uom || 'No.'}`
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                                ₹{uPrice.toLocaleString('en-IN')}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-extrabold text-slate-900">
                                {isExtra ? '—' : `₹${lTotal.toLocaleString('en-IN')}`}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Financial Summary Slip */}
                  <div className="flex justify-end pt-1">
                    <div className="w-80 space-y-1.5 text-xs p-4 rounded-xl bg-orange-50/70 border border-orange-200">
                      <div className="flex justify-between text-slate-600">
                        <span>Items Subtotal:</span>
                        <span className="font-mono font-bold text-slate-900">
                          ₹{Number(previewQuote.subtotalINR || previewQuote.subtotalAmount?.baseAmountINR || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      {Number(previewQuote.packingAmount || 0) > 0 && (
                        <div className="flex justify-between text-slate-600">
                          <span>Packaging &amp; Forwarding:</span>
                          <span className="font-mono font-bold text-slate-900">
                            ₹{Number(previewQuote.packingAmount).toLocaleString('en-IN')}
                          </span>
                        </div>
                      )}
                      {Number(previewQuote.transportationAmount || 0) > 0 && (
                        <div className="flex justify-between text-slate-600">
                          <span>Transportation / Freight:</span>
                          <span className="font-mono font-bold text-slate-900">
                            ₹{Number(previewQuote.transportationAmount).toLocaleString('en-IN')}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-slate-600 pt-1 border-t border-orange-200/60">
                        <span>Taxable Base Value:</span>
                        <span className="font-mono font-bold text-slate-900">
                          ₹{Number(previewQuote.taxableAmount || previewQuote.subtotalINR || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>GST Tax ({previewQuote.taxRatePercent || 18}%):</span>
                        <span className="font-mono font-bold text-slate-900">
                          ₹{Number(previewQuote.taxAmountINR || previewQuote.taxAmount?.baseAmountINR || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="flex justify-between pt-1.5 border-t border-orange-200 text-sm font-extrabold text-orange-950">
                        <span>Grand Total (INR):</span>
                        <span className="font-mono text-base font-black text-orange-700">
                          ₹{Number(previewQuote.grandTotalINR || previewQuote.totalAmount?.baseAmountINR || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="text-[10px] text-orange-800/80 font-medium italic pt-1">
                        {amountToWordsINR(Number(previewQuote.grandTotalINR || previewQuote.totalAmount?.baseAmountINR || 0))}
                      </div>
                    </div>
                  </div>

                  {/* Page 1 Footer Ribbon */}
                  <div className="pt-4 border-t-2 border-orange-400 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                    <span>{resolvedQuoteCompany.companyName} • Quotation Ref: {previewQuote.quoteNumber}</span>
                    <span className="font-bold text-slate-700">Page 1 of 2</span>
                  </div>

                </div>

                {/* PAGE 2: Terms & Conditions, Bank Details & Authorized Signatory */}
                <div className="quote-printable-page quote-page-break bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">

                  {/* Page 2 Header */}
                  <div className="flex items-center justify-between pb-4 border-b-2 border-slate-900">
                    <div>
                      <h3 className="text-base font-black text-slate-900 uppercase">
                        Terms &amp; Conditions of Commercial Sale
                      </h3>
                      <p className="text-[11px] text-slate-500 font-medium">
                        {resolvedQuoteCompany.companyName} • Ref: {previewQuote.quoteNumber} ({previewQuote.revisionCode || 'R0'})
                      </p>
                    </div>
                    <div className="text-right font-mono text-xs text-slate-500">
                      Date: {formatDateDDMMYYYY(previewQuote.createdAt)}
                    </div>
                  </div>

                  {/* Technical Notes (If provided) */}
                  {previewQuote.notes && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                        Technical Notes &amp; Scope Details
                      </span>
                      <p className="text-slate-800 whitespace-pre-line">{previewQuote.notes}</p>
                    </div>
                  )}

                  {/* Terms & Conditions Block (Prints ONLY Saved Custom Text, or Legacy Table for Old Quotes) */}
                  {typeof previewQuote.termsAndConditions?.customText === 'string' ? (
                    previewQuote.termsAndConditions.customText.trim() ? (
                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <div className="bg-slate-100 border-b border-slate-200 px-3.5 py-2 text-[10px] font-extrabold uppercase text-slate-700">
                          Standard Terms &amp; Conditions
                        </div>
                        <div className="p-3.5 text-[11px] text-slate-800 whitespace-pre-line leading-relaxed bg-white">
                          {previewQuote.termsAndConditions.customText}
                        </div>
                      </div>
                    ) : null
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-600">
                          <tr>
                            <th className="py-2 px-3 w-10 text-center">#</th>
                            <th className="py-2 px-3 w-44">Clause / Term</th>
                            <th className="py-2 px-3">Standard Terms &amp; Conditions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-[11px]">
                          <tr>
                            <td className="py-2 px-3 text-center font-mono font-bold text-slate-400">1</td>
                            <td className="py-2 px-3 font-bold text-slate-800">Price Basis</td>
                            <td className="py-2 px-3 text-slate-700">{previewQuote.termsAndConditions?.priceBasis || 'Ex-Works, Bangalore'}</td>
                          </tr>
                          <tr>
                            <td className="py-2 px-3 text-center font-mono font-bold text-slate-400">2</td>
                            <td className="py-2 px-3 font-bold text-slate-800">Taxes &amp; Duties</td>
                            <td className="py-2 px-3 text-slate-700">{previewQuote.termsAndConditions?.tax || `${previewQuote.taxRatePercent || 18}% GST Extra`}</td>
                          </tr>
                          <tr>
                            <td className="py-2 px-3 text-center font-mono font-bold text-slate-400">3</td>
                            <td className="py-2 px-3 font-bold text-slate-800">Delivery Period</td>
                            <td className="py-2 px-3 text-slate-700">{previewQuote.termsAndConditions?.delivery || `${previewQuote.deliveryWeeks || 8} weeks from date of PO along with advance`}</td>
                          </tr>
                          <tr>
                            <td className="py-2 px-3 text-center font-mono font-bold text-slate-400">4</td>
                            <td className="py-2 px-3 font-bold text-slate-800">Payment Terms</td>
                            <td className="py-2 px-3 text-slate-700">{previewQuote.termsAndConditions?.paymentTerms || previewQuote.paymentTerms || DEFAULT_QUOTE_TERMS.paymentTerms}</td>
                          </tr>
                          <tr>
                            <td className="py-2 px-3 text-center font-mono font-bold text-slate-400">5</td>
                            <td className="py-2 px-3 font-bold text-slate-800">Installation &amp; Commissioning</td>
                            <td className="py-2 px-3 text-slate-700">{previewQuote.termsAndConditions?.installationAndCommissioning || 'Inclusive — Machine House service engineer will be deputed at site.'}</td>
                          </tr>
                          <tr>
                            <td className="py-2 px-3 text-center font-mono font-bold text-slate-400">6</td>
                            <td className="py-2 px-3 font-bold text-slate-800">Freight &amp; Forwarding</td>
                            <td className="py-2 px-3 text-slate-700">{previewQuote.termsAndConditions?.freight || 'To buyer / At actuals'}</td>
                          </tr>
                          <tr>
                            <td className="py-2 px-3 text-center font-mono font-bold text-slate-400">7</td>
                            <td className="py-2 px-3 font-bold text-slate-800">Packaging &amp; Crating</td>
                            <td className="py-2 px-3 text-slate-700">{previewQuote.termsAndConditions?.packaging || 'Inclusive'}</td>
                          </tr>
                          <tr>
                            <td className="py-2 px-3 text-center font-mono font-bold text-slate-400">8</td>
                            <td className="py-2 px-3 font-bold text-slate-800">Transit Insurance</td>
                            <td className="py-2 px-3 text-slate-700">{previewQuote.termsAndConditions?.insurance || 'To buyer'}</td>
                          </tr>
                          <tr>
                            <td className="py-2 px-3 text-center font-mono font-bold text-slate-400">9</td>
                            <td className="py-2 px-3 font-bold text-slate-800">Validity</td>
                            <td className="py-2 px-3 text-slate-700">{previewQuote.termsAndConditions?.validity || '30 Days from date of offer'}</td>
                          </tr>
                          <tr>
                            <td className="py-2 px-3 text-center font-mono font-bold text-slate-400">10</td>
                            <td className="py-2 px-3 font-bold text-slate-800">Warranty</td>
                            <td className="py-2 px-3 text-slate-700">{previewQuote.termsAndConditions?.warranty || `${previewQuote.warrantyMonths || 12} Months from date of supply/commissioning`}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Bank Details & Authorized Signatory Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    {/* Bank Details Table */}
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700 block flex items-center gap-1.5">
                        <CreditCard size={13} className="text-orange-500" />
                        <span>Bank &amp; Tax Details</span>
                      </span>
                      <table className="w-full text-[11px]">
                        <tbody className="divide-y divide-slate-200/60">
                          <tr>
                            <td className="py-1 text-slate-500">Account Name:</td>
                            <td className="py-1 font-bold text-slate-900">{resolvedQuoteCompany.companyName}</td>
                          </tr>
                          {resolvedQuoteCompany.bankName && (
                            <tr>
                              <td className="py-1 text-slate-500">Bank Name:</td>
                              <td className="py-1 font-bold text-slate-900">{resolvedQuoteCompany.bankName}</td>
                            </tr>
                          )}
                          {resolvedQuoteCompany.bankBranch && (
                            <tr>
                              <td className="py-1 text-slate-500">Branch:</td>
                              <td className="py-1 text-slate-800">{resolvedQuoteCompany.bankBranch}</td>
                            </tr>
                          )}
                          {resolvedQuoteCompany.accountNumber && (
                            <tr>
                              <td className="py-1 text-slate-500">Account No:</td>
                              <td className="py-1 font-mono font-bold text-slate-900">{resolvedQuoteCompany.accountNumber}</td>
                            </tr>
                          )}
                          {resolvedQuoteCompany.ifscCode && (
                            <tr>
                              <td className="py-1 text-slate-500">IFSC Code:</td>
                              <td className="py-1 font-mono font-bold text-orange-600">{resolvedQuoteCompany.ifscCode}</td>
                            </tr>
                          )}
                          {resolvedQuoteCompany.swiftCode && (
                            <tr>
                              <td className="py-1 text-slate-500">SWIFT Code:</td>
                              <td className="py-1 font-mono font-semibold text-slate-800">{resolvedQuoteCompany.swiftCode}</td>
                            </tr>
                          )}
                          {resolvedQuoteCompany.gstin && (
                            <tr>
                              <td className="py-1 text-slate-500">GSTIN:</td>
                              <td className="py-1 font-mono text-slate-800">{resolvedQuoteCompany.gstin}</td>
                            </tr>
                          )}
                          {resolvedQuoteCompany.pan && (
                            <tr>
                              <td className="py-1 text-slate-500">PAN:</td>
                              <td className="py-1 font-mono text-slate-800">{resolvedQuoteCompany.pan}</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Authorized Signatory Block */}
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between text-xs">
                      <div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700 block">
                          For {resolvedQuoteCompany.companyName}
                        </span>
                        <div className="h-16 mt-2 border border-dashed border-slate-300 rounded-lg flex items-center justify-center text-[11px] text-slate-400 bg-white">
                          [Authorized Stamp &amp; Signature]
                        </div>
                      </div>
                      <div className="pt-2 text-[11px] text-slate-700">
                        <div className="font-extrabold text-slate-900">
                          {resolvedQuoteCompany.authorizedSignatory || 'Authorized Signatory'}
                        </div>
                        <div className="text-slate-500">Authorized Signatory</div>
                        {resolvedQuoteCompany.signatoryPhone && (
                          <div className="font-mono text-slate-500">{resolvedQuoteCompany.signatoryPhone}</div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Page 2 Footer Ribbon */}
                  <div className="pt-4 border-t-2 border-orange-400 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                    <span>
                      {resolvedQuoteCompany.companyName}
                      {resolvedQuoteCompany.tagline ? ` • ${resolvedQuoteCompany.tagline}` : ''}
                    </span>
                    <span className="font-bold text-slate-700">Page 2 of 2</span>
                  </div>

                </div>

              </div>

              {/* Universal Action Tracking Audit Cards */}
              <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="p-3.5 rounded-xl bg-white border border-slate-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Created By</span>
                  <span className="text-xs font-bold text-slate-900">{previewQuote.createdByName || 'Sales Engineer'}</span>
                  <span className="text-[10px] font-mono text-slate-500 block">
                    {new Date(previewQuote.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-slate-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Last Updated By</span>
                  <span className="text-xs font-bold text-slate-900">{previewQuote.updatedByName || previewQuote.createdByName || 'Sales Engineer'}</span>
                  <span className="text-[10px] font-mono text-slate-500 block">
                    {new Date(previewQuote.updatedAt).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* 10. Modal: Excel Bulk Import */}
      <BulkImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={() => {
          setIsImportModalOpen(false);
          refetch();
        }}
      />

      {/* 11. Fullscreen Photo Lightbox Modal */}
      {zoomedPhoto && (
        <div
          className="fixed inset-0 z-[80] bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomedPhoto(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-5 py-3.5 flex items-center justify-between">
              <span className="text-sm font-extrabold text-slate-900 truncate">{zoomedPhoto.name}</span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={zoomedPhoto.url}
                  download={zoomedPhoto.name}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold"
                >
                  <Download size={13} />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setZoomedPhoto(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-50 flex items-center justify-center overflow-auto">
              <img
                src={zoomedPhoto.url}
                alt={zoomedPhoto.name}
                className="max-h-[74vh] w-auto object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
