'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Truck,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  PackageCheck,
  Building2,
  Users,
  ShieldAlert
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../../../store/hooks';
import { addToast } from '../../../../store/uiSlice';
import SmartSelect from '../../../../components/ui/SmartSelect';
import {
  useCreateDeliveryChallanMutation,
  useGetInventoryQuery,
  useGetNextDcNumberQuery
} from '../../api/storeApi';
import { useGetVendorsQuery } from '../../../purchase/api/purchaseApi';
import { useGetCustomersQuery } from '../../../crm/api/crmApi';
import { useGetProjectsQuery } from '../../../project-setup/api/projectApi';

interface DeliveryChallanModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingChallans?: any[];
  onSubmitSuccess?: (data: any) => void;
}

interface DcLineItem {
  id: string;
  inventoryItemId: string;
  itemCode: string;
  itemName: string;
  description: string;
  qty: number;
  uom: string;
  hsn: string;
  unitValueINR: number;
  remarks: string;
}

const COMMON_UOMS = ['Nos', 'Pcs', 'Set', 'KG', 'Mtr', 'Box', 'Roll', 'Ltr', 'Pkts'];

const PURPOSE_OPTIONS = [
  { value: 'EXTERNAL_JOBWORK', label: 'External Jobwork / Machining' },
  { value: 'SURFACE_TREATMENT', label: 'Heat Treatment / Anodizing / Plating' },
  { value: 'CALIBRATION_TESTING', label: 'Instrument Calibration / Testing' },
  { value: 'VENDOR_REWORK', label: 'Vendor Rework / Warranty Repair' },
  { value: 'CUSTOMER_TRIAL', label: 'Customer Trial / Demonstration' },
  { value: 'SCRAP_DISPOSAL', label: 'Scrap Metal Disposal (Non-Returnable)' },
  { value: 'OTHER', label: 'Other Plant Movement' }
];

export default function DeliveryChallanModal({
  isOpen,
  onClose,
  existingChallans = [],
  onSubmitSuccess
}: DeliveryChallanModalProps) {
  const dispatch = useAppDispatch();
  const { activeProjectId } = useAppSelector((state) => state.ui);

  // Master & Store Queries
  const { data: nextDcData, refetch: refetchNextDc } = useGetNextDcNumberQuery(undefined, {
    skip: !isOpen
  });
  const { data: vendorsData } = useGetVendorsQuery({}, { skip: !isOpen });
  const { data: customersData } = useGetCustomersQuery({ limit: 500 }, { skip: !isOpen });
  const { data: inventoryData } = useGetInventoryQuery({}, { skip: !isOpen });
  const { data: projectsData } = useGetProjectsQuery({}, { skip: !isOpen });

  const [createDeliveryChallan, { isLoading: isSubmitting }] = useCreateDeliveryChallanMutation();

  const vendors = useMemo(() => (vendorsData?.vendors || []) as any[], [vendorsData]);
  const customers = useMemo(() => (customersData?.customers || []) as any[], [customersData]);
  const storeItems = useMemo(() => inventoryData?.items || [], [inventoryData]);
  const projects = useMemo(() => projectsData?.projects || [], [projectsData]);

  // Form State
  const [dcType, setDcType] = useState<'RETURNABLE' | 'NON_RETURNABLE'>('RETURNABLE');
  const [dcNumber, setDcNumber] = useState('');
  const [challanDate, setChallanDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [projectId, setProjectId] = useState(activeProjectId || '');

  // Consignee Master (Vendor or Customer)
  const [consigneeType, setConsigneeType] = useState<'VENDOR' | 'CUSTOMER'>('VENDOR');
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [vendorCode, setVendorCode] = useState('');
  const [consigneeName, setConsigneeName] = useState('');
  const [gstin, setGstin] = useState('');
  const [consigneeAddress, setConsigneeAddress] = useState('');

  // Logistics & Purpose
  const [purpose, setPurpose] = useState('EXTERNAL_JOBWORK');
  const [expectedReturnDate, setExpectedReturnDate] = useState(
    () => new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]
  );
  const [transporterName, setTransporterName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [eWayBillNumber, setEWayBillNumber] = useState('');
  const [notes, setNotes] = useState('');

  // Stock Deduction Toggle (Default OFF per user preference)
  const [deductFromStock, setDeductFromStock] = useState(false);

  // Line Items
  const [items, setItems] = useState<DcLineItem[]>([
    {
      id: 'row-0',
      inventoryItemId: '',
      itemCode: '',
      itemName: '',
      description: '',
      qty: 1,
      uom: 'Nos',
      hsn: '8479',
      unitValueINR: 0,
      remarks: ''
    }
  ]);

  // Reset & seed next DC number whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    refetchNextDc();
    setDcType('RETURNABLE');
    setChallanDate(new Date().toISOString().split('T')[0]);
    setProjectId(activeProjectId || '');
    setConsigneeType('VENDOR');
    setSelectedPartyId('');
    setVendorCode('');
    setConsigneeName('');
    setGstin('');
    setConsigneeAddress('');
    setPurpose('EXTERNAL_JOBWORK');
    setExpectedReturnDate(new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]);
    setTransporterName('');
    setVehicleNumber('');
    setEWayBillNumber('');
    setNotes('');
    setDeductFromStock(false);
    setItems([
      {
        id: `row-${Date.now()}`,
        inventoryItemId: '',
        itemCode: '',
        itemName: '',
        description: '',
        qty: 1,
        uom: 'Nos',
        hsn: '8479',
        unitValueINR: 0,
        remarks: ''
      }
    ]);
  }, [isOpen, activeProjectId, refetchNextDc]);

  useEffect(() => {
    if (isOpen && nextDcData?.nextDcNumber) {
      setDcNumber(nextDcData.nextDcNumber);
    }
  }, [isOpen, nextDcData]);

  // Layer 3 Duplicate DC Number Detection
  const isDuplicateDcNumber = useMemo(() => {
    const clean = dcNumber.trim().toUpperCase();
    if (!clean) return false;
    return (existingChallans || []).some(
      (c: any) => String(c.dcNumber || c.challanNumber || '').trim().toUpperCase() === clean
    );
  }, [dcNumber, existingChallans]);

  // Store Inventory Lookup Map
  const inventoryById = useMemo(() => {
    const map = new Map<string, any>();
    storeItems.forEach((it: any) => {
      if (it.id || it._id) map.set(it.id || it._id, it);
    });
    return map;
  }, [storeItems]);

  // Stock Validation (when deductFromStock is ON)
  const stockValidation = useMemo(() => {
    const totalsByInvId = new Map<string, number>();
    items.forEach((row) => {
      if (row.inventoryItemId) {
        totalsByInvId.set(
          row.inventoryItemId,
          (totalsByInvId.get(row.inventoryItemId) || 0) + (Number(row.qty) || 0)
        );
      }
    });

    const rowErrors: Record<string, string> = {};
    if (deductFromStock) {
      items.forEach((row) => {
        if (!row.inventoryItemId) {
          rowErrors[row.id] = 'Select a Store item to deduct stock';
          return;
        }
        const inv = inventoryById.get(row.inventoryItemId);
        const avail = Number(inv?.acceptedQty || 0);
        const totalReq = totalsByInvId.get(row.inventoryItemId) || Number(row.qty) || 0;
        if (totalReq > avail) {
          rowErrors[row.id] = `Short by ${totalReq - avail} (Avail: ${avail} ${inv?.baseUom || row.uom})`;
        }
      });
    }

    return {
      rowErrors,
      hasErrors: Object.keys(rowErrors).length > 0
    };
  }, [items, deductFromStock, inventoryById]);

  const handleSelectParty = (partyId: string) => {
    setSelectedPartyId(partyId);
    if (!partyId) {
      setVendorCode('');
      setConsigneeName('');
      setGstin('');
      setConsigneeAddress('');
      return;
    }

    if (consigneeType === 'VENDOR') {
      const v = vendors.find((x: any) => (x.id || x._id) === partyId);
      if (v) {
        setVendorCode(v.vendorCode || '');
        setConsigneeName(v.name || '');
        setGstin(v.gstin || '');
        const addrParts = [v.address, v.city, v.state, v.pincode].filter(Boolean);
        setConsigneeAddress(addrParts.join(', '));
      }
    } else {
      const c: any = customers.find((x: any) => (x.id || x._id) === partyId);
      if (c) {
        setVendorCode(c.customerCode || '');
        setConsigneeName(c.companyName || c.name || '');
        setGstin(c.gstin || '');
        const addrObj = c.shippingAddress || c.billingAddress || {};
        const addrParts =
          typeof addrObj === 'string'
            ? [addrObj]
            : [
                c.address || addrObj.street || addrObj.line1 || addrObj.address,
                c.city || addrObj.city,
                c.state || addrObj.state,
                c.pincode || addrObj.pincode || addrObj.postalCode
              ].filter(Boolean);
        setConsigneeAddress(addrParts.join(', '));
      }
    }
  };

  const handleSwitchConsigneeType = (type: 'VENDOR' | 'CUSTOMER') => {
    setConsigneeType(type);
    setSelectedPartyId('');
    setVendorCode('');
    setConsigneeName('');
    setGstin('');
    setConsigneeAddress('');
  };

  const addItemRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${prev.length}`,
        inventoryItemId: '',
        itemCode: '',
        itemName: '',
        description: '',
        qty: 1,
        uom: 'Nos',
        hsn: '8479',
        unitValueINR: 0,
        remarks: ''
      }
    ]);
  };

  const removeItemRow = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((r) => r.id !== id));
  };

  const updateItem = (id: string, field: keyof DcLineItem, value: any) => {
    setItems((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  };

  const handleSelectStoreItem = (rowId: string, invId: string) => {
    if (!invId) {
      setItems((prev) =>
        prev.map((r) => (r.id === rowId ? { ...r, inventoryItemId: '' } : r))
      );
      return;
    }
    const inv = inventoryById.get(invId);
    if (!inv) return;
    setItems((prev) =>
      prev.map((r) =>
        r.id === rowId
          ? {
              ...r,
              inventoryItemId: inv.id || inv._id,
              itemCode: inv.itemCode || inv.itemName || '',
              itemName: inv.itemName || inv.itemCode || '',
              uom: inv.baseUom || r.uom || 'Nos'
            }
          : r
      )
    );
  };

  const totalValueINR = useMemo(
    () =>
      Math.round(
        items.reduce((acc, it) => acc + (Number(it.qty) || 0) * (Number(it.unitValueINR) || 0), 0) *
          100
      ) / 100,
    [items]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!dcNumber.trim()) {
      dispatch(addToast({ type: 'warning', message: 'Please enter a Challan Number.' }));
      return;
    }
    if (isDuplicateDcNumber) {
      dispatch(
        addToast({
          type: 'error',
          message: `Delivery Challan "${dcNumber}" already exists. Please use a unique number.`
        })
      );
      return;
    }
    if (!consigneeName.trim()) {
      dispatch(
        addToast({
          type: 'warning',
          message: `Please select a ${consigneeType === 'VENDOR' ? 'Vendor' : 'Customer'} from the master list.`
        })
      );
      return;
    }

    const validItems = items.filter((it) => (it.itemName.trim() || it.itemCode.trim()) && Number(it.qty) > 0);
    if (validItems.length === 0) {
      dispatch(
        addToast({
          type: 'warning',
          message: 'Please add at least one item with a valid name and quantity.'
        })
      );
      return;
    }

    if (deductFromStock && stockValidation.hasErrors) {
      dispatch(
        addToast({
          type: 'error',
          message: 'Cannot generate DC: one or more items exceed available Store stock.'
        })
      );
      return;
    }

    try {
      const res: any = await createDeliveryChallan({
        dcNumber: dcNumber.trim().toUpperCase(),
        dcType,
        challanDate,
        projectId,
        consigneeType,
        vendorId: selectedPartyId || null,
        vendorCode,
        vendorName: consigneeName.trim(),
        vendorGstin: gstin.trim(),
        vendorAddress: consigneeAddress.trim(),
        purpose,
        expectedReturnDate: dcType === 'RETURNABLE' ? expectedReturnDate : null,
        transporterName: transporterName.trim(),
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        eWayBillNumber: eWayBillNumber.trim(),
        deductFromStock,
        notes: notes.trim(),
        items: validItems.map((it) => ({
          inventoryItemId: it.inventoryItemId || null,
          itemCode: it.itemCode || it.itemName,
          itemName: it.itemName || it.itemCode,
          description: it.description.trim(),
          qty: Number(it.qty),
          uom: it.uom || 'Nos',
          hsn: it.hsn || '8479',
          unitValueINR: Number(it.unitValueINR) || 0,
          remarks: it.remarks.trim()
        }))
      }).unwrap();

      dispatch(
        addToast({
          type: 'success',
          message:
            res?.message ||
            `All set! Delivery Challan ${res?.challan?.dcNumber || dcNumber} created successfully.`
        })
      );

      if (onSubmitSuccess) onSubmitSuccess(res?.challan);
      onClose();
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message:
            err?.data?.message ||
            err?.message ||
            "We couldn't generate this delivery challan right now. Please check the fields and try again."
        })
      );
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[96vw] xl:max-w-[1600px] 2xl:max-w-[1760px] max-h-[95vh] flex flex-col overflow-hidden">
        {/* Crisp White Header with Amber Top Accent Stripe */}
        <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Truck size={18} />
            </div>
            <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
              Create Delivery Challan (DC)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 pb-44">
          {/* Top Bar: DC Type Pills + Deduct From Stock Toggle */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/80 border border-slate-200 rounded-2xl p-3.5">
            {/* DC Type Pill Toggle */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setDcType('RETURNABLE')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  dcType === 'RETURNABLE'
                    ? 'bg-orange-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Returnable DC (RDC)
              </button>
              <button
                type="button"
                onClick={() => setDcType('NON_RETURNABLE')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  dcType === 'NON_RETURNABLE'
                    ? 'bg-orange-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Non-Returnable DC (NRDC)
              </button>
            </div>

            {/* Deduct From Store Stock Toggle */}
            <button
              type="button"
              onClick={() => setDeductFromStock((prev) => !prev)}
              className={`flex items-center gap-3 px-4 py-2 rounded-xl border text-left transition-all ${
                deductFromStock
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <PackageCheck
                size={16}
                className={deductFromStock ? 'text-emerald-600 shrink-0' : 'text-slate-400 shrink-0'}
              />
              <div>
                <div className="text-xs font-extrabold leading-tight">
                  Deduct from Store Stock: {deductFromStock ? 'ON' : 'OFF'}
                </div>
                <div className="text-[10px] font-medium text-slate-500">
                  {deductFromStock
                    ? 'Checks live stock & deducts on DC creation'
                    : 'Creates DC without changing Store stock'}
                </div>
              </div>
              <span
                className={`ml-2 w-10 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                  deductFromStock ? 'bg-emerald-500 justify-end' : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
              </span>
            </button>
          </div>

          {/* Challan Header Particulars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Challan Number <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={dcNumber}
                onChange={(e) => setDcNumber(e.target.value.toUpperCase())}
                placeholder="DC-2026-0001"
                className={`w-full px-3 py-2 rounded-xl border text-xs font-mono font-bold focus:outline-none ${
                  isDuplicateDcNumber
                    ? 'border-red-400 bg-red-50/60 text-red-900'
                    : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-orange-500'
                }`}
              />
              {isDuplicateDcNumber && (
                <div className="flex items-center gap-1 text-[11px] font-semibold text-red-600 mt-1">
                  <AlertCircle size={12} />
                  <span>Challan number already in use</span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Challan Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={challanDate}
                onChange={(e) => setChallanDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Work Order Ref (Optional)
              </label>
              <SmartSelect
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-semibold focus:border-orange-500"
              >
                <option value="">None (General Store)</option>
                {projects.map((p: any) => {
                  const ref = p.workOrderNumber || p.projectId;
                  return (
                    <option key={p.id || ref} value={ref}>
                      {ref} — {p.customerName || p.title || 'Project'}
                    </option>
                  );
                })}
              </SmartSelect>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Purpose of Dispatch
              </label>
              <SmartSelect
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:border-orange-500"
              >
                {PURPOSE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </SmartSelect>
            </div>
          </div>

          {/* Consignee / Party Master Section */}
          <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                Consignee / Party Details
              </span>
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-xl">
                <button
                  type="button"
                  onClick={() => handleSwitchConsigneeType('VENDOR')}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold transition-all ${
                    consigneeType === 'VENDOR'
                      ? 'bg-orange-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Building2 size={12} /> Vendor Master
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchConsigneeType('CUSTOMER')}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold transition-all ${
                    consigneeType === 'CUSTOMER'
                      ? 'bg-orange-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users size={12} /> Customer Master
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Select {consigneeType === 'VENDOR' ? 'Vendor' : 'Customer'}{' '}
                  <span className="text-red-500">*</span>
                </label>
                <SmartSelect
                  value={selectedPartyId}
                  onChange={(e) => handleSelectParty(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:border-orange-500"
                >
                  <option value="">
                    Select {consigneeType === 'VENDOR' ? 'Vendor from Master...' : 'Customer from Master...'}
                  </option>
                  {consigneeType === 'VENDOR'
                    ? vendors.map((v: any) => (
                        <option key={v.id || v._id} value={v.id || v._id}>
                          {v.vendorCode ? `[${v.vendorCode}] ` : ''}
                          {v.name}
                          {v.city ? ` • ${v.city}` : ''}
                        </option>
                      ))
                    : customers.map((c: any) => (
                        <option key={c.id || c._id} value={c.id || c._id}>
                          {c.customerCode ? `${c.customerCode} — ` : ''}
                          {c.companyName || c.name}
                          {c.billingAddress?.city || c.city ? ` • ${c.billingAddress?.city || c.city}` : ''}
                        </option>
                      ))}
                </SmartSelect>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Party GSTIN
                </label>
                <input
                  type="text"
                  placeholder="27AAAAA0000A1Z5"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:border-orange-500"
                />
              </div>

              {dcType === 'RETURNABLE' ? (
                <div>
                  <label className="block text-[11px] font-bold text-amber-700 uppercase tracking-wider mb-1">
                    Expected Return Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={expectedReturnDate}
                    onChange={(e) => setExpectedReturnDate(e.target.value)}
                    className="w-full px-3 py-2 bg-amber-50/60 border border-amber-300 rounded-xl text-xs font-semibold focus:outline-none focus:border-orange-500"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    E-Way Bill #
                  </label>
                  <input
                    type="text"
                    placeholder="Optional"
                    value={eWayBillNumber}
                    onChange={(e) => setEWayBillNumber(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:border-orange-500"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Delivery / Plant Address
                </label>
                <input
                  type="text"
                  placeholder="Destination address"
                  value={consigneeAddress}
                  onChange={(e) => setConsigneeAddress(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Transporter Name
                </label>
                <input
                  type="text"
                  placeholder="Transporter / Courier"
                  value={transporterName}
                  onChange={(e) => setTransporterName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Vehicle / LR #
                </label>
                <input
                  type="text"
                  placeholder="MH-12-AB-1234"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>
          </div>

          {/* Stock Warning Banner if Deduct ON & Shortfall */}
          {deductFromStock && stockValidation.hasErrors && (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              <ShieldAlert size={16} className="shrink-0 text-red-600" />
              <span>
                Stock Deduction is ON — please select Store items with enough available stock before generating this DC.
              </span>
            </div>
          )}

          {/* Line Items Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                Challan Items ({items.length})
              </span>
              <button
                type="button"
                onClick={addItemRow}
                className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 bg-orange-50 hover:bg-orange-100 border border-orange-200 px-3 py-1.5 rounded-xl transition-colors"
              >
                <Plus size={14} /> Add Line Item
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 text-center w-10">#</th>
                    <th className="py-2.5 px-3 text-left min-w-[300px]">Store Item *</th>
                    <th className="py-2.5 px-3 text-left min-w-[220px]">Description / Process</th>
                    <th className="py-2.5 px-3 text-center w-28">Stock</th>
                    <th className="py-2.5 px-3 text-center w-28">Qty *</th>
                    <th className="py-2.5 px-3 text-left w-28">UOM</th>
                    <th className="py-2.5 px-3 text-left w-28">HSN</th>
                    <th className="py-2.5 px-3 text-right w-32">Est. Rate (₹)</th>
                    <th className="py-2.5 px-3 text-right w-32">Total (₹)</th>
                    <th className="py-2.5 px-2 text-center w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, idx) => {
                    const inv = item.inventoryItemId ? inventoryById.get(item.inventoryItemId) : null;
                    const avail = inv ? Number(inv.acceptedQty || 0) : null;
                    const rowErr = stockValidation.rowErrors[item.id];
                    const lineTotal = Math.round((Number(item.qty) || 0) * (Number(item.unitValueINR) || 0) * 100) / 100;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/50 align-top">
                        <td className="py-2.5 px-3 text-center font-mono text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="p-2 space-y-1.5">
                          <SmartSelect
                            value={item.inventoryItemId}
                            onChange={(e) => handleSelectStoreItem(item.id, e.target.value)}
                            searchPlaceholder="Search item name, code, bin..."
                            className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                              rowErr && !item.inventoryItemId
                                ? 'border-red-400 bg-red-50/50'
                                : 'bg-slate-50 border-slate-200 focus:border-orange-500'
                            }`}
                          >
                            <option value="">
                              {deductFromStock ? 'Select Store Item (Required)...' : 'Pick Store Item or type below...'}
                            </option>
                            {storeItems.map((si: any) => {
                              const siId = si.id || si._id;
                              const stock = Number(si.acceptedQty || 0);
                              return (
                                <option key={siId} value={siId}>
                                  {si.itemName || si.itemCode} • Avail: {stock} {si.baseUom || 'Nos'}
                                  {si.binLocation ? ` • ${si.binLocation}` : ''}
                                </option>
                              );
                            })}
                          </SmartSelect>
                          {!deductFromStock && !item.inventoryItemId && (
                            <input
                              type="text"
                              placeholder="Or type custom item name"
                              value={item.itemName}
                              onChange={(e) => {
                                updateItem(item.id, 'itemName', e.target.value);
                                updateItem(item.id, 'itemCode', e.target.value.toUpperCase());
                              }}
                              className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold focus:outline-none focus:border-orange-500"
                            />
                          )}
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            placeholder="Process / specification..."
                            value={item.description}
                            onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-orange-500"
                          />
                        </td>
                        <td className="p-2 text-center">
                          {avail !== null ? (
                            <span
                              className={`inline-flex items-center px-2 py-1 rounded-lg font-mono text-[11px] font-bold border ${
                                avail > 0
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-red-50 text-red-700 border-red-200'
                              }`}
                            >
                              {avail} {inv?.baseUom || item.uom}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            required
                            value={item.qty}
                            onChange={(e) => updateItem(item.id, 'qty', Number(e.target.value) || 0)}
                            className={`w-full px-2 py-1.5 rounded-lg border text-xs font-mono font-bold text-center focus:outline-none ${
                              rowErr
                                ? 'border-red-400 bg-red-50 text-red-700'
                                : 'bg-white border-slate-200 focus:border-orange-500'
                            }`}
                          />
                          {rowErr && (
                            <div className="text-[10px] font-semibold text-red-600 mt-1 leading-tight">
                              {rowErr}
                            </div>
                          )}
                        </td>
                        <td className="p-2">
                          <SmartSelect
                            value={item.uom}
                            onChange={(e) => updateItem(item.id, 'uom', e.target.value)}
                            className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold focus:border-orange-500"
                          >
                            {COMMON_UOMS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </SmartSelect>
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.hsn}
                            onChange={(e) => updateItem(item.id, 'hsn', e.target.value)}
                            className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-center focus:outline-none focus:border-orange-500"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={item.unitValueINR}
                            onChange={(e) =>
                              updateItem(item.id, 'unitValueINR', parseFloat(e.target.value) || 0)
                            }
                            className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-right font-semibold focus:outline-none focus:border-orange-500"
                          />
                        </td>
                        <td className="p-2 text-right font-mono font-bold text-slate-900 pt-3">
                          ₹{lineTotal.toLocaleString('en-IN')}
                        </td>
                        <td className="p-2 text-center pt-2.5">
                          <button
                            type="button"
                            disabled={items.length <= 1}
                            onClick={() => removeItemRow(item.id)}
                            className="text-slate-400 hover:text-red-600 disabled:opacity-30 p-1 rounded-lg transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-2.5 bg-slate-50/70 border-t border-slate-200 flex items-center justify-between">
              <input
                type="text"
                placeholder="Remarks / Special instructions (optional)..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full max-w-md px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-orange-500"
              />
              <div className="text-xs font-bold text-slate-700 shrink-0 ml-4">
                Total Declared Value:{' '}
                <span className="font-mono text-sm text-orange-600 ml-1">
                  ₹{totalValueINR.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isDuplicateDcNumber || (deductFromStock && stockValidation.hasErrors)}
              className="px-5 py-2 text-xs font-bold bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CheckCircle2 size={15} />
              {isSubmitting ? 'Generating...' : 'Generate Delivery Challan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
