'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  TrendingUp,
  Inbox,
  Award,
  Wallet,
  FileText,
  Layers,
  Sparkles,
  Building2,
  User,
  Filter,
  AlertTriangle,
  RotateCcw,
  Calendar,
  ChevronRight,
  MapPin
} from 'lucide-react';
import { useGetCrmOverviewQuery } from '../api/crmApi';
import SalesDashboardSubTab from './SalesDashboardSubTab';
import SearchableSelect, { SearchableSelectOption } from '../../../components/ui/SearchableSelect';

const formatINR = (amount?: number | string): string => {
  const num = Number(amount || 0);
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
};

const getProgressBarWidth = (pct: number): string => {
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

const STAGE_CONFIG = [
  { key: 'NEW', label: 'New Enquiries', dot: 'bg-sky-500', text: 'text-sky-700', bg: 'bg-sky-50/70', border: 'border-sky-200' },
  { key: 'TECHNICAL_REVIEW', label: 'Technical Review', dot: 'bg-blue-500', text: 'text-blue-700', bg: 'bg-blue-50/70', border: 'border-blue-200' },
  { key: 'QUOTE_PREPARED', label: 'Quotation Sent', dot: 'bg-amber-500', text: 'text-amber-700', bg: 'bg-amber-50/70', border: 'border-amber-200' },
  { key: 'NEGOTIATION', label: 'Negotiation', dot: 'bg-orange-500', text: 'text-orange-700', bg: 'bg-orange-50/70', border: 'border-orange-200' },
  { key: 'WON', label: 'Orders Won', dot: 'bg-emerald-500', text: 'text-emerald-700', bg: 'bg-emerald-50/70', border: 'border-emerald-200' },
  { key: 'LOST', label: 'Closed Lost', dot: 'bg-slate-400', text: 'text-slate-600', bg: 'bg-slate-50', border: 'border-slate-200' }
];

const SALES_REP_OPTIONS: SearchableSelectOption[] = [
  { value: 'SELF', label: 'Assigned to Me' },
  { value: 'UNASSIGNED', label: 'Unassigned Leads' }
];

const SOURCE_OPTIONS: SearchableSelectOption[] = [
  { value: 'INDIAMART', label: 'IndiaMART' },
  { value: 'TRADEINDIA', label: 'TradeIndia' },
  { value: 'DIRECT_EXHIBITION', label: 'Exhibition / Direct' },
  { value: 'DIRECT_PHONE', label: 'Direct Phone' },
  { value: 'WEBSITE', label: 'Website Portal' }
];

const ZONE_OPTIONS: SearchableSelectOption[] = [
  { value: 'NORTH', label: 'North' },
  { value: 'EAST', label: 'East' },
  { value: 'WEST', label: 'West' },
  { value: 'SOUTH', label: 'South' }
];

export default function CrmDashboardTab({
  initialSubTab
}: {
  initialSubTab?: 'sales' | 'enquiry';
} = {}) {
  const pathname = usePathname();
  const activeSubTab: 'sales' | 'enquiry' =
    initialSubTab || (pathname?.endsWith('/enquiry') ? 'enquiry' : 'sales');

  // Enquiry Dashboard Filter States
  const [dateScope, setDateScope] = useState('this_month');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [assignedTo, setAssignedTo] = useState('ALL');
  const [source, setSource] = useState('ALL');
  const [zone, setZone] = useState('ALL');

  const queryParams = {
    dateScope: dateScope !== 'custom' ? dateScope : undefined,
    fromDate: dateScope === 'custom' && fromDate ? fromDate : undefined,
    toDate: dateScope === 'custom' && toDate ? toDate : undefined,
    assignedTo: assignedTo !== 'ALL' ? assignedTo : undefined,
    source: source !== 'ALL' ? source : undefined,
    zone: zone !== 'ALL' ? zone : undefined
  };

  const { data, isFetching, refetch } = useGetCrmOverviewQuery(queryParams, {
    skip: activeSubTab !== 'enquiry'
  });

  const rawData = data as unknown as {
    metrics?: {
      totalLeads?: number;
      openPipelineValueINR?: number;
      wonValueINR?: number;
      winRatePercent?: number;
      avgDealSizeINR?: number;
      indiaMartCount?: number;
      totalQuotations?: number;
    };
    stageDistribution?: Record<string, { count?: number; value?: number; percentage?: number } | number>;
    sourceDistribution?: Record<string, number>;
    machinePopularity?: Record<string, number>;
    stalledAlerts?: Array<{
      _id: string;
      leadNumber: string;
      customerName: string;
      companyName: string;
      stage: string;
      daysOpen?: number;
      daysInStage?: number;
      estimatedValueINR?: number;
    }>;
  };

  const metrics = rawData?.metrics || {
    totalLeads: 0,
    openPipelineValueINR: 0,
    wonValueINR: 0,
    winRatePercent: 0,
    avgDealSizeINR: 0,
    indiaMartCount: 0,
    totalQuotations: 0
  };

  const stageDistribution = rawData?.stageDistribution || {};
  const sourceDistribution = rawData?.sourceDistribution || {};
  const machinePopularity = rawData?.machinePopularity || {};
  const stalledAlerts = rawData?.stalledAlerts || [];

  // Dynamic Top 6 Inquired Machine Models (strictly from real database data)
  const topMachines = useMemo(() => {
    return Object.entries(machinePopularity)
      .filter(([code, count]) => Boolean(code && code.trim()) && Number(count) > 0)
      .map(([code, count]) => ({ code, count: Number(count) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [machinePopularity]);

  return (
    <div className="space-y-5">
      {/* Top Button-Type Sub-Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
        <Link
          href="/crm/dashboard/sales"
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeSubTab === 'sales'
              ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <TrendingUp size={15} />
          <span>Sales &amp; Orders</span>
        </Link>

        <Link
          href="/crm/dashboard/enquiry"
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeSubTab === 'enquiry'
              ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Inbox size={15} />
          <span>Enquiry &amp; Pipeline</span>
        </Link>
      </div>

      {activeSubTab === 'sales' ? (
        <SalesDashboardSubTab />
      ) : (
        <div className="space-y-5">
          {/* 1. Single-Row Action & Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-2.5 sm:p-3 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                {[
                  { id: 'today', label: 'Today' },
                  { id: 'yesterday', label: 'Yesterday' },
                  { id: 'this_week', label: 'This Week' },
                  { id: 'this_month', label: 'This Month' },
                  { id: 'last_month', label: 'Last Month' },
                  { id: 'all', label: 'All Time' },
                  { id: 'custom', label: 'Custom' }
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDateScope(p.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      dateScope === p.id
                        ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                    }`}
                  >
                    {p.label}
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

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-44 shrink-0">
                <SearchableSelect
                  label="Sales Rep"
                  value={assignedTo}
                  onChange={(val) => setAssignedTo(val || 'ALL')}
                  options={SALES_REP_OPTIONS}
                  allOptionLabel="All Reps"
                  placeholder="Search rep..."
                  icon={User}
                  align="right"
                />
              </div>

              <div className="w-40 shrink-0">
                <SearchableSelect
                  label="Zone"
                  value={zone}
                  onChange={(val) => setZone(val || 'ALL')}
                  options={ZONE_OPTIONS}
                  allOptionLabel="All Zones"
                  placeholder="Search zone..."
                  icon={MapPin}
                  align="right"
                />
              </div>

              <div className="w-44 shrink-0">
                <SearchableSelect
                  label="Source"
                  value={source}
                  onChange={(val) => setSource(val || 'ALL')}
                  options={SOURCE_OPTIONS}
                  allOptionLabel="All Sources"
                  placeholder="Search source..."
                  icon={Filter}
                  align="right"
                />
              </div>

              <button
                type="button"
                onClick={() => refetch()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all cursor-pointer"
              >
                <RotateCcw size={13} className={isFetching ? 'animate-spin text-orange-500' : 'text-slate-500'} />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              <Link
                href="/crm/leads"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs shadow-orange-500/20 transition-all cursor-pointer"
              >
                <Inbox size={14} />
                <span>Leads &amp; Inquiry</span>
              </Link>
            </div>
          </div>

          {/* 2. Top 5 Crisp KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs hover:border-orange-200 transition-colors flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Enquiries
                </span>
                <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                  <Inbox size={15} />
                </div>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-black text-slate-900 tracking-tight">
                  {metrics.totalLeads || 0}
                </span>
                <span className="text-[11px] font-mono font-bold text-slate-500">
                  IM: {metrics.indiaMartCount || 0}
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs hover:border-orange-200 transition-colors flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Open Pipeline
                </span>
                <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
                  <TrendingUp size={15} />
                </div>
              </div>
              <div className="mt-3">
                <span className="text-2xl font-black text-slate-900 tracking-tight">
                  {formatINR(metrics.openPipelineValueINR)}
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs hover:border-orange-200 transition-colors flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Orders Won
                </span>
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Award size={15} />
                </div>
              </div>
              <div className="mt-3">
                <span className="text-2xl font-black text-emerald-600 tracking-tight">
                  {formatINR(metrics.wonValueINR)}
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs hover:border-orange-200 transition-colors flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Conversion Rate
                </span>
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Wallet size={15} />
                </div>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-black text-slate-900 tracking-tight">
                  {metrics.winRatePercent || 0}%
                </span>
                <span className="text-[11px] font-mono font-semibold text-slate-500">
                  Avg {formatINR(metrics.avgDealSizeINR)}
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs hover:border-orange-200 transition-colors flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Quotations Sent
                </span>
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <FileText size={15} />
                </div>
              </div>
              <div className="mt-3">
                <span className="text-2xl font-black text-slate-900 tracking-tight">
                  {metrics.totalQuotations || 0}
                </span>
              </div>
            </div>
          </div>

          {/* 3. 6-Stage Pipeline Funnel */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers size={16} className="text-orange-500" />
                <h2 className="text-sm font-extrabold text-slate-900 tracking-tight">
                  Pipeline Stage Funnel
                </h2>
              </div>
              <span className="text-[11px] font-mono font-bold text-slate-400 uppercase">
                {dateScope.replace('_', ' ')}
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {STAGE_CONFIG.map((stage) => {
                const raw = stageDistribution[stage.key];
                const stageData =
                  typeof raw === 'number'
                    ? { count: raw, value: 0, percentage: metrics.totalLeads ? Math.round((raw / metrics.totalLeads) * 100) : 0 }
                    : { count: raw?.count || 0, value: raw?.value || 0, percentage: raw?.percentage || 0 };

                return (
                  <div
                    key={stage.key}
                    className={`p-3.5 rounded-xl border ${stage.border} ${stage.bg} flex flex-col justify-between transition-all`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className={`w-2 h-2 rounded-full ${stage.dot}`} />
                      <span className="text-[10px] font-mono font-bold text-slate-500">
                        {stageData.percentage}%
                      </span>
                    </div>
                    <div>
                      <div className="text-xl font-black text-slate-900">{stageData.count}</div>
                      <div className={`text-xs font-bold leading-tight mt-0.5 ${stage.text}`}>
                        {stage.label}
                      </div>
                      <div className="text-[11px] font-mono font-semibold text-slate-600 mt-1">
                        {formatINR(stageData.value)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Bottom 12-Column Insights Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Acquisition Channels (4 Cols) */}
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Building2 size={15} className="text-orange-500" />
                  <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                    Acquisition Channels
                  </h3>
                </div>
                <Link href="/crm/masters" className="text-[11px] text-orange-600 font-bold hover:underline">
                  Configure
                </Link>
              </div>

              <div className="space-y-3">
                {[
                  { label: 'IndiaMART', key: 'INDIAMART', color: 'bg-emerald-500' },
                  { label: 'TradeIndia', key: 'TRADEINDIA', color: 'bg-sky-500' },
                  { label: 'Exhibition / Direct', key: 'DIRECT_EXHIBITION', color: 'bg-indigo-500' },
                  { label: 'Direct Phone', key: 'DIRECT_PHONE', color: 'bg-amber-500' },
                  { label: 'Website Portal', key: 'WEBSITE', color: 'bg-orange-500' }
                ].map((src) => {
                  const count = sourceDistribution[src.key] || 0;
                  const total = metrics.totalLeads || 1;
                  const pct = metrics.totalLeads ? Math.round((count / total) * 100) : 0;
                  return (
                    <div key={src.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-700">{src.label}</span>
                        <span className="font-mono font-bold text-slate-900">
                          {count} <span className="text-slate-400">({pct}%)</span>
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div className={`${src.color} h-full rounded-full transition-all ${getProgressBarWidth(pct)}`} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Inquired Machines (4 Cols — 100% Dynamic from DB) */}
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles size={15} className="text-orange-500" />
                  <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                    Top Inquired Machines
                  </h3>
                </div>
                <Link href="/crm/masters/products" className="text-[11px] text-orange-600 font-bold hover:underline">
                  Catalog
                </Link>
              </div>

              {topMachines.length === 0 ? (
                <div className="py-8 text-center text-xs font-medium text-slate-400">
                  No machine enquiries in this period.
                </div>
              ) : (
                <div className="space-y-2">
                  {topMachines.map((m, idx) => (
                    <div
                      key={m.code}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-white border border-slate-200 text-[10px] font-mono font-bold text-slate-500 flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-mono font-bold text-slate-900 truncate">{m.code}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg bg-orange-50 text-orange-700 border border-orange-200 font-bold font-mono text-[11px] shrink-0">
                        {m.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Stalled Enquiries >30 Days (4 Cols) */}
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={15} className="text-red-500" />
                  <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                    Stalled (&gt;30 Days)
                  </h3>
                </div>
                <Link
                  href="/crm/leads"
                  className="text-[11px] text-orange-600 font-bold hover:underline inline-flex items-center gap-0.5"
                >
                  <span>Leads</span>
                  <ChevronRight size={12} />
                </Link>
              </div>

              {stalledAlerts.length === 0 ? (
                <div className="py-8 text-center text-xs font-medium text-slate-400">
                  No stalled enquiries.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                  {stalledAlerts.map((item) => {
                    const days = item.daysOpen ?? item.daysInStage ?? 30;
                    return (
                      <Link
                        key={item._id}
                        href="/crm/leads"
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-red-50/40 hover:bg-red-50 border border-red-200/70 transition-colors text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {item.companyName || item.customerName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            {item.leadNumber} • {item.stage.replace('_', ' ')}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-red-100 text-red-700 font-mono font-extrabold text-[10px] shrink-0">
                          {days}d
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
