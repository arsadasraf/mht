'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Wrench,
  RotateCcw,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  Send,
  Boxes,
  Eye,
  FileText,
  AlertCircle,
  Flame,
  History,
  X
} from 'lucide-react';
import { useAppDispatch } from '../../../store/hooks';
import { addToast } from '../../../store/uiSlice';
import MaterialRequestModal from './modals/MaterialRequestModal';
import ReturnWipModal from './modals/ReturnWipModal';
import StoreMaterialIssuedHistoryTab from './StoreMaterialIssuedHistoryTab';
import StoreWorkOrderWipTab from './StoreWorkOrderWipTab';
import ExcelColumnFilter, { DistinctValueItem } from '../../../components/ui/ExcelColumnFilter';
import SmartSelect from '../../../components/ui/SmartSelect';
import { formatCustomerLabel } from '../../../utils/customerDisplay';
import { useGetProjectsQuery } from '../../project-setup/api/projectApi';
import {
  useGetMaterialRequestsQuery,
  useIssueMaterialRequestMutation,
  useGetWipInventoryQuery,
  useGetWipConsumptionsQuery,
  useConsumeWipItemMutation
} from '../api/storeApi';

interface WipTabProps {
  subTab?: 'requests' | 'issued-history' | 'workorders' | 'inventory';
}

export default function WipTab({ subTab = 'requests' }: WipTabProps) {
  const dispatch = useAppDispatch();

  // Active sub-tab state (synced with prop)
  const activeSubTab = subTab;
  const [searchTerm, setSearchTerm] = useState('');

  // Modals state
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [selectedReturnItem, setSelectedReturnItem] = useState<any | null>(null);
  const [selectedConsumeItem, setSelectedConsumeItem] = useState<any | null>(null);
  const [consumeWorkOrder, setConsumeWorkOrder] = useState('');
  const [consumeQty, setConsumeQty] = useState('');
  const [consumeWorkstation, setConsumeWorkstation] = useState('MECHANICAL_ASSEMBLY');
  const [consumeNotes, setConsumeNotes] = useState('');
  const [inventoryInnerView, setInventoryInnerView] = useState<'STOCK' | 'LEDGER'>('STOCK');
  const [ledgerSearch, setLedgerSearch] = useState('');

  // Column filter states
  const [activeFilters, setActiveFilters] = useState<Record<string, string[]>>({});
  const [sortField, setSortField] = useState<string>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Queries
  const { data: pendingMrData, isLoading: isLoadingPending } = useGetMaterialRequestsQuery(
    { status: 'PENDING' },
    { skip: activeSubTab !== 'requests' }
  );
  const { data: issuedMrData } = useGetMaterialRequestsQuery({ status: 'ISSUED' });
  const { data: invData, isLoading: isLoadingInv } = useGetWipInventoryQuery(
    {},
    { skip: activeSubTab !== 'inventory' }
  );
  const { data: consumptionsData, isLoading: isLoadingConsumptions } = useGetWipConsumptionsQuery(
    {},
    { skip: activeSubTab !== 'inventory' }
  );
  const { data: projectsData } = useGetProjectsQuery({}, { skip: activeSubTab !== 'inventory' });

  const [issueMrTrigger, { isLoading: isIssuing }] = useIssueMaterialRequestMutation();
  const [consumeWipTrigger, { isLoading: isConsuming }] = useConsumeWipItemMutation();

  // Data mapping
  const pendingRequests = useMemo(() => pendingMrData?.materialRequests || [], [pendingMrData]);
  const issuedRequestsCount = useMemo(() => issuedMrData?.materialRequests?.length || 0, [issuedMrData]);
  const openProjects = useMemo(
    () => (projectsData?.projects || []).filter((p: any) => p.status !== 'DISPATCHED' && p.status !== 'COMPLETED'),
    [projectsData]
  );
  const consumptionLedger = useMemo(() => consumptionsData?.consumptions || [], [consumptionsData]);

  // Floor inventory: ALL components with issuedQty > 0 across Store & Design Master
  const floorWipItems = useMemo(() => {
    const list = invData?.items || [];
    return list
      .filter((it: any) => Number(it.issuedQty || it.wipStock || 0) > 0)
      .map((it: any) => ({
        id: it.id || it._id,
        itemCode: it.itemCode || it.drawingNumber,
        revision: it.revision || 'Rev 1.0',
        itemName: it.itemName || it.title,
        category: it.category || it.itemType || 'Component',
        uom: it.baseUom || 'Nos',
        issuedQty: Number(it.issuedQty || it.wipStock || 0),
        acceptedQty: Number(it.acceptedQty || it.stock || 0),
        unitRate: Number(it.unitRate || 0),
        wipValue: Number(it.wipValue || (it.issuedQty || 0) * (it.unitRate || 0)),
        locationName: it.locationName || 'Shopfloor Assembly'
      }));
  }, [invData]);

  const filteredConsumptions = useMemo(() => {
    if (!ledgerSearch.trim()) return consumptionLedger;
    const q = ledgerSearch.trim().toLowerCase();
    return consumptionLedger.filter((c: any) => {
      const hay = [
        c.consumptionNumber,
        c.itemCode,
        c.revision,
        c.itemName,
        c.projectId,
        c.customerCode,
        c.customerName,
        c.workstation,
        c.createdByName,
        c.notes
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [consumptionLedger, ledgerSearch]);

  const handleOpenConsumeModal = (item: any) => {
    setSelectedConsumeItem(item);
    setConsumeWorkOrder(openProjects[0]?.workOrderNumber || openProjects[0]?.projectId || '');
    setConsumeQty(String(item.issuedQty || 1));
    setConsumeWorkstation('MECHANICAL_ASSEMBLY');
    setConsumeNotes('');
  };

  const handleConfirmConsume = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConsumeItem) return;
    const qtyNum = Number(consumeQty);
    if (!consumeWorkOrder.trim()) {
      dispatch(addToast({ type: 'error', message: 'Please select a Work Order first.' }));
      return;
    }
    if (!qtyNum || qtyNum <= 0 || qtyNum > Number(selectedConsumeItem.issuedQty || 0)) {
      dispatch(
        addToast({
          type: 'error',
          message: `Please enter a quantity between 0.001 and ${selectedConsumeItem.issuedQty} ${selectedConsumeItem.uom}.`
        })
      );
      return;
    }

    try {
      const res = await consumeWipTrigger({
        inventoryItemId: selectedConsumeItem.id,
        itemCode: selectedConsumeItem.itemCode,
        revision: selectedConsumeItem.revision || 'Rev 1.0',
        projectId: consumeWorkOrder.trim().toUpperCase(),
        consumedQty: qtyNum,
        workstation: consumeWorkstation,
        notes: consumeNotes.trim()
      }).unwrap();

      dispatch(
        addToast({
          type: 'success',
          message: res?.message || `All set! Consumed ${qtyNum} ${selectedConsumeItem.uom} for ${consumeWorkOrder}.`
        })
      );
      setSelectedConsumeItem(null);
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'Could not consume WIP material right now. Please try again.'
        })
      );
    }
  };

  // Handle Store Issue Action
  const handleIssueRequest = async (mr: any) => {
    try {
      await issueMrTrigger({ id: mr.id || mr._id }).unwrap();
      dispatch(
        addToast({
          type: 'success',
          message: `All set! Materials for ${mr.mrNumber} issued to floor (Bucket 3 → Bucket 4).`
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || 'Could not issue materials right now. Please check stock.'
        })
      );
    }
  };

  // Filter handlers
  const handleFilterChange = (colKey: string, values: string[] | null) => {
    setActiveFilters((prev) => {
      const next = { ...prev };
      if (!values || values.length === 0) delete next[colKey];
      else next[colKey] = values;
      return next;
    });
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setActiveFilters({});
    setSortField('createdAt');
    setSortDir('desc');
  };

  const hasActiveFilters = searchTerm.trim().length > 0 || Object.keys(activeFilters).length > 0;

  // Distinct values helper
  const getDistinctValues = (dataset: any[], field: string) => {
    const map: Record<string, number> = {};
    dataset.forEach((it: any) => {
      const val = String(it[field] || '');
      if (val) map[val] = (map[val] || 0) + 1;
    });
    return Object.entries(map).map(([value, count]) => ({ value, count }));
  };

  // Filtered pending requests
  const filteredRequests = useMemo(() => {
    return pendingRequests.filter((req: any) => {
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const mrNum = (req.mrNumber || '').toLowerCase();
        const prj = (req.projectId || '').toLowerCase();
        const dept = (req.department || '').toLowerCase();
        if (!mrNum.includes(q) && !prj.includes(q) && !dept.includes(q)) return false;
      }
      for (const [key, vals] of Object.entries(activeFilters)) {
        const itemVal = String(req[key] || '');
        if (!vals.includes(itemVal)) return false;
      }
      return true;
    });
  }, [pendingRequests, searchTerm, activeFilters]);

  // Filtered floor items
  const filteredFloorItems = useMemo(() => {
    return floorWipItems.filter((item: any) => {
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const code = (item.itemCode || '').toLowerCase();
        const name = (item.itemName || '').toLowerCase();
        const cat = (item.category || '').toLowerCase();
        if (!code.includes(q) && !name.includes(q) && !cat.includes(q)) return false;
      }
      for (const [key, vals] of Object.entries(activeFilters)) {
        const itemVal = String(item[key] || '');
        if (!vals.includes(itemVal)) return false;
      }
      return true;
    });
  }, [floorWipItems, searchTerm, activeFilters]);

  return (
    <div className="space-y-4">
      {/* Sub-Tabs Bar (Button-Type Standard with Direct Link Routes) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          <Link
            href="/store/wip/requests"
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeSubTab === 'requests'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <Send size={14} />
            <span>Material Requests ({pendingRequests.length})</span>
          </Link>

          <Link
            href="/store/wip/issued-history"
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeSubTab === 'issued-history'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <RotateCcw size={14} />
            <span>Material Issued History ({issuedRequestsCount})</span>
          </Link>

          <Link
            href="/store/wip/workorders"
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeSubTab === 'workorders'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <Wrench size={14} />
            <span>Work Orders Issued</span>
          </Link>

          <Link
            href="/store/wip/inventory"
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeSubTab === 'inventory'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <Boxes size={14} />
            <span>WIP Floor Inventory ({floorWipItems.length})</span>
          </Link>
        </div>

        {/* Primary Action Button */}
        {activeSubTab === 'requests' && (
          <button
            type="button"
            onClick={() => setIsRequestModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 active:bg-orange-700 shadow-xs shadow-orange-500/20 transition-all cursor-pointer self-start md:self-auto"
          >
            <Plus size={14} />
            <span>Raise Material Request</span>
          </button>
        )}
      </div>

      {/* Sub-Tab 2: Material Issued History Tab */}
      {activeSubTab === 'issued-history' && <StoreMaterialIssuedHistoryTab />}

      {/* Sub-Tab 3: Work Orders Issued Tab */}
      {activeSubTab === 'workorders' && <StoreWorkOrderWipTab />}

      {/* Sub-Tab 1: Material Requests Table */}
      {activeSubTab === 'requests' && (
        <div className="space-y-4">
          {/* Dedicated Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search MR number, work order, workstation..."
                className="w-full pl-9 pr-8 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-orange-500 focus:outline-hidden text-slate-900 placeholder:text-slate-400"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                >
                  ✕
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer self-end sm:self-auto"
              >
                <RotateCcw size={14} />
                <span>Reset Filters</span>
              </button>
            )}
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto min-h-[260px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-extrabold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-3 w-10 text-center">#</th>
                    <th className="py-3 px-3 min-w-[140px]">
                      <ExcelColumnFilter
                        title="MR Number"
                        columnKey="mrNumber"
                        selectedValues={activeFilters['mrNumber'] || null}
                        distinctValues={getDistinctValues(pendingRequests, 'mrNumber')}
                        onFilterChange={(vals) => handleFilterChange('mrNumber', vals)}
                        currentSortField={sortField}
                        currentSortDirection={sortDir}
                        onSortChange={(field, dir) => {
                          setSortField(field);
                          setSortDir(dir);
                        }}
                      />
                    </th>
                    <th className="py-3 px-3 min-w-[150px]">
                      <ExcelColumnFilter
                        title="Work Order / Project"
                        columnKey="projectId"
                        selectedValues={activeFilters['projectId'] || null}
                        distinctValues={getDistinctValues(pendingRequests, 'projectId')}
                        onFilterChange={(vals) => handleFilterChange('projectId', vals)}
                        currentSortField={sortField}
                        currentSortDirection={sortDir}
                        onSortChange={(field, dir) => {
                          setSortField(field);
                          setSortDir(dir);
                        }}
                      />
                    </th>
                    <th className="py-3 px-3 min-w-[160px]">
                      <ExcelColumnFilter
                        title="Workstation / Bay"
                        columnKey="department"
                        selectedValues={activeFilters['department'] || null}
                        distinctValues={getDistinctValues(pendingRequests, 'department')}
                        onFilterChange={(vals) => handleFilterChange('department', vals)}
                        currentSortField={sortField}
                        currentSortDirection={sortDir}
                        onSortChange={(field, dir) => {
                          setSortField(field);
                          setSortDir(dir);
                        }}
                      />
                    </th>
                    <th className="py-3 px-3 min-w-[260px]">Requisition Components</th>
                    <th className="py-3 px-3 min-w-[120px] text-center">Status</th>
                    <th className="py-3 px-3 w-36 text-center">Store Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {isLoadingPending ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-xs text-slate-500">
                        Loading pending material requests...
                      </td>
                    </tr>
                  ) : filteredRequests.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-14 text-center">
                        <Send className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                        <p className="text-sm font-bold text-slate-700">No pending material requests</p>
                        <p className="text-xs text-slate-400 mt-1">
                          Raise a material request above to requisition parts for assembly floor.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredRequests.map((req: any, idx: number) => {
                      const itemsList = Array.isArray(req.items) ? req.items : [];
                      return (
                        <tr key={req.id || req._id} className="hover:bg-orange-50/20 transition-colors">
                          <td className="py-3 px-3 text-center text-slate-400 font-bold">{idx + 1}</td>
                          <td className="py-3 px-3 font-mono font-extrabold text-orange-600">
                            {req.mrNumber}
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-slate-900">
                            {req.projectId}
                          </td>
                          <td className="py-3 px-3 text-slate-700 font-medium">
                            {req.department || 'Production Assembly'}
                          </td>
                          <td className="py-3 px-3">
                            <div className="space-y-1">
                              {itemsList.slice(0, 3).map((it: any, i: number) => (
                                <div key={i} className="text-[11px] text-slate-700">
                                  <span className="font-bold text-slate-900">{it.itemCode}</span> •{' '}
                                  {it.itemName} ({it.requestedQty ?? it.quantity ?? 1} {it.uom || 'Nos'})
                                </div>
                              ))}
                              {itemsList.length > 3 && (
                                <div className="text-[10px] text-slate-400 italic">
                                  +{itemsList.length - 3} more line items
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              <Clock size={11} />
                              <span>PENDING ISSUE</span>
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              disabled={isIssuing}
                              onClick={() => handleIssueRequest(req)}
                              className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 active:bg-orange-700 shadow-xs shadow-orange-500/20 transition-all cursor-pointer"
                            >
                              Issue to Floor
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 3: WIP Floor Inventory & Consumption Ledger */}
      {activeSubTab === 'inventory' && (
        <div className="space-y-4">
          {/* Button-Type Inner View Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
              <button
                type="button"
                onClick={() => setInventoryInnerView('STOCK')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  inventoryInnerView === 'STOCK'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Boxes size={14} />
                <span>Active WIP Stock ({floorWipItems.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setInventoryInnerView('LEDGER')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  inventoryInnerView === 'LEDGER'
                    ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <History size={14} />
                <span>Consumption Ledger ({consumptionLedger.length})</span>
              </button>
            </div>
          </div>

          {inventoryInnerView === 'STOCK' ? (
            <>
              {/* Dedicated Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search part code, revision, description, category..."
                    className="w-full pl-9 pr-8 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-orange-500 focus:outline-hidden text-slate-900 placeholder:text-slate-400"
                  />
                  {searchTerm && (
                    <button
                      onClick={() => setSearchTerm('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer self-end sm:self-auto"
                  >
                    <RotateCcw size={14} />
                    <span>Reset Filters</span>
                  </button>
                )}
              </div>

              {/* Active WIP Table */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto min-h-[260px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-extrabold uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-3 w-10 text-center">#</th>
                        <th className="py-3 px-3 min-w-[260px]">
                          <ExcelColumnFilter
                            title="Item Code, Rev & Description"
                            columnKey="itemCode"
                            selectedValues={activeFilters['itemCode'] || null}
                            distinctValues={getDistinctValues(floorWipItems, 'itemCode')}
                            onFilterChange={(vals) => handleFilterChange('itemCode', vals)}
                            currentSortField={sortField}
                            currentSortDirection={sortDir}
                            onSortChange={(field, dir) => {
                              setSortField(field);
                              setSortDir(dir);
                            }}
                          />
                        </th>
                        <th className="py-3 px-3 min-w-[120px]">
                          <ExcelColumnFilter
                            title="Category"
                            columnKey="category"
                            selectedValues={activeFilters['category'] || null}
                            distinctValues={getDistinctValues(floorWipItems, 'category')}
                            onFilterChange={(vals) => handleFilterChange('category', vals)}
                            currentSortField={sortField}
                            currentSortDirection={sortDir}
                            onSortChange={(field, dir) => {
                              setSortField(field);
                              setSortDir(dir);
                            }}
                          />
                        </th>
                        <th className="py-3 px-3 min-w-[140px] text-center">Active WIP on Floor</th>
                        <th className="py-3 px-3 min-w-[130px] text-center">Available in Store</th>
                        <th className="py-3 px-3 min-w-[140px] text-right">Floor Valuation (₹)</th>
                        <th className="py-3 px-3 w-48 text-center">Actions</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {isLoadingInv ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-xs text-slate-500">
                            Loading WIP floor inventory...
                          </td>
                        </tr>
                      ) : filteredFloorItems.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-14 text-center">
                            <Boxes className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                            <p className="text-sm font-bold text-slate-700">No active WIP items on floor</p>
                          </td>
                        </tr>
                      ) : (
                        filteredFloorItems.map((item: any, idx: number) => (
                          <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                            <td className="py-3 px-3 text-center text-slate-400 font-bold">{idx + 1}</td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono font-bold text-slate-900">{item.itemCode}</span>
                                <span className="text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                                  {item.revision || 'Rev 1.0'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 truncate max-w-sm">{item.itemName}</div>
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-700">{item.category}</td>
                            <td className="py-3 px-3 text-center">
                              <span className="font-extrabold text-orange-600 bg-orange-50 border border-orange-200 px-2.5 py-0.5 rounded-lg text-xs font-mono">
                                {item.issuedQty} {item.uom}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-slate-600 font-mono">
                              {item.acceptedQty} {item.uom}
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                              ₹{Number(item.wipValue).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <div className="inline-flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenConsumeModal(item)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 shadow-xs shadow-orange-500/20 transition-colors cursor-pointer"
                                  title="Consume WIP quantity for a Work Order"
                                >
                                  <Flame size={12} />
                                  <span>Consume</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedReturnItem(item)}
                                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-700 hover:text-orange-700 bg-slate-100 hover:bg-orange-50 border border-slate-200 transition-colors cursor-pointer"
                                >
                                  Return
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
            </>
          ) : (
            <>
              {/* Consumption Ledger Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
                <div className="relative w-full sm:w-96">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Search consumption no, component, WO, customer, user..."
                    className="w-full pl-9 pr-8 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-orange-500 focus:outline-hidden text-slate-900"
                  />
                  {ledgerSearch && (
                    <button
                      type="button"
                      onClick={() => setLedgerSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {/* Permanent WIP Consumption Ledger Table */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto min-h-[260px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-extrabold uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-3 w-10 text-center">#</th>
                        <th className="py-3 px-3">Consumption No.</th>
                        <th className="py-3 px-3 min-w-[220px]">Component &amp; Rev</th>
                        <th className="py-3 px-3 text-center">Consumed Qty</th>
                        <th className="py-3 px-3 text-center">WIP Balance</th>
                        <th className="py-3 px-3 min-w-[200px]">Work Order &amp; Customer</th>
                        <th className="py-3 px-3">Workstation</th>
                        <th className="py-3 px-3">Consumed By &amp; Time</th>
                        <th className="py-3 px-3">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {isLoadingConsumptions ? (
                        <tr>
                          <td colSpan={9} className="py-12 text-center text-xs text-slate-500">
                            Loading WIP consumption ledger...
                          </td>
                        </tr>
                      ) : filteredConsumptions.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-14 text-center">
                            <History className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                            <p className="text-sm font-bold text-slate-700">No WIP consumption entries recorded yet</p>
                          </td>
                        </tr>
                      ) : (
                        filteredConsumptions.map((entry: any, idx: number) => (
                          <tr key={entry.id || idx} className="hover:bg-slate-50/60 transition-colors">
                            <td className="py-3 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                            <td className="py-3 px-3 font-mono font-extrabold text-orange-600 whitespace-nowrap">
                              {entry.consumptionNumber}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono font-bold text-slate-900">{entry.itemCode}</span>
                                <span className="text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                                  {entry.revision || 'Rev 1.0'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 truncate max-w-xs">{entry.itemName}</div>
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <span className="font-mono font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                                -{entry.consumedQty} {entry.uom}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center font-mono text-[11px] text-slate-600 whitespace-nowrap">
                              {entry.wipQtyBefore} → <strong className="text-slate-900">{entry.wipQtyAfter}</strong>
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-mono font-bold text-slate-900">{entry.projectId}</div>
                              {(entry.customerCode || entry.customerName) && (
                                <div className="flex items-center gap-1 flex-wrap mt-0.5">
                                  {entry.customerCode && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[9px] font-bold">
                                      {entry.customerCode}
                                    </span>
                                  )}
                                  <span className="text-[11px] font-semibold text-slate-600">{entry.customerName}</span>
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-700 font-medium whitespace-nowrap">
                              {entry.workstation || 'Production'}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <div className="font-semibold text-slate-800">{entry.createdByName || 'System'}</div>
                              <div className="text-[10px] font-mono text-slate-400">
                                {entry.createdAt
                                  ? new Date(entry.createdAt).toLocaleString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })
                                  : '—'}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-slate-600 max-w-xs truncate">{entry.notes || '—'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Modal 1: Material Request Modal */}
      {isRequestModalOpen && (
        <MaterialRequestModal
          isOpen={isRequestModalOpen}
          onClose={() => setIsRequestModalOpen(false)}
          onSuccess={(msg) =>
            dispatch(
              addToast({
                type: 'success',
                message: msg
              })
            )
          }
        />
      )}

      {/* Modal 2: Return WIP Modal */}
      {selectedReturnItem && (
        <ReturnWipModal
          isOpen={Boolean(selectedReturnItem)}
          item={selectedReturnItem}
          onClose={() => setSelectedReturnItem(null)}
          onSubmitSuccess={() => {
            dispatch(
              addToast({
                type: 'success',
                message: 'All set! Materials returned to Available Store Stock (Bucket 4 → Bucket 3).'
              })
            );
            setSelectedReturnItem(null);
          }}
        />
      )}
      {/* Modal 3: Consume WIP Material for Work Order */}
      {selectedConsumeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Crisp White Header with Amber Top Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Flame size={18} />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                  Consume WIP Material
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedConsumeItem(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmConsume} className="p-6 space-y-4">
              {/* Component Info Summary */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-extrabold text-slate-900 text-sm">
                      {selectedConsumeItem.itemCode}
                    </span>
                    <span className="text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                      {selectedConsumeItem.revision || 'Rev 1.0'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 font-medium mt-0.5 truncate">
                    {selectedConsumeItem.itemName}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Active WIP</div>
                  <div className="text-sm font-extrabold font-mono text-orange-600">
                    {selectedConsumeItem.issuedQty} {selectedConsumeItem.uom}
                  </div>
                </div>
              </div>

              {/* Target Work Order */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Target Work Order <span className="text-red-500">*</span>
                </label>
                <SmartSelect
                  value={consumeWorkOrder}
                  onChange={(e) => setConsumeWorkOrder(e.target.value)}
                  placeholder="Select Work Order..."
                  className="w-full"
                >
                  <option value="">Select Work Order...</option>
                  {openProjects.map((p: any) => {
                    const wo = p.workOrderNumber || p.projectId;
                    const cust = formatCustomerLabel(p.customerCode, p.customerName);
                    return (
                      <option key={p.id || wo} value={wo}>
                        {wo}
                        {cust ? ` — ${cust}` : ''}
                        {p.machineModel ? ` • ${p.machineModel}` : ''}
                      </option>
                    );
                  })}
                </SmartSelect>
              </div>

              {/* Quantity & Workstation */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-800">
                      Consume Qty ({selectedConsumeItem.uom}) <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setConsumeQty(String(selectedConsumeItem.issuedQty))}
                      className="text-[10px] font-extrabold text-orange-600 hover:underline cursor-pointer"
                    >
                      Max ({selectedConsumeItem.issuedQty})
                    </button>
                  </div>
                  <input
                    type="number"
                    min="0.001"
                    max={selectedConsumeItem.issuedQty}
                    step="any"
                    required
                    value={consumeQty}
                    onChange={(e) => setConsumeQty(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-orange-500 focus:outline-hidden"
                  />
                  <div className="text-[11px] font-mono text-slate-500 mt-1">
                    Remaining WIP after consume:{' '}
                    <strong className="text-slate-900">
                      {Math.max(0, Number(selectedConsumeItem.issuedQty || 0) - (Number(consumeQty) || 0))}{' '}
                      {selectedConsumeItem.uom}
                    </strong>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">Workstation / Stage</label>
                  <SmartSelect
                    value={consumeWorkstation}
                    onChange={(e) => setConsumeWorkstation(e.target.value)}
                    className="w-full"
                  >
                    <option value="MECHANICAL_ASSEMBLY">Mechanical Assembly (Bay 1)</option>
                    <option value="ELECTRICAL_PANEL">Electrical Panel &amp; Wiring (Bay 2)</option>
                    <option value="PNEUMATICS">Pneumatics &amp; Piping</option>
                    <option value="TESTING_TRIAL">Testing &amp; Trial Stage</option>
                    <option value="PRODUCTION_GENERAL">General Shopfloor Assembly</option>
                  </SmartSelect>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">Consumption Remarks (Optional)</label>
                <textarea
                  rows={2}
                  value={consumeNotes}
                  onChange={(e) => setConsumeNotes(e.target.value)}
                  placeholder="Sub-assembly fitted, bay details, or operator remarks..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-orange-500 focus:outline-hidden"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedConsumeItem(null)}
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isConsuming || !consumeWorkOrder || Number(consumeQty) <= 0 || Number(consumeQty) > Number(selectedConsumeItem.issuedQty)}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-xs shadow-orange-500/20 cursor-pointer disabled:opacity-50"
                >
                  <Flame size={14} />
                  <span>{isConsuming ? 'Consuming...' : 'Confirm Consume'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
