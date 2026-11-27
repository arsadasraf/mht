'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Filter,
  ArrowUp,
  ArrowDown,
  Search,
  Check,
  X,
  RotateCcw
} from 'lucide-react';
import { smartMatch } from '../../utils/smartSearch';

export interface DistinctValueItem {
  value: string;
  count: number;
}

export interface ExcelColumnFilterProps {
  title: string;
  columnKey: string;
  distinctValues?: DistinctValueItem[];
  selectedValues?: string[] | null; // null or undefined means no filter is applied (all values allowed)
  onFilterChange: (selected: string[] | null) => void;
  currentSortField?: string;
  currentSortDirection?: 'asc' | 'desc';
  onSortChange?: (field: string, direction: 'asc' | 'desc') => void;
  align?: 'left' | 'right';
  className?: string;
}

export default function ExcelColumnFilter({
  title,
  columnKey,
  distinctValues = [],
  selectedValues = null,
  onFilterChange,
  currentSortField,
  currentSortDirection,
  onSortChange,
  align = 'left',
  className = ''
}: ExcelColumnFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [computedAlign, setComputedAlign] = useState<'left' | 'right'>(align);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Safe array references to prevent runtime undefined crashes
  const safeDistinctValues = useMemo(() => Array.isArray(distinctValues) ? distinctValues : [], [distinctValues]);
  const safeSelectedValues = useMemo(() => Array.isArray(selectedValues) ? selectedValues : null, [selectedValues]);

  // Draft selection while the popover is open
  const [draftSelected, setDraftSelected] = useState<Set<string>>(() => {
    if (!safeSelectedValues) {
      return new Set(safeDistinctValues.map((d) => d.value));
    }
    return new Set(safeSelectedValues);
  });

  // When popover opens, initialize draft selection and auto-detect right-edge alignment
  useEffect(() => {
    if (isOpen) {
      if (!safeSelectedValues) {
        setDraftSelected(new Set(safeDistinctValues.map((d) => d.value)));
      } else {
        setDraftSelected(new Set(safeSelectedValues));
      }
      setSearchValue('');

      if (popoverRef.current && typeof window !== 'undefined') {
        const rect = popoverRef.current.getBoundingClientRect();
        if (align === 'right' || rect.left + 270 > window.innerWidth) {
          setComputedAlign('right');
        } else {
          setComputedAlign('left');
        }
      }
    }
    // Only run when isOpen transitions to true so live parent re-renders don't reset user's open popover
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Prevent parent table containers (.overflow-hidden / .overflow-x-auto) from clipping the open popover
  useEffect(() => {
    if (!isOpen || !popoverRef.current) return;

    const modifiedOverflowHidden: HTMLElement[] = [];
    const modifiedOverflowXAuto: Array<{ el: HTMLElement; mode: 'visible' | 'pad' }> = [];

    let el: HTMLElement | null = popoverRef.current.parentElement;
    while (el && el !== document.body) {
      if (el.classList.contains('overflow-hidden')) {
        el.classList.remove('overflow-hidden');
        el.classList.add('overflow-visible');
        modifiedOverflowHidden.push(el);
      }
      if (el.classList.contains('overflow-x-auto')) {
        if (el.scrollWidth <= el.clientWidth + 2) {
          el.classList.remove('overflow-x-auto');
          el.classList.add('overflow-visible');
          modifiedOverflowXAuto.push({ el, mode: 'visible' });
        } else {
          el.classList.add('pb-80');
          modifiedOverflowXAuto.push({ el, mode: 'pad' });
        }
      }
      el = el.parentElement;
    }

    return () => {
      modifiedOverflowHidden.forEach((node) => {
        node.classList.remove('overflow-visible');
        node.classList.add('overflow-hidden');
      });
      modifiedOverflowXAuto.forEach(({ el: node, mode }) => {
        if (mode === 'visible') {
          node.classList.remove('overflow-visible');
          node.classList.add('overflow-x-auto');
        } else {
          node.classList.remove('pb-80');
        }
      });
    };
  }, [isOpen]);

  // Handle clicking outside to close
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Is this column currently filtered?
  const isFiltered = useMemo(() => {
    if (!safeSelectedValues) return false;
    // If safeSelectedValues has fewer items than safeDistinctValues, a filter is active
    return safeSelectedValues.length < safeDistinctValues.length;
  }, [safeSelectedValues, safeDistinctValues]);

  // Filtered distinct values using Universal Smart Search (case-insensitive, space-removed, separator-tolerant)
  const visibleValues = useMemo(() => {
    if (!searchValue.trim()) return safeDistinctValues;
    return safeDistinctValues.filter((item) => smartMatch(searchValue, item.value));
  }, [safeDistinctValues, searchValue]);

  // Are all visible values checked?
  const isAllVisibleSelected = useMemo(() => {
    if (visibleValues.length === 0) return false;
    return visibleValues.every((item) => draftSelected.has(item.value));
  }, [visibleValues, draftSelected]);

  // Toggle "Select All"
  const handleToggleSelectAll = () => {
    setDraftSelected((prev) => {
      const next = new Set(prev);
      if (isAllVisibleSelected) {
        // Deselect visible values
        visibleValues.forEach((item) => next.delete(item.value));
      } else {
        // Select all visible values
        visibleValues.forEach((item) => next.add(item.value));
      }
      return next;
    });
  };

  // Toggle single item
  const handleToggleItem = (val: string) => {
    setDraftSelected((prev) => {
      const next = new Set(prev);
      if (next.has(val)) {
        next.delete(val);
      } else {
        next.add(val);
      }
      return next;
    });
  };

  // Apply Filter
  const handleApply = () => {
    if (draftSelected.size === safeDistinctValues.length) {
      // All selected = no filter
      onFilterChange(null);
    } else {
      onFilterChange(Array.from(draftSelected));
    }
    setIsOpen(false);
  };

  // Clear Filter for this column
  const handleClear = () => {
    onFilterChange(null);
    setDraftSelected(new Set(safeDistinctValues.map((d) => d.value)));
    setIsOpen(false);
  };

  // Sort handlers
  const handleSortAsc = () => {
    if (onSortChange) {
      onSortChange(columnKey, 'asc');
    }
    setIsOpen(false);
  };

  const handleSortDesc = () => {
    if (onSortChange) {
      onSortChange(columnKey, 'desc');
    }
    setIsOpen(false);
  };

  const isSortedAsc = currentSortField === columnKey && currentSortDirection === 'asc';
  const isSortedDesc = currentSortField === columnKey && currentSortDirection === 'desc';

  return (
    <div className={`relative inline-flex items-center gap-1.5 select-none ${className}`} ref={popoverRef}>
      {/* Column Title with direct Sort click */}
      <span className="font-bold text-slate-700 tracking-wider text-[11px] truncate">
        {title}
      </span>

      {/* Excel Filter Trigger Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        className={`p-1 rounded-md transition-all cursor-pointer flex items-center justify-center shrink-0 ${
          isFiltered
            ? 'bg-orange-500 text-white shadow-xs hover:bg-orange-600'
            : isSortedAsc || isSortedDesc
            ? 'bg-slate-200 text-slate-800 hover:bg-slate-300'
            : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/80'
        }`}
        title={`Filter & sort by ${title}`}
      >
        <Filter className={`w-3 h-3 ${isFiltered ? 'fill-white stroke-white' : ''}`} />
      </button>

      {/* Floating Excel-Style Filter Popover */}
      {isOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-full mt-2 z-[100] w-64 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 text-xs text-slate-800 normal-case tracking-normal font-normal ${
            computedAlign === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {/* Popover Header: Column Name */}
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="font-bold text-slate-800 text-[11px] uppercase tracking-wider truncate">
              {title}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 1. Sorting Options (A to Z / Z to A) */}
          {onSortChange && (
            <div className="p-1.5 border-b border-slate-100 space-y-0.5">
              <button
                type="button"
                onClick={handleSortAsc}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                  isSortedAsc
                    ? 'bg-orange-50 text-orange-600 font-bold'
                    : 'text-slate-700 hover:bg-slate-100 font-medium'
                }`}
              >
                <div className="flex items-center gap-2">
                  <ArrowUp className="w-3.5 h-3.5 text-slate-400" />
                  <span>Sort A to Z (Ascending)</span>
                </div>
                {isSortedAsc && <Check className="w-3.5 h-3.5 text-orange-600" />}
              </button>

              <button
                type="button"
                onClick={handleSortDesc}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                  isSortedDesc
                    ? 'bg-orange-50 text-orange-600 font-bold'
                    : 'text-slate-700 hover:bg-slate-100 font-medium'
                }`}
              >
                <div className="flex items-center gap-2">
                  <ArrowDown className="w-3.5 h-3.5 text-slate-400" />
                  <span>Sort Z to A (Descending)</span>
                </div>
                {isSortedDesc && <Check className="w-3.5 h-3.5 text-orange-600" />}
              </button>
            </div>
          )}

          {/* 2. In-Popover Value Search */}
          <div className="p-2 border-b border-slate-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search values..."
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-orange-500 focus:bg-white"
              />
              {searchValue && (
                <button
                  type="button"
                  onClick={() => setSearchValue('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* 3. Distinct Values Checklist */}
          <div className="p-2 space-y-1 max-h-48 overflow-y-auto scrollbar-thin">
            {/* (Select All) Checkbox */}
            <label className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={isAllVisibleSelected}
                onChange={handleToggleSelectAll}
                className="w-3.5 h-3.5 rounded border-slate-300 text-orange-500 focus:ring-orange-500 cursor-pointer"
              />
              <span className="flex-1 truncate">(Select All)</span>
              <span className="text-[10px] text-slate-400 font-normal">
                {visibleValues.length}
              </span>
            </label>

            {visibleValues.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400 italic">
                No matching values found.
              </div>
            ) : (
              visibleValues.map((item) => {
                const isChecked = draftSelected.has(item.value);

                return (
                  <label
                    key={item.value}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer text-xs text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleToggleItem(item.value)}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-orange-500 focus:ring-orange-500 cursor-pointer"
                    />
                    <span className="flex-1 truncate" title={item.value}>
                      {item.value || '(Blank)'}
                    </span>
                    <span className="text-[10px] text-slate-400 px-1 py-0.2 bg-slate-100 rounded font-mono">
                      {item.count}
                    </span>
                  </label>
                );
              })
            )}
          </div>

          {/* 4. Footer Actions (Clear Filter & Apply) */}
          <div className="p-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleClear}
              className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-orange-600 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear Filter</span>
            </button>

            <button
              type="button"
              onClick={handleApply}
              className="px-3 py-1 bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export { ExcelColumnFilter };
