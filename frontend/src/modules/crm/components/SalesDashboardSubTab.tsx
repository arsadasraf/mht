'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Users,
  FileSpreadsheet,
  PackageCheck,
  Wallet,
  Truck,
  Calendar,
  Search,
  RotateCcw,
  Eye,
  X,
  ExternalLink,
  ChevronRight,
  Layers,
  AlertTriangle,
  CheckCircle2,
  Clock
} from 'lucide-react';
import { useGetCustomerPosQuery, useGetCustomersQuery } from '../api/crmApi';
import SearchableSelect, { SearchableSelectOption } from '../../../components/ui/SearchableSelect';
import ExcelColumnFilter, { DistinctValueItem } from '../../../components/ui/ExcelColumnFilter';

type DateScope = 'all' | 'this_month' | 'last_month' | 'custom';

const formatINR = (amount?: number | string): string => {
  const num = Number(amount || 0);
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
};

const formatDateShort = (dateStr?: string | null): string => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (dateStr?: string | null): string => {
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

const getBarWidthClass = (pct: number): string => {
  if (pct >= 98) return 'w-full';
  if (pct >= 90) return 'w-11/12';
  if (pct >= 80) return 'w-4/5';
  if (pct >= 75) return 'w-3/4';
  if (pct >= 66) return 'w-2/3';
  if (pct >= 60) return 'w-3/5';
  if (pct >= 50) return 'w-1/2';
  if (pct >= 40) return 'w-2/5';
  if (pct >= 33) return 'w-1/3';
  if (pct >= 25) return 'w-1/4';
  if (pct >= 20) return 'w-1/5';
  if (pct >= 15) return 'w-1/6';
  if (pct >= 8) return 'w-1/12';
  if (pct > 0) return 'w-2';
  return 'w-0';
};

const PO_STAGES = [
  {
    key: 'RECEIVED',
    label: 'Received',
    bar: 'bg-sky-500',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    dot: 'bg-sky-500'
  },
  {
    key: 'OA_ISSUED',
    label: 'OA Issued',
    bar: 'bg-indigo-500',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dot: 'bg-indigo-500'
  },
  {
    key: 'WORK_ORDER_CREATED',
    label: 'WO Created',
    bar: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500'
  },
  {
    key: 'IN_PROGRESS',
    label: 'In Progress',
    bar: 'bg-orange-500',
    badge: 'bg-orange-50 text-orange-700 border-orange-200',
    dot: 'bg-orange-500'
  },
  {
    key: 'DISPATCHED',
    label: 'Dispatched',
    bar: 'bg-teal-500',
    badge: 'bg-teal-50 text-teal-700 border-teal-200',
    dot: 'bg-teal-500'
  },
  {
    key: 'COMMISSIONED',
    label: 'Commissioned',
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500'
  }
] as const;

const STAGE_MAP: Record<string, { label: string; badge: string }> = {
  RECEIVED: { label: 'Received', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  PENDING_ADVANCE: { label: 'Received', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  OA_ISSUED: { label: 'OA Issued', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  WORK_ORDER_CREATED: { label: 'WO Created', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  IN_PROGRESS: { label: 'In Progress', badge: 'bg-orange-50 text-orange-700 border-orange-200' },
  DISPATCHED: { label: 'Dispatched', badge: 'bg-teal-50 text-teal-700 border-teal-200' },
  COMMISSIONED: { label: 'Commissioned', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CANCELLED: { label: 'Cancelled', badge: 'bg-red-50 text-red-700 border-red-200' }
};

const normalizeStageKey = (status?: string): string => {
  const s = String(status || 'RECEIVED').toUpperCase();
  if (s === 'PENDING_ADVANCE') return 'RECEIVED';
  return s;
};

interface OrderLineRow {
  id: string;
  poId: string;
  poNumber: string;
  customerCode: string;
  companyName: string;
  productCode: string;
  productDescription: string;
  quantity: number;
  uom: string;
  poDate: string | null;
  committedDate: string | null;
  committedDateLabel: string;
  stageKey: string;
  stageLabel: string;
  poValueINR: number;
  rawPo: any;
}

export default function SalesDashboardSubTab() {
  // Date Scope Filter (default: All Time)
  const [dateScope, setDateScope] = useState<DateScope>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Table Filters & Sorting
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [columnFilters, setColumnFilters] = useState<Record<string, string[] | null>>({});
  const [sortField, setSortField] = useState<string>('committedDate');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Preview Dossier
  const [previewPo, setPreviewPo] = useState<any | null>(null);

  // Smart API calls (only Customer POs + Customers — no unnecessary full Leads fetch)
  const { data: posData, isLoading: isLoadingPos, isFetching: isFetchingPos, refetch } = useGetCustomerPosQuery({});
  const { data: customersData, isLoading: isLoadingCustomers } = useGetCustomersQuery({});

  const allCustomerPos = useMemo(() => posData?.customerPos || [], [posData]);
  const customers = useMemo(() => customersData?.customers || [], [customersData]);

  // Apply PO Date Scope Filter
  const scopedPos = useMemo(() => {
    if (dateScope === 'all') return allCustomerPos;

    const now = new Date();
    let start: Date | null = null;
    let end: Date | null = null;

    if (dateScope === 'this_month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    } else if (dateScope === 'last_month') {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    } else if (dateScope === 'custom') {
      if (fromDate) {
        start = new Date(fromDate);
        start.setHours(0, 0, 0, 0);
      }
      if (toDate) {
        end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
      }
    }

    if (!start && !end) return allCustomerPos;

    return allCustomerPos.filter((po: any) => {
      const rawDate = po.poDate || po.createdAt;
      if (!rawDate) return false;
      const d = new Date(rawDate);
      if (Number.isNaN(d.getTime())) return false;
      if (start && d < start) return false;
      if (end && d > end) return false;
      return true;
    });
  }, [allCustomerPos, dateScope, fromDate, toDate]);

  // Active (non-cancelled) POs for KPI & Stage totals
  const activeScopedPos = useMemo(
    () => scopedPos.filter((po: any) => normalizeStageKey(po.status) !== 'CANCELLED'),
    [scopedPos]
  );

  // KPI Metrics
  const totalOrderValueINR = useMemo(() => {
    return activeScopedPos.reduce((sum: number, po: any) => {
      const amt = Number(po.totalAmount?.baseAmountINR ?? po.totalAmount?.amount ?? po.totalValue ?? 0);
      return sum + (Number.isFinite(amt) ? amt : 0);
    }, 0);
  }, [activeScopedPos]);

  const totalActivePos = activeScopedPos.length;

  const totalMachinesOrdered = useMemo(() => {
    return activeScopedPos.reduce((sum: number, po: any) => {
      if (Array.isArray(po.items) && po.items.length > 0) {
        return sum + po.items.reduce((s: number, it: any) => s + (Number(it.quantity) || 1), 0);
      }
      return sum + 1;
    }, 0);
  }, [activeScopedPos]);

  const totalCustomerCount = useMemo(() => {
    if (customers.length > 0) return customers.length;
    const unique = new Set(allCustomerPos.map((p: any) => p.companyName || p.customerName).filter(Boolean));
    return unique.size;
  }, [customers, allCustomerPos]);

  // 6-Stage Breakdown (PO-level counts & values)
  const stageStats = useMemo(() => {
    const map: Record<string, { count: number; value: number }> = {};
    PO_STAGES.forEach((st) => {
      map[st.key] = { count: 0, value: 0 };
    });
    activeScopedPos.forEach((po: any) => {
      const key = normalizeStageKey(po.status);
      if (!map[key]) return;
      const amt = Number(po.totalAmount?.baseAmountINR ?? po.totalAmount?.amount ?? po.totalValue ?? 0);
      map[key].count += 1;
      map[key].value += Number.isFinite(amt) ? amt : 0;
    });
    return map;
  }, [activeScopedPos]);

  // Delivery & Dispatch Watchlist Metrics
  const deliveryMetrics = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59, 999);

    let dueThisMonth = 0;
    let overdueCount = 0;
    let dispatchedOrCommissioned = 0;

    const watchlist: Array<{
      id: string;
      poNumber: string;
      customerCode: string;
      companyName: string;
      machineSummary: string;
      committedDate: string;
      daysDiff: number;
      stageKey: string;
      stageLabel: string;
      rawPo: any;
    }> = [];

    activeScopedPos.forEach((po: any) => {
      const stageKey = normalizeStageKey(po.status);
      if (stageKey === 'DISPATCHED' || stageKey === 'COMMISSIONED') {
        dispatchedOrCommissioned += 1;
        return;
      }

      const rawCommitted = po.deliveryCommitmentDate || po.deliveryDueDate || null;
      if (!rawCommitted) return;

      const d = new Date(rawCommitted);
      if (Number.isNaN(d.getTime())) return;
      const dMid = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const daysDiff = Math.round((dMid.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

      if (daysDiff < 0) overdueCount += 1;
      if (d >= monthStart && d <= monthEnd) dueThisMonth += 1;

      const items = Array.isArray(po.items) ? po.items : [];
      const firstItem = items[0];
      const machineSummary = firstItem
        ? `${firstItem.modelCode || firstItem.itemCode || ''} ${firstItem.description || ''}`.trim() +
          (items.length > 1 ? ` +${items.length - 1} more` : '')
        : po.technicalSpecifications || 'Machine Order';

      watchlist.push({
        id: po._id || po.id,
        poNumber: po.poNumber || po.customerPoNumber || '—',
        customerCode: po.customerCode || po.customer?.customerCode || '',
        companyName: po.companyName || po.customerName || '—',
        machineSummary,
        committedDate: rawCommitted,
        daysDiff,
        stageKey,
        stageLabel: STAGE_MAP[stageKey]?.label || stageKey,
        rawPo: po
      });
    });

    watchlist.sort((a, b) => a.daysDiff - b.daysDiff);

    return {
      dueThisMonth,
      overdueCount,
      dispatchedOrCommissioned,
      watchlist: watchlist.slice(0, 6)
    };
  }, [activeScopedPos]);

  // Flatten Scoped POs into Order Booking Tracker Rows
  const orderLines = useMemo<OrderLineRow[]>(() => {
    const rows: OrderLineRow[] = [];
    scopedPos.forEach((po: any) => {
      const stageKey = normalizeStageKey(po.status);
      const stageLabel = STAGE_MAP[stageKey]?.label || stageKey;
      const customerCode = po.customerCode || po.customer?.customerCode || '';
      const companyName = po.companyName || po.customerName || '—';
      const poNumber = po.poNumber || po.customerPoNumber || '—';
      const committedDate = po.deliveryCommitmentDate || po.deliveryDueDate || null;
      const committedDateLabel = formatDateShort(committedDate);
      const poValueINR = Number(po.totalAmount?.baseAmountINR ?? po.totalAmount?.amount ?? po.totalValue ?? 0);

      if (Array.isArray(po.items) && po.items.length > 0) {
        po.items.forEach((it: any, idx: number) => {
          rows.push({
            id: `${po._id || po.id}-${idx}`,
            poId: po._id || po.id,
            poNumber,
            customerCode,
            companyName,
            productCode: it.modelCode || it.itemCode || '—',
            productDescription: it.description || it.specifications || '—',
            quantity: Number(it.quantity) || 1,
            uom: it.uom || 'Nos',
            poDate: po.poDate || po.createdAt || null,
            committedDate,
            committedDateLabel,
            stageKey,
            stageLabel,
            poValueINR,
            rawPo: po
          });
        });
      } else {
        rows.push({
          id: `${po._id || po.id}-0`,
          poId: po._id || po.id,
          poNumber,
          customerCode,
          companyName,
          productCode: '—',
          productDescription: po.technicalSpecifications || '—',
          quantity: 1,
          uom: 'Nos',
          poDate: po.poDate || po.createdAt || null,
          committedDate,
          committedDateLabel,
          stageKey,
          stageLabel,
          poValueINR,
          rawPo: po
        });
      }
    });
    return rows;
  }, [scopedPos]);

  // Status Dropdown Options with Live Counts
  const statusOptions = useMemo<SearchableSelectOption[]>(() => {
    const counts: Record<string, number> = {};
    orderLines.forEach((l) => {
      counts[l.stageKey] = (counts[l.stageKey] || 0) + 1;
    });
    return [
      ...PO_STAGES.map((st) => ({
        value: st.key,
        label: st.label,
        badge: String(counts[st.key] || 0)
      })),
      {
        value: 'CANCELLED',
        label: 'Cancelled',
        badge: String(counts['CANCELLED'] || 0)
      }
    ];
  }, [orderLines]);

  // Distinct Values for ExcelColumnFilter
  const getDistinctValues = (field: keyof OrderLineRow): DistinctValueItem[] => {
    const freq: Record<string, number> = {};
    orderLines.forEach((row) => {
      const val = String(row[field] ?? '—').trim() || '—';
      freq[val] = (freq[val] || 0) + 1;
    });
    return Object.entries(freq)
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  };

  const distinctPoNumbers = useMemo(() => getDistinctValues('poNumber'), [orderLines]);
  const distinctCompanies = useMemo(() => getDistinctValues('companyName'), [orderLines]);
  const distinctModels = useMemo(() => getDistinctValues('productCode'), [orderLines]);
  const distinctDates = useMemo(() => getDistinctValues('committedDateLabel'), [orderLines]);
  const distinctStages = useMemo(() => getDistinctValues('stageLabel'), [orderLines]);

  // Filtered + Sorted Rows
  const filteredLines = useMemo(() => {
    const list = orderLines.filter((row) => {
      if (statusFilter !== 'ALL' && row.stageKey !== statusFilter) return false;

      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase().trim();
        const hit =
          row.poNumber.toLowerCase().includes(term) ||
          row.companyName.toLowerCase().includes(term) ||
          row.productCode.toLowerCase().includes(term) ||
          row.productDescription.toLowerCase().includes(term) ||
          row.stageLabel.toLowerCase().includes(term);
        if (!hit) return false;
      }

      for (const [colKey, selected] of Object.entries(columnFilters)) {
        if (selected && selected.length > 0) {
          const val = String(row[colKey as keyof OrderLineRow] ?? '—').trim() || '—';
          if (!selected.includes(val)) return false;
        }
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'committedDate') {
        const tA = a.committedDate ? new Date(a.committedDate).getTime() : Number.MAX_SAFE_INTEGER;
        const tB = b.committedDate ? new Date(b.committedDate).getTime() : Number.MAX_SAFE_INTEGER;
        cmp = tA - tB;
      } else if (sortField === 'quantity') {
        cmp = a.quantity - b.quantity;
      } else {
        const vA = String(a[sortField as keyof OrderLineRow] ?? '');
        const vB = String(b[sortField as keyof OrderLineRow] ?? '');
        cmp = vA.localeCompare(vB);
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [orderLines, statusFilter, searchTerm, columnFilters, sortField, sortDirection]);

  const hasActiveTableFilters =
    Boolean(searchTerm.trim()) ||
    statusFilter !== 'ALL' ||
    Object.values(columnFilters).some((v) => Array.isArray(v) && v.length > 0);

  const resetTableFilters = () => {
    setSearchTerm('');
    setStatusFilter('ALL');
    setColumnFilters({});
  };

  return (
    <div className="space-y-5">
      {/* 1. Compact PO Date Scope & Action Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-2.5 sm:p-3 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: 'this_month', label: 'This Month' },
                { id: 'last_month', label: 'Last Month' },
                { id: 'custom', label: 'Custom' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDateScope(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  dateScope === opt.id
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {dateScope === 'custom' && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-orange-50/70 border border-orange-200 rounded-xl text-xs">
              <Calendar size={13} className="text-orange-500 shrink-0" />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-2 py-0.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:border-orange-500"
              />
              <span className="text-slate-400 font-bold">→</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-2 py-0.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:border-orange-500"
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all cursor-pointer"
          >
            <RotateCcw size={13} className={isFetchingPos ? 'animate-spin text-orange-500' : 'text-slate-500'} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <Link
            href="/crm/customer-po"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs shadow-orange-500/20 transition-all cursor-pointer"
          >
            <FileSpreadsheet size={14} />
            <span>Customer POs</span>
          </Link>
        </div>
      </div>

      {/* 2. Top 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs hover:border-orange-200 transition-colors flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Order Value
            </span>
            <div className="text-2xl font-black text-slate-900 tracking-tight mt-1.5">
              {isLoadingPos ? '—' : formatINR(totalOrderValueINR)}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 border border-orange-200/60 flex items-center justify-center shrink-0">
            <Wallet size={19} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs hover:border-orange-200 transition-colors flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Customer POs
            </span>
            <div className="text-2xl font-black text-slate-900 tracking-tight mt-1.5">
              {isLoadingPos ? '—' : totalActivePos}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-200/60 flex items-center justify-center shrink-0">
            <FileSpreadsheet size={19} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs hover:border-orange-200 transition-colors flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Machines Ordered
            </span>
            <div className="text-2xl font-black text-slate-900 tracking-tight mt-1.5">
              {isLoadingPos ? '—' : totalMachinesOrdered}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center shrink-0">
            <PackageCheck size={19} />
          </div>
        </div>

        <Link
          href="/crm/masters/customers"
          className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs hover:border-orange-300 transition-colors flex items-center justify-between group"
        >
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Customers
            </span>
            <div className="text-2xl font-black text-slate-900 tracking-tight mt-1.5">
              {isLoadingCustomers ? '—' : totalCustomerCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/60 flex items-center justify-center shrink-0 group-hover:bg-orange-500 group-hover:text-white transition-colors">
            <Users size={19} />
          </div>
        </Link>
      </div>

      {/* 3. Middle 12-Column Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left (5 Cols): 6-Stage Customer PO Lifecycle */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Layers size={16} className="text-orange-500" />
              <span>PO Lifecycle Stages</span>
            </h3>
            {statusFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className="text-[11px] font-bold text-orange-600 hover:underline cursor-pointer"
              >
                Show All
              </button>
            )}
          </div>

          <div className="space-y-3">
            {PO_STAGES.map((st) => {
              const stat = stageStats[st.key] || { count: 0, value: 0 };
              const pct = totalActivePos > 0 ? Math.round((stat.count / totalActivePos) * 100) : 0;
              const isSelected = statusFilter === st.key;
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStatusFilter(isSelected ? 'ALL' : st.key)}
                  className={`w-full text-left p-2 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-orange-50/70 border-orange-300 shadow-xs'
                      : 'border-transparent hover:bg-slate-50 hover:border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="flex items-center gap-2 font-bold text-slate-800">
                      <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                      <span>{st.label}</span>
                    </span>
                    <div className="flex items-center gap-2 font-mono">
                      <span className="text-[11px] text-slate-500">{formatINR(stat.value)}</span>
                      <span className="font-extrabold text-slate-900 min-w-[20px] text-right">
                        {stat.count}
                      </span>
                      <span className="text-[10px] text-slate-400 w-8 text-right">{pct}%</span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-300 ${st.bar} ${getBarWidthClass(pct)}`} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right (7 Cols): Delivery & Dispatch Watchlist */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Truck size={16} className="text-orange-500" />
              <span>Delivery &amp; Dispatch Watchlist</span>
            </h3>
            <Link
              href="/crm/customer-po"
              className="text-xs font-bold text-orange-600 hover:text-orange-700 inline-flex items-center gap-0.5"
            >
              <span>All POs</span>
              <ChevronRight size={14} />
            </Link>
          </div>

          {/* 3 Compact Summary Tiles */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-xl font-black text-slate-900">{deliveryMetrics.dueThisMonth}</div>
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mt-0.5">
                  Due This Month
                </div>
              </div>
              <Clock size={17} className="text-amber-500 shrink-0" />
            </div>

            <div className="bg-red-50/60 border border-red-200 p-3 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-xl font-black text-red-700">{deliveryMetrics.overdueCount}</div>
                <div className="text-[10px] font-bold text-red-600 uppercase tracking-wide mt-0.5">
                  Overdue
                </div>
              </div>
              <AlertTriangle size={17} className="text-red-500 shrink-0" />
            </div>

            <div className="bg-emerald-50/60 border border-emerald-200 p-3 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-xl font-black text-emerald-700">
                  {deliveryMetrics.dispatchedOrCommissioned}
                </div>
                <div className="text-[10px] font-bold text-emerald-700 uppercase tracking-wide mt-0.5">
                  Dispatched / Done
                </div>
              </div>
              <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
            </div>
          </div>

          {/* Upcoming & Overdue Deliveries List */}
          <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-slate-50/40">
            {deliveryMetrics.watchlist.length === 0 ? (
              <div className="p-6 text-center text-xs font-medium text-slate-400">
                No scheduled deliveries found.
              </div>
            ) : (
              deliveryMetrics.watchlist.map((item) => {
                const isOverdue = item.daysDiff < 0;
                const isDueSoon = item.daysDiff >= 0 && item.daysDiff <= 7;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPreviewPo(item.rawPo)}
                    className="w-full p-3 flex items-center justify-between gap-3 text-left text-xs hover:bg-white transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-lg border shrink-0 ${
                          isOverdue
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : isDueSoon
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-sky-50 text-sky-700 border-sky-200'
                        }`}
                      >
                        {isOverdue
                          ? `${Math.abs(item.daysDiff)}d late`
                          : item.daysDiff === 0
                          ? 'Today'
                          : `${item.daysDiff}d left`}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {(item as any).customerCode && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold shrink-0">
                              {(item as any).customerCode}
                            </span>
                          )}
                          <span className="font-bold text-slate-900 truncate">{item.companyName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          <span className="font-mono font-semibold text-orange-600">{item.poNumber}</span>
                          <span className="mx-1.5 text-slate-300">•</span>
                          <span>{item.machineSummary}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-[11px] font-bold text-slate-800">
                        {formatDateShort(item.committedDate)}
                      </div>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          STAGE_MAP[item.stageKey]?.badge || 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {item.stageLabel}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* 4. Order Booking Tracker Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
        {/* Standardized Single-Row Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search PO, customer, machine..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-7 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="w-48 shrink-0">
              <SearchableSelect
                label="Stage"
                value={statusFilter}
                onChange={(val) => setStatusFilter(val || 'ALL')}
                options={statusOptions}
                allOptionLabel={`All Stages (${orderLines.length})`}
                placeholder="Filter stage..."
              />
            </div>

            {hasActiveTableFilters && (
              <button
                type="button"
                onClick={resetTableFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            )}
          </div>

          <span className="text-xs font-mono font-bold text-slate-500">
            {filteredLines.length} {filteredLines.length === 1 ? 'line' : 'lines'}
          </span>
        </div>

        {/* Table Container */}
        <div className="border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-700 uppercase tracking-wider">
                <th className="py-3 px-3.5 w-10 text-center">#</th>
                <th className="py-3 px-3.5">
                  <ExcelColumnFilter
                    title="PO Number"
                    columnKey="poNumber"
                    distinctValues={distinctPoNumbers}
                    selectedValues={columnFilters.poNumber || null}
                    onFilterChange={(vals) => setColumnFilters((p) => ({ ...p, poNumber: vals }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                  />
                </th>
                <th className="py-3 px-3.5">
                  <ExcelColumnFilter
                    title="Customer"
                    columnKey="companyName"
                    distinctValues={distinctCompanies}
                    selectedValues={columnFilters.companyName || null}
                    onFilterChange={(vals) => setColumnFilters((p) => ({ ...p, companyName: vals }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                  />
                </th>
                <th className="py-3 px-3.5">
                  <ExcelColumnFilter
                    title="Model"
                    columnKey="productCode"
                    distinctValues={distinctModels}
                    selectedValues={columnFilters.productCode || null}
                    onFilterChange={(vals) => setColumnFilters((p) => ({ ...p, productCode: vals }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                  />
                </th>
                <th className="py-3 px-3.5">Description</th>
                <th className="py-3 px-3.5 text-center">Qty</th>
                <th className="py-3 px-3.5">
                  <ExcelColumnFilter
                    title="Committed Date"
                    columnKey="committedDateLabel"
                    distinctValues={distinctDates}
                    selectedValues={columnFilters.committedDateLabel || null}
                    onFilterChange={(vals) => setColumnFilters((p) => ({ ...p, committedDateLabel: vals }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f === 'committedDateLabel' ? 'committedDate' : f);
                      setSortDirection(d);
                    }}
                    align="right"
                  />
                </th>
                <th className="py-3 px-3.5">
                  <ExcelColumnFilter
                    title="Stage"
                    columnKey="stageLabel"
                    distinctValues={distinctStages}
                    selectedValues={columnFilters.stageLabel || null}
                    onFilterChange={(vals) => setColumnFilters((p) => ({ ...p, stageLabel: vals }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                    align="right"
                  />
                </th>
                <th className="py-3 px-3.5 text-right">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
              {isLoadingPos ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Loading orders...
                  </td>
                </tr>
              ) : filteredLines.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    No customer orders match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredLines.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-3.5 text-center font-mono text-[11px] text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3.5">
                      <button
                        type="button"
                        onClick={() => setPreviewPo(row.rawPo)}
                        className="font-mono font-bold text-orange-600 hover:underline cursor-pointer"
                      >
                        {row.poNumber}
                      </button>
                    </td>
                    <td className="py-3 px-3.5 font-bold text-slate-900 max-w-[240px]">
                      <button
                        type="button"
                        onClick={() => setPreviewPo(row.rawPo)}
                        className="text-left hover:text-orange-600 transition-colors cursor-pointer flex items-center gap-1.5 max-w-full"
                      >
                        {row.customerCode && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold shrink-0">
                            {row.customerCode}
                          </span>
                        )}
                        <span className="truncate">{row.companyName}</span>
                      </button>
                    </td>
                    <td className="py-3 px-3.5">
                      <span className="font-mono text-[11px] font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                        {row.productCode}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 text-slate-600 max-w-xs truncate">
                      {row.productDescription}
                    </td>
                    <td className="py-3 px-3.5 text-center font-mono font-bold text-slate-900">
                      {row.quantity}
                    </td>
                    <td className="py-3 px-3.5 font-mono text-slate-800 whitespace-nowrap">
                      {row.committedDateLabel}
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                          STAGE_MAP[row.stageKey]?.badge || 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {row.stageLabel}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setPreviewPo(row.rawPo)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-orange-600 hover:bg-slate-100 transition-colors cursor-pointer"
                        title="Preview Order"
                      >
                        <Eye size={15} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Clickable Row Preview Dossier Modal (Crisp White + Amber Top Stripe) */}
      {previewPo && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl lg:max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <FileSpreadsheet size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    {(previewPo.customerCode || previewPo.customer?.customerCode) && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-bold shrink-0">
                        {previewPo.customerCode || previewPo.customer?.customerCode}
                      </span>
                    )}
                    <h3 className="text-slate-900 text-base font-extrabold tracking-tight truncate">
                      {previewPo.companyName || previewPo.customerName}
                    </h3>
                  </div>
                  <div className="text-[11px] font-mono text-orange-600 font-bold">
                    {previewPo.poNumber || previewPo.customerPoNumber}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href="/crm/customer-po"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink size={13} />
                  <span>Open in POs</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setPreviewPo(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">PO Date</span>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">{formatDateShort(previewPo.poDate)}</div>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                    Committed Date
                  </span>
                  <div className="font-mono font-bold text-orange-600 mt-0.5">
                    {formatDateShort(previewPo.deliveryCommitmentDate || previewPo.deliveryDueDate)}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Stage</span>
                  <div className="mt-1">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                        STAGE_MAP[normalizeStageKey(previewPo.status)]?.badge ||
                        'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {STAGE_MAP[normalizeStageKey(previewPo.status)]?.label || previewPo.status}
                    </span>
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Total Value</span>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">
                    {formatINR(previewPo.totalAmount?.baseAmountINR ?? previewPo.totalAmount?.amount ?? 0)}
                  </div>
                </div>
              </div>

              {Array.isArray(previewPo.items) && previewPo.items.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Machine Line Items</h4>
                  <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                    {previewPo.items.map((it: any, idx: number) => (
                      <div key={idx} className="p-3 bg-white flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900">
                            {it.modelCode && (
                              <span className="font-mono text-orange-600 mr-2">{it.modelCode}</span>
                            )}
                            <span>{it.description || '—'}</span>
                          </div>
                          {it.specifications && (
                            <div className="text-[11px] text-slate-500 mt-0.5">{it.specifications}</div>
                          )}
                        </div>
                        <div className="font-mono font-bold text-slate-900 shrink-0">
                          {it.quantity || 1} {it.uom || 'Nos'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Mandatory Audit Trail Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Created By</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {previewPo.createdByName || previewPo.createdBy?.name || 'System'}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                    {formatDateTime(previewPo.createdAt)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Last Updated By</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {previewPo.updatedByName || previewPo.updatedBy?.name || previewPo.createdByName || 'System'}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                    {formatDateTime(previewPo.updatedAt || previewPo.createdAt)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
