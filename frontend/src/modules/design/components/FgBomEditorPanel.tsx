'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Plus,
  Search,
  X,
  Trash2,
  Layers,
  ChevronDown,
  Check,
  ClipboardPaste,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import { smartMatch } from '../../../utils/smartSearch';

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
  uom: string;
  description: string;
  subLabel: string;
  badge: string;
  searchStr: string;
}

interface BomRowItemPickerProps {
  itemType: 'RM-BO' | 'FG';
  value: string;
  options: CatalogOption[];
  onSelect: (opt: CatalogOption) => void;
}

const MAX_VISIBLE_OPTIONS = 50;

const BomRowItemPicker = React.memo(function BomRowItemPicker({
  itemType,
  value,
  options,
  onSelect
}: BomRowItemPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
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
    if (!q) return { items: options.slice(0, MAX_VISIBLE_OPTIONS), total: options.length };
    const matches = options.filter((opt) => smartMatch(q, opt.name, opt.subLabel, opt.badge, opt.description));
    return { items: matches.slice(0, MAX_VISIBLE_OPTIONS), total: matches.length };
  }, [options, query]);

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
          value
            ? 'bg-white border-slate-200 hover:border-orange-400 text-slate-900 font-bold'
            : 'bg-white border-amber-300 hover:border-orange-400 text-slate-400 font-semibold'
        }`}
      >
        <span className="truncate flex-1">
          {selectedOption
            ? `${selectedOption.name}${selectedOption.badge ? ` (${selectedOption.badge})` : ''}`
            : value ||
              (itemType === 'FG'
                ? 'Search & select Design Drawing...'
                : 'Search & select RM & BO Item...')}
        </span>
        <ChevronDown
          size={14}
          className={`text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180 text-orange-500' : ''}`}
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 w-full min-w-[280px] bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
          <div className="p-2 border-b border-slate-100 bg-slate-50/70">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  itemType === 'FG'
                    ? 'Search code, description, revision...'
                    : 'Search name, make, category, uom...'
                }
                className="w-full pl-8 pr-7 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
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
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {filtered.items.length === 0 ? (
              <div className="py-6 px-3 text-center text-xs text-slate-400">
                No matching {itemType === 'FG' ? 'Design Drawings' : 'RM-BO items'} found.
              </div>
            ) : (
              filtered.items.map((opt) => {
                const isSelected = opt.name === value;
                return (
                  <button
                    key={opt.id || opt.name}
                    type="button"
                    onClick={() => {
                      onSelect(opt);
                      setIsOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      isSelected ? 'bg-orange-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-slate-900 truncate">{opt.name}</span>
                        {opt.badge && (
                          <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.subLabel && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">{opt.subLabel}</div>
                      )}
                    </div>
                    {isSelected && <Check size={14} className="text-orange-600 shrink-0" />}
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
  rmItems: any[];
  fgItems: any[];
  onAddBomItem: () => void;
  onRemoveBomItem: (index: number) => void;
  onUpdateBomItem: (index: number, updates: Partial<BomLineItem>) => void;
  onBulkApplyBomItems: (
    newItems: BomLineItem[],
    increments: Array<{ index: number; addQty: number }>
  ) => void;
}

const normalizeKey = (val: string) => val.trim().toLowerCase().replace(/\s+/g, ' ');

const parseBulkPasteText = (raw: string): Array<{ rawToken: string; code: string; qty: number }> => {
  const results: Array<{ rawToken: string; code: string; qty: number }> = [];
  if (!raw.trim()) return results;

  const lines = raw.split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Support Excel tab-separated: "PART-001\t2" or "PART-001\t2\tNos"
    if (trimmed.includes('\t')) {
      const cols = trimmed.split('\t').map((c) => c.trim());
      const code = cols[0];
      if (!code) continue;
      const parsedQty = cols[1] && !Number.isNaN(Number(cols[1])) && Number(cols[1]) > 0 ? Number(cols[1]) : 1;
      results.push({ rawToken: trimmed, code, qty: parsedQty });
      continue;
    }

    // Support single line with comma-separated multiple codes OR "PART-001, 2"
    const commaParts = trimmed.split(',').map((c) => c.trim()).filter(Boolean);
    if (
      commaParts.length === 2 &&
      !Number.isNaN(Number(commaParts[1])) &&
      Number(commaParts[1]) > 0
    ) {
      results.push({ rawToken: trimmed, code: commaParts[0], qty: Number(commaParts[1]) });
    } else {
      for (const part of commaParts) {
        results.push({ rawToken: part, code: part, qty: 1 });
      }
    }
  }
  return results;
};

const FgBomEditorPanel = React.memo(function FgBomEditorPanel({
  parentDrawingName,
  bomItems,
  rmItems,
  fgItems,
  onAddBomItem,
  onRemoveBomItem,
  onUpdateBomItem,
  onBulkApplyBomItems
}: FgBomEditorPanelProps) {
  const [attachedSearch, setAttachedSearch] = useState('');
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [incrementDuplicates, setIncrementDuplicates] = useState(true);

  // Pre-index Design Drawings (FG) once
  const indexedFg = useMemo<CatalogOption[]>(() => {
    const parentNorm = normalizeKey(parentDrawingName || '');
    return fgItems
      .filter((f: any) => normalizeKey(String(f.name || '')) !== parentNorm)
      .map((f: any) => {
        const name = String(f.name || '').trim();
        const rev = String(f.revision || '').trim();
        const cls = String(f.classification || '').trim();
        const desc = String(f.description || '').trim();
        const cat = String(f.categoryName || f.categoryCode || '').trim();
        const uom = String(f.uom || 'NOS').trim();
        return {
          id: String(f.id || f._id || name),
          itemType: 'FG' as const,
          name,
          uom,
          description: desc,
          subLabel: [cls, desc, cat].filter(Boolean).join(' • '),
          badge: rev || uom,
          searchStr: `${name} ${desc} ${cls} ${rev} ${cat} ${uom}`.toLowerCase()
        };
      });
  }, [fgItems, parentDrawingName]);

  // Pre-index RM & BO items once
  const indexedRm = useMemo<CatalogOption[]>(() => {
    return rmItems.map((r: any) => {
      const name = String(r.name || '').trim();
      const make = String(r.make || '').trim();
      const desc = String(r.description || '').trim();
      const cat = String(r.categoryName || r.categoryCode || '').trim();
      const uom = String(r.uom || 'Nos').trim();
      return {
        id: String(r.id || r._id || name),
        itemType: 'RM-BO' as const,
        name,
        uom,
        description: desc,
        subLabel: [make, desc, cat].filter(Boolean).join(' • '),
        badge: uom,
        searchStr: `${name} ${make} ${desc} ${cat} ${uom}`.toLowerCase()
      };
    });
  }, [rmItems]);

  // O(1) Lookup Maps for Bulk Paste (Design Drawings prioritized first, then RM-BO)
  const exactLookupMap = useMemo(() => {
    const map = new Map<string, CatalogOption>();
    // Insert RM first so Design Drawings overwrite on exact collision (Design Drawing priority)
    indexedRm.forEach((opt) => map.set(normalizeKey(opt.name), opt));
    indexedFg.forEach((opt) => map.set(normalizeKey(opt.name), opt));
    return map;
  }, [indexedFg, indexedRm]);

  // Existing BOM index lookup by normalized name
  const existingBomIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    bomItems.forEach((line, idx) => {
      const k = normalizeKey(line.itemName || '');
      if (k && !map.has(k)) map.set(k, idx);
    });
    return map;
  }, [bomItems]);

  // Live Bulk Paste Matching Preview
  const bulkMatchResult = useMemo(() => {
    const parsed = parseBulkPasteText(bulkText);
    const matched: Array<{
      code: string;
      qty: number;
      option: CatalogOption;
      existingIndex: number | null;
    }> = [];
    const notFound: Array<{ code: string; qty: number }> = [];

    // Aggregate duplicate pasted codes within the same paste batch
    const batchMap = new Map<string, { code: string; qty: number; option: CatalogOption; existingIndex: number | null }>();

    for (const row of parsed) {
      const norm = normalizeKey(row.code);
      if (!norm) continue;

      let opt = exactLookupMap.get(norm) || null;
      if (!opt) {
        // Fallback: unambiguous substring match (check Design Drawings first, then RM-BO)
        const fgHits = indexedFg.filter((o) => o.name.toLowerCase().includes(norm));
        if (fgHits.length === 1) {
          opt = fgHits[0];
        } else {
          const rmHits = indexedRm.filter((o) => o.name.toLowerCase().includes(norm));
          if (rmHits.length === 1) {
            opt = rmHits[0];
          }
        }
      }

      if (!opt) {
        notFound.push({ code: row.code, qty: row.qty });
        continue;
      }

      const optKey = normalizeKey(opt.name);
      const prev = batchMap.get(optKey);
      if (prev) {
        prev.qty += row.qty;
      } else {
        const existingIdx = existingBomIndexMap.has(optKey) ? existingBomIndexMap.get(optKey)! : null;
        batchMap.set(optKey, {
          code: row.code,
          qty: row.qty,
          option: opt,
          existingIndex: existingIdx
        });
      }
    }

    batchMap.forEach((v) => matched.push(v));

    const newMatches = matched.filter((m) => m.existingIndex === null);
    const existingMatches = matched.filter((m) => m.existingIndex !== null);
    const actionableCount = newMatches.length + (incrementDuplicates ? existingMatches.length : 0);

    return { matched, newMatches, existingMatches, notFound, actionableCount };
  }, [bulkText, exactLookupMap, indexedFg, indexedRm, existingBomIndexMap, incrementDuplicates]);

  const handleApplyBulkPaste = () => {
    if (bulkMatchResult.actionableCount === 0) return;

    const newItems: BomLineItem[] = bulkMatchResult.newMatches.map((m) => ({
      itemType: m.option.itemType,
      itemId: m.option.id,
      itemName: m.option.name,
      quantity: m.qty,
      uom: m.option.uom,
      description: m.option.description
    }));

    const increments = incrementDuplicates
      ? bulkMatchResult.existingMatches.map((m) => ({
          index: m.existingIndex!,
          addQty: m.qty
        }))
      : [];

    onBulkApplyBomItems(newItems, increments);
    setBulkText('');
    setIsBulkOpen(false);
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsBulkOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              isBulkOpen
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-orange-700 border-slate-200 hover:border-orange-200'
            }`}
          >
            <ClipboardPaste size={13} />
            <span>Bulk Paste Parts</span>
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

      {/* Bulk Paste Multi-Part Quick Add Panel */}
      {isBulkOpen && (
        <div className="p-3.5 rounded-xl bg-orange-50/50 border border-orange-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
              <ClipboardPaste size={13} className="text-orange-600" />
              <span>Paste Part Numbers (One per line, Comma, or Excel Columns)</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setBulkText('');
                setIsBulkOpen(false);
              }}
              className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>

          <textarea
            rows={4}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={`PART-1001\nPART-1002\t2\nPART-1003, 4`}
            className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:border-orange-500 focus:outline-none resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={incrementDuplicates}
                onChange={(e) => setIncrementDuplicates(e.target.checked)}
                className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
              />
              <span>Increment quantity if already in BOM</span>
            </label>

            <div className="flex items-center gap-2">
              {bulkText.trim() && (
                <button
                  type="button"
                  onClick={() => setBulkText('')}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                disabled={bulkMatchResult.actionableCount === 0}
                onClick={handleApplyBulkPaste}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <CheckCircle2 size={13} />
                <span>Add {bulkMatchResult.actionableCount} Matched</span>
              </button>
            </div>
          </div>

          {/* Live Match Preview */}
          {bulkText.trim() && (
            <div className="space-y-2 pt-2 border-t border-orange-200/70">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  New: {bulkMatchResult.newMatches.length}
                </span>
                {bulkMatchResult.existingMatches.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                    Already in BOM: {bulkMatchResult.existingMatches.length}{' '}
                    ({incrementDuplicates ? 'will increment qty' : 'will skip'})
                  </span>
                )}
                {bulkMatchResult.notFound.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                    Not Found: {bulkMatchResult.notFound.length}
                  </span>
                )}
              </div>

              <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                {bulkMatchResult.matched.map((m) => (
                  <div
                    key={m.option.name}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase shrink-0 ${
                          m.option.itemType === 'FG'
                            ? 'bg-sky-50 text-sky-700 border border-sky-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {m.option.itemType === 'FG' ? 'Drawing' : 'RM-BO'}
                      </span>
                      <span className="font-mono font-bold text-slate-900 truncate">{m.option.name}</span>
                    </div>
                    <span className="font-mono font-bold text-emerald-700 shrink-0">
                      {m.existingIndex !== null
                        ? incrementDuplicates
                          ? `+${m.qty} ${m.option.uom}`
                          : 'Skip'
                        : `${m.qty} ${m.option.uom}`}
                    </span>
                  </div>
                ))}

                {bulkMatchResult.notFound.map((nf, idx) => (
                  <div
                    key={`${nf.code}-${idx}`}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-red-50/70 border border-red-200 text-[11px]"
                  >
                    <div className="flex items-center gap-1.5 min-w-0 text-red-700">
                      <AlertCircle size={12} className="shrink-0" />
                      <span className="font-mono font-bold truncate">{nf.code}</span>
                    </div>
                    <span className="text-[10px] font-bold text-red-600 shrink-0">Not in Master</span>
                  </div>
                ))}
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
                onClick={() => setIsBulkOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-all"
              >
                <ClipboardPaste size={13} />
                <span>Bulk Paste Parts</span>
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
            const isRmBo = line.itemType === 'RM-BO';
            return (
              <div
                key={originalIndex}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-orange-300 transition-all space-y-2 shadow-2xs"
              >
                {/* Row Top Toolbar */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-slate-200 text-slate-600 text-[10px] font-mono font-bold flex items-center justify-center">
                      #{originalIndex + 1}
                    </span>

                    <div className="inline-flex rounded-lg p-0.5 bg-slate-200/70 border border-slate-300">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateBomItem(originalIndex, {
                            itemType: 'FG',
                            itemId: undefined,
                            itemName: '',
                            uom: 'NOS'
                          })
                        }
                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                          !isRmBo
                            ? 'bg-orange-500 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Design Drawing
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateBomItem(originalIndex, {
                            itemType: 'RM-BO',
                            itemId: undefined,
                            itemName: '',
                            uom: 'Nos'
                          })
                        }
                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                          isRmBo
                            ? 'bg-orange-500 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        RM-BO
                      </button>
                    </div>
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
                      itemType={line.itemType}
                      value={line.itemName}
                      options={isRmBo ? indexedRm : indexedFg}
                      onSelect={(opt) =>
                        onUpdateBomItem(originalIndex, {
                          itemType: opt.itemType,
                          itemId: opt.id,
                          itemName: opt.name,
                          uom: opt.uom,
                          description: line.description || opt.description || ''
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

                {/* Line Note */}
                <input
                  type="text"
                  value={line.description || ''}
                  onChange={(e) => onUpdateBomItem(originalIndex, { description: e.target.value })}
                  placeholder="Line note (optional)"
                  className="w-full px-3 py-1.5 bg-white/80 border border-slate-200 rounded-lg text-[11px] text-slate-700 placeholder-slate-400 focus:bg-white focus:border-orange-500 focus:outline-none"
                />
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
