'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  IndianRupee,
  X,
  Plus,
  Trash2,
  Search,
  Truck,
  Package,
  FileText,
  AlertCircle,
  Building2,
  CheckCircle2,
  Sparkles,
  HelpCircle
} from 'lucide-react';
import {
  useCreatePurchaseOrderMutation,
  useUpdatePurchaseOrderMutation,
  useGetVendorsQuery
} from '../api/purchaseApi';
import { useGetProjectsQuery } from '../../project-setup/api/projectApi';
import { useGetFgItemsQuery } from '../../design/api/designApi';
import { useGetInventoryQuery } from '../../store/api/storeApi';
import { useAppDispatch } from '../../../store/hooks';
import { addToast } from '../../../store/uiSlice';
import SmartSelect from '../../../components/ui/SmartSelect';
import { smartMatch } from '../../../utils/smartSearch';

export interface PoLineItem {
  id: string;
  itemCode: string;
  itemName: string;
  revision: string;
  description: string;
  hsnCode: string;
  count?: number;
  uom: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface OutwardPurchaseOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingPo?: any;
  initialProjectId?: string;
  initialVendorId?: string;
  initialVendorName?: string;
  initialQuotationId?: string;
  initialQuotationNumber?: string;
  initialFreight?: number;
  initialGstPercent?: number;
  initialPaymentTerms?: string;
  initialNotes?: string;
  initialItems?: Array<{
    itemCode?: string;
    itemName?: string;
    name?: string;
    description?: string;
    specification?: string;
    revision?: string;
    revisionNumber?: string;
    hsnCode?: string;
    uom?: string;
    quantity?: number;
    qty?: number;
    rate?: number;
    unitPrice?: number;
    count?: number;
  }>;
  existingPos?: any[];
  onPoCreated?: (newPo: any) => void;
}

const COMMON_UOMS = ['Nos', 'KG', 'Mtr', 'Set', 'Pcs', 'Box', 'Roll', 'Ltr', 'Pkts'];
const EMPTY_INITIAL_ITEMS: NonNullable<OutwardPurchaseOrderModalProps['initialItems']> = [];
const EMPTY_EXISTING_POS: any[] = [];

export default function OutwardPurchaseOrderModal({
  isOpen,
  onClose,
  editingPo,
  initialProjectId = '',
  initialVendorId = '',
  initialVendorName = '',
  initialQuotationId = '',
  initialQuotationNumber = '',
  initialFreight,
  initialGstPercent,
  initialPaymentTerms,
  initialNotes,
  initialItems = EMPTY_INITIAL_ITEMS,
  existingPos = EMPTY_EXISTING_POS,
  onPoCreated
}: OutwardPurchaseOrderModalProps) {
  const dispatch = useAppDispatch();
  const isEditMode = Boolean(editingPo);

  // Queries
  const { data: vendorData } = useGetVendorsQuery({});
  const { data: projectsData } = useGetProjectsQuery({});
  const { data: drawingInvData } = useGetInventoryQuery({ category: 'DRAWING' });
  const { data: rmBoInvData } = useGetInventoryQuery({ category: 'RM_BO' });
  const { data: fgInvData } = useGetInventoryQuery({ category: 'FG' });
  const { data: boData } = useGetFgItemsQuery({});

  const [createPurchaseOrder, { isLoading: isCreating }] = useCreatePurchaseOrderMutation();
  const [updatePurchaseOrder, { isLoading: isUpdating }] = useUpdatePurchaseOrderMutation();
  const isSubmitting = isCreating || isUpdating;

  const vendors = useMemo(() => vendorData?.vendors || [], [vendorData]);
  const projects = useMemo(() => projectsData?.projects || [], [projectsData]);
  const storeItems = useMemo(() => {
    const drawingList = drawingInvData?.items || drawingInvData?.inventory || [];
    const rmBoList = rmBoInvData?.items || rmBoInvData?.inventory || [];
    const fgList = fgInvData?.items || fgInvData?.inventory || [];
    return [...drawingList, ...rmBoList, ...fgList];
  }, [drawingInvData, rmBoInvData, fgInvData]);
  const boItems = useMemo(() => boData?.items || [], [boData]);

  // Master Prefix Policy
  const poPrefix = vendorData?.prefixLockPolicy?.poPrefix || 'PO';

  // Form State
  const [poType, setPoType] = useState<'RM' | 'BO' | 'CONSUMABLE'>('BO');
  const [poNumber, setPoNumber] = useState('');
  const [poDate, setPoDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [deliveryDate, setDeliveryDate] = useState('');
  const [selectedVendorId, setSelectedVendorId] = useState(initialVendorId);
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId);

  // Line Items State
  const [lineItems, setLineItems] = useState<PoLineItem[]>([]);
  const [itemSearchFilter, setItemSearchFilter] = useState('');
  const [customRowIds, setCustomRowIds] = useState<Record<string, boolean>>({});

  // Logistics & Terms
  const [freightTransportMode, setFreightTransportMode] = useState('Road Freight');
  const [freightCharges, setFreightCharges] = useState<number | string>(0);
  const [freightTaxable, setFreightTaxable] = useState(true);

  const [packagingType, setPackagingType] = useState('Standard Packaging');
  const [packagingCharges, setPackagingCharges] = useState<number | string>(0);
  const [packagingTaxable, setPackagingTaxable] = useState(true);

  const [paymentTerms, setPaymentTerms] = useState('30 Days Net');
  const [deliveryPlant, setDeliveryPlant] = useState('');
  const [deliverySchedule, setDeliverySchedule] = useState('');
  const [remarks, setRemarks] = useState('');

  // Taxes & Grand Total
  const [taxType, setTaxType] = useState<'INTRA_STATE' | 'INTER_STATE'>('INTRA_STATE');
  const [gstRate, setGstRate] = useState<number>(18);
  const [roundOffEnabled, setRoundOffEnabled] = useState(true);
  const prevVendorIdRef = useRef<string>('');

  // Auto-generate PO Number on Modal Open or Prefix Change
  useEffect(() => {
    if (!isOpen) {
      prevVendorIdRef.current = '';
      return;
    }

    if (editingPo) {
      const editVendorId =
        editingPo.vendorId?.id || editingPo.vendorId?._id || editingPo.vendorId || '';
      prevVendorIdRef.current = editVendorId;
      setPoNumber(editingPo.poNumber || '');
      setPoType(editingPo.totalAmount?.poType || 'BO');
      setPoDate(
        editingPo.totalAmount?.poDate ||
          (editingPo.createdAt ? new Date(editingPo.createdAt).toISOString().split('T')[0] : '')
      );
      setDeliveryDate(editingPo.deliveryDate || editingPo.totalAmount?.deliveryDate || '');
      setSelectedVendorId(editVendorId);
      setSelectedProjectId(editingPo.projectId || '');
      setFreightTransportMode(editingPo.totalAmount?.freightTransportMode || 'Road Freight');
      setFreightCharges(editingPo.totalAmount?.freightAmount || 0);
      setFreightTaxable(editingPo.totalAmount?.freightTaxable !== false);
      setPackagingType(editingPo.totalAmount?.packagingType || 'Standard Packaging');
      setPackagingCharges(editingPo.totalAmount?.packagingAmount || 0);
      setPackagingTaxable(editingPo.totalAmount?.packagingTaxable !== false);
      setTaxType(editingPo.totalAmount?.taxType || 'INTRA_STATE');
      setGstRate(editingPo.totalAmount?.gstRate || 18);
      setPaymentTerms(editingPo.totalAmount?.paymentTerms || '30 Days Net');
      setDeliveryPlant(editingPo.totalAmount?.deliveryPlant || '');
      setRemarks(editingPo.notes || '');

      if (Array.isArray(editingPo.items) && editingPo.items.length > 0) {
        const mapped = editingPo.items.map((it: any, idx: number) => {
          const qty = Number(
            typeof it.quantity === 'object' ? it.quantity?.baseQty : it.quantity || 1
          );
          const rate = Number(
            typeof it.unitPrice === 'object'
              ? it.unitPrice?.baseAmountINR || it.unitPrice?.amount
              : it.unitPrice || it.rate || 0
          );
          let revStr = String(it.revision || it.revisionNumber || '').trim();
          let descStr = String(it.description || '').trim();
          const revMatch = descStr.match(/\[((?:Rev\.?\s*)?[\w.\-]+)\]/i);
          if (revMatch) {
            if (!revStr) revStr = revMatch[1].trim();
            descStr = descStr.replace(revMatch[0], '').trim();
          }
          return {
            id: it.id || `item-${Date.now()}-${idx}`,
            itemCode: it.itemCode || it.itemName || '',
            itemName: it.itemName || it.name || it.itemCode || '',
            revision: revStr,
            description: descStr,
            hsnCode: it.hsnCode || '84799090',
            uom: it.quantity?.baseUom || it.uom || 'Nos',
            quantity: qty,
            rate: rate,
            amount: Number(
              typeof it.lineTotal === 'object'
                ? it.lineTotal?.baseAmountINR || it.lineTotal?.amount
                : it.lineTotal || qty * rate
            )
          };
        });
        setLineItems(mapped);
      }
      return;
    }

    const currentYear = new Date().getFullYear();
    const prefixString = `${poPrefix}-${currentYear}-`;

    // Find highest sequence from existing POs
    const matchingSeqs = (existingPos || [])
      .map((p: any) => {
        const num = String(p.poNumber || '').toUpperCase();
        if (num.startsWith(prefixString)) {
          const suffix = parseInt(num.replace(prefixString, ''), 10);
          return isNaN(suffix) ? 0 : suffix;
        }
        return 0;
      })
      .filter((seq: number) => seq > 0);

    const maxSeq = matchingSeqs.length > 0 ? Math.max(...matchingSeqs) : 0;
    const nextCandidate = `${prefixString}${String(maxSeq + 1).padStart(4, '0')}`;
    setPoNumber(nextCandidate);
    setDeliveryDate('');
  }, [isOpen, poPrefix, existingPos, editingPo]);

  const wasOpenForSeedRef = useRef(false);

  // Pre-seed Form ONLY when modal transitions from closed -> open (prevents wiping typed lineItems on re-renders)
  useEffect(() => {
    if (!isOpen) {
      wasOpenForSeedRef.current = false;
      return;
    }
    if (editingPo || wasOpenForSeedRef.current) return;
    wasOpenForSeedRef.current = true;

    if (initialProjectId) setSelectedProjectId(initialProjectId);
    if (initialVendorId) {
      setSelectedVendorId(initialVendorId);
    } else if (initialVendorName && vendors.length > 0) {
      const matchedV = vendors.find(
        (v: any) => String(v.name || '').trim().toLowerCase() === initialVendorName.trim().toLowerCase()
      );
      if (matchedV?.id) setSelectedVendorId(matchedV.id);
    }
    if (initialFreight !== undefined) setFreightCharges(initialFreight);
    if (initialGstPercent !== undefined) setGstRate(initialGstPercent);
    if (initialPaymentTerms) setPaymentTerms(initialPaymentTerms);
    if (initialNotes !== undefined) setRemarks(initialNotes);

    if (initialItems && initialItems.length > 0) {
      const seeded = initialItems.map((item, idx) => {
        const qty = Number(item.quantity ?? item.qty ?? 1);
        const rate = Number(item.rate ?? item.unitPrice ?? 0);
        const codeStr = String(item.itemCode || item.itemName || `ITEM-${idx + 1}`).trim();
        const nameStr = String(item.itemName || item.name || codeStr || 'Sourced Component').trim();
        const rawDesc = String(item.description || item.specification || '').trim();
        const revStr = String(item.revision || item.revisionNumber || '').trim();
        const cleanDesc =
          rawDesc &&
          rawDesc.toLowerCase() !== codeStr.toLowerCase() &&
          rawDesc.toLowerCase() !== nameStr.toLowerCase()
            ? rawDesc
            : '';
        return {
          id: `item-${Date.now()}-${idx}`,
          itemCode: codeStr,
          itemName: nameStr,
          revision: revStr,
          description: cleanDesc,
          hsnCode: item.hsnCode || '84799090',
          count: Number(item.count || 0),
          uom: item.uom || 'Nos',
          quantity: qty,
          rate: rate,
          amount: Math.round(qty * rate * 100) / 100
        };
      });
      setLineItems(seeded);
    } else {
      // Default initial row
      setLineItems([
        {
          id: `item-${Date.now()}-0`,
          itemCode: '',
          itemName: '',
          revision: '',
          description: '',
          hsnCode: '84799090',
          count: 0,
          uom: 'Nos',
          quantity: 1,
          rate: 0,
          amount: 0
        }
      ]);
    }
  }, [isOpen, initialProjectId, initialVendorId, initialItems]);

  // Selected Vendor lookup
  const selectedVendor = useMemo(() => {
    return vendors.find((v: any) => v.id === selectedVendorId || v._id === selectedVendorId);
  }, [vendors, selectedVendorId]);

  // Auto-detect Intra vs Inter State ONLY when the user selects a different Vendor
  useEffect(() => {
    if (!selectedVendorId || !selectedVendor) return;
    if (prevVendorIdRef.current === selectedVendorId) return;
    prevVendorIdRef.current = selectedVendorId;

    if (selectedVendor.gstin) {
      const gstinTrimmed = selectedVendor.gstin.trim();
      // Maharashtra state code is 27
      if (gstinTrimmed.startsWith('27')) {
        setTaxType('INTRA_STATE');
      } else if (gstinTrimmed.length >= 2) {
        setTaxType('INTER_STATE');
      }
    }
    if (selectedVendor.paymentTerm) {
      setPaymentTerms(selectedVendor.paymentTerm);
    }
  }, [selectedVendorId, selectedVendor]);

  // Duplicate PO Number Detection
  const isDuplicatePoNumber = useMemo(() => {
    const clean = poNumber.trim().toUpperCase();
    if (!clean) return false;
    return (existingPos || []).some((p: any) => {
      if (editingPo && (p.id === editingPo.id || p._id === editingPo.id || p.id === editingPo._id || p._id === editingPo._id)) {
        return false;
      }
      return String(p.poNumber || '').trim().toUpperCase() === clean;
    });
  }, [poNumber, existingPos, editingPo]);

  // Calculations
  const calculations = useMemo(() => {
    const itemsSubtotal = lineItems.reduce((acc, item) => acc + (Number(item.amount) || 0), 0);
    const freight = Math.max(0, Number(freightCharges) || 0);
    const packaging = Math.max(0, Number(packagingCharges) || 0);

    let taxableBase = itemsSubtotal;
    if (freightTaxable) taxableBase += freight;
    if (packagingTaxable) taxableBase += packaging;
    taxableBase = Math.round(taxableBase * 100) / 100;

    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;

    if (taxType === 'INTRA_STATE') {
      const halfRate = gstRate / 2;
      cgstAmount = Math.round((taxableBase * (halfRate / 100)) * 100) / 100;
      sgstAmount = Math.round((taxableBase * (halfRate / 100)) * 100) / 100;
    } else {
      igstAmount = Math.round((taxableBase * (gstRate / 100)) * 100) / 100;
    }

    const unroundedTotal = itemsSubtotal + freight + packaging + cgstAmount + sgstAmount + igstAmount;
    let grandTotal = unroundedTotal;
    let roundOff = 0;

    if (roundOffEnabled) {
      grandTotal = Math.round(unroundedTotal);
      roundOff = Math.round((grandTotal - unroundedTotal) * 100) / 100;
    }

    return {
      itemsSubtotal: Math.round(itemsSubtotal * 100) / 100,
      freight,
      packaging,
      taxableBase,
      cgstAmount,
      sgstAmount,
      igstAmount,
      roundOff,
      grandTotal: Math.round(grandTotal * 100) / 100
    };
  }, [lineItems, freightCharges, freightTaxable, packagingCharges, packagingTaxable, taxType, gstRate, roundOffEnabled]);

  const formatINR = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(val || 0);
  };

  // Row Manipulation
  const handleAddItemRow = () => {
    setLineItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}-${prev.length}`,
        itemCode: '',
        itemName: '',
        revision: '',
        description: '',
        hsnCode: '84799090',
        count: 0,
        uom: 'Nos',
        quantity: 1,
        rate: 0,
        amount: 0
      }
    ]);
  };

  const handleRemoveItemRow = (id: string) => {
    if (lineItems.length <= 1) {
      dispatch(addToast({ type: 'warning', message: 'At least one line item is required for an Outward PO.' }));
      return;
    }
    setLineItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateItem = (id: string, field: keyof PoLineItem, value: any) => {
    setLineItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, [field]: value };
        if (field === 'quantity' || field === 'rate') {
          const qty = field === 'quantity' ? Number(value) || 0 : item.quantity;
          const rate = field === 'rate' ? Number(value) || 0 : item.rate;
          updated.amount = Math.round(qty * rate * 100) / 100;
        }
        return updated;
      })
    );
  };

  // Quick Autocomplete from Store Inventory (Primary) + Design FG/Item Master (Deduplicated)
  const availableMasterItems = useMemo(() => {
    const seen = new Set<string>();
    const results: Array<{
      key: string;
      code: string;
      name: string;
      revision: string;
      description: string;
      uom: string;
      hsn: string;
      rate: number;
      stockQty: number | null;
      type: string;
    }> = [];

    // 1. Store Inventory Items (Primary source)
    storeItems.forEach((s: any, idx: number) => {
      const code = String(s.itemCode || s.itemName || `INV-${idx + 1}`).trim();
      const name = String(s.itemName || s.itemCode || `Item ${idx + 1}`).trim();
      const revision = String(s.revision || '').trim();
      const dedupKey = `${code.toUpperCase()}__${revision.toUpperCase()}`;
      if (seen.has(dedupKey)) return;
      seen.add(dedupKey);

      const stockVal = Number(s.buckets?.accepted ?? s.acceptedQty ?? 0);
      const loc = String(s.locationName || s.binLocation || '').trim();
      results.push({
        key: String(s.id || s._id || `inv-${dedupKey}-${idx}`),
        code,
        name,
        revision,
        description: loc ? `Store: ${loc}` : String(s.category || '').trim(),
        uom: String(s.baseUom || s.uom || 'Nos').trim(),
        hsn: String(s.hsnCode || s.hsnSac || '84799090').trim(),
        rate: Number(s.unitRate || s.standardRate || s.pricePerUnit || 0),
        stockQty: stockVal,
        type: 'STORE'
      });
    });

    // 2. Design FG / Master Items (Fallback / additional catalog items)
    boItems.forEach((b: any, idx: number) => {
      const code = String(b.itemCode || b.name || `ITEM-${idx + 1}`).trim();
      const name = String(b.name || b.itemCode || `Item ${idx + 1}`).trim();
      const revision = String(b.revision || b.revisionNumber || '').trim();
      const dedupKey = `${code.toUpperCase()}__${revision.toUpperCase()}`;
      if (seen.has(dedupKey)) return;
      seen.add(dedupKey);

      const descParts = [
        b.make ? `Make: ${b.make}` : '',
        b.modelNumber ? `Model: ${b.modelNumber}` : '',
        b.description || ''
      ].filter(Boolean);
      results.push({
        key: String(b.id || b._id || `fg-${dedupKey}-${idx}`),
        code,
        name,
        revision,
        description: descParts.join(' • '),
        uom: String(b.uom || 'Nos').trim(),
        hsn: String(b.hsnCode || b.hsnSac || '84799090').trim(),
        rate: Number(b.standardCost || b.agreedRate || b.standardRate || 0),
        stockQty: null,
        type: String(b.classification || b.categoryName || 'MASTER').trim()
      });
    });

    return results;
  }, [storeItems, boItems]);

  const storeSelectOptions = useMemo(() => {
    return availableMasterItems.map((m) => ({
      value: m.key,
      label: `${m.name}${m.revision ? ` (${m.revision})` : ''}${m.stockQty !== null ? ` — Stock: ${m.stockQty} ${m.uom}` : ''}`,
      group: m.type === 'STORE' ? 'Store Inventory' : 'Master Catalog'
    }));
  }, [availableMasterItems]);

  const handleSelectStoreItemForRow = (rowId: string, selectedKey: string) => {
    if (selectedKey === '__CUSTOM__') {
      setCustomRowIds((prev) => ({ ...prev, [rowId]: true }));
      return;
    }
    const found = availableMasterItems.find((m) => m.key === selectedKey);
    if (!found) return;
    setCustomRowIds((prev) => ({ ...prev, [rowId]: false }));
    setLineItems((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const qty = row.quantity || 1;
        const rate = found.rate || row.rate || 0;
        return {
          ...row,
          itemCode: found.code,
          itemName: found.name,
          revision: found.revision || '',
          description: found.description || '',
          hsnCode: found.hsn || row.hsnCode || '84799090',
          uom: found.uom || row.uom || 'Nos',
          rate,
          amount: Math.round(qty * rate * 100) / 100
        };
      })
    );
  };

  const handleQuickAddByKey = (selectedKey: string) => {
    if (!selectedKey) return;
    const found = availableMasterItems.find((m) => m.key === selectedKey);
    if (!found) return;

    const newRow: PoLineItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemCode: found.code,
      itemName: found.name,
      revision: found.revision || '',
      description: found.description || '',
      hsnCode: found.hsn || '84799090',
      count: 0,
      uom: found.uom || 'Nos',
      quantity: 1,
      rate: found.rate || 0,
      amount: found.rate || 0
    };

    setLineItems((prev) => {
      if (prev.length === 1 && !prev[0].itemName.trim() && !prev[0].itemCode.trim()) {
        return [newRow];
      }
      return [...prev, newRow];
    });
  };

  // Filtered rows for in-table search
  const visibleLineItems = useMemo(() => {
    if (!itemSearchFilter.trim()) return lineItems;
    const q = itemSearchFilter.toLowerCase();
    return lineItems.filter(
      (item) =>
        item.itemCode.toLowerCase().includes(q) ||
        item.itemName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.hsnCode.toLowerCase().includes(q)
    );
  }, [lineItems, itemSearchFilter]);

  // Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!poNumber.trim()) {
      dispatch(addToast({ type: 'warning', message: 'Please enter a valid Outward PO Number.' }));
      return;
    }
    if (isDuplicatePoNumber) {
      dispatch(addToast({ type: 'error', message: `PO Number "${poNumber}" already exists. Please choose a unique number.` }));
      return;
    }
    if (!selectedVendorId) {
      dispatch(addToast({ type: 'warning', message: 'Please select an approved Vendor / Supplier.' }));
      return;
    }

    const validItems = lineItems.filter((i) => i.itemName.trim() || i.itemCode.trim());
    if (validItems.length === 0) {
      dispatch(addToast({ type: 'warning', message: 'Please add at least one line item with a name or code.' }));
      return;
    }

    try {
      const payload = {
        poNumber: poNumber.trim().toUpperCase(),
        poType,
        poDate,
        deliveryDate,
        projectId: selectedProjectId || 'GENERAL-STOCK',
        vendorId: selectedVendorId,
        vendorCode: selectedVendor?.vendorCode || '',
        vendorName: selectedVendor?.name || '',
        freightTransportMode,
        freightAmount: Number(freightCharges) || 0,
        freightTaxable,
        packagingType,
        packagingAmount: Number(packagingCharges) || 0,
        packagingTaxable,
        taxType,
        gstRate,
        roundOffEnabled,
        paymentTerms,
        deliveryPlant,
        deliverySchedule,
        notes: remarks,
        quotationId: initialQuotationId || undefined,
        quotationNumber: initialQuotationNumber || undefined,
        currency: 'INR',
        exchangeRate: 1.0,
        items: validItems.map((item) => ({
          itemCode: item.itemCode || item.itemName,
          itemName: item.itemName || item.itemCode,
          revision: item.revision || '',
          description: item.description,
          itemType: poType,
          hsnCode: item.hsnCode,
          count: item.count,
          uom: item.uom,
          quantity: item.quantity,
          rate: item.rate,
          taxRate: gstRate,
          amount: item.amount
        }))
      };

      if (isEditMode) {
        const result: any = await updatePurchaseOrder({
          id: editingPo.id || editingPo._id,
          ...payload
        }).unwrap();

        dispatch(
          addToast({
            type: 'success',
            message: `All set! Outward PO ${result?.purchaseOrder?.poNumber || poNumber} updated successfully.`
          })
        );
      } else {
        const result: any = await createPurchaseOrder(payload).unwrap();

        dispatch(
          addToast({
            type: 'success',
            message: `All set! Outward PO ${result?.purchaseOrder?.poNumber || poNumber} released successfully.`
          })
        );

        if (onPoCreated) {
          onPoCreated(result?.purchaseOrder);
        }
      }
      onClose();
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || err?.message || (isEditMode ? 'We could not update this Outward PO right now. Please try again.' : 'We could not create this Outward PO right now. Please try again.')
        })
      );
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-[96vw] xl:max-w-[1600px] 2xl:max-w-[1760px] max-h-[95vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Crisp White Header with Amber Accent Stripe */}
        <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
              <IndianRupee size={18} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                {isEditMode ? `Edit Outward Purchase Order — ${editingPo?.poNumber}` : 'Create Outward Purchase Order'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 pb-48">
          {/* Section 1: Order Particulars & Header Details */}
          <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-900 pb-2.5 border-b border-slate-200/80">
              <FileText size={14} className="text-orange-500" />
              <span>Order Particulars</span>
            </div>

            {/* Row 1: PO Number, PO Date, Delivery Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Outward PO Number */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Outward PO Number <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={poNumber}
                    onChange={(e) => setPoNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. PO-2026-0001"
                    className={`w-full px-3.5 py-2.5 text-xs font-mono font-bold rounded-xl border transition-all ${
                      isDuplicatePoNumber
                        ? 'border-red-400 bg-red-50/60 text-red-950 focus:border-red-500'
                        : 'border-slate-200 bg-white text-slate-900 focus:border-orange-500'
                    }`}
                  />
                  {isDuplicatePoNumber && (
                    <div className="flex items-center gap-1 text-[11px] font-medium text-red-600 mt-1.5">
                      <AlertCircle size={12} />
                      <span>PO Number already in use</span>
                    </div>
                  )}
                </div>
              </div>

              {/* PO Date */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  PO Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={poDate}
                  onChange={(e) => setPoDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-900 focus:border-orange-500"
                />
              </div>

              {/* Delivery Date */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Delivery Date
                </label>
                <input
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  min={poDate || undefined}
                  className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-900 focus:border-orange-500"
                />
              </div>
            </div>

            {/* Row 2: Vendor / Supplier & Linked Work Order */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Vendor / Supplier */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Vendor / Supplier <span className="text-red-500">*</span>
                </label>
                <SmartSelect
                  value={selectedVendorId}
                  onChange={(e) => setSelectedVendorId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-900 focus:border-orange-500"
                >
                  <option value="">Select Vendor / Supplier...</option>
                  {vendors.map((v: any) => (
                    <option key={v.id || v._id} value={v.id || v._id}>
                      {v.vendorCode ? `[${v.vendorCode}] ` : ''}
                      {v.name}
                    </option>
                  ))}
                </SmartSelect>
                {selectedVendor && (
                  <div className="text-[11px] text-slate-500 font-medium mt-1.5 truncate">
                    GSTIN: {selectedVendor.gstin || 'Unregistered'} • {selectedVendor.city || selectedVendor.paymentTerm || 'Standard'}
                  </div>
                )}
              </div>

              {/* Linked Work Order / Project */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Linked Work Order (Optional)
                </label>
                <SmartSelect
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-mono font-bold rounded-xl border border-slate-200 bg-white text-slate-900 focus:border-orange-500"
                >
                  <option value="">None (General Store / Inventory Stock)</option>
                  {projects.map((p: any) => (
                    <option key={p.id || p.projectId} value={p.projectId || p.id}>
                      {p.projectId} — {p.customerName || p.title || 'Work Order'}
                    </option>
                  ))}
                </SmartSelect>
              </div>
            </div>
          </div>

          {/* Section 2: Line Items Table */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs">
            {/* Line Items Header + Clean Search & Select Item Bar */}
            <div className="bg-slate-50/80 px-5 py-4 border-b border-slate-200 rounded-t-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 shrink-0">
                <Package size={15} className="text-orange-500" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  Line Items
                </span>
                <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 font-bold text-[11px]">
                  {lineItems.length}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:justify-end">
                {/* Portal-Based Store Inventory Searchable Dropdown (Never Clipped) */}
                <div className="w-full sm:w-80 lg:w-96">
                  <SmartSelect
                    value=""
                    onChange={(e) => handleQuickAddByKey(e.target.value)}
                    placeholder={`Quick Add from Store Inventory (${availableMasterItems.length})...`}
                    searchPlaceholder="Search Store Inventory by name, code, rev..."
                    className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl border border-orange-200 bg-white text-slate-800 focus:border-orange-500"
                    options={storeSelectOptions}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleAddItemRow}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl text-orange-600 hover:text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-all shrink-0 cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Add Custom Row</span>
                </button>

                {lineItems.length > 2 && (
                  <div className="relative w-full sm:w-48">
                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Filter rows..."
                      value={itemSearchFilter}
                      onChange={(e) => setItemSearchFilter(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-orange-500"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-3 w-10 text-center">#</th>
                    <th className="py-3 px-3 min-w-[280px]">Item Name <span className="text-red-500 font-bold">*</span></th>
                    <th className="py-3 px-3 w-28">Rev</th>
                    <th className="py-3 px-3 w-32">HSN / SAC</th>
                    <th className="py-3 px-3 w-28">UOM <span className="text-red-500 font-bold">*</span></th>
                    <th className="py-3 px-3 w-28">Quantity <span className="text-red-500 font-bold">*</span></th>
                    <th className="py-3 px-3 w-32">Rate (₹) <span className="text-red-500 font-bold">*</span></th>
                    <th className="py-3 px-3 w-20 text-center">GST %</th>
                    <th className="py-3 px-3 w-36 text-right">Amount (₹)</th>
                    <th className="py-3 px-3 w-12 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {visibleLineItems.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 text-center font-mono font-medium text-slate-400">
                        {idx + 1}
                      </td>

                      {/* Item Name — Searchable Store Inventory Dropdown (Portal, Never Clipped) + Custom Toggle */}
                      <td className="py-3 px-3">
                        {(() => {
                          const matchedStore = availableMasterItems.find(
                            (m) =>
                              (item.itemCode &&
                                m.code.toUpperCase() === item.itemCode.toUpperCase() &&
                                (!item.revision || m.revision.toUpperCase() === item.revision.toUpperCase())) ||
                              (item.itemName && m.name.toLowerCase() === item.itemName.toLowerCase())
                          );
                          const isCustomMode =
                            Boolean(customRowIds[item.id]) || (Boolean(item.itemName.trim()) && !matchedStore);

                          if (isCustomMode) {
                            return (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  placeholder="Type custom item name..."
                                  value={item.itemName}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setLineItems((prev) =>
                                      prev.map((row) =>
                                        row.id === item.id
                                          ? {
                                              ...row,
                                              itemName: val,
                                              itemCode: !row.itemCode || row.itemCode === row.itemName ? val : row.itemCode
                                            }
                                          : row
                                      )
                                    );
                                  }}
                                  className={`flex-1 px-3 py-2 text-xs font-semibold rounded-xl border bg-white focus:outline-hidden focus:border-orange-500 ${
                                    !item.itemName.trim() ? 'border-slate-200 border-l-2 border-l-red-400' : 'border-slate-200'
                                  }`}
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCustomRowIds((prev) => ({ ...prev, [item.id]: false }));
                                    setLineItems((prev) =>
                                      prev.map((row) =>
                                        row.id === item.id ? { ...row, itemName: '', itemCode: '' } : row
                                      )
                                    );
                                  }}
                                  title="Switch to Store Inventory dropdown"
                                  className="px-2 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-orange-50 hover:border-orange-200 text-[10px] font-bold text-slate-600 hover:text-orange-700 shrink-0 cursor-pointer"
                                >
                                  List
                                </button>
                              </div>
                            );
                          }

                          return (
                            <SmartSelect
                              value={matchedStore?.key || ''}
                              onChange={(e) => handleSelectStoreItemForRow(item.id, e.target.value)}
                              placeholder="Select from Store Inventory..."
                              searchPlaceholder="Search Store Inventory by name, code, rev..."
                              className={`w-full px-3 py-2 text-xs font-semibold rounded-xl border bg-white focus:border-orange-500 ${
                                !item.itemName.trim() ? 'border-slate-200 border-l-2 border-l-red-400' : 'border-slate-200'
                              }`}
                              options={[
                                ...storeSelectOptions,
                                { value: '__CUSTOM__', label: '+ Type Custom Item Name...', group: 'Custom' }
                              ]}
                            />
                          );
                        })()}
                      </td>

                      {/* Revision */}
                      <td className="py-3 px-3">
                        <input
                          type="text"
                          placeholder="Rev"
                          value={item.revision || ''}
                          onChange={(e) => handleUpdateItem(item.id, 'revision', e.target.value)}
                          className="w-full px-2.5 py-2 text-xs font-mono font-bold text-amber-800 bg-amber-50/60 rounded-xl border border-amber-200 focus:outline-hidden focus:border-orange-500"
                        />
                      </td>

                      {/* HSN / SAC */}
                      <td className="py-3 px-3">
                        <input
                          type="text"
                          value={item.hsnCode}
                          onChange={(e) => handleUpdateItem(item.id, 'hsnCode', e.target.value)}
                          className="w-full px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-orange-500"
                        />
                      </td>

                      {/* UOM */}
                      <td className="py-3 px-3">
                        <SmartSelect
                          value={item.uom}
                          onChange={(e) => handleUpdateItem(item.id, 'uom', e.target.value)}
                          className="w-full px-2.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white focus:border-orange-500"
                        >
                          {COMMON_UOMS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </SmartSelect>
                      </td>

                      {/* Quantity */}
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={item.quantity}
                          onChange={(e) => handleUpdateItem(item.id, 'quantity', Number(e.target.value) || 0)}
                          className="w-full px-2.5 py-2 text-xs font-mono font-semibold rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-orange-500"
                        />
                      </td>

                      {/* Rate (₹) */}
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={item.rate}
                          onChange={(e) => handleUpdateItem(item.id, 'rate', Number(e.target.value) || 0)}
                          className="w-full px-2.5 py-2 text-xs font-mono font-semibold text-slate-900 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-orange-500"
                        />
                      </td>

                      {/* GST Tax Rate */}
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center px-2 py-1 rounded-lg font-mono text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          {gstRate}%
                        </span>
                      </td>

                      {/* Amount (₹) */}
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        {formatINR(item.amount)}
                      </td>

                      {/* Action */}
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveItemRow(item.id)}
                          className="text-slate-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Bottom Add Row Bar */}
            <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-200 rounded-b-2xl flex items-center justify-between">
              <button
                type="button"
                onClick={handleAddItemRow}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl text-orange-600 hover:text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-all cursor-pointer"
              >
                <Plus size={14} />
                <span>Add Custom Item</span>
              </button>

              <div className="text-xs text-slate-500 font-semibold">
                Items Subtotal:{' '}
                <span className="font-mono font-bold text-slate-900 ml-1">
                  {formatINR(calculations.itemsSubtotal)}
                </span>
              </div>
            </div>
          </div>

          {/* Section 3: Dual Column - Logistics / Packaging & Taxes / Grand Total */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Card: LOGISTICS, PACKAGING & NOTES */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-900 pb-2.5 border-b border-slate-200/80">
                <Truck size={14} className="text-orange-500" />
                <span>Logistics, Packaging &amp; Notes</span>
              </div>

              {/* Freight Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                    Freight / Transport Mode
                  </label>
                  <input
                    type="text"
                    value={freightTransportMode}
                    onChange={(e) => setFreightTransportMode(e.target.value)}
                    placeholder="e.g. Road Freight"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:border-orange-500"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Freight Charges (₹)
                    </label>
                    <label className="flex items-center gap-1 text-[10px] font-semibold text-sky-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={freightTaxable}
                        onChange={(e) => setFreightTaxable(e.target.checked)}
                        className="rounded text-orange-500 focus:ring-0"
                      />
                      <span>Taxable (+18% GST)</span>
                    </label>
                  </div>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={freightCharges}
                    onChange={(e) => setFreightCharges(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs font-mono font-semibold rounded-xl border border-slate-200 bg-white focus:border-orange-500"
                  />
                </div>
              </div>

              {/* Packaging Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                    Packaging Type
                  </label>
                  <input
                    type="text"
                    value={packagingType}
                    onChange={(e) => setPackagingType(e.target.value)}
                    placeholder="e.g. Standard Packaging"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:border-orange-500"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Packaging Charges (₹)
                    </label>
                    <label className="flex items-center gap-1 text-[10px] font-semibold text-amber-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={packagingTaxable}
                        onChange={(e) => setPackagingTaxable(e.target.checked)}
                        className="rounded text-orange-500 focus:ring-0"
                      />
                      <span>Taxable (+18% GST)</span>
                    </label>
                  </div>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={packagingCharges}
                    onChange={(e) => setPackagingCharges(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs font-mono font-semibold rounded-xl border border-slate-200 bg-white focus:border-orange-500"
                  />
                </div>
              </div>

              {/* Payment Terms */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                  Payment Terms
                </label>
                <input
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  placeholder="e.g. 30 Days Net"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:border-orange-500"
                />
              </div>

              {/* Remarks */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                  Terms &amp; Conditions / Remarks
                </label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Payment terms, delivery schedule, test certificates required..."
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-orange-500"
                />
              </div>
            </div>

            {/* Right Card: CONSOLIDATED GST & GRAND TOTAL */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-900 pb-2.5 border-b border-slate-200/80">
                  <IndianRupee size={14} className="text-orange-500" />
                  <span>Consolidated GST &amp; Grand Total</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                      GST Tax Type
                    </label>
                    <SmartSelect
                      value={taxType}
                      onChange={(e) => setTaxType(e.target.value as any)}
                      className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white focus:border-orange-500"
                    >
                      <option value="INTRA_STATE">Intra-State (CGST + SGST)</option>
                      <option value="INTER_STATE">Inter-State (IGST)</option>
                    </SmartSelect>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                      GST Tax Rate (%)
                    </label>
                    <SmartSelect
                      value={gstRate}
                      onChange={(e) => setGstRate(Number(e.target.value) || 0)}
                      className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white focus:border-orange-500"
                    >
                      <option value={18}>18% GST (Standard)</option>
                      <option value={12}>12% GST</option>
                      <option value={5}>5% GST</option>
                      <option value={28}>28% GST</option>
                      <option value={0}>0% GST (Exempted)</option>
                    </SmartSelect>
                  </div>
                </div>

                {/* Calculation Rows */}
                <div className="mt-4 space-y-1.5 pt-3 border-t border-slate-200 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Items Subtotal:</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatINR(calculations.itemsSubtotal)}
                    </span>
                  </div>

                  {calculations.freight > 0 && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Freight Charges:</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {formatINR(calculations.freight)}
                      </span>
                    </div>
                  )}

                  {calculations.packaging > 0 && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Packaging Charges:</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {formatINR(calculations.packaging)}
                      </span>
                    </div>
                  )}

                  {taxType === 'INTRA_STATE' ? (
                    <>
                      <div className="flex items-center justify-between text-slate-600">
                        <span>CGST ({gstRate / 2}% on Taxable Base):</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatINR(calculations.cgstAmount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-slate-600">
                        <span>SGST ({gstRate / 2}% on Taxable Base):</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatINR(calculations.sgstAmount)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>IGST ({gstRate}% on Taxable Base):</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {formatINR(calculations.igstAmount)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={roundOffEnabled}
                        onChange={(e) => setRoundOffEnabled(e.target.checked)}
                        className="rounded text-orange-500 focus:ring-0"
                      />
                      <span>Round Off Total</span>
                    </label>
                    {roundOffEnabled && (
                      <span className="font-mono text-xs text-slate-500">
                        {calculations.roundOff >= 0 ? `+${calculations.roundOff.toFixed(2)}` : calculations.roundOff.toFixed(2)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Grand Total Display */}
              <div className="p-3.5 bg-orange-50 border border-orange-200/80 rounded-xl flex items-center justify-between mt-4">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-orange-950">
                    Grand Total (Incl. GST)
                  </div>
                  <div className="text-[11px] text-orange-700 font-medium">
                    Currency: INR (₹)
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-mono font-extrabold text-orange-600">
                  {formatINR(calculations.grandTotal)}
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* Sticky Action Footer Bar */}
        <div className="bg-white border-t border-slate-200 px-6 py-3.5 flex items-center justify-between shrink-0 shadow-lg">
          <div className="text-xs text-slate-500 font-medium flex items-center gap-2">
            <span>{lineItems.length} line items</span>
            {selectedVendor && (
              <>
                <span>•</span>
                <span className="font-semibold text-slate-800">{selectedVendor.name}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-bold rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || isDuplicatePoNumber}
              className="px-6 py-2.5 text-xs font-bold rounded-xl text-white bg-orange-500 hover:bg-orange-600 active:bg-orange-700 transition-all shadow-xs shadow-orange-500/20 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>{isEditMode ? 'Updating PO...' : 'Releasing PO...'}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} />
                  <span>{isEditMode ? 'Update Outward PO' : 'Create & Release Outward PO'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
