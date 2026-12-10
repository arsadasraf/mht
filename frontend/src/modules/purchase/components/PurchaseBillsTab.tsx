'use client';

import React, { useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  IndianRupee,
  Search,
  Plus,
  X,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  FileCheck,
  RotateCcw,
  Eye,
  Calendar,
  Building2,
  ShieldCheck,
  CreditCard,
  PackageCheck,
  Trash2,
  UploadCloud,
  ExternalLink,
  Loader2,
  FileText
} from 'lucide-react';
import { useAppDispatch } from '../../../store/hooks';
import { addToast } from '../../../store/uiSlice';
import {
  useGetBillsQuery,
  useGetPendingGrnsForBillingQuery,
  useGetAllBillPaymentsQuery,
  useCreateBillMutation,
  useApprovePurchaseBillMutation,
  useRecordBillPaymentMutation,
  useDeleteBillPaymentMutation,
  useGetVendorsQuery,
  useGetPurchaseOrdersQuery,
  useUploadDirectToS3Mutation
} from '../api/purchaseApi';
import ExcelColumnFilter, { DistinctValueItem } from '../../../components/ui/ExcelColumnFilter';
import SmartSelect from '../../../components/ui/SmartSelect';

export type PurchaseBillsSubTab = 'grn-queue' | 'register' | 'payments';

interface PurchaseBillsTabProps {
  initialSubTab?: PurchaseBillsSubTab;
}

const PAYMENT_TERMS_OPTIONS = [
  'Immediate / Against Delivery',
  '7 Days',
  '15 Days',
  '30 Days',
  '45 Days',
  '60 Days',
  '50% Advance / 50% Against Delivery',
  '30% Advance / 70% Against Delivery'
];

const PAYMENT_MODES = [
  { value: 'NEFT', label: 'NEFT' },
  { value: 'RTGS', label: 'RTGS' },
  { value: 'IMPS', label: 'IMPS' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'CASH', label: 'Cash' }
];

const formatINR = (amt: any) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2
  }).format(Number(amt) || 0);

const formatDate = (d?: string | null) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (d?: string | null) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const calcDueDate = (billDateStr: string, terms: string) => {
  const base = billDateStr ? new Date(billDateStr) : new Date();
  if (Number.isNaN(base.getTime())) return new Date().toISOString().split('T')[0];
  const m = String(terms || '').match(/(\d+)\s*day/i);
  const days = m ? Number(m[1]) : 30;
  const due = new Date(base);
  due.setDate(due.getDate() + days);
  return due.toISOString().split('T')[0];
};

export default function PurchaseBillsTab({ initialSubTab }: PurchaseBillsTabProps = {}) {
  const dispatch = useAppDispatch();
  const pathname = usePathname();

  const currentSubTab: PurchaseBillsSubTab =
    initialSubTab ||
    (pathname?.includes('/purchase/bills/grn-queue')
      ? 'grn-queue'
      : pathname?.includes('/purchase/bills/payments')
      ? 'payments'
      : 'register');

  // Queries
  const { data: billData, isLoading: isLoadingBills, refetch: refetchBills } = useGetBillsQuery({});
  const { data: grnQueueData, isLoading: isLoadingGrns, refetch: refetchGrns } = useGetPendingGrnsForBillingQuery({});
  const { data: paymentsData, isLoading: isLoadingPayments, refetch: refetchPayments } = useGetAllBillPaymentsQuery({});
  const { data: vendorData } = useGetVendorsQuery({});
  const { data: poData } = useGetPurchaseOrdersQuery({});

  // Mutations
  const [createBill, { isLoading: isCreatingBill }] = useCreateBillMutation();
  const [approveBill, { isLoading: isApprovingBill }] = useApprovePurchaseBillMutation();
  const [recordPayment, { isLoading: isRecordingPayment }] = useRecordBillPaymentMutation();
  const [deletePayment, { isLoading: isDeletingPayment }] = useDeleteBillPaymentMutation();
  const [uploadDirectToS3] = useUploadDirectToS3Mutation();

  const bills: any[] = useMemo(() => billData?.bills || [], [billData]);
  const pendingGrns: any[] = useMemo(() => grnQueueData?.grns || [], [grnQueueData]);
  const allPayments: any[] = useMemo(() => paymentsData?.payments || [], [paymentsData]);
  const vendors: any[] = useMemo(() => vendorData?.vendors || [], [vendorData]);
  const purchaseOrders: any[] = useMemo(() => poData?.purchaseOrders || [], [poData]);
  const canApprove = billData?.canApprove !== false;

  // Search & Filter states
  const [grnSearch, setGrnSearch] = useState('');
  const [grnFilters, setGrnFilters] = useState<Record<string, string[]>>({});

  const [billSearch, setBillSearch] = useState('');
  const [billFilters, setBillFilters] = useState<Record<string, string[]>>({});

  const [paySearch, setPaySearch] = useState('');
  const [payFilters, setPayFilters] = useState<Record<string, string[]>>({});

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [sourceGrn, setSourceGrn] = useState<any | null>(null);
  const [previewBill, setPreviewBill] = useState<any | null>(null);
  const [rejectingBill, setRejectingBill] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [paymentModalBill, setPaymentModalBill] = useState<any | null>(null);
  const [deletingPayment, setDeletingPayment] = useState<any | null>(null);

  // Create Bill Form
  const [billForm, setBillForm] = useState({
    billNumber: '',
    grnId: '',
    grnNumber: '',
    poId: '',
    poNumber: '',
    projectId: '',
    vendorId: '',
    vendorCode: '',
    vendorName: '',
    vendorInvoiceNo: '',
    vendorInvoiceDate: '',
    billDate: new Date().toISOString().split('T')[0],
    taxableAmount: '',
    taxAmount: '',
    transportationCharges: '0',
    packingCharges: '0',
    roundOff: '0',
    totalAmount: '',
    paymentTerms: '30 Days',
    dueDate: calcDueDate(new Date().toISOString().split('T')[0], '30 Days'),
    notes: '',
    items: [] as any[]
  });

  // Record Payment Form
  const [payForm, setPayForm] = useState({
    paymentDate: new Date().toISOString().split('T')[0],
    amount: '',
    tdsDeducted: '0',
    paymentMode: 'NEFT',
    referenceNo: '',
    bankName: '',
    receiptUrl: '',
    receiptName: '',
    remarks: ''
  });
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const receiptInputRef = useRef<HTMLInputElement>(null);

  const getDistinctValues = (dataset: any[], field: string): DistinctValueItem[] => {
    const map: Record<string, number> = {};
    dataset.forEach((it) => {
      const val = String(it[field] || '');
      if (val) map[val] = (map[val] || 0) + 1;
    });
    return Object.entries(map).map(([value, count]) => ({ value, count }));
  };

  // Filtered datasets
  const filteredGrns = useMemo(() => {
    return pendingGrns.filter((g) => {
      if (grnSearch.trim()) {
        const q = grnSearch.toLowerCase();
        const hay = [g.grnNumber, g.poNumber, g.projectId, g.vendorName, g.vendorCode, g.invoiceNo]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      for (const [k, vals] of Object.entries(grnFilters)) {
        if (vals.length > 0 && !vals.includes(String(g[k] || ''))) return false;
      }
      return true;
    });
  }, [pendingGrns, grnSearch, grnFilters]);

  const filteredBills = useMemo(() => {
    return bills.filter((b) => {
      if (billSearch.trim()) {
        const q = billSearch.toLowerCase();
        const hay = [
          b.billNumber,
          b.poNumber,
          b.grnNumber,
          b.projectId,
          b.vendorName,
          b.vendorCode,
          b.vendorInvoiceNo,
          b.approvalStatus,
          b.paymentStatus,
          b.paymentTerms
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      for (const [k, vals] of Object.entries(billFilters)) {
        if (vals.length > 0 && !vals.includes(String(b[k] || ''))) return false;
      }
      return true;
    });
  }, [bills, billSearch, billFilters]);

  const filteredPayments = useMemo(() => {
    return allPayments.filter((p) => {
      if (paySearch.trim()) {
        const q = paySearch.toLowerCase();
        const hay = [
          p.transactionNumber,
          p.billNumber,
          p.poNumber,
          p.grnNumber,
          p.vendorName,
          p.referenceNo,
          p.bankName,
          p.paymentMode
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      for (const [k, vals] of Object.entries(payFilters)) {
        if (vals.length > 0 && !vals.includes(String(p[k] || ''))) return false;
      }
      return true;
    });
  }, [allPayments, paySearch, payFilters]);

  // Open Create Bill from GRN
  const handleOpenCreateBillFromGrn = (grn: any) => {
    setSourceGrn(grn);
    const today = new Date().toISOString().split('T')[0];
    const terms = grn.paymentTerms || '30 Days';
    const invDate = grn.invoiceDate ? new Date(grn.invoiceDate).toISOString().split('T')[0] : today;
    setBillForm({
      billNumber: '',
      grnId: grn.id || grn._id || '',
      grnNumber: grn.grnNumber || '',
      poId: grn.poId || '',
      poNumber: grn.poNumber || '',
      projectId: grn.projectId || '',
      vendorId: grn.vendorId || '',
      vendorCode: grn.vendorCode || '',
      vendorName: grn.vendorName || '',
      vendorInvoiceNo: grn.invoiceNo || '',
      vendorInvoiceDate: invDate,
      billDate: today,
      taxableAmount: String(grn.taxableSubtotal || 0),
      taxAmount: String(grn.totalTaxAmount || 0),
      transportationCharges: String(grn.transportationCharges || 0),
      packingCharges: String(grn.packingCharges || 0),
      roundOff: String(grn.roundOff || 0),
      totalAmount: String(grn.grandTotal || 0),
      paymentTerms: terms,
      dueDate: calcDueDate(invDate || today, terms),
      notes: grn.notes || '',
      items: Array.isArray(grn.items) ? grn.items : []
    });
    setIsCreateModalOpen(true);
  };

  // Open Direct Bill Modal
  const handleOpenDirectBill = () => {
    setSourceGrn(null);
    const today = new Date().toISOString().split('T')[0];
    setBillForm({
      billNumber: '',
      grnId: '',
      grnNumber: '',
      poId: '',
      poNumber: '',
      projectId: '',
      vendorId: '',
      vendorCode: '',
      vendorName: '',
      vendorInvoiceNo: '',
      vendorInvoiceDate: today,
      billDate: today,
      taxableAmount: '',
      taxAmount: '',
      transportationCharges: '0',
      packingCharges: '0',
      roundOff: '0',
      totalAmount: '',
      paymentTerms: '30 Days',
      dueDate: calcDueDate(today, '30 Days'),
      notes: '',
      items: []
    });
    setIsCreateModalOpen(true);
  };

  const handleSelectPoForDirectBill = (poNo: string) => {
    const po = purchaseOrders.find((p: any) => p.poNumber === poNo);
    const vendor = vendors.find(
      (v: any) => v.id === po?.vendorId || String(v.vendorName || '').toLowerCase() === String(po?.vendorName || '').toLowerCase()
    );
    const terms = vendor?.paymentTerms || '30 Days';
    const total = Number(po?.totalAmount?.baseAmountINR ?? po?.totalAmount?.amount ?? 0);
    setBillForm((prev) => ({
      ...prev,
      poId: po?.id || po?._id || '',
      poNumber: poNo,
      projectId: po?.projectId || '',
      vendorId: po?.vendorId || vendor?.id || '',
      vendorCode: po?.vendorCode || vendor?.vendorCode || '',
      vendorName: po?.vendorName || vendor?.vendorName || prev.vendorName,
      paymentTerms: terms,
      dueDate: calcDueDate(prev.billDate, terms),
      totalAmount: total > 0 ? String(total) : prev.totalAmount,
      items: Array.isArray(po?.items) ? po.items : []
    }));
  };

  const handleSubmitCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billForm.vendorName.trim()) {
      dispatch(addToast({ type: 'warning', message: 'Please select a PO or enter Vendor Name.' }));
      return;
    }
    try {
      const res: any = await createBill(billForm).unwrap();
      dispatch(addToast({ type: 'success', message: res?.message || 'All set! Purchase Bill created.' }));
      setIsCreateModalOpen(false);
      setSourceGrn(null);
      refetchBills();
      refetchGrns();
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || "We couldn't save this Purchase Bill right now. Please try again."
        })
      );
    }
  };

  const handleApproveBill = async (bill: any) => {
    try {
      const res: any = await approveBill({ id: bill.id || bill._id, action: 'APPROVE' }).unwrap();
      dispatch(addToast({ type: 'success', message: res?.message || `Purchase Bill ${bill.billNumber} approved!` }));
      if (previewBill?.id === bill.id && res?.bill) setPreviewBill(res.bill);
      refetchBills();
    } catch (err: any) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Could not approve Purchase Bill.' }));
    }
  };

  const handleConfirmRejectBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingBill || !rejectionReason.trim()) return;
    try {
      const res: any = await approveBill({
        id: rejectingBill.id || rejectingBill._id,
        action: 'REJECT',
        rejectionReason: rejectionReason.trim()
      }).unwrap();
      dispatch(addToast({ type: 'success', message: res?.message || `Purchase Bill ${rejectingBill.billNumber} rejected.` }));
      if (previewBill?.id === rejectingBill.id && res?.bill) setPreviewBill(res.bill);
      setRejectingBill(null);
      setRejectionReason('');
      refetchBills();
    } catch (err: any) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Could not reject Purchase Bill.' }));
    }
  };

  // Open Record Payment Modal
  const handleOpenRecordPayment = (bill: any) => {
    setPaymentModalBill(bill);
    setPayForm({
      paymentDate: new Date().toISOString().split('T')[0],
      amount: String(bill.balanceAmount || 0),
      tdsDeducted: '0',
      paymentMode: 'NEFT',
      referenceNo: '',
      bankName: '',
      receiptUrl: '',
      receiptName: '',
      remarks: ''
    });
  };

  const handleUploadReceipt = async (file: File) => {
    try {
      setIsUploadingReceipt(true);
      const reader = new FileReader();
      const base64Data = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
      });
      reader.readAsDataURL(file);
      const cleanName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const key = `purchase/bills/receipts/${Date.now()}_${cleanName}`;
      const res: any = await uploadDirectToS3({
        key,
        contentType: file.type || 'application/pdf',
        base64Data
      }).unwrap();
      const url = res.permanentUrl || res.url || res.s3Url || '';
      setPayForm((prev) => ({ ...prev, receiptUrl: url, receiptName: file.name }));
      dispatch(addToast({ type: 'success', message: 'Payment receipt attached!' }));
    } catch {
      dispatch(addToast({ type: 'error', message: "We couldn't upload the receipt right now." }));
    } finally {
      setIsUploadingReceipt(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalBill) return;
    try {
      const res: any = await recordPayment({
        id: paymentModalBill.id || paymentModalBill._id,
        ...payForm,
        amount: Number(payForm.amount) || 0,
        tdsDeducted: Number(payForm.tdsDeducted) || 0
      }).unwrap();
      dispatch(addToast({ type: 'success', message: res?.message || 'Payment recorded!' }));
      if (previewBill?.id === paymentModalBill.id && res?.bill) setPreviewBill(res.bill);
      setPaymentModalBill(null);
      refetchBills();
      refetchPayments();
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || "We couldn't record this payment right now."
        })
      );
    }
  };

  const handleConfirmDeletePayment = async () => {
    if (!deletingPayment) return;
    try {
      const billId = deletingPayment.purchaseBillId || previewBill?.id;
      const res: any = await deletePayment({ id: billId, paymentId: deletingPayment.id || deletingPayment._id }).unwrap();
      dispatch(addToast({ type: 'success', message: 'Payment transaction removed.' }));
      if (previewBill?.id === billId && res?.bill) setPreviewBill(res.bill);
      setDeletingPayment(null);
      refetchBills();
      refetchPayments();
    } catch (err: any) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Could not remove payment transaction.' }));
    }
  };

  const renderApprovalBadge = (status: string) => {
    if (status === 'APPROVED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={11} />
          <span>Approved</span>
        </span>
      );
    }
    if (status === 'REJECTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
          <XCircle size={11} />
          <span>Rejected</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
        <Clock size={11} />
        <span>Pending Approval</span>
      </span>
    );
  };

  const renderPaymentBadge = (status: string) => {
    if (status === 'PAID') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={11} />
          <span>Paid</span>
        </span>
      );
    }
    if (status === 'PARTIALLY_PAID') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
          <IndianRupee size={10} />
          <span>Partially Paid</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
        <span>Unpaid</span>
      </span>
    );
  };

  return (
    <div className="space-y-5 pb-20">
      {/* Left-Aligned Sub-Tab Pill Bar (Dedicated URL Routes) */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        <div className="inline-flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200/80">
          <Link
            href="/purchase/bills/grn-queue"
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              currentSubTab === 'grn-queue'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <PackageCheck size={14} />
            <span>GRN Pending Billing ({pendingGrns.length})</span>
          </Link>
          <Link
            href="/purchase/bills/register"
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              currentSubTab === 'register'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <IndianRupee size={14} />
            <span>Purchase Bills &amp; Approvals ({bills.length})</span>
          </Link>
          <Link
            href="/purchase/bills/payments"
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              currentSubTab === 'payments'
                ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <CreditCard size={14} />
            <span>Payment Ledger ({allPayments.length})</span>
          </Link>
        </div>
      </div>

      {/* ================================================================= */}
      {/* SUB-TAB 1: GRN PENDING BILLING QUEUE                              */}
      {/* ================================================================= */}
      {currentSubTab === 'grn-queue' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search GRN #, PO #, Work Order, Vendor, Invoice #..."
                value={grnSearch}
                onChange={(e) => setGrnSearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:bg-white focus:border-orange-500"
              />
              {grnSearch && (
                <button
                  type="button"
                  onClick={() => setGrnSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {(grnSearch.trim() || Object.keys(grnFilters).length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setGrnSearch('');
                  setGrnFilters({});
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reset Filters</span>
              </button>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3.5 w-10 text-center">#</th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="GRN #"
                        columnKey="grnNumber"
                        distinctValues={getDistinctValues(pendingGrns, 'grnNumber')}
                        selectedValues={grnFilters['grnNumber']}
                        onFilterChange={(vals) =>
                          setGrnFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['grnNumber'];
                            else n['grnNumber'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Against PO #"
                        columnKey="poNumber"
                        distinctValues={getDistinctValues(pendingGrns, 'poNumber')}
                        selectedValues={grnFilters['poNumber']}
                        onFilterChange={(vals) =>
                          setGrnFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['poNumber'];
                            else n['poNumber'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Vendor"
                        columnKey="vendorName"
                        distinctValues={getDistinctValues(pendingGrns, 'vendorName')}
                        selectedValues={grnFilters['vendorName']}
                        onFilterChange={(vals) =>
                          setGrnFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['vendorName'];
                            else n['vendorName'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">Vendor Invoice</th>
                    <th className="px-4 py-3.5">QC Status</th>
                    <th className="px-4 py-3.5 text-right">GRN Total</th>
                    <th className="px-4 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoadingGrns ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        Loading completed Store GRNs...
                      </td>
                    </tr>
                  ) : filteredGrns.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-14 text-center">
                        <PackageCheck className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                        <p className="text-xs font-bold text-slate-700">All Store GRNs have been billed</p>
                      </td>
                    </tr>
                  ) : (
                    filteredGrns.map((g, idx) => (
                      <tr key={g.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono font-bold text-orange-600 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md text-[11px]">
                            {g.grnNumber}
                          </span>
                          <div className="text-[10px] text-slate-400 mt-0.5">{formatDate(g.receivedDate)}</div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-800">{g.poNumber || 'Direct GRN'}</div>
                          {g.projectId && <div className="text-[10px] font-mono text-slate-500">WO: {g.projectId}</div>}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-slate-900">{g.vendorName}</div>
                          <div className="text-[10px] text-slate-500">Terms: {g.paymentTerms || '30 Days'}</div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="font-mono font-semibold text-slate-800">{g.invoiceNo || '—'}</div>
                          <div className="text-[10px] text-slate-400">{formatDate(g.invoiceDate)}</div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                            {(g.qcStatus || 'PENDING_IQC').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-extrabold text-slate-900 whitespace-nowrap">
                          <div>{formatINR(g.grandTotal)}</div>
                          <div className="text-[10px] font-normal text-slate-400">{g.itemCount} item(s)</div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenCreateBillFromGrn(g)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs cursor-pointer"
                          >
                            <IndianRupee size={13} />
                            <span>Create Bill</span>
                          </button>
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
      {/* SUB-TAB 2: PURCHASE BILLS & APPROVALS REGISTER                    */}
      {/* ================================================================= */}
      {currentSubTab === 'register' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search Bill #, PO #, GRN #, Vendor, Payment Terms..."
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:bg-white focus:border-orange-500"
              />
              {billSearch && (
                <button
                  type="button"
                  onClick={() => setBillSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {(billSearch.trim() || Object.keys(billFilters).length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setBillSearch('');
                    setBillFilters({});
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  <RotateCcw size={13} />
                  <span>Reset Filters</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenDirectBill}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-xs shadow-orange-500/20 cursor-pointer"
              >
                <Plus size={14} />
                <span>Record Direct Bill</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3.5 w-10 text-center">#</th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Bill #"
                        columnKey="billNumber"
                        distinctValues={getDistinctValues(bills, 'billNumber')}
                        selectedValues={billFilters['billNumber']}
                        onFilterChange={(vals) =>
                          setBillFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['billNumber'];
                            else n['billNumber'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Vendor"
                        columnKey="vendorName"
                        distinctValues={getDistinctValues(bills, 'vendorName')}
                        selectedValues={billFilters['vendorName']}
                        onFilterChange={(vals) =>
                          setBillFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['vendorName'];
                            else n['vendorName'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="PO & GRN Ref"
                        columnKey="poNumber"
                        distinctValues={getDistinctValues(bills, 'poNumber')}
                        selectedValues={billFilters['poNumber']}
                        onFilterChange={(vals) =>
                          setBillFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['poNumber'];
                            else n['poNumber'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">Payment Terms &amp; Due</th>
                    <th className="px-4 py-3.5 text-right">Bill / Paid / Balance</th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Approval"
                        columnKey="approvalStatus"
                        distinctValues={getDistinctValues(bills, 'approvalStatus')}
                        selectedValues={billFilters['approvalStatus']}
                        onFilterChange={(vals) =>
                          setBillFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['approvalStatus'];
                            else n['approvalStatus'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Payment"
                        columnKey="paymentStatus"
                        distinctValues={getDistinctValues(bills, 'paymentStatus')}
                        selectedValues={billFilters['paymentStatus']}
                        onFilterChange={(vals) =>
                          setBillFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['paymentStatus'];
                            else n['paymentStatus'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoadingBills ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        Loading purchase bills...
                      </td>
                    </tr>
                  ) : filteredBills.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-14 text-center">
                        <IndianRupee className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                        <p className="text-xs font-bold text-slate-700">No purchase bills recorded yet</p>
                      </td>
                    </tr>
                  ) : (
                    filteredBills.map((b, idx) => (
                      <tr key={b.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPreviewBill(b)}
                            className="font-mono font-bold text-orange-600 hover:underline bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md text-[11px] cursor-pointer"
                          >
                            {b.billNumber}
                          </button>
                          <div className="text-[10px] text-slate-400 mt-0.5">{formatDate(b.billDate || b.createdAt)}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-slate-900">{b.vendorName}</div>
                          {b.vendorInvoiceNo && (
                            <div className="text-[10px] font-mono text-slate-500">Inv: {b.vendorInvoiceNo}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-800">{b.poNumber || 'Direct Bill'}</div>
                          {b.grnNumber && (
                            <div className="text-[10px] font-mono text-emerald-700">GRN: {b.grnNumber}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-800">{b.paymentTerms || '30 Days'}</div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[10px] text-slate-500">Due: {formatDate(b.dueDate)}</span>
                            {b.isOverdue && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-50 text-red-700 border border-red-200">
                                {b.overdueDays}d Overdue
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono">
                          <div className="font-extrabold text-slate-900">{formatINR(b.totalAmount)}</div>
                          <div className="text-[10px] text-emerald-700">Paid: {formatINR(b.paidAmount)}</div>
                          <div className="text-[10px] font-bold text-orange-700">Bal: {formatINR(b.balanceAmount)}</div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">{renderApprovalBadge(b.approvalStatus)}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap">{renderPaymentBadge(b.paymentStatus)}</td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-nowrap">
                            <button
                              type="button"
                              onClick={() => setPreviewBill(b)}
                              title="View 3-Way Match & Payment Dossier"
                              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                            >
                              <Eye size={13} />
                            </button>
                            {b.approvalStatus === 'PENDING_APPROVAL' && canApprove && (
                              <>
                                <button
                                  type="button"
                                  disabled={isApprovingBill}
                                  onClick={() => handleApproveBill(b)}
                                  title="Approve Purchase Bill"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 size={12} />
                                  <span>Approve</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectingBill(b);
                                    setRejectionReason('');
                                  }}
                                  title="Reject Purchase Bill"
                                  className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
                                >
                                  <XCircle size={13} />
                                </button>
                              </>
                            )}
                            {b.approvalStatus === 'APPROVED' && b.balanceAmount > 1 && (
                              <button
                                type="button"
                                onClick={() => handleOpenRecordPayment(b)}
                                title="Record Vendor Payment"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold shadow-xs cursor-pointer"
                              >
                                <IndianRupee size={12} />
                                <span>Pay</span>
                              </button>
                            )}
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
      {/* SUB-TAB 3: COMPLETE VENDOR PAYMENT TRANSACTION LEDGER             */}
      {/* ================================================================= */}
      {currentSubTab === 'payments' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search Txn #, Bill #, PO #, Vendor, UTR / Ref #, Bank..."
                value={paySearch}
                onChange={(e) => setPaySearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:bg-white focus:border-orange-500"
              />
              {paySearch && (
                <button
                  type="button"
                  onClick={() => setPaySearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {(paySearch.trim() || Object.keys(payFilters).length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setPaySearch('');
                  setPayFilters({});
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reset Filters</span>
              </button>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3.5 w-10 text-center">#</th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Transaction #"
                        columnKey="transactionNumber"
                        distinctValues={getDistinctValues(allPayments, 'transactionNumber')}
                        selectedValues={payFilters['transactionNumber']}
                        onFilterChange={(vals) =>
                          setPayFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['transactionNumber'];
                            else n['transactionNumber'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">Bill / PO / GRN</th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Vendor"
                        columnKey="vendorName"
                        distinctValues={getDistinctValues(allPayments, 'vendorName')}
                        selectedValues={payFilters['vendorName']}
                        onFilterChange={(vals) =>
                          setPayFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['vendorName'];
                            else n['vendorName'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5">
                      <ExcelColumnFilter
                        title="Mode & UTR / Ref"
                        columnKey="paymentMode"
                        distinctValues={getDistinctValues(allPayments, 'paymentMode')}
                        selectedValues={payFilters['paymentMode']}
                        onFilterChange={(vals) =>
                          setPayFilters((p) => {
                            const n = { ...p };
                            if (!vals?.length) delete n['paymentMode'];
                            else n['paymentMode'] = vals;
                            return n;
                          })
                        }
                      />
                    </th>
                    <th className="px-4 py-3.5 text-right">Amount Paid</th>
                    <th className="px-4 py-3.5 text-right">TDS</th>
                    <th className="px-4 py-3.5">Recorded By</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoadingPayments ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        Loading payment transactions...
                      </td>
                    </tr>
                  ) : filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-14 text-center">
                        <CreditCard className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                        <p className="text-xs font-bold text-slate-700">No vendor payment transactions recorded yet</p>
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md text-[11px]">
                            {p.transactionNumber}
                          </span>
                          <div className="text-[10px] text-slate-400 mt-0.5">{formatDate(p.paymentDate)}</div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap font-mono">
                          <div className="font-bold text-orange-600">{p.billNumber}</div>
                          <div className="text-[10px] text-slate-500">
                            PO: {p.poNumber || '—'}{p.grnNumber ? ` • GRN: ${p.grnNumber}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-bold text-slate-900">{p.vendorName || '—'}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                            {p.paymentMode}
                          </span>
                          <div className="text-[10px] font-mono text-slate-600 mt-0.5">
                            {p.referenceNo || '—'}{p.bankName ? ` • ${p.bankName}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-extrabold text-emerald-700 whitespace-nowrap">
                          {formatINR(p.amount)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-slate-600 whitespace-nowrap">
                          {formatINR(p.tdsDeducted)}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-[11px] text-slate-600">
                          <div className="font-semibold text-slate-800">{p.createdByName || 'System'}</div>
                          <div className="text-[10px] text-slate-400">{formatDateTime(p.createdAt)}</div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {p.receiptUrl && (
                              <a
                                href={p.receiptUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="View Payment Receipt"
                                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-orange-600"
                              >
                                <ExternalLink size={13} />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeletingPayment(p)}
                              title="Delete Transaction"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 size={13} />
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
      {/* MODAL 1: CREATE PURCHASE BILL (FROM GRN OR DIRECT PO)             */}
      {/* ================================================================= */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <IndianRupee size={18} />
                </div>
                <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                  {sourceGrn ? `Create Purchase Bill from ${sourceGrn.grnNumber}` : 'Record Purchase Bill'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitCreateBill} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 pb-20 space-y-5 overflow-y-auto flex-1 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                      Bill Number (Auto if blank)
                    </label>
                    <input
                      type="text"
                      value={billForm.billNumber}
                      onChange={(e) => setBillForm({ ...billForm, billNumber: e.target.value.toUpperCase() })}
                      placeholder="Auto: PB-2026-XXXX"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Against PO #</label>
                    {sourceGrn ? (
                      <input
                        type="text"
                        readOnly
                        value={billForm.poNumber || 'Direct GRN'}
                        className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl font-mono font-bold text-xs text-slate-700"
                      />
                    ) : (
                      <SmartSelect
                        value={billForm.poNumber}
                        onChange={(e) => handleSelectPoForDirectBill(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        <option value="">-- Select Outward PO --</option>
                        {purchaseOrders.map((po: any) => (
                          <option key={po.id || po._id} value={po.poNumber}>
                            {po.poNumber} — {po.vendorName}
                          </option>
                        ))}
                      </SmartSelect>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Vendor *</label>
                    <input
                      type="text"
                      required
                      value={billForm.vendorName}
                      onChange={(e) => setBillForm({ ...billForm, vendorName: e.target.value })}
                      placeholder="Vendor name"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Vendor Invoice #</label>
                    <input
                      type="text"
                      value={billForm.vendorInvoiceNo}
                      onChange={(e) => setBillForm({ ...billForm, vendorInvoiceNo: e.target.value })}
                      placeholder="Vendor invoice number"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Bill Date</label>
                    <input
                      type="date"
                      value={billForm.billDate}
                      onChange={(e) =>
                        setBillForm({
                          ...billForm,
                          billDate: e.target.value,
                          dueDate: calcDueDate(e.target.value, billForm.paymentTerms)
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Payment Terms</label>
                    <SmartSelect
                      value={billForm.paymentTerms}
                      onChange={(e) =>
                        setBillForm({
                          ...billForm,
                          paymentTerms: e.target.value,
                          dueDate: calcDueDate(billForm.billDate, e.target.value)
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    >
                      {PAYMENT_TERMS_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </SmartSelect>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Due Date</label>
                    <input
                      type="date"
                      value={billForm.dueDate}
                      onChange={(e) => setBillForm({ ...billForm, dueDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Taxable Amount (₹)</label>
                    <input
                      type="number"
                      step="any"
                      value={billForm.taxableAmount}
                      onChange={(e) => {
                        const taxab = Number(e.target.value) || 0;
                        const tax = Number(billForm.taxAmount) || 0;
                        const extra =
                          (Number(billForm.transportationCharges) || 0) +
                          (Number(billForm.packingCharges) || 0) +
                          (Number(billForm.roundOff) || 0);
                        setBillForm({
                          ...billForm,
                          taxableAmount: e.target.value,
                          totalAmount: String(Math.round((taxab + tax + extra) * 100) / 100)
                        });
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Total GST / Tax (₹)</label>
                    <input
                      type="number"
                      step="any"
                      value={billForm.taxAmount}
                      onChange={(e) => {
                        const tax = Number(e.target.value) || 0;
                        const taxab = Number(billForm.taxableAmount) || 0;
                        const extra =
                          (Number(billForm.transportationCharges) || 0) +
                          (Number(billForm.packingCharges) || 0) +
                          (Number(billForm.roundOff) || 0);
                        setBillForm({
                          ...billForm,
                          taxAmount: e.target.value,
                          totalAmount: String(Math.round((taxab + tax + extra) * 100) / 100)
                        });
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Grand Total (₹) *</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={billForm.totalAmount}
                      onChange={(e) => setBillForm({ ...billForm, totalAmount: e.target.value })}
                      className="w-full px-3 py-2 bg-orange-50 border border-orange-200 rounded-xl font-mono font-extrabold text-orange-700 text-xs"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Notes / 3-Way Match Remarks</label>
                    <input
                      type="text"
                      value={billForm.notes}
                      onChange={(e) => setBillForm({ ...billForm, notes: e.target.value })}
                      placeholder="Verification remarks..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>

                {/* Preview of GRN Line Items */}
                {billForm.items.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                      Attached GRN / PO Line Items ({billForm.items.length})
                    </div>
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">#</th>
                            <th className="px-3 py-2">Item Code &amp; Name</th>
                            <th className="px-3 py-2 text-right">Qty</th>
                            <th className="px-3 py-2 text-right">Rate</th>
                            <th className="px-3 py-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {billForm.items.map((it: any, i: number) => (
                            <tr key={i}>
                              <td className="px-3 py-2 text-slate-400 font-mono">{i + 1}</td>
                              <td className="px-3 py-2">
                                <div className="font-bold text-slate-900">{it.itemName || it.description || it.itemCode}</div>
                                {it.itemCode && <div className="text-[10px] font-mono text-slate-500">{it.itemCode}</div>}
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-bold">
                                {it.receivedQty ?? it.quantity ?? 1} {it.uom || 'Nos'}
                              </td>
                              <td className="px-3 py-2 text-right font-mono">{formatINR(it.unitRate ?? it.unitPrice ?? 0)}</td>
                              <td className="px-3 py-2 text-right font-mono font-bold text-slate-900">
                                {formatINR(
                                  it.lineTotal ??
                                    it.totalAmount ??
                                    (Number(it.receivedQty ?? it.quantity ?? 1) * Number(it.unitRate ?? it.unitPrice ?? 0))
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingBill}
                  className="px-5 py-2 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isCreatingBill ? 'Creating...' : 'Submit Bill for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: PURCHASE BILL & 3-WAY MATCH + PAYMENT DOSSIER            */}
      {/* ================================================================= */}
      {previewBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <IndianRupee size={18} />
                </div>
                <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                  Purchase Bill Dossier — {previewBill.billNumber}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {previewBill.approvalStatus === 'PENDING_APPROVAL' && canApprove && (
                  <>
                    <button
                      type="button"
                      disabled={isApprovingBill}
                      onClick={() => handleApproveBill(previewBill)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <CheckCircle2 size={13} />
                      <span>Approve Bill</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingBill(previewBill);
                        setRejectionReason('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold cursor-pointer"
                    >
                      <XCircle size={13} />
                      <span>Reject</span>
                    </button>
                  </>
                )}
                {previewBill.approvalStatus === 'APPROVED' && previewBill.balanceAmount > 1 && (
                  <button
                    type="button"
                    onClick={() => handleOpenRecordPayment(previewBill)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold cursor-pointer"
                  >
                    <IndianRupee size={13} />
                    <span>Record Payment</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewBill(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
              {/* Top Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Vendor</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewBill.vendorName}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Against PO #</div>
                  <div className="font-mono font-bold text-orange-600 mt-0.5">{previewBill.poNumber || 'Direct Bill'}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Linked GRN #</div>
                  <div className="font-mono font-bold text-emerald-700 mt-0.5">{previewBill.grnNumber || '—'}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Vendor Invoice #</div>
                  <div className="font-mono font-semibold text-slate-800 mt-0.5">
                    {previewBill.vendorInvoiceNo || '—'} ({formatDate(previewBill.vendorInvoiceDate)})
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Payment Terms</div>
                  <div className="font-semibold text-slate-800 mt-0.5">{previewBill.paymentTerms || '30 Days'}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Due Date</div>
                  <div className="font-semibold text-slate-800 mt-0.5">{formatDate(previewBill.dueDate)}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Approval Status</div>
                  <div className="mt-1">{renderApprovalBadge(previewBill.approvalStatus)}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Payment Status</div>
                  <div className="mt-1">{renderPaymentBadge(previewBill.paymentStatus)}</div>
                </div>
              </div>

              {/* Financial Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-white border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Bill Grand Total</div>
                  <div className="text-base font-extrabold font-mono text-slate-900 mt-0.5">
                    {formatINR(previewBill.totalAmount)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Paid Amount</div>
                  <div className="text-base font-extrabold font-mono text-emerald-800 mt-0.5">
                    {formatINR(previewBill.paidAmount)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200">
                  <div className="text-[10px] font-bold uppercase text-sky-700">TDS Deducted</div>
                  <div className="text-base font-extrabold font-mono text-sky-800 mt-0.5">
                    {formatINR(previewBill.tdsAmount)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200">
                  <div className="text-[10px] font-bold uppercase text-orange-700">Balance Payable</div>
                  <div className="text-base font-extrabold font-mono text-orange-800 mt-0.5">
                    {formatINR(previewBill.balanceAmount)}
                  </div>
                </div>
              </div>

              {previewBill.rejectionReason && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800">
                  <span className="font-bold">Rejection Reason: </span>
                  {previewBill.rejectionReason}
                </div>
              )}

              {/* Embedded Payment Transactions Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                    Payment Transactions ({(previewBill.payments || []).length})
                  </h4>
                  {previewBill.approvalStatus === 'APPROVED' && previewBill.balanceAmount > 1 && (
                    <button
                      type="button"
                      onClick={() => handleOpenRecordPayment(previewBill)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-[11px] font-bold cursor-pointer"
                    >
                      <Plus size={12} />
                      <span>Record Payment</span>
                    </button>
                  )}
                </div>
                {(previewBill.payments || []).length === 0 ? (
                  <div className="p-5 text-center rounded-xl border border-dashed border-slate-200 text-slate-400">
                    No payments recorded against this Purchase Bill yet.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Txn #</th>
                          <th className="px-3 py-2">Date</th>
                          <th className="px-3 py-2">Mode &amp; UTR</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                          <th className="px-3 py-2 text-right">TDS</th>
                          <th className="px-3 py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(previewBill.payments || []).map((p: any) => (
                          <tr key={p.id}>
                            <td className="px-3 py-2 font-mono font-bold text-emerald-700">{p.transactionNumber}</td>
                            <td className="px-3 py-2">{formatDate(p.paymentDate)}</td>
                            <td className="px-3 py-2">
                              <span className="font-bold text-slate-800">{p.paymentMode}</span>
                              {p.referenceNo && <span className="ml-1.5 font-mono text-slate-500">{p.referenceNo}</span>}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">{formatINR(p.amount)}</td>
                            <td className="px-3 py-2 text-right font-mono text-slate-600">{formatINR(p.tdsDeducted)}</td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => setDeletingPayment({ ...p, purchaseBillId: previewBill.id })}
                                className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 size={12} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Dual-Card Audit Trail */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Created By</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewBill.createdByName || 'System'}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{formatDateTime(previewBill.createdAt)}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    {previewBill.approvedByName ? 'Approved / Reviewed By' : 'Last Updated By'}
                  </div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {previewBill.approvedByName || previewBill.updatedByName || 'System'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {formatDateTime(previewBill.approvedAt || previewBill.updatedAt)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: RECORD VENDOR PAYMENT TRANSACTION                        */}
      {/* ================================================================= */}
      {paymentModalBill && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <IndianRupee size={18} />
                </div>
                <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                  Record Payment — {paymentModalBill.billNumber}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalBill(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitPayment} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 pb-20 space-y-4 overflow-y-auto flex-1 text-xs">
                <div className="p-3.5 rounded-xl bg-orange-50/70 border border-orange-200 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-orange-700">Remaining Balance Payable</div>
                    <div className="text-base font-extrabold font-mono text-orange-800">
                      {formatINR(paymentModalBill.balanceAmount)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayForm({ ...payForm, amount: String(paymentModalBill.balanceAmount || 0), tdsDeducted: '0' })}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-orange-100 text-orange-700 border border-orange-200 text-[11px] font-bold cursor-pointer"
                  >
                    Pay Full Balance
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Payment Date *</label>
                    <input
                      type="date"
                      required
                      value={payForm.paymentDate}
                      onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Payment Mode *</label>
                    <SmartSelect
                      value={payForm.paymentMode}
                      onChange={(e) => setPayForm({ ...payForm, paymentMode: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    >
                      {PAYMENT_MODES.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </SmartSelect>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Amount Paid (₹) *</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      required
                      value={payForm.amount}
                      onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">TDS Deducted (₹)</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={payForm.tdsDeducted}
                      onChange={(e) => setPayForm({ ...payForm, tdsDeducted: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">UTR / Cheque / Ref No.</label>
                    <input
                      type="text"
                      value={payForm.referenceNo}
                      onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })}
                      placeholder="UTR / Reference number"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Bank Name</label>
                    <input
                      type="text"
                      value={payForm.bankName}
                      onChange={(e) => setPayForm({ ...payForm, bankName: e.target.value })}
                      placeholder="Bank name"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Payment Receipt (Optional)</label>
                    <div className="flex items-center gap-2">
                      <input
                        ref={receiptInputRef}
                        type="file"
                        accept="application/pdf,image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadReceipt(f);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        disabled={isUploadingReceipt}
                        onClick={() => receiptInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {isUploadingReceipt ? <Loader2 size={13} className="animate-spin" /> : <UploadCloud size={13} />}
                        <span>{payForm.receiptName || 'Upload Receipt PDF / Image'}</span>
                      </button>
                      {payForm.receiptUrl && (
                        <button
                          type="button"
                          onClick={() => setPayForm({ ...payForm, receiptUrl: '', receiptName: '' })}
                          className="text-red-600 text-[11px] font-bold hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Remarks</label>
                    <textarea
                      rows={2}
                      value={payForm.remarks}
                      onChange={(e) => setPayForm({ ...payForm, remarks: e.target.value })}
                      placeholder="Payment remarks..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPaymentModalBill(null)}
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRecordingPayment}
                  className="px-5 py-2 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isRecordingPayment ? 'Saving...' : 'Save Payment Transaction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 4: REJECT BILL DIALOG & DELETE PAYMENT DIALOG               */}
      {/* ================================================================= */}
      {rejectingBill && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Reject {rejectingBill.billNumber}?</h3>
              <button
                type="button"
                onClick={() => setRejectingBill(null)}
                className="text-slate-400 hover:text-slate-800 p-1 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleConfirmRejectBill}>
              <div className="p-6 space-y-3 text-xs">
                <label className="block text-[11px] font-bold text-slate-700 uppercase">Rejection Reason *</label>
                <textarea
                  rows={3}
                  required
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Explain mismatch in PO rate, GRN qty, or invoice tax..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectingBill(null)}
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isApprovingBill}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-50"
                >
                  {isApprovingBill ? 'Rejecting...' : 'Confirm Reject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingPayment && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Delete this payment transaction?</h3>
              <button
                type="button"
                onClick={() => setDeletingPayment(null)}
                className="text-slate-400 hover:text-slate-800 p-1 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 text-xs text-slate-600">
              Remove transaction <span className="font-mono font-bold text-slate-900">{deletingPayment.transactionNumber}</span> (
              {formatINR(deletingPayment.amount)})? The Purchase Bill balance will be recalculated automatically.
            </div>
            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingPayment(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white text-slate-700 cursor-pointer"
              >
                Keep it
              </button>
              <button
                type="button"
                disabled={isDeletingPayment}
                onClick={handleConfirmDeletePayment}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-50"
              >
                {isDeletingPayment ? 'Removing...' : 'Yes, delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
