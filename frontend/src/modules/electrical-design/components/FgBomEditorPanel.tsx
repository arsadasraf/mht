'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  Plus,
  Search,
  X,
  Trash2,
  Layers,
  ChevronDown,
  Check,
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
  Download,
  Loader2,
  Sparkles
} from 'lucide-react';
import { smartMatch } from '../../../utils/smartSearch';
import { downloadBomImportTemplateExcel } from '../utils/designExcelTemplates';
import { useResolveOrCreateBomItemsMutation } from '../api/designApi';

export interface BomLineItem {
  itemType: 'RM-BO' | 'FG';
  itemId?: string;
  itemName: string;
  quantity: number;
  uom: string;
  description?: string;
}

interface CatalogOption {
  id: string;
  itemType: 'RM-BO' | 'FG';
  name: string;
  classification: 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY';
  classificationLabel: string;
  uom: string;
  description: string;
  subLabel: string;
  badge: string;
  searchStr: string;
}

const getClassificationBadgeStyle = (cls: 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY') => {
  if (cls === 'ASSEMBLY') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  if (cls === 'SUB_ASSEMBLY') return 'bg-purple-50 text-purple-700 border-purple-200';
  return 'bg-sky-50 text-sky-700 border-sky-200';
};

const getClassificationShortLabel = (cls: 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY') => {
  if (cls === 'ASSEMBLY') return 'Assembly';
  if (cls === 'SUB_ASSEMBLY') return 'Sub-Assembly';
  return 'Component';
};

interface BomRowItemPickerProps {
  itemType: 'RM-BO' | 'FG';
  value: string;
  options: CatalogOption[];
  currentLineNumber: number;
  attachedLineNumbersByKey: Map<string, number[]>;
  isDuplicateRow?: boolean;
  isCatalogLoading?: boolean;
  onSelect: (opt: CatalogOption) => void;
}

const MAX_VISIBLE_OPTIONS = 50;

const BomRowItemPicker = React.memo(function BomRowItemPicker({
  itemType,
  value,
  options,
  currentLineNumber,
  attachedLineNumbersByKey,
  isDuplicateRow = false,
  isCatalogLoading = false,
  onSelect
}: BomRowItemPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'ALL' | 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY'>('ALL');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 15);
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = query.trim();
    const base = tierFilter === 'ALL' ? options : options.filter((o) => o.classification === tierFilter);
    if (!q) return { items: base.slice(0, MAX_VISIBLE_OPTIONS), total: base.length };
    const matches = base.filter((opt) =>
      smartMatch(q, opt.name, opt.classificationLabel, opt.subLabel, opt.badge, opt.description)
    );
    return { items: matches.slice(0, MAX_VISIBLE_OPTIONS), total: matches.length };
  }, [options, query, tierFilter]);

  const selectedOption = useMemo(
    () => (value ? options.find((o) => o.name === value) || null : null),
    [options, value]
  );

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => {
          setQuery('');
          setIsOpen((prev) => !prev);
        }}
        className={`w-full px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between gap-2 transition-all cursor-pointer ${
          isDuplicateRow
            ? 'bg-red-50 border-red-400 text-red-900 font-bold'
            : value
            ? 'bg-white border-slate-200 hover:border-orange-400 text-slate-900 font-bold'
            : 'bg-white border-amber-300 hover:border-orange-400 text-slate-400 font-semibold'
        }`}
      >
        <span className="truncate flex-1">
          {selectedOption
            ? `${selectedOption.name}${selectedOption.badge ? ` (${selectedOption.badge})` : ''}`
            : value || 'Search & select Component, Sub-Assembly, or Assembly...'}
        </span>
        <ChevronDown
          size={14}
          className={`text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180 text-orange-500' : ''}`}
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 w-full min-w-[320px] bg-white rounded-2xl shadow-2xl border-2 border-orange-300 ring-4 ring-orange-500/10 z-50 overflow-hidden">
          <div className="p-2.5 border-b border-orange-200/80 bg-orange-50/70 space-y-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-orange-500" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search part number, sub-assembly, assembly, description..."
                className="w-full pl-8 pr-7 py-2 bg-white border border-orange-300 rounded-xl text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none shadow-2xs"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { key: 'ALL', label: 'All' },
                  { key: 'COMPONENT', label: 'Component' },
                  { key: 'SUB_ASSEMBLY', label: 'Sub-Assembly' },
                  { key: 'ASSEMBLY', label: 'Assembly' }
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTierFilter(t.key)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                    tierFilter === t.key
                      ? 'bg-orange-500 text-white shadow-2xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-slate-200/80 bg-white">
            {isCatalogLoading && filtered.items.length === 0 ? (
              <div className="py-6 px-3 text-center text-xs text-slate-500 font-medium">
                Loading full catalog (Components, Sub-Assemblies &amp; Assemblies)...
              </div>
            ) : filtered.items.length === 0 ? (
              <div className="py-6 px-3 text-center text-xs text-slate-500 font-medium">
                No matching Components, Sub-Assemblies, or Assemblies found.
              </div>
            ) : (
              filtered.items.map((opt) => {
                const isSelected = opt.name === value;
                const optKey = opt.name.trim().toLowerCase().replace(/\s+/g, ' ');
                const existingLines = (attachedLineNumbersByKey.get(optKey) || []).filter(
                  (ln) => ln !== currentLineNumber
                );
                const isAlreadyAttached = existingLines.length > 0;
                return (
                  <button
                    key={opt.id || opt.name}
                    type="button"
                    disabled={isAlreadyAttached}
                    onClick={() => {
                      if (isAlreadyAttached) return;
                      onSelect(opt);
                      setIsOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition-all ${
                      isAlreadyAttached
                        ? 'bg-red-50/70 border-l-4 border-l-red-400 opacity-80 cursor-not-allowed'
                        : isSelected
                        ? 'bg-orange-100/90 border-l-4 border-l-orange-500 cursor-pointer'
                        : 'hover:bg-orange-50 hover:border-l-4 hover:border-l-orange-400 cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-extrabold text-slate-900 truncate">{opt.name}</span>
                        <span
                          className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border shrink-0 ${getClassificationBadgeStyle(
                            opt.classification
                          )}`}
                        >
                          {getClassificationShortLabel(opt.classification)}
                        </span>
                        {opt.badge && (
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 shrink-0">
                            {opt.badge}
                          </span>
                        )}
                        {isAlreadyAttached && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200 shrink-0">
                            Already on Line #{existingLines.join(', #')}
                          </span>
                        )}
                      </div>
                      {opt.subLabel && (
                        <div className="text-[11px] text-slate-600 font-medium truncate mt-0.5">{opt.subLabel}</div>
                      )}
                    </div>
                    {isSelected && !isAlreadyAttached && <Check size={15} className="text-orange-600 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          {filtered.total > MAX_VISIBLE_OPTIONS && (
            <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 text-[10px] font-semibold text-slate-500 text-center">
              Showing top {MAX_VISIBLE_OPTIONS} of {filtered.total} matches — type keywords to narrow
            </div>
          )}
        </div>
      )}
    </div>
  );
});

interface FgBomEditorPanelProps {
  parentDrawingName: string;
  bomItems: BomLineItem[];
  rmItems?: any[];
  fgItems: any[];
  isCatalogLoading?: boolean;
  onAddBomItem: () => void;
  onRemoveBomItem: (index: number) => void;
  onUpdateBomItem: (index: number, updates: Partial<BomLineItem>) => void;
  onBulkApplyBomItems: (
    newItems: BomLineItem[],
    increments: Array<{ index: number; addQty: number }>,
    replacements?: Array<{ index: number; newQty: number }>
  ) => void;
}

const normalizeKey = (val: string) => val.trim().toLowerCase().replace(/\s+/g, ' ');

const FgBomEditorPanel = React.memo(function FgBomEditorPanel({
  parentDrawingName,
  bomItems,
  rmItems = [],
  fgItems,
  isCatalogLoading = false,
  onAddBomItem,
  onRemoveBomItem,
  onUpdateBomItem,
  onBulkApplyBomItems
}: FgBomEditorPanelProps) {
  const [attachedSearch, setAttachedSearch] = useState('');

  // Excel BOM Import with Auto-Create Missing Components
  const [resolveOrCreateBomItems, { isLoading: isImportingExcelBom }] = useResolveOrCreateBomItemsMutation();
  const [isExcelOpen, setIsExcelOpen] = useState(false);
  const [excelFileName, setExcelFileName] = useState('');
  const [excelParseError, setExcelParseError] = useState('');
  const [excelSuccessMsg, setExcelSuccessMsg] = useState('');
  const [excelExistingMode, setExcelExistingMode] = useState<'REPLACE' | 'INCREMENT' | 'SKIP'>('REPLACE');
  const [excelRawRows, setExcelRawRows] = useState<
    Array<{
      rowNum: number;
      name: string;
      quantity: number;
      revision: string;
      classification: 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY';
      description: string;
      make: string;
      categoryName: string;
      series: string[];
      uom: string;
      hsnCode: string;
    }>
  >([]);
  const excelInputRef = useRef<HTMLInputElement>(null);

  // Pre-index Design Drawings (Components, Sub-Assemblies & Assemblies) once
  const indexedFg = useMemo<CatalogOption[]>(() => {
    const parentNorm = normalizeKey(parentDrawingName || '');
    return fgItems
      .filter((f: any) => normalizeKey(String(f.name || '')) !== parentNorm)
      .map((f: any) => {
        const name = String(f.name || '').trim();
        const rev = String(f.revision || '').trim();
        const rawCls = String(f.classification || 'COMPONENT').toUpperCase().replace(/[-\s]+/g, '_');
        const classification: 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY' =
          rawCls === 'ASSEMBLY'
            ? 'ASSEMBLY'
            : rawCls === 'SUB_ASSEMBLY'
              ? 'SUB_ASSEMBLY'
              : 'COMPONENT';
        const classificationLabel =
          classification === 'ASSEMBLY'
            ? 'ASSEMBLY Assembly'
            : classification === 'SUB_ASSEMBLY'
              ? 'SUB_ASSEMBLY Sub-Assembly SubAssembly'
              : 'COMPONENT Component';
        const desc = String(f.description || '').trim();
        const cat = String(f.categoryName || f.categoryCode || '').trim();
        const uom = String(f.uom || 'NOS').trim();
        return {
          id: String(f.id || f._id || name),
          itemType: 'FG' as const,
          name,
          classification,
          classificationLabel,
          uom,
          description: desc,
          subLabel: [desc, cat].filter(Boolean).join(' • '),
          badge: rev || uom,
          searchStr: `${name} ${desc} ${classificationLabel} ${rev} ${cat} ${uom}`.toLowerCase()
        };
      });
  }, [fgItems, parentDrawingName]);

  // O(1) Lookup Map for Bulk Paste (Design & Drawing Components only)
  const exactLookupMap = useMemo(() => {
    const map = new Map<string, CatalogOption>();
    indexedFg.forEach((opt) => map.set(normalizeKey(opt.name), opt));
    return map;
  }, [indexedFg]);

  // Existing BOM index lookup by normalized name + full line-number map for duplicate detection
  const { existingBomIndexMap, attachedLineNumbersByKey, duplicateEntries } = useMemo(() => {
    const firstIdxMap = new Map<string, number>();
    const lineNumsMap = new Map<string, number[]>();
    const displayNameMap = new Map<string, string>();

    bomItems.forEach((line, idx) => {
      const k = normalizeKey(line.itemName || '');
      if (!k) return;
      if (!firstIdxMap.has(k)) firstIdxMap.set(k, idx);
      if (!displayNameMap.has(k)) displayNameMap.set(k, line.itemName);
      const arr = lineNumsMap.get(k) || [];
      arr.push(idx + 1);
      lineNumsMap.set(k, arr);
    });

    const dupes: Array<{ name: string; lines: number[] }> = [];
    lineNumsMap.forEach((lines, key) => {
      if (lines.length > 1) {
        dupes.push({ name: displayNameMap.get(key) || key, lines });
      }
    });

    return {
      existingBomIndexMap: firstIdxMap,
      attachedLineNumbersByKey: lineNumsMap,
      duplicateEntries: dupes
    };
  }, [bomItems]);

  // Excel BOM File Upload & Parse
  const handleExcelFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelParseError('');
    setExcelSuccessMsg('');
    setExcelFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result;
        const workbook = XLSX.read(buffer, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) {
          setExcelParseError('No worksheet found in the uploaded Excel file.');
          setExcelRawRows([]);
          return;
        }
        const sheet = workbook.Sheets[sheetName];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });
        if (!jsonRows || jsonRows.length === 0) {
          setExcelParseError('The uploaded Excel file has no data rows.');
          setExcelRawRows([]);
          return;
        }

        const getCol = (row: Record<string, any>, aliases: string[]): string => {
          const keys = Object.keys(row);
          for (const alias of aliases) {
            const target = alias.toLowerCase().replace(/[^a-z0-9]/g, '');
            const foundKey = keys.find((k) => k.toLowerCase().replace(/[^a-z0-9]/g, '') === target);
            if (foundKey !== undefined && String(row[foundKey] ?? '').trim() !== '') {
              return String(row[foundKey]).trim();
            }
          }
          return '';
        };

        const parsed = jsonRows
          .map((row, idx) => {
            const name = getCol(row, [
              'Part Number / Item Name *',
              'Part Number / Item Name',
              'Part Number',
              'Item Name',
              'Drawing Number',
              'Name',
              'Code'
            ]);
            const qtyStr = getCol(row, ['Qty *', 'Qty', 'Quantity', 'Required Qty', 'BOM Qty']);
            const quantity = qtyStr === '' ? 1 : Number(qtyStr);
            const revision = getCol(row, ['Revision', 'Rev']);
            const rawClass = getCol(row, ['Classification', 'Classification *', 'Type', 'Item Type'])
              .toUpperCase()
              .replace(/[-\s]+/g, '_');
            const classification: 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY' =
              rawClass === 'ASSEMBLY' || rawClass === 'FG'
                ? 'ASSEMBLY'
                : rawClass === 'SUB_ASSEMBLY' || rawClass === 'SUBASSEMBLY'
                ? 'SUB_ASSEMBLY'
                : 'COMPONENT';
            const description = getCol(row, ['Description', 'Desc', 'Item Description']);
            const make = getCol(row, ['Make / Brand', 'Make', 'Brand', 'Manufacturer']);
            const categoryName = getCol(row, ['Category', 'Category *', 'Category Name']);
            const seriesRaw = getCol(row, ['Series', 'Belongs To']);
            const series = seriesRaw
              ? seriesRaw
                  .split(/[,;|]/)
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [];
            const uom = getCol(row, ['UOM', 'Unit']) || 'Nos';
            const hsnCode = getCol(row, ['HSN Code', 'HSN']) || '8479';

            return {
              rowNum: idx + 2,
              name,
              quantity,
              revision,
              classification,
              description,
              make,
              categoryName,
              series,
              uom,
              hsnCode
            };
          })
          .filter((r) => r.name !== '' || !Number.isNaN(r.quantity));

        if (parsed.length === 0) {
          setExcelParseError('No valid rows detected. Please use the provided BOM Excel template.');
          setExcelRawRows([]);
          return;
        }
        setExcelRawRows(parsed);
      } catch {
        setExcelParseError('We could not read this Excel file. Please upload a valid .xlsx or .xls file.');
        setExcelRawRows([]);
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  // Live Preview for Excel BOM Import (auto-sums duplicate Part Numbers inside the Excel sheet)
  const excelPreview = useMemo(() => {
    const parentNorm = normalizeKey(parentDrawingName || '');
    const invalid: Array<{ rowNum: number; name: string; reason: string }> = [];
    const consolidatedMap = new Map<
      string,
      {
        name: string;
        quantity: number;
        revision: string;
        classification: 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY';
        description: string;
        make: string;
        categoryName: string;
        series: string[];
        uom: string;
        hsnCode: string;
        mergedCount: number;
      }
    >();
    let duplicateRowsSummed = 0;

    for (const row of excelRawRows) {
      if (!row.name) {
        invalid.push({ rowNum: row.rowNum, name: '—', reason: 'Missing Part Number / Item Name' });
        continue;
      }
      if (!Number.isFinite(row.quantity) || row.quantity <= 0) {
        invalid.push({ rowNum: row.rowNum, name: row.name, reason: 'Quantity must be greater than 0' });
        continue;
      }
      const norm = normalizeKey(row.name);
      if (parentNorm && norm === parentNorm) {
        invalid.push({ rowNum: row.rowNum, name: row.name, reason: 'Cannot attach a component to itself' });
        continue;
      }

      if (consolidatedMap.has(norm)) {
        const prev = consolidatedMap.get(norm)!;
        prev.quantity = Math.round((prev.quantity + row.quantity) * 1000) / 1000;
        prev.mergedCount += 1;
        duplicateRowsSummed += 1;
      } else {
        consolidatedMap.set(norm, {
          ...row,
          quantity: Math.round(row.quantity * 1000) / 1000,
          mergedCount: 1
        });
      }
    }

    const fgByNorm = new Map<string, CatalogOption>();
    indexedFg.forEach((opt) => {
      const k = normalizeKey(opt.name);
      if (!fgByNorm.has(k)) fgByNorm.set(k, opt);
    });

    const bomIndexByNorm = new Map<string, number>();
    bomItems.forEach((b, idx) => {
      const k = normalizeKey(b.itemName || '');
      if (k && !bomIndexByNorm.has(k)) bomIndexByNorm.set(k, idx);
    });

    const rows = Array.from(consolidatedMap.entries()).map(([norm, item]) => {
      const matchedOpt = fgByNorm.get(norm) || null;
      const existingBomIndex = bomIndexByNorm.has(norm) ? bomIndexByNorm.get(norm)! : null;
      const currentBomQty = existingBomIndex !== null ? Number(bomItems[existingBomIndex]?.quantity || 0) : 0;
      return {
        ...item,
        existsInMaster: Boolean(matchedOpt),
        matchedOption: matchedOpt,
        existingBomIndex,
        currentBomQty
      };
    });

    const existingCount = rows.filter((r) => r.existsInMaster).length;
    const newCreateCount = rows.filter((r) => !r.existsInMaster).length;
    const alreadyInBomCount = rows.filter((r) => r.existingBomIndex !== null).length;

    return {
      rows,
      invalid,
      duplicateRowsSummed,
      existingCount,
      newCreateCount,
      alreadyInBomCount
    };
  }, [excelRawRows, indexedFg, bomItems, parentDrawingName]);

  const handleApplyExcelBom = async () => {
    setExcelParseError('');
    const actionableRows = excelPreview.rows.filter(
      (r) => !(r.existingBomIndex !== null && excelExistingMode === 'SKIP')
    );
    if (actionableRows.length === 0) {
      setExcelParseError('There are no rows to attach with the current selection.');
      return;
    }

    try {
      const res = await resolveOrCreateBomItems({
        parentName: parentDrawingName,
        items: actionableRows.map((r) => ({
          name: r.name,
          quantity: r.quantity,
          revision: r.revision,
          classification: r.classification,
          description: r.description,
          make: r.make,
          categoryName: r.categoryName,
          series: r.series,
          uom: r.uom,
          hsnCode: r.hsnCode
        }))
      }).unwrap();

      const resolvedList = Array.isArray(res?.resolvedItems) ? res.resolvedItems : [];
      const bomIndexByNorm = new Map<string, number>();
      bomItems.forEach((b, idx) => {
        const k = normalizeKey(b.itemName || '');
        if (k && !bomIndexByNorm.has(k)) bomIndexByNorm.set(k, idx);
      });

      const newItems: BomLineItem[] = [];
      const increments: Array<{ index: number; addQty: number }> = [];
      const replacements: Array<{ index: number; newQty: number }> = [];

      resolvedList.forEach((item: any) => {
        const norm = normalizeKey(item.itemName || '');
        if (bomIndexByNorm.has(norm)) {
          const idx = bomIndexByNorm.get(norm)!;
          if (excelExistingMode === 'REPLACE') {
            replacements.push({ index: idx, newQty: Number(item.quantity) || 1 });
          } else if (excelExistingMode === 'INCREMENT') {
            increments.push({ index: idx, addQty: Number(item.quantity) || 1 });
          }
        } else {
          newItems.push({
            itemType: 'FG',
            itemId: item.itemId,
            itemName: item.itemName,
            quantity: Number(item.quantity) || 1,
            uom: item.uom || 'Nos',
            description: item.description || ''
          });
        }
      });

      onBulkApplyBomItems(newItems, increments, replacements);

      const createdCnt = Number(res?.createdCount || 0);
      const totalApplied = newItems.length + increments.length + replacements.length;
      setExcelSuccessMsg(
        createdCnt > 0
          ? `All set! Created ${createdCnt} new component${createdCnt === 1 ? '' : 's'} and attached ${totalApplied} BOM item${totalApplied === 1 ? '' : 's'}.`
          : `All set! Attached ${totalApplied} BOM item${totalApplied === 1 ? '' : 's'} from Excel.`
      );
      setExcelRawRows([]);
      setExcelFileName('');
      setIsExcelOpen(false);
    } catch (err: any) {
      setExcelParseError(
        err?.data?.message || 'We could not import the BOM Excel right now. Please check the file and try again.'
      );
    }
  };

  // Filtered view of attached BOM rows (preserving original index!)
  const visibleBomRows = useMemo(() => {
    const q = attachedSearch.trim().toLowerCase();
    return bomItems
      .map((line, originalIndex) => ({ line, originalIndex }))
      .filter(({ line }) => {
        if (!q) return true;
        const typeText = line.itemType === 'FG' ? 'design drawing fg' : 'rm-bo raw material';
        return (
          (line.itemName || '').toLowerCase().includes(q) ||
          (line.description || '').toLowerCase().includes(q) ||
          (line.uom || '').toLowerCase().includes(q) ||
          typeText.includes(q)
        );
      });
  }, [bomItems, attachedSearch]);

  return (
    <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3.5">
      {/* BOM Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-4 bg-orange-500 rounded-full" />
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
            Bill of Materials (BOM)
          </h4>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-orange-50 text-orange-700 border border-orange-200">
            {bomItems.length} {bomItems.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setIsExcelOpen((prev) => !prev);
              setExcelParseError('');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              isExcelOpen
                ? 'bg-orange-500 text-white border-orange-500 shadow-xs shadow-orange-500/20'
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
            }`}
          >
            <FileSpreadsheet size={13} />
            <span>Import BOM Excel</span>
          </button>

          <button
            type="button"
            onClick={onAddBomItem}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs shadow-orange-500/20 cursor-pointer transition-all"
          >
            <Plus size={13} />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      {/* Excel Import Success Notice */}
      {excelSuccessMsg && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
            <span>{excelSuccessMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setExcelSuccessMsg('')}
            className="text-emerald-500 hover:text-emerald-800 p-0.5 rounded cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Excel BOM Import Panel (Template + Auto-Create Missing Components) */}
      {isExcelOpen && (
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
              <FileSpreadsheet size={14} className="text-emerald-600" />
              <span>Import BOM from Excel</span>
            </span>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => downloadBomImportTemplateExcel()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold transition-all cursor-pointer shadow-2xs"
              >
                <Download size={12} className="text-orange-500" />
                <span>Download Template (.xlsx)</span>
              </button>

              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold shadow-xs shadow-orange-500/20 transition-all cursor-pointer"
              >
                <Upload size={12} />
                <span>{excelFileName ? 'Replace Excel File' : 'Upload Excel (.xlsx)'}</span>
              </button>

              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleExcelFileUpload}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => {
                  setIsExcelOpen(false);
                  setExcelRawRows([]);
                  setExcelFileName('');
                  setExcelParseError('');
                }}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {excelParseError && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              <AlertCircle size={14} className="shrink-0" />
              <span>{excelParseError}</span>
            </div>
          )}

          {excelRawRows.length > 0 && (
            <div className="space-y-3">
              {/* Summary & Already-in-BOM Mode Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-xl border border-slate-200">
                <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-bold">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono">
                    {excelFileName}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Existing: {excelPreview.existingCount}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 inline-flex items-center gap-1">
                    <Sparkles size={11} />
                    <span>Auto-Create: {excelPreview.newCreateCount}</span>
                  </span>
                  {excelPreview.alreadyInBomCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                      Already in BOM: {excelPreview.alreadyInBomCount}
                    </span>
                  )}
                  {excelPreview.duplicateRowsSummed > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200">
                      {excelPreview.duplicateRowsSummed} duplicate row{excelPreview.duplicateRowsSummed === 1 ? '' : 's'} summed
                    </span>
                  )}
                  {excelPreview.invalid.length > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200">
                      Skipped: {excelPreview.invalid.length}
                    </span>
                  )}
                </div>

                {excelPreview.alreadyInBomCount > 0 && (
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] font-bold">
                    <span className="px-1.5 text-slate-500">If in BOM:</span>
                    {(
                      [
                        { id: 'REPLACE', label: 'Replace Qty' },
                        { id: 'INCREMENT', label: 'Add Qty' },
                        { id: 'SKIP', label: 'Skip' }
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setExcelExistingMode(m.id)}
                        className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                          excelExistingMode === m.id
                            ? 'bg-orange-500 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Preview Table */}
              <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500 sticky top-0">
                    <tr>
                      <th className="py-2 px-2.5">#</th>
                      <th className="py-2 px-2.5">Part Number / Name</th>
                      <th className="py-2 px-2.5 text-right">Qty</th>
                      <th className="py-2 px-2.5">UOM</th>
                      <th className="py-2 px-2.5">Type</th>
                      <th className="py-2 px-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {excelPreview.rows.map((r, idx) => (
                      <tr key={r.name} className="hover:bg-slate-50/70">
                        <td className="py-1.5 px-2.5 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-1.5 px-2.5 font-bold text-slate-900">
                          <div>{r.name}</div>
                          {r.description && (
                            <div className="text-[10px] font-normal text-slate-500 truncate max-w-[240px]">
                              {r.description}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono font-bold text-slate-900">
                          {r.quantity}
                          {r.existingBomIndex !== null && (
                            <span className="block text-[9px] text-amber-600 font-normal">
                              (curr: {r.currentBomQty})
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-slate-600">{r.matchedOption?.uom || r.uom}</td>
                        <td className="py-1.5 px-2.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${getClassificationBadgeStyle(
                              r.matchedOption?.classification || r.classification
                            )}`}
                          >
                            {getClassificationShortLabel(r.matchedOption?.classification || r.classification)}
                          </span>
                        </td>
                        <td className="py-1.5 px-2.5">
                          {r.existingBomIndex !== null ? (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              {excelExistingMode === 'REPLACE'
                                ? 'In BOM (Replace)'
                                : excelExistingMode === 'INCREMENT'
                                ? 'In BOM (+Add)'
                                : 'In BOM (Skip)'}
                            </span>
                          ) : r.existsInMaster ? (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Existing — Attach
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                              New — Auto-Create
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {excelPreview.invalid.map((inv, idx) => (
                      <tr key={`inv-${idx}`} className="bg-red-50/40">
                        <td className="py-1.5 px-2.5 font-mono text-red-400">R{inv.rowNum}</td>
                        <td className="py-1.5 px-2.5 font-bold text-red-800">{inv.name}</td>
                        <td colSpan={4} className="py-1.5 px-2.5 text-red-600 font-semibold">
                          Skipped: {inv.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Action Footer */}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setExcelRawRows([]);
                    setExcelFileName('');
                    setExcelParseError('');
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 text-xs font-bold cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={isImportingExcelBom || excelPreview.rows.length === 0}
                  onClick={handleApplyExcelBom}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-xs font-bold shadow-xs shadow-orange-500/20 transition-all cursor-pointer"
                >
                  {isImportingExcelBom ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Processing...</span>
                    </>
                  ) : (
                    <>
                      <Check size={13} />
                      <span>
                        {excelPreview.newCreateCount > 0
                          ? `Create ${excelPreview.newCreateCount} Missing & Attach to BOM`
                          : `Attach ${excelPreview.rows.length} Item${excelPreview.rows.length === 1 ? '' : 's'} to BOM`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Top Search Bar for Attached BOM Line Items */}
      {bomItems.length > 0 && (
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={attachedSearch}
              onChange={(e) => setAttachedSearch(e.target.value)}
              placeholder="Search attached BOM items..."
              className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none"
            />
            {attachedSearch && (
              <button
                type="button"
                onClick={() => setAttachedSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>
          {attachedSearch.trim() && (
            <span className="text-[11px] font-mono font-bold text-slate-500 shrink-0">
              {visibleBomRows.length} / {bomItems.length}
            </span>
          )}
        </div>
      )}

      {/* Duplicate BOM Component Warning Banner */}
      {duplicateEntries.length > 0 && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-800 text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-extrabold text-red-700">
            <AlertCircle size={14} className="shrink-0" />
            <span>Duplicate BOM Components Detected — Please remove duplicates before saving:</span>
          </div>
          <ul className="list-disc list-inside text-[11px] font-semibold space-y-0.5 pl-1">
            {duplicateEntries.map((d) => (
              <li key={d.name}>
                <span className="font-mono font-bold">{d.name}</span> is attached on Lines{' '}
                <span className="font-mono font-bold">#{d.lines.join(', #')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* BOM Items List */}
      {bomItems.length === 0 ? (
        <div className="py-10 px-4 rounded-xl border-2 border-dashed border-slate-200 text-center">
          <div className="flex flex-col items-center justify-center space-y-2.5">
            <Layers size={26} className="text-slate-300" />
            <span className="text-xs font-bold text-slate-600">No BOM items attached</span>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onAddBomItem}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs cursor-pointer transition-all"
              >
                <Plus size={13} />
                <span>Add Item</span>
              </button>
              <button
                type="button"
                onClick={() => setIsExcelOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-bold cursor-pointer transition-all"
              >
                <FileSpreadsheet size={13} />
                <span>Import BOM Excel</span>
              </button>
            </div>
          </div>
        </div>
      ) : visibleBomRows.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400 font-medium border border-slate-200 rounded-xl bg-slate-50/50">
          No attached BOM items match &ldquo;{attachedSearch}&rdquo;.
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleBomRows.map(({ line, originalIndex }) => {
            const lineNum = originalIndex + 1;
            const normKey = normalizeKey(line.itemName || '');
            const otherLineNums = normKey
              ? (attachedLineNumbersByKey.get(normKey) || []).filter((ln) => ln !== lineNum)
              : [];
            const isDuplicate = otherLineNums.length > 0;

            return (
              <div
                key={originalIndex}
                className={`p-3 rounded-xl border transition-all space-y-2 shadow-2xs ${
                  isDuplicate
                    ? 'border-red-400 bg-red-50/70'
                    : 'border-slate-200 bg-slate-50/70 hover:bg-white hover:border-orange-300'
                }`}
              >
                {/* Row Top Toolbar */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`w-5 h-5 rounded-md text-[10px] font-mono font-bold flex items-center justify-center ${
                        isDuplicate ? 'bg-red-600 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      #{lineNum}
                    </span>
                    {(() => {
                      const matchedOpt = normKey ? exactLookupMap.get(normKey) : null;
                      const cls = matchedOpt?.classification || 'COMPONENT';
                      return (
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${getClassificationBadgeStyle(
                            cls
                          )}`}
                        >
                          {getClassificationShortLabel(cls)}
                        </span>
                      );
                    })()}
                    {isDuplicate && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-red-100 text-red-700 border border-red-300">
                        <AlertCircle size={11} />
                        <span>Duplicate — Already attached on Line #{otherLineNums.join(', #')}</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveBomItem(originalIndex)}
                    className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    title="Remove BOM Item"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                {/* Keyword-Searchable Item Picker + Qty + UOM */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <div className="sm:col-span-8">
                    <BomRowItemPicker
                      itemType="FG"
                      value={line.itemName}
                      options={indexedFg}
                      currentLineNumber={lineNum}
                      attachedLineNumbersByKey={attachedLineNumbersByKey}
                      isDuplicateRow={isDuplicate}
                      isCatalogLoading={isCatalogLoading}
                      onSelect={(opt) =>
                        onUpdateBomItem(originalIndex, {
                          itemType: 'FG',
                          itemId: opt.id,
                          itemName: opt.name,
                          uom: opt.uom,
                          description: opt.description || ''
                        })
                      }
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <input
                      type="number"
                      min={0.001}
                      step="any"
                      value={line.quantity}
                      onChange={(e) =>
                        onUpdateBomItem(originalIndex, {
                          quantity: Number(e.target.value)
                        })
                      }
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 text-center focus:border-orange-500 focus:outline-none"
                      placeholder="Qty"
                      required
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <div className="px-2.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-700 text-center truncate">
                      {line.uom || 'NOS'}
                    </div>
                  </div>
                </div>

                {/* Read-Only Component Description (only shown if item has a description) */}
                {(() => {
                  const matchedOpt = normKey ? exactLookupMap.get(normKey) : null;
                  const resolvedDesc = String(line.description || matchedOpt?.description || '').trim();
                  if (!resolvedDesc) return null;
                  return (
                    <div className="px-3 py-1.5 bg-slate-100/80 border border-slate-200/80 rounded-lg text-[11px] text-slate-600 font-medium leading-relaxed">
                      {resolvedDesc}
                    </div>
                  );
                })()}
              </div>
            );
          })}

          <button
            type="button"
            onClick={onAddBomItem}
            className="w-full py-2 border-2 border-dashed border-slate-300 hover:border-orange-400 rounded-xl text-slate-600 hover:text-orange-600 hover:bg-orange-50/30 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus size={14} />
            <span>Add Another Item</span>
          </button>
        </div>
      )}
    </div>
  );
});

export default FgBomEditorPanel;
