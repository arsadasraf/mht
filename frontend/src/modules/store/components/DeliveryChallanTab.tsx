'use client';

import React, { useState, useMemo } from 'react';
import {
  Truck,
  Plus,
  Search,
  RotateCcw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Printer,
  Eye,
  X,
  Trash2,
  PackageCheck,
  Building2,
  Calendar,
  FileText,
  UserCheck
} from 'lucide-react';
import { useAppDispatch } from '../../../store/hooks';
import { addToast } from '../../../store/uiSlice';
import DeliveryChallanModal from './modals/DeliveryChallanModal';
import ExcelColumnFilter, { DistinctValueItem } from '../../../components/ui/ExcelColumnFilter';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import {
  useGetDeliveryChallansQuery,
  useMarkDcReturnedMutation,
  useDeleteDeliveryChallanMutation,
  useGetStoreConfigQuery
} from '../api/storeApi';

type DcTypeFilter = 'ALL' | 'RETURNABLE' | 'NON_RETURNABLE';

const PURPOSE_LABELS: Record<string, string> = {
  EXTERNAL_JOBWORK: 'External Jobwork / Machining',
  SURFACE_TREATMENT: 'Heat Treatment / Anodizing / Plating',
  CALIBRATION_TESTING: 'Instrument Calibration / Testing',
  VENDOR_REWORK: 'Vendor Rework / Warranty Repair',
  CUSTOMER_TRIAL: 'Customer Trial / Demonstration',
  SCRAP_DISPOSAL: 'Scrap Metal Disposal',
  OTHER: 'Other Plant Movement'
};

export default function DeliveryChallanTab() {
  const dispatch = useAppDispatch();

  // Real Database Queries & Mutations
  const { data: dcData, isLoading, refetch } = useGetDeliveryChallansQuery({});
  const { data: storeConfigData } = useGetStoreConfigQuery({});
  const [markDcReturned, { isLoading: isReturning }] = useMarkDcReturnedMutation();
  const [deleteDeliveryChallan, { isLoading: isDeleting }] = useDeleteDeliveryChallanMutation();

  const challans: any[] = useMemo(() => dcData?.challans || [], [dcData]);
  const companyProfile = useMemo(() => storeConfigData?.config?.companyProfile || {}, [storeConfigData]);

  // Filters & UI State
  const [activeFilter, setActiveFilter] = useState<DcTypeFilter>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Column filter states
  const [consigneeFilter, setConsigneeFilter] = useState<string[] | null>(null);
  const [statusFilter, setStatusFilter] = useState<string[] | null>(null);
  const [stockFilter, setStockFilter] = useState<string[] | null>(null);
  const [sortField, setSortField] = useState<string>('challanDate');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Preview, Return & Delete Modals
  const [selectedDcForPreview, setSelectedDcForPreview] = useState<any | null>(null);
  const [dcForReturn, setDcForReturn] = useState<any | null>(null);
  const [returnQuantities, setReturnQuantities] = useState<Record<number, number>>({});
  const [returnNotes, setReturnNotes] = useState('');
  const [dcToDelete, setDcToDelete] = useState<any | null>(null);

  const formatDate = (dateStr?: string | Date | null) => {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return String(dateStr);
    }
  };

  const formatDateTime = (dateStr?: string | Date | null) => {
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
      return String(dateStr);
    }
  };

  const numberToIndianWords = (num: number): string => {
    const a = [
      '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
      'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
    ];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const n = Math.round(Number(num) || 0);
    if (n === 0) return 'Zero Rupees Only';
    const inWords = (val: number): string => {
      if (val < 20) return a[val];
      if (val < 100) return `${b[Math.floor(val / 10)]}${val % 10 ? ' ' + a[val % 10] : ''}`;
      return `${a[Math.floor(val / 100)]} Hundred${val % 100 ? ' ' + inWords(val % 100) : ''}`;
    };
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n % 10000000) / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const hundred = Math.floor((n % 1000) / 100);
    const rest = n % 100;
    let out = '';
    if (crore) out += `${inWords(crore)} Crore `;
    if (lakh) out += `${inWords(lakh)} Lakh `;
    if (thousand) out += `${inWords(thousand)} Thousand `;
    if (hundred) out += `${inWords(hundred)} Hundred `;
    if (rest) out += `${out ? 'and ' : ''}${inWords(rest)} `;
    return `${out.trim()} Rupees Only`;
  };

  // Official A4 Delivery Challan PDF / Print Generator
  const handlePrintDeliveryChallan = (dc: any) => {
    if (!dc) return;
    const items: any[] = Array.isArray(dc.items) ? dc.items : [];
    const totalVal = Number(dc.totalValueINR || 0);
    const isReturnable = dc.dcType === 'RETURNABLE';
    const bannerTitle = isReturnable
      ? 'DELIVERY CHALLAN — RETURNABLE (RDC)'
      : 'DELIVERY CHALLAN — NON-RETURNABLE (NRDC)';
    const purposeText = PURPOSE_LABELS[dc.purpose] || dc.purpose || 'Job Work / Movement';

    const itemsRowsHtml = items
      .map((item: any, idx: number) => {
        const qty = Number(item.qty ?? item.quantity ?? 0);
        const rate = Number(item.unitValueINR ?? item.rate ?? 0);
        const lineTotal = Number(item.lineTotalINR ?? qty * rate);
        const itemName = String(item.itemName || item.itemCode || 'Item').trim();
        const desc = String(item.description || '').trim();
        return `
          <tr style="border-bottom: 1px solid #cbd5e1; vertical-align: top;">
            <td style="padding: 6px 7px; text-align: center; font-family: monospace; color: #475569; border-right: 1px solid #0f172a;">${idx + 1}</td>
            <td style="padding: 6px 7px; font-weight: bold; color: #0f172a; border-right: 1px solid #0f172a;">${itemName}</td>
            <td style="padding: 6px 7px; color: #334155; border-right: 1px solid #0f172a;">${desc || '—'}</td>
            <td style="padding: 6px 7px; text-align: center; font-family: monospace; border-right: 1px solid #0f172a;">${item.hsn || '—'}</td>
            <td style="padding: 6px 7px; text-align: center; font-weight: 600; border-right: 1px solid #0f172a;">${item.uom || 'Nos'}</td>
            <td style="padding: 6px 7px; text-align: right; font-family: monospace; font-weight: bold; border-right: 1px solid #0f172a;">${qty}</td>
            <td style="padding: 6px 7px; text-align: right; font-family: monospace; border-right: 1px solid #0f172a;">${rate.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
            <td style="padding: 6px 7px; text-align: right; font-family: monospace; font-weight: bold;">${lineTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          </tr>
        `;
      })
      .join('');

    const fullHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>DC_${dc.dcNumber || dc.challanNumber || 'Document'}</title>
          <style>
            @page { size: A4 portrait; margin: 7mm; }
            html, body {
              margin: 0 !important; padding: 0 !important; background: #ffffff !important;
              -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              color: #0f172a; font-size: 11px; line-height: 1.35;
            }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            table { border-collapse: collapse; width: 100%; }
          </style>
        </head>
        <body>
          <div style="width: 100%; max-width: 198mm; margin: 0 auto; border: 1.5px solid #0f172a; padding: 18px; min-height: 1020px; display: flex; flex-direction: column; justify-content: space-between;">
            <div>
              <!-- 1. Official Corporate Letterhead -->
              <div style="display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 12px; border-bottom: 2px solid #0f172a;">
                <div>
                  <div style="display: flex; align-items: center; gap: 10px;">
                    ${companyProfile.logoUrl && !String(companyProfile.logoUrl).includes('/branding/') ? `<img src="${companyProfile.logoUrl}" alt="Company Logo" style="height: 46px; width: auto; object-fit: contain;" />` : ''}
                    ${companyProfile.iconUrl && !String(companyProfile.iconUrl).includes('/branding/') ? `<img src="${companyProfile.iconUrl}" alt="Company Icon" style="height: 36px; width: 36px; object-fit: contain;" />` : ''}
                  </div>
                  <div style="font-size: 11px; font-weight: bold; color: #ea580c; font-style: italic; margin-top: 5px;">
                    ${companyProfile.tagline || 'House of Innovations.....'}
                  </div>
                </div>
                <div style="text-align: right; font-size: 10px; color: #334155; max-width: 380px;">
                  <div style="font-size: 13px; font-weight: 900; color: #0f172a; text-transform: uppercase;">
                    ${companyProfile.legalEntityName || 'Machine House - Winding Technologies Pvt Ltd'}
                  </div>
                  ${companyProfile.registeredOffice ? `<div style="margin-top: 2px;">${companyProfile.registeredOffice}</div>` : ''}
                  ${companyProfile.unit1Plant ? `<div><strong>Plant:</strong> ${companyProfile.unit1Plant}</div>` : ''}
                  <div style="font-family: monospace; font-weight: bold; color: #0f172a; margin-top: 2px;">
                    GSTIN: ${companyProfile.gstin || '—'} ${companyProfile.pan ? `• PAN: ${companyProfile.pan}` : ''}
                  </div>
                  <div style="color: #475569;">
                    ${companyProfile.storeEmail || companyProfile.billingEmail || ''} ${companyProfile.phone ? `• Phone: ${companyProfile.phone}` : ''}
                  </div>
                </div>
              </div>

              <!-- 2. Safety Orange Banner -->
              <div style="background-color: #FF6A00; color: #ffffff; padding: 6px 12px; display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #0f172a; border-bottom: 1px solid #0f172a; margin-top: 10px;">
                <div style="font-weight: 900; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em;">
                  ${bannerTitle}
                </div>
                <div style="font-family: monospace; font-weight: bold; font-size: 12px;">
                  DC NO: ${dc.dcNumber || dc.challanNumber}
                </div>
              </div>
              <div style="text-align: center; font-size: 9.5px; font-weight: 700; color: #475569; padding: 4px 0 10px; text-transform: uppercase; letter-spacing: 0.05em;">
                NOT FOR SALE — ISSUED UNDER RULE 55 OF CGST RULES FOR MATERIAL MOVEMENT / JOB WORK ONLY
              </div>

              <!-- 3. Consignee & Challan Particulars -->
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px;">
                <div style="border: 1px solid #0f172a; padding: 10px;">
                  <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #475569; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-bottom: 6px;">
                    Consignee / ${dc.consigneeType === 'CUSTOMER' ? 'Customer' : 'Vendor'} Details
                  </div>
                  <div style="font-size: 12px; font-weight: bold; color: #0f172a;">
                    ${dc.vendorName || dc.consigneeName || '—'}
                  </div>
                  ${dc.vendorCode ? `<div style="font-family: monospace; font-size: 10px; color: #475569;">Code: ${dc.vendorCode}</div>` : ''}
                  <div style="color: #334155; margin: 4px 0;">${dc.vendorAddress || dc.consigneeAddress || '—'}</div>
                  <div style="font-family: monospace; margin-top: 4px;"><strong>GSTIN:</strong> ${dc.vendorGstin || dc.gstin || 'Unregistered / N/A'}</div>
                </div>

                <div style="border: 1px solid #0f172a; padding: 10px;">
                  <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #475569; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-bottom: 6px;">
                    Challan &amp; Dispatch Particulars
                  </div>
                  <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
                    <span style="color: #475569;">Challan Date:</span>
                    <span style="font-family: monospace; font-weight: bold;">${formatDate(dc.challanDate || dc.createdAt)}</span>
                  </div>
                  <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
                    <span style="color: #475569;">Work Order Ref:</span>
                    <span style="font-family: monospace; font-weight: bold; color: #c2410c;">${dc.projectId || 'GENERAL-STORE'}</span>
                  </div>
                  <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
                    <span style="color: #475569;">Purpose:</span>
                    <span style="font-weight: 600;">${purposeText}</span>
                  </div>
                  ${
                    isReturnable
                      ? `<div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
                          <span style="color: #475569;">Expected Return:</span>
                          <span style="font-family: monospace; font-weight: bold; color: #b45309;">${formatDate(dc.expectedReturnDate)}</span>
                        </div>`
                      : ''
                  }
                  <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
                    <span style="color: #475569;">Transporter / Vehicle:</span>
                    <span style="font-family: monospace;">${[dc.transporterName, dc.vehicleNumber].filter(Boolean).join(' • ') || '—'}</span>
                  </div>
                  ${
                    dc.eWayBillNumber
                      ? `<div style="display: flex; justify-content: space-between;">
                          <span style="color: #475569;">E-Way Bill #:</span>
                          <span style="font-family: monospace; font-weight: bold;">${dc.eWayBillNumber}</span>
                        </div>`
                      : ''
                  }
                </div>
              </div>

              <!-- 4. Line Items Table -->
              <div style="border: 1px solid #0f172a; margin-bottom: 12px;">
                <table>
                  <thead>
                    <tr style="background: #f1f5f9; border-bottom: 1px solid #0f172a; font-size: 10px; text-transform: uppercase; font-weight: bold;">
                      <th style="padding: 6px 4px; width: 28px; text-align: center; border-right: 1px solid #0f172a;">#</th>
                      <th style="padding: 6px; width: 165px; border-right: 1px solid #0f172a;">Item Name</th>
                      <th style="padding: 6px; border-right: 1px solid #0f172a;">Description / Process</th>
                      <th style="padding: 6px; width: 65px; text-align: center; border-right: 1px solid #0f172a;">HSN</th>
                      <th style="padding: 6px; width: 48px; text-align: center; border-right: 1px solid #0f172a;">UOM</th>
                      <th style="padding: 6px; width: 52px; text-align: right; border-right: 1px solid #0f172a;">Qty</th>
                      <th style="padding: 6px; width: 78px; text-align: right; border-right: 1px solid #0f172a;">Rate (₹)</th>
                      <th style="padding: 6px; width: 88px; text-align: right;">Value (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${itemsRowsHtml}
                  </tbody>
                </table>
              </div>

              <!-- 5. Declared Value & Remarks -->
              <div style="display: grid; grid-template-columns: 7fr 5fr; gap: 12px; margin-bottom: 12px;">
                <div>
                  <div style="border: 1px solid #0f172a; padding: 8px; background: #f8fafc;">
                    <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #475569;">Declared Approximate Value in Words:</div>
                    <div style="font-weight: bold; font-style: italic; color: #0f172a; margin-top: 3px;">${numberToIndianWords(totalVal)}</div>
                  </div>
                  ${
                    dc.notes
                      ? `<div style="border: 1px solid #0f172a; padding: 8px; font-size: 10px; margin-top: 8px;"><strong>Remarks / Instructions:</strong> ${dc.notes}</div>`
                      : ''
                  }
                </div>
                <div style="border: 1px solid #0f172a; display: flex; flex-direction: column; justify-content: space-between;">
                  <div style="display: flex; justify-content: space-between; padding: 6px 10px; border-bottom: 1px solid #e2e8f0;">
                    <span style="color: #475569;">Total Line Items:</span>
                    <span style="font-family: monospace; font-weight: bold;">${items.length}</span>
                  </div>
                  <div style="display: flex; justify-content: space-between; padding: 6px 10px; border-bottom: 1px solid #e2e8f0;">
                    <span style="color: #475569;">Store Stock Impact:</span>
                    <span style="font-weight: bold;">${dc.stockDeducted ? 'Deducted from Stock' : 'No Stock Deduction'}</span>
                  </div>
                  <div style="display: flex; justify-content: space-between; padding: 8px 10px; background: #f1f5f9; border-top: 2px solid #0f172a;">
                    <span style="font-weight: 900; text-transform: uppercase;">Total Est. Value:</span>
                    <span style="font-family: monospace; font-weight: 900; font-size: 13px;">₹${totalVal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- 6. Dual Signatory Blocks -->
            <div style="border-top: 2px solid #0f172a; padding-top: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 20px; font-size: 11px;">
              <div>
                <div style="font-weight: 800; text-transform: uppercase; color: #475569; font-size: 10px;">Receiver&apos;s Acknowledgment</div>
                <div style="font-size: 9.5px; color: #64748b; margin-top: 3px;">Received above materials in good condition.</div>
                <div style="margin-top: 36px; border-top: 1px dashed #94a3b8; padding-top: 4px;">
                  <div style="font-weight: bold;">Receiver&apos;s Signature &amp; Stamp</div>
                  <div style="font-size: 10px; color: #64748b;">Date: ________________________</div>
                </div>
              </div>
              <div style="text-align: right;">
                <div style="font-weight: 900; text-transform: uppercase;">For ${companyProfile.legalEntityName || 'Machine House - Winding Technologies Pvt Ltd'}</div>
                <div style="margin-top: 42px; border-top: 1px dashed #94a3b8; padding-top: 4px;">
                  <div style="font-weight: bold;">Store In-Charge / Authorized Signatory</div>
                  <div style="font-size: 10px; color: #64748b;">Issued By: ${dc.createdByName || 'Store Officer'}</div>
                </div>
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
    if (!doc) return;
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

  // Open Partial / Full Return Modal
  const openReturnModal = (dc: any) => {
    const initQtys: Record<number, number> = {};
    (dc.items || []).forEach((it: any, idx: number) => {
      const remaining = Math.max(0, Number(it.qty || 0) - Number(it.returnedQty || 0));
      initQtys[idx] = remaining;
    });
    setReturnQuantities(initQtys);
    setReturnNotes('');
    setDcForReturn(dc);
  };

  const handleConfirmReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dcForReturn) return;

    const returnedItems = (dcForReturn.items || [])
      .map((it: any, idx: number) => ({
        index: idx,
        itemCode: it.itemCode,
        returnQty: Number(returnQuantities[idx] || 0)
      }))
      .filter((x: any) => x.returnQty > 0);

    if (returnedItems.length === 0) {
      dispatch(addToast({ type: 'warning', message: 'Please enter a return quantity greater than 0.' }));
      return;
    }

    try {
      const res: any = await markDcReturned({
        id: dcForReturn.id || dcForReturn._id,
        returnNotes: returnNotes.trim(),
        returnedItems
      }).unwrap();

      dispatch(
        addToast({
          type: 'success',
          message: res?.message || `All set! Return inward logged for ${dcForReturn.dcNumber}.`
        })
      );

      if (selectedDcForPreview && selectedDcForPreview.id === dcForReturn.id) {
        setSelectedDcForPreview(res?.challan || null);
      }
      setDcForReturn(null);
      refetch();
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || "We couldn't log this return right now. Please try again."
        })
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!dcToDelete) return;
    try {
      const res: any = await deleteDeliveryChallan(dcToDelete.id || dcToDelete._id).unwrap();
      dispatch(
        addToast({
          type: 'success',
          message: res?.message || `All set! Delivery Challan ${dcToDelete.dcNumber} removed.`
        })
      );
      if (selectedDcForPreview && selectedDcForPreview.id === dcToDelete.id) {
        setSelectedDcForPreview(null);
      }
      setDcToDelete(null);
      refetch();
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || "We couldn't delete this Delivery Challan right now."
        })
      );
    }
  };

  // Distinct values for ExcelColumnFilter
  const distinctConsignees: DistinctValueItem[] = useMemo(() => {
    const map = new Map<string, number>();
    challans.forEach((c) => {
      const name = c.vendorName || c.consigneeName || 'N/A';
      map.set(name, (map.get(name) || 0) + 1);
    });
    return Array.from(map.entries()).map(([value, count]) => ({ value, count }));
  }, [challans]);

  const distinctStatuses: DistinctValueItem[] = useMemo(() => {
    const map = new Map<string, number>();
    challans.forEach((c) => {
      const s = c.computedStatus || c.status || 'DISPATCHED';
      map.set(s, (map.get(s) || 0) + 1);
    });
    return Array.from(map.entries()).map(([value, count]) => ({ value, count }));
  }, [challans]);

  const distinctStockImpacts: DistinctValueItem[] = useMemo(() => {
    const map = new Map<string, number>();
    challans.forEach((c) => {
      const label = c.stockDeducted ? 'Stock Deducted' : 'No Stock Impact';
      map.set(label, (map.get(label) || 0) + 1);
    });
    return Array.from(map.entries()).map(([value, count]) => ({ value, count }));
  }, [challans]);

  // Filtered & Sorted Challans
  const filteredChallans = useMemo(() => {
    const list = challans.filter((c) => {
      if (activeFilter === 'RETURNABLE' && c.dcType !== 'RETURNABLE') return false;
      if (activeFilter === 'NON_RETURNABLE' && c.dcType !== 'NON_RETURNABLE') return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const num = String(c.dcNumber || c.challanNumber || '').toLowerCase();
        const party = String(c.vendorName || c.consigneeName || '').toLowerCase();
        const proj = String(c.projectId || '').toLowerCase();
        const veh = String(c.vehicleNumber || '').toLowerCase();
        if (!num.includes(q) && !party.includes(q) && !proj.includes(q) && !veh.includes(q)) {
          return false;
        }
      }

      if (consigneeFilter && consigneeFilter.length > 0) {
        if (!consigneeFilter.includes(c.vendorName || c.consigneeName || 'N/A')) return false;
      }
      if (statusFilter && statusFilter.length > 0) {
        if (!statusFilter.includes(c.computedStatus || c.status || 'DISPATCHED')) return false;
      }
      if (stockFilter && stockFilter.length > 0) {
        const label = c.stockDeducted ? 'Stock Deducted' : 'No Stock Impact';
        if (!stockFilter.includes(label)) return false;
      }

      return true;
    });

    list.sort((a, b) => {
      let valA = a[sortField] ?? '';
      let valB = b[sortField] ?? '';
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return list;
  }, [challans, activeFilter, searchTerm, consigneeFilter, statusFilter, stockFilter, sortField, sortDirection]);

  const handleResetFilters = () => {
    setSearchTerm('');
    setConsigneeFilter(null);
    setStatusFilter(null);
    setStockFilter(null);
  };

  const totalOutwardValueINR = useMemo(
    () => challans.reduce((sum, c) => sum + (Number(c.totalValueINR) || 0), 0),
    [challans]
  );

  const renderStatusPill = (status: string) => {
    if (status === 'CLOSED' || status === 'RETURNED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={11} /> CLOSED
        </span>
      );
    }
    if (status === 'RETURN_OVERDUE') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
          <AlertTriangle size={11} /> RETURN OVERDUE
        </span>
      );
    }
    if (status === 'PARTIALLY_RETURNED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
          <Clock size={11} /> PARTIAL RETURN
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
        <Clock size={11} /> DISPATCHED
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Metric Cards (Strictly Label + Value) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            Total Delivery Challans
          </div>
          <div className="text-lg font-extrabold text-slate-900 mt-0.5">{challans.length}</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            Open Returnable (RDC)
          </div>
          <div className="text-lg font-extrabold text-sky-600 mt-0.5">
            {challans.filter((c) => c.dcType === 'RETURNABLE' && c.status !== 'CLOSED').length}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            Overdue Returns
          </div>
          <div className="text-lg font-extrabold text-red-600 mt-0.5">
            {challans.filter((c) => (c.computedStatus || c.status) === 'RETURN_OVERDUE').length}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            Declared Outward Value
          </div>
          <div className="text-lg font-extrabold text-orange-600 mt-0.5 font-mono">
            ₹{totalOutwardValueINR.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Type Filter Pills */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setActiveFilter('ALL')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
            activeFilter === 'ALL'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
        >
          All Challans
        </button>
        <button
          type="button"
          onClick={() => setActiveFilter('RETURNABLE')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
            activeFilter === 'RETURNABLE'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
        >
          Returnable DC (RDC)
        </button>
        <button
          type="button"
          onClick={() => setActiveFilter('NON_RETURNABLE')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
            activeFilter === 'NON_RETURNABLE'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
        >
          Non-Returnable DC (NRDC)
        </button>
      </div>

      {/* Dedicated Table Toolbar: Left Search Bar, Right Create Button + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search DC #, vendor/customer, vehicle, WO..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 shadow-xs"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {(searchTerm || consigneeFilter || statusFilter || stockFilter) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1.5 px-3 py-2 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-xl transition-colors"
            >
              <RotateCcw size={13} /> Reset Filters
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Plus size={15} /> Create Delivery Challan
          </button>
        </div>
      </div>

      {/* Delivery Challans Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-3 w-10 text-center">#</th>
                <th className="py-3 px-3">Challan #</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">
                  <ExcelColumnFilter
                    title="Consignee / Party"
                    columnKey="vendorName"
                    distinctValues={distinctConsignees}
                    selectedValues={consigneeFilter}
                    onFilterChange={setConsigneeFilter}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                  />
                </th>
                <th className="py-3 px-3">Work Order</th>
                <th className="py-3 px-3">
                  <ExcelColumnFilter
                    title="Stock Impact"
                    columnKey="stockDeducted"
                    distinctValues={distinctStockImpacts}
                    selectedValues={stockFilter}
                    onFilterChange={setStockFilter}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                  />
                </th>
                <th className="py-3 px-3 text-right">Value (₹)</th>
                <th className="py-3 px-3">Expected Return</th>
                <th className="py-3 px-3">
                  <ExcelColumnFilter
                    title="Status"
                    columnKey="status"
                    distinctValues={distinctStatuses}
                    selectedValues={statusFilter}
                    onFilterChange={setStatusFilter}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(f, d) => {
                      setSortField(f);
                      setSortDirection(d);
                    }}
                  />
                </th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={11} className="text-center py-12 text-slate-400 font-medium">
                    Loading delivery challans...
                  </td>
                </tr>
              ) : filteredChallans.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center py-12 text-slate-500">
                    No delivery challans found. Click <strong>Create Delivery Challan</strong> to generate one.
                  </td>
                </tr>
              ) : (
                filteredChallans.map((dc, idx) => {
                  const status = dc.computedStatus || dc.status || 'DISPATCHED';
                  return (
                    <tr key={dc.id || dc.dcNumber} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => setSelectedDcForPreview(dc)}
                          className="font-mono font-bold text-orange-600 hover:text-orange-700 hover:underline text-left"
                        >
                          {dc.dcNumber || dc.challanNumber}
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                            dc.dcType === 'RETURNABLE'
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {dc.dcType === 'RETURNABLE' ? 'RDC' : 'NRDC'}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                        {formatDate(dc.challanDate || dc.createdAt)}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{dc.vendorName || dc.consigneeName}</div>
                        <div className="text-[10px] text-slate-500">
                          {dc.consigneeType === 'CUSTOMER' ? 'Customer' : 'Vendor'}
                          {dc.vehicleNumber ? ` • ${dc.vehicleNumber}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-orange-600 font-bold text-[11px]">
                        {dc.projectId || '—'}
                      </td>
                      <td className="py-3 px-3">
                        {dc.stockDeducted ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <PackageCheck size={11} /> Deducted
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                            No Deduction
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                        ₹{Number(dc.totalValueINR || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        {dc.dcType === 'RETURNABLE' && dc.expectedReturnDate ? (
                          <span className={status === 'RETURN_OVERDUE' ? 'text-red-600 font-bold' : 'text-slate-700 font-semibold'}>
                            {formatDate(dc.expectedReturnDate)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3">{renderStatusPill(status)}</td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {dc.dcType === 'RETURNABLE' && dc.status !== 'CLOSED' && (
                            <button
                              type="button"
                              onClick={() => openReturnModal(dc)}
                              className="text-[11px] font-bold text-orange-600 hover:text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 px-2.5 py-1 rounded-lg transition-colors"
                            >
                              Log Return
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedDcForPreview(dc)}
                            className="text-slate-500 hover:text-slate-800 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                            title="Preview Delivery Challan"
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintDeliveryChallan(dc)}
                            className="text-slate-500 hover:text-orange-600 p-1.5 rounded-lg hover:bg-orange-50 transition-colors"
                            title="Download / Print Delivery Challan PDF"
                          >
                            <Printer size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDcToDelete(dc)}
                            className="text-slate-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 transition-colors"
                            title="Delete Delivery Challan"
                          >
                            <Trash2 size={14} />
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

      {/* Create Delivery Challan Modal */}
      <DeliveryChallanModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        existingChallans={challans}
        onSubmitSuccess={() => refetch()}
      />

      {/* Clickable Row Preview Dossier */}
      {selectedDcForPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-[96vw] xl:max-w-[1560px] 2xl:max-w-[1720px] max-h-[95vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            {/* Crisp White Header with Amber Top Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Truck size={18} />
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                    Delivery Challan — {selectedDcForPreview.dcNumber}
                  </h2>
                  {renderStatusPill(selectedDcForPreview.computedStatus || selectedDcForPreview.status)}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {selectedDcForPreview.dcType === 'RETURNABLE' && selectedDcForPreview.status !== 'CLOSED' && (
                  <button
                    type="button"
                    onClick={() => openReturnModal(selectedDcForPreview)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
                  >
                    <CheckCircle2 size={14} /> Log Return
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handlePrintDeliveryChallan(selectedDcForPreview)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
                >
                  <Printer size={14} /> Download / Print DC
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDcForPreview(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Top Info Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Challan &amp; Type</div>
                  <div className="text-sm font-mono font-extrabold text-orange-600 mt-0.5">
                    {selectedDcForPreview.dcNumber}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1 flex items-center gap-1">
                    <Calendar size={12} className="text-slate-400" />
                    <span>
                      {formatDate(selectedDcForPreview.challanDate || selectedDcForPreview.createdAt)} •{' '}
                      {selectedDcForPreview.dcType === 'RETURNABLE' ? 'Returnable (RDC)' : 'Non-Returnable (NRDC)'}
                    </span>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">
                    Consignee ({selectedDcForPreview.consigneeType === 'CUSTOMER' ? 'Customer' : 'Vendor'})
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5 truncate">
                    {selectedDcForPreview.vendorName}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-1 flex items-center gap-1">
                    <Building2 size={12} className="text-slate-400" />
                    <span>GSTIN: {selectedDcForPreview.vendorGstin || '—'}</span>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Logistics &amp; Stock Impact</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">
                    {selectedDcForPreview.stockDeducted ? 'Deducted from Store Stock' : 'No Stock Deduction'}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1 font-mono">
                    {[selectedDcForPreview.transporterName, selectedDcForPreview.vehicleNumber]
                      .filter(Boolean)
                      .join(' • ') || 'No vehicle logged'}
                  </div>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center justify-between">
                  <span>Challan Items ({selectedDcForPreview.items?.length || 0})</span>
                  <span className="font-mono text-orange-600">
                    Total Est. Value: ₹{Number(selectedDcForPreview.totalValueINR || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100/60 text-slate-600 font-semibold text-[11px] uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 w-10">#</th>
                        <th className="py-2.5 px-3">Item Name</th>
                        <th className="py-2.5 px-3">Description</th>
                        <th className="py-2.5 px-3">HSN</th>
                        <th className="py-2.5 px-3 text-center">UOM</th>
                        <th className="py-2.5 px-3 text-right">Dispatched</th>
                        {selectedDcForPreview.dcType === 'RETURNABLE' && (
                          <th className="py-2.5 px-3 text-right">Returned</th>
                        )}
                        <th className="py-2.5 px-3 text-right">Est. Rate (₹)</th>
                        <th className="py-2.5 px-3 text-right">Value (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(selectedDcForPreview.items || []).map((it: any, i: number) => (
                        <tr key={i} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-3 font-mono text-slate-400">{i + 1}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">{it.itemName || it.itemCode}</td>
                          <td className="py-2.5 px-3 text-slate-600">{it.description || '—'}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">{it.hsn || '—'}</td>
                          <td className="py-2.5 px-3 text-center font-semibold">{it.uom || 'Nos'}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">{it.qty}</td>
                          {selectedDcForPreview.dcType === 'RETURNABLE' && (
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                              {Number(it.returnedQty || 0)}
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                            ₹{Number(it.unitValueINR || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                            ₹{Number(it.lineTotalINR ?? (it.qty || 0) * (it.unitValueINR || 0)).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Return History (if any) */}
              {Array.isArray(selectedDcForPreview.returnHistory) && selectedDcForPreview.returnHistory.length > 0 && (
                <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-4 space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                    <FileText size={14} /> Return Inward History
                  </div>
                  <div className="space-y-2">
                    {selectedDcForPreview.returnHistory.map((h: any, idx: number) => (
                      <div key={idx} className="bg-white border border-emerald-200/80 rounded-lg p-2.5 text-xs">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                          <span>Logged by {h.returnedByName || 'Store Officer'}</span>
                          <span className="font-mono text-slate-500">{formatDateTime(h.returnedAt)}</span>
                        </div>
                        <div className="mt-1 text-slate-600">
                          {(h.items || []).map((ri: any) => `${ri.itemName}: +${ri.returnedQty} ${ri.uom}`).join(', ')}
                        </div>
                        {h.notes && <div className="mt-1 text-[11px] text-slate-500 italic">Note: {h.notes}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Universal Action Tracking Audit Trail */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-slate-200/70 text-slate-600 flex items-center justify-center shrink-0">
                    <UserCheck size={15} />
                  </div>
                  <div className="text-xs">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Created By</div>
                    <div className="font-bold text-slate-800">{selectedDcForPreview.createdByName || 'Store Officer'}</div>
                    <div className="text-[11px] text-slate-500 font-mono">{formatDateTime(selectedDcForPreview.createdAt)}</div>
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-slate-200/70 text-slate-600 flex items-center justify-center shrink-0">
                    <UserCheck size={15} />
                  </div>
                  <div className="text-xs">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Last Updated By</div>
                    <div className="font-bold text-slate-800">{selectedDcForPreview.updatedByName || 'Store Officer'}</div>
                    <div className="text-[11px] text-slate-500 font-mono">{formatDateTime(selectedDcForPreview.updatedAt)}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Partial / Full Return Modal (RDC) */}
      {dcForReturn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden">
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center">
                  <CheckCircle2 size={18} />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                  Log Return — {dcForReturn.dcNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDcForReturn(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmReturn} className="p-6 space-y-4">
              {dcForReturn.stockDeducted && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                  <PackageCheck size={15} className="shrink-0" />
                  <span>Returned quantities will automatically be restored back into Store Available Stock.</span>
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold text-[11px] uppercase">
                    <tr>
                      <th className="py-2 px-3 text-left">Item</th>
                      <th className="py-2 px-3 text-right">Dispatched</th>
                      <th className="py-2 px-3 text-right">Returned</th>
                      <th className="py-2 px-3 text-right">Remaining</th>
                      <th className="py-2 px-3 text-right w-28">Return Now</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(dcForReturn.items || []).map((it: any, idx: number) => {
                      const dispatched = Number(it.qty || 0);
                      const returned = Number(it.returnedQty || 0);
                      const remaining = Math.max(0, dispatched - returned);
                      return (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-semibold text-slate-900">{it.itemName || it.itemCode}</td>
                          <td className="py-2 px-3 text-right font-mono">{dispatched}</td>
                          <td className="py-2 px-3 text-right font-mono text-emerald-700">{returned}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-orange-600">{remaining}</td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              min={0}
                              max={remaining}
                              step="any"
                              disabled={remaining <= 0}
                              value={returnQuantities[idx] ?? 0}
                              onChange={(e) =>
                                setReturnQuantities((prev) => ({
                                  ...prev,
                                  [idx]: Math.min(remaining, Math.max(0, Number(e.target.value) || 0))
                                }))
                              }
                              className="w-full px-2 py-1 border border-slate-200 rounded-lg text-right font-mono font-bold focus:outline-none focus:border-orange-500 disabled:bg-slate-100"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Return Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="Condition / vendor challan ref..."
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setDcForReturn(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReturning}
                  className="px-5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs disabled:opacity-50"
                >
                  {isReturning ? 'Logging Return...' : 'Confirm Return Inward'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(dcToDelete)}
        title="Delete Delivery Challan?"
        message={
          dcToDelete
            ? `Delete Delivery Challan ${dcToDelete.dcNumber}? Once removed, you won't be able to recover this record.${
                dcToDelete.stockDeducted && dcToDelete.status !== 'CLOSED'
                  ? ' Any unreturned Store stock deducted by this challan will be restored automatically.'
                  : ''
              }`
            : ''
        }
        confirmText={isDeleting ? 'Deleting...' : 'Yes, delete'}
        cancelText="Keep it"
        variant="danger"
        onClose={() => setDcToDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
