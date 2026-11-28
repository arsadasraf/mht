'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  IndianRupee,
  Plus,
  Search,
  X,
  Edit,
  Trash2,
  Clock,
  Lock,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Landmark,
  Receipt,
  Upload,
  ExternalLink,
  Calendar,
  Hash
} from 'lucide-react';
import {
  useGetCustomerPoPaymentsQuery,
  useAddCustomerPoPaymentMutation,
  useUpdateCustomerPoPaymentMutation,
  useDeleteCustomerPoPaymentMutation,
  useUploadDirectToS3Mutation
} from '../api/crmApi';
import SmartSelect from '../../../components/ui/SmartSelect';
import ConfirmModal from '../../../components/ui/ConfirmModal';

interface CustomerPoFinanceTabProps {
  poId: string;
  poNumber: string;
  companyName: string;
  customerCode?: string;
  poGrandTotalFallback?: number;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const PAYMENT_TYPE_OPTIONS = [
  { value: 'ADVANCE', label: 'Advance Payment' },
  { value: 'MILESTONE', label: 'Milestone Payment' },
  { value: 'BEFORE_DISPATCH', label: 'Before Dispatch' },
  { value: 'COMMISSIONING', label: 'Post Commissioning' },
  { value: 'FINAL', label: 'Final Settlement' },
  { value: 'OTHER', label: 'Other Receipt' }
];

const PAYMENT_MODE_OPTIONS = [
  { value: 'NEFT', label: 'NEFT' },
  { value: 'RTGS', label: 'RTGS' },
  { value: 'IMPS', label: 'IMPS' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'DD', label: 'Demand Draft (DD)' },
  { value: 'WIRE_TRANSFER', label: 'Wire / SWIFT Transfer' },
  { value: 'LC', label: 'Letter of Credit (LC)' },
  { value: 'CASH', label: 'Cash' },
  { value: 'OTHER', label: 'Other' }
];

const formatINR = (val: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Math.round(Number(val) || 0));

const formatDateDDMMYYYY = (dateStr?: string) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (dateStr?: string) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const formatRemaining = (ms: number) => {
  if (ms <= 0) return '0m';
  const totalMins = Math.floor(ms / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    const remHrs = hrs % 24;
    return `${days}d ${remHrs}h`;
  }
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
};

const getPaymentTypeBadge = (type: string) => {
  switch (type) {
    case 'ADVANCE':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'MILESTONE':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'BEFORE_DISPATCH':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'COMMISSIONING':
    case 'FINAL':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
};

export default function CustomerPoFinanceTab({
  poId,
  poNumber,
  companyName,
  customerCode,
  poGrandTotalFallback = 0,
  onShowToast
}: CustomerPoFinanceTabProps) {
  const { data, isLoading, isFetching } = useGetCustomerPoPaymentsQuery(poId, { skip: !poId });
  const [addPayment, { isLoading: isAdding }] = useAddCustomerPoPaymentMutation();
  const [updatePayment, { isLoading: isUpdating }] = useUpdateCustomerPoPaymentMutation();
  const [deletePayment, { isLoading: isDeleting }] = useDeleteCustomerPoPaymentMutation();
  const [uploadDirectToS3] = useUploadDirectToS3Mutation();

  // Live clock tick every 30s so Edit/Delete countdowns stay accurate
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowTs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  // Form state
  const [paymentType, setPaymentType] = useState('ADVANCE');
  const [amount, setAmount] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [paymentMode, setPaymentMode] = useState('NEFT');
  const [transactionId, setTransactionId] = useState('');
  const [bankName, setBankName] = useState('');
  const [remarks, setRemarks] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [receiptName, setReceiptName] = useState('');
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [formError, setFormError] = useState('');

  const payments = data?.payments || [];
  const timePolicy = data?.timePolicy || { editHours: 24, deleteHours: 12, label: 'Customer PO Payment / Advance' };
  const summary = data?.summary || {
    poGrandTotal: poGrandTotalFallback,
    totalReceived: 0,
    balancePending: poGrandTotalFallback,
    receivedPercent: 0,
    paymentCount: 0
  };

  // Evaluate Master Time Policy for a given payment transaction
  const getLockStatus = (payment: any) => {
    const createdMs = new Date(payment.createdAt).getTime();
    const elapsedMs = Math.max(0, nowTs - createdMs);

    const editHours = Number(timePolicy.editHours);
    const deleteHours = Number(timePolicy.deleteHours);

    let canEdit = false;
    let editLabel = 'Locked';
    if (editHours === -1) {
      canEdit = true;
      editLabel = 'Unlimited';
    } else if (editHours > 0) {
      const remMs = editHours * 3600000 - elapsedMs;
      canEdit = remMs > 0;
      editLabel = canEdit ? `${formatRemaining(remMs)} left` : 'Locked';
    }

    let canDelete = false;
    let deleteLabel = 'Locked';
    if (deleteHours > 0) {
      const remMs = deleteHours * 3600000 - elapsedMs;
      canDelete = remMs > 0;
      deleteLabel = canDelete ? `${formatRemaining(remMs)} left` : 'Locked';
    }

    return { canEdit, editLabel, canDelete, deleteLabel, editHours, deleteHours };
  };

  const filteredPayments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return payments;
    return payments.filter((p) => {
      return (
        (p.transactionId || '').toLowerCase().includes(q) ||
        (p.paymentMode || '').toLowerCase().includes(q) ||
        (p.paymentType || '').toLowerCase().includes(q) ||
        (p.bankName || '').toLowerCase().includes(q) ||
        (p.remarks || '').toLowerCase().includes(q) ||
        (p.createdByName || '').toLowerCase().includes(q)
      );
    });
  }, [payments, searchTerm]);

  // Live over-payment warning check (allow with warning)
  const projectedTotalAfterSave = useMemo(() => {
    const entered = Math.max(0, Number(amount) || 0);
    const prevEditingAmount = editingPayment ? Number(editingPayment.amount) || 0 : 0;
    return summary.totalReceived - prevEditingAmount + entered;
  }, [amount, editingPayment, summary.totalReceived]);

  const isOverpaying =
    summary.poGrandTotal > 0 && projectedTotalAfterSave > summary.poGrandTotal;

  const handleOpenAddModal = () => {
    setEditingPayment(null);
    setPaymentType(payments.length === 0 ? 'ADVANCE' : 'MILESTONE');
    setAmount('');
    setPaymentDate(new Date().toISOString().split('T')[0]);
    setPaymentMode('NEFT');
    setTransactionId('');
    setBankName('');
    setRemarks('');
    setReceiptUrl('');
    setReceiptName('');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (p: any) => {
    setEditingPayment(p);
    setPaymentType(p.paymentType || 'ADVANCE');
    setAmount(String(p.amount ?? ''));
    setPaymentDate(
      p.paymentDate ? new Date(p.paymentDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]
    );
    setPaymentMode(p.paymentMode || 'NEFT');
    setTransactionId(p.transactionId || '');
    setBankName(p.bankName || '');
    setRemarks(p.remarks || '');
    setReceiptUrl(p.receiptUrl || '');
    setReceiptName(p.receiptName || '');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingReceipt(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const cleanPo = poNumber.toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
      const cleanFile = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const key = `crm/customer-pos/${cleanPo}/payments/${Date.now()}_${cleanFile}`;
      try {
        const res = await uploadDirectToS3({
          key,
          contentType: file.type || 'application/octet-stream',
          base64Data
        }).unwrap();
        setReceiptUrl(res?.url || base64Data);
      } catch {
        setReceiptUrl(base64Data);
      }
      setReceiptName(file.name);
    } finally {
      setIsUploadingReceipt(false);
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const numAmt = Number(amount);
    if (!numAmt || Number.isNaN(numAmt) || numAmt <= 0) {
      setFormError('Please enter a valid payment amount greater than 0.');
      return;
    }
    if (!paymentDate) {
      setFormError('Please pick the payment date.');
      return;
    }

    try {
      if (editingPayment) {
        const res = await updatePayment({
          poId,
          paymentId: editingPayment.id || editingPayment._id,
          paymentType,
          amount: numAmt,
          paymentDate,
          paymentMode,
          transactionId: transactionId.trim(),
          bankName: bankName.trim(),
          receiptUrl,
          receiptName,
          remarks: remarks.trim()
        }).unwrap();
        onShowToast?.(res.message || 'Great! Payment transaction updated.', 'success');
      } else {
        const res = await addPayment({
          poId,
          paymentType,
          amount: numAmt,
          paymentDate,
          paymentMode,
          transactionId: transactionId.trim(),
          bankName: bankName.trim(),
          receiptUrl,
          receiptName,
          remarks: remarks.trim()
        }).unwrap();
        onShowToast?.(res.message || 'All set! Payment transaction recorded.', 'success');
      }
      setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err?.data?.message || 'We could not save this payment right now. Please try again.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await deletePayment({
        poId,
        paymentId: deleteTarget.id || deleteTarget._id
      }).unwrap();
      onShowToast?.(res.message || 'Payment transaction deleted.', 'success');
      setDeleteTarget(null);
    } catch (err: any) {
      onShowToast?.(err?.data?.message || 'Could not delete this payment right now.', 'error');
      setDeleteTarget(null);
    }
  };

  const progressWidth = Math.min(100, Math.max(0, summary.receivedPercent));

  return (
    <div className="space-y-5">
      {/* 1. 4 Clean Financial KPI Chips + Progress Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            PO Grand Total
          </span>
          <span className="text-lg font-mono font-black text-slate-900 block mt-1">
            {formatINR(summary.poGrandTotal)}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
            Total Received
          </span>
          <span className="text-lg font-mono font-black text-emerald-700 block mt-1">
            {formatINR(summary.totalReceived)}
          </span>
        </div>

        <div
          className={`p-4 rounded-2xl border shadow-2xs ${
            summary.balancePending > 0
              ? 'bg-orange-50/70 border-orange-200'
              : 'bg-emerald-50/70 border-emerald-200'
          }`}
        >
          <span
            className={`text-[10px] font-bold uppercase tracking-wider block ${
              summary.balancePending > 0 ? 'text-orange-700' : 'text-emerald-700'
            }`}
          >
            {summary.balancePending >= 0 ? 'Balance Pending' : 'Excess Received'}
          </span>
          <span
            className={`text-lg font-mono font-black block mt-1 ${
              summary.balancePending > 0 ? 'text-orange-700' : 'text-emerald-700'
            }`}
          >
            {formatINR(Math.abs(summary.balancePending))}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Collection %
            </span>
            <span className="text-sm font-mono font-black text-slate-900">
              {summary.receivedPercent.toFixed(1).replace(/\.0$/, '')}%
            </span>
          </div>
          <div className="grid grid-cols-10 gap-1 mt-2.5">
            {Array.from({ length: 10 }).map((_, i) => {
              const filled = progressWidth >= (i + 1) * 10;
              return (
                <span
                  key={i}
                  className={`h-2 rounded-full transition-colors ${
                    filled
                      ? progressWidth >= 100
                        ? 'bg-emerald-500'
                        : 'bg-orange-500'
                      : 'bg-slate-100'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Master Governance Time Policy Indicator Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
        <div className="flex items-center gap-2 text-slate-700">
          <Clock size={14} className="text-orange-500 shrink-0" />
          <span className="font-bold">Master Time Policy:</span>
          <span className="font-mono font-semibold text-slate-900">
            Edit: {timePolicy.editHours === -1 ? 'Unlimited' : timePolicy.editHours === 0 ? 'Locked' : `${timePolicy.editHours}h`}
          </span>
          <span className="text-slate-300">|</span>
          <span className="font-mono font-semibold text-slate-900">
            Delete: {timePolicy.deleteHours <= 0 ? 'Locked' : `${timePolicy.deleteHours}h`}
          </span>
        </div>
        <span className="text-[11px] font-medium text-slate-500">
          Configured in CRM Masters → Settings → Time Policies
        </span>
      </div>

      {/* 3. Dedicated Table Toolbar (Search on Left, Record Payment on Right) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Transaction ID, Mode, Bank, Type..."
            className="w-full pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-orange-500"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleOpenAddModal}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-xs shadow-orange-500/20 transition-all cursor-pointer shrink-0"
        >
          <Plus size={14} />
          <span>Record Payment / Advance</span>
        </button>
      </div>

      {/* 4. Payment Transactions Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3 w-10 text-center">#</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Mode</th>
                <th className="py-3 px-3">Transaction / UTR ID</th>
                <th className="py-3 px-3">Bank / Remarks</th>
                <th className="py-3 px-3 text-right">Amount (₹)</th>
                <th className="py-3 px-3">Recorded By</th>
                <th className="py-3 px-3">Timeline Window</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {isLoading || isFetching ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-400">
                    <Loader2 size={20} className="animate-spin mx-auto text-orange-500 mb-2" />
                    <span>Loading payment records...</span>
                  </td>
                </tr>
              ) : filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center">
                    <IndianRupee size={28} className="mx-auto text-slate-300 mb-2" />
                    <p className="text-sm font-bold text-slate-700">
                      {searchTerm ? 'No matching transactions found' : 'No payments recorded yet'}
                    </p>
                    {!searchTerm && (
                      <button
                        type="button"
                        onClick={handleOpenAddModal}
                        className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold cursor-pointer"
                      >
                        <Plus size={13} />
                        <span>Record First Advance</span>
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredPayments.map((p, idx) => {
                  const lock = getLockStatus(p);
                  const typeLabel =
                    PAYMENT_TYPE_OPTIONS.find((o) => o.value === p.paymentType)?.label || p.paymentType;
                  return (
                    <tr key={p.id || p._id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 text-center font-mono font-bold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {formatDateDDMMYYYY(p.paymentDate)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-[10px] font-bold ${getPaymentTypeBadge(
                            p.paymentType
                          )}`}
                        >
                          {typeLabel}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-700 whitespace-nowrap">
                        {p.paymentMode}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-slate-900">
                          {p.transactionId || '—'}
                        </div>
                        {p.receiptUrl && (
                          <a
                            href={p.receiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-600 hover:text-sky-700 hover:underline mt-0.5"
                          >
                            <ExternalLink size={10} />
                            <span>{p.receiptName || 'View Proof'}</span>
                          </a>
                        )}
                      </td>
                      <td className="py-3 px-3 max-w-[220px]">
                        {p.bankName && (
                          <div className="font-semibold text-slate-800 truncate">{p.bankName}</div>
                        )}
                        {p.remarks && (
                          <div className="text-[11px] text-slate-500 truncate" title={p.remarks}>
                            {p.remarks}
                          </div>
                        )}
                        {!p.bankName && !p.remarks && <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-extrabold text-emerald-700 whitespace-nowrap">
                        {formatINR(p.amount)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{p.createdByName || 'System'}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {formatDateTime(p.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold w-fit ${
                              lock.canEdit
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {lock.canEdit ? <Clock size={10} /> : <Lock size={10} />}
                            <span>Edit: {lock.editLabel}</span>
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold w-fit ${
                              lock.canDelete
                                ? 'bg-sky-50 text-sky-700 border-sky-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {lock.canDelete ? <Clock size={10} /> : <Lock size={10} />}
                            <span>Del: {lock.deleteLabel}</span>
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!lock.canEdit}
                            onClick={() => handleOpenEditModal(p)}
                            title={
                              lock.canEdit
                                ? 'Edit payment transaction'
                                : 'Edit window expired — update CRM Masters → Settings → Time Policies to Unlimited to edit'
                            }
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-orange-600 hover:border-orange-300 hover:bg-orange-50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-600"
                          >
                            <Edit size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={!lock.canDelete}
                            onClick={() => setDeleteTarget(p)}
                            title={
                              lock.canDelete
                                ? 'Delete payment transaction'
                                : 'Delete window expired — update CRM Masters → Settings → Time Policies to delete'
                            }
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-red-600 hover:border-red-300 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-600"
                          >
                            <Trash2 size={13} />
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

      {/* 5. Record / Edit Payment Modal (Crisp White Header + Amber Top Stripe) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl lg:max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <IndianRupee size={18} />
                </div>
                <div>
                  <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                    {editingPayment ? 'Edit Payment Transaction' : 'Record Customer Payment / Advance'}
                  </h3>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                    <span className="font-mono font-bold text-orange-600">{poNumber}</span>
                    <span>•</span>
                    {customerCode && (
                      <span className="px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold">
                        {customerCode}
                      </span>
                    )}
                    <span className="truncate">{companyName}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="flex-1 overflow-y-auto p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {isOverpaying && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-start gap-2">
                  <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Just a heads up: saving this amount brings total received to{' '}
                    <strong className="font-mono">{formatINR(projectedTotalAfterSave)}</strong>, which exceeds the PO
                    Grand Total of <strong className="font-mono">{formatINR(summary.poGrandTotal)}</strong>. You can
                    still save if this includes extra charges or amendments.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Type <span className="text-red-500">*</span>
                  </label>
                  <SmartSelect
                    value={paymentType}
                    onChange={(e) => setPaymentType(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:border-orange-500"
                  >
                    {PAYMENT_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </SmartSelect>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Date <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar
                      size={13}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      type="date"
                      required
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Amount Received (₹) <span className="text-red-500">*</span>
                    </label>
                    {summary.poGrandTotal > 0 && (
                      <div className="flex items-center gap-1">
                        {[
                          { label: '30%', val: Math.round(summary.poGrandTotal * 0.3) },
                          { label: '50%', val: Math.round(summary.poGrandTotal * 0.5) },
                          { label: 'Balance', val: Math.max(0, Math.round(summary.balancePending)) }
                        ].map((q) => (
                          <button
                            key={q.label}
                            type="button"
                            onClick={() => setAmount(String(q.val))}
                            className="px-1.5 py-0.5 rounded bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-[10px] font-bold cursor-pointer"
                          >
                            {q.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    placeholder="0"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Mode <span className="text-red-500">*</span>
                  </label>
                  <SmartSelect
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:border-orange-500"
                  >
                    {PAYMENT_MODE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </SmartSelect>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Transaction / UTR / Cheque ID
                  </label>
                  <div className="relative">
                    <Hash
                      size={13}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      placeholder="UTR / Reference No."
                      value={transactionId}
                      onChange={(e) => setTransactionId(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Bank Name
                  </label>
                  <div className="relative">
                    <Landmark
                      size={13}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      placeholder="Bank name"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Remarks</label>
                <textarea
                  rows={2}
                  placeholder="Optional payment note"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <Receipt size={15} className="text-orange-500 shrink-0" />
                  <span className="text-xs font-bold text-slate-800 truncate">
                    {receiptName || 'Payment Receipt / Proof (Optional)'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {receiptUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptUrl('');
                        setReceiptName('');
                      }}
                      className="px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 text-red-700 text-[11px] font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-orange-400 text-slate-700 hover:text-orange-600 text-[11px] font-bold cursor-pointer">
                    {isUploadingReceipt ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                    <span>{receiptUrl ? 'Replace' : 'Upload Proof'}</span>
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={handleReceiptUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAdding || isUpdating || isUploadingReceipt}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isAdding || isUpdating ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={13} />
                      <span>{editingPayment ? 'Update Payment' : 'Save Payment'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Friendly ConfirmModal for Delete */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete this payment record?"
        message={
          deleteTarget
            ? `Remove the ${formatINR(deleteTarget.amount)} (${deleteTarget.paymentMode}${
                deleteTarget.transactionId ? ` • Ref: ${deleteTarget.transactionId}` : ''
              }) transaction? Once deleted, you won't be able to recover it.`
            : ''
        }
        confirmText="Yes, delete"
        cancelText="Keep it"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
}
