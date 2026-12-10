'use client';

import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Loader2 } from 'lucide-react';
import SmartSelect from './SmartSelect';

export interface TablePaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  pageSizeOptions?: number[];
  isFetching?: boolean;
  itemLabel?: string;
  position?: 'top' | 'bottom';
}

export default function TablePagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [20, 50, 100],
  isFetching = false,
  itemLabel = 'records',
  position = 'bottom'
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startItem = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = total === 0 ? 0 : Math.min(total, safePage * pageSize);

  const pageNumbers = useMemo(() => {
    const pages: Array<number | 'ellipsis'> = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
      return pages;
    }

    pages.push(1);
    const left = Math.max(2, safePage - 1);
    const right = Math.min(totalPages - 1, safePage + 1);

    if (left > 2) pages.push('ellipsis');
    for (let i = left; i <= right; i++) pages.push(i);
    if (right < totalPages - 1) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  }, [safePage, totalPages]);

  return (
    <div
      className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-slate-50/70 text-xs ${
        position === 'top'
          ? 'border-b border-slate-200 rounded-t-2xl'
          : 'border-t border-slate-200 rounded-b-2xl'
      }`}
    >
      {/* Left: Range Summary */}
      <div className="flex items-center gap-2 text-slate-600 font-medium">
        <span>
          Showing <span className="font-bold text-slate-900">{startItem}</span>–
          <span className="font-bold text-slate-900">{endItem}</span> of{' '}
          <span className="font-bold text-slate-900">{total.toLocaleString('en-IN')}</span> {itemLabel}
        </span>
        {isFetching && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600">
            <Loader2 size={12} className="animate-spin" />
            <span>Loading...</span>
          </span>
        )}
      </div>

      {/* Right: Page Size + Navigation */}
      <div className="flex flex-wrap items-center justify-center sm:justify-end gap-3">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500">Rows:</span>
          <div className="w-20">
            <SmartSelect
              value={String(pageSize)}
              onChange={(e) => {
                const next = Number(e.target.value) || 50;
                onPageSizeChange(next);
              }}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-hidden focus:border-orange-500 cursor-pointer"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={String(opt)}>
                  {opt}
                </option>
              ))}
            </SmartSelect>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1 || isFetching}
            onClick={() => onPageChange(1)}
            title="First page"
            className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronsLeft size={14} />
          </button>
          <button
            type="button"
            disabled={safePage <= 1 || isFetching}
            onClick={() => onPageChange(safePage - 1)}
            title="Previous page"
            className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft size={14} />
            <span className="hidden sm:inline">Prev</span>
          </button>

          <div className="flex items-center gap-1 px-1">
            {pageNumbers.map((item, idx) =>
              item === 'ellipsis' ? (
                <span key={`e-${idx}`} className="px-1.5 text-slate-400 font-bold select-none">
                  ...
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  disabled={isFetching}
                  onClick={() => onPageChange(item)}
                  className={`min-w-[30px] h-[30px] px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    item === safePage
                      ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item}
                </button>
              )
            )}
          </div>

          <button
            type="button"
            disabled={safePage >= totalPages || isFetching}
            onClick={() => onPageChange(safePage + 1)}
            title="Next page"
            className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight size={14} />
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages || isFetching}
            onClick={() => onPageChange(totalPages)}
            title="Last page"
            className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronsRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
