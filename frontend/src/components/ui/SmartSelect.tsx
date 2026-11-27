'use client';

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Search, ChevronDown, Check, X } from 'lucide-react';
import { smartMatch } from '../../utils/smartSearch';

export interface SmartSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
}

export interface SmartSelectProps {
  value?: string | number | readonly string[];
  defaultValue?: string | number;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  children?: React.ReactNode;
  options?: SmartSelectOption[];
  className?: string;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  title?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  maxVisibleOptions?: number;
  'aria-label'?: string;
}

function extractText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement(node)) {
    return extractText((node.props as any)?.children);
  }
  return '';
}

function extractOptionsFromChildren(
  children: React.ReactNode,
  groupLabel?: string
): SmartSelectOption[] {
  const result: SmartSelectOption[] = [];

  React.Children.forEach(children, (child) => {
    if (!child) return;
    if (Array.isArray(child)) {
      result.push(...extractOptionsFromChildren(child, groupLabel));
      return;
    }
    if (!React.isValidElement(child)) return;

    const props: any = child.props || {};
    if (child.type === React.Fragment) {
      result.push(...extractOptionsFromChildren(props.children, groupLabel));
    } else if (child.type === 'optgroup') {
      result.push(...extractOptionsFromChildren(props.children, props.label || groupLabel));
    } else if (child.type === 'option') {
      const label = extractText(props.children).trim();
      const val = props.value !== undefined && props.value !== null ? String(props.value) : label;
      result.push({
        value: val,
        label: label || val,
        disabled: Boolean(props.disabled),
        group: groupLabel
      });
    }
  });

  return result;
}

/**
 * Drop-in keyword-searchable replacement for native HTML `<select>`.
 * Powered by `smartMatch` (case-insensitive, space-removed, separator-tolerant).
 */
export default function SmartSelect({
  value,
  defaultValue,
  onChange,
  children,
  options: explicitOptions,
  className = '',
  disabled = false,
  required = false,
  name,
  id,
  title,
  placeholder,
  searchPlaceholder = 'Type to search...',
  maxVisibleOptions = 80,
  'aria-label': ariaLabel
}: SmartSelectProps) {
  const [internalValue, setInternalValue] = useState<string>(
    defaultValue !== undefined ? String(defaultValue) : ''
  );
  const currentValue = value !== undefined && value !== null ? String(value) : internalValue;

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const options = useMemo<SmartSelectOption[]>(() => {
    if (Array.isArray(explicitOptions)) return explicitOptions;
    return extractOptionsFromChildren(children);
  }, [explicitOptions, children]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === currentValue) || null,
    [options, currentValue]
  );

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) {
      return { items: options.slice(0, maxVisibleOptions), total: options.length };
    }
    const matches = options.filter((opt) =>
      smartMatch(searchQuery, opt.label, opt.value, opt.group)
    );
    return { items: matches.slice(0, maxVisibleOptions), total: matches.length };
  }, [options, searchQuery, maxVisibleOptions]);

  const updatePopoverPosition = useCallback(() => {
    if (!containerRef.current || !popoverRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const popEl = popoverRef.current;
    const desiredWidth = Math.max(rect.width, 288);
    const maxWidth = Math.min(desiredWidth, window.innerWidth - 16);
    const popHeight = Math.min(popEl.offsetHeight || 300, 320);

    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < popHeight + 12 && rect.top > spaceBelow;

    let top = openUp ? rect.top - popHeight - 6 : rect.bottom + 6;
    if (top < 8) top = 8;
    if (top + popHeight > window.innerHeight - 8) {
      top = Math.max(8, window.innerHeight - popHeight - 8);
    }

    let left = rect.left;
    if (left + maxWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - maxWidth - 8);
    }

    popEl.style.top = `${Math.round(top)}px`;
    popEl.style.left = `${Math.round(left)}px`;
    popEl.style.width = `${Math.round(maxWidth)}px`;
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const rafId = requestAnimationFrame(() => {
      updatePopoverPosition();
    });

    const focusTimer = setTimeout(() => {
      updatePopoverPosition();
      searchInputRef.current?.focus();
    }, 25);

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    const handleReposition = () => {
      updatePopoverPosition();
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updatePopoverPosition, filtered.items.length]);

  const handleSelectOption = (opt: SmartSelectOption) => {
    if (opt.disabled) return;
    if (value === undefined) {
      setInternalValue(opt.value);
    }
    if (onChange) {
      const syntheticEvent = {
        target: { value: opt.value, name: name || '', id: id || '' },
        currentTarget: { value: opt.value, name: name || '', id: id || '' }
      } as React.ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }
    setIsOpen(false);
    setSearchQuery('');
  };

  const displayLabel =
    selectedOption?.label ||
    (currentValue ? currentValue : placeholder || options[0]?.label || 'Select...');

  const isFullWidth = className.includes('w-full') || className.includes('flex-1');

  return (
    <div
      ref={containerRef}
      className={`relative ${isFullWidth ? 'block w-full' : 'inline-block'}`}
    >
      {/* Hidden input for native HTML form `required` validation */}
      {required && (
        <input
          tabIndex={-1}
          autoComplete="off"
          value={currentValue}
          onChange={() => {}}
          required
          aria-hidden="true"
          className="sr-only pointer-events-none"
        />
      )}

      <button
        type="button"
        id={id}
        title={title || displayLabel}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setSearchQuery('');
          setIsOpen((prev) => !prev);
        }}
        className={`flex items-center justify-between gap-2 text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          className ||
          'w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 hover:border-slate-300'
        } ${isOpen ? 'ring-2 ring-orange-500/20 border-orange-400' : ''}`}
      >
        <span className="truncate flex-1">{displayLabel}</span>
        <ChevronDown
          size={14}
          className={`shrink-0 text-slate-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-orange-500' : ''
          }`}
        />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            className="fixed bg-white rounded-2xl shadow-2xl border border-slate-200 z-[9999] overflow-hidden"
          >
            {/* Smart Keyword Search Bar */}
            <div className="p-2 border-b border-slate-100 bg-slate-50/70">
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && filtered.items.length > 0) {
                      e.preventDefault();
                      const firstEnabled = filtered.items.find((o) => !o.disabled);
                      if (firstEnabled) handleSelectOption(firstEnabled);
                    }
                  }}
                  placeholder={searchPlaceholder}
                  className="w-full pl-8 pr-7 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* Options List */}
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100/80">
              {filtered.items.length === 0 ? (
                <div className="py-5 px-3 text-center text-xs text-slate-400">
                  No matching options found.
                </div>
              ) : (
                filtered.items.map((opt, idx) => {
                  const isSelected = opt.value === currentValue;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      type="button"
                      disabled={opt.disabled}
                      onClick={() => handleSelectOption(opt)}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                        opt.disabled
                          ? 'opacity-40 cursor-not-allowed bg-slate-50'
                          : isSelected
                          ? 'bg-orange-50/80 text-orange-950 font-bold cursor-pointer'
                          : 'text-slate-700 hover:bg-slate-50 font-medium cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{opt.label}</div>
                        {opt.group && (
                          <div className="text-[10px] text-slate-400 truncate">{opt.group}</div>
                        )}
                      </div>
                      {isSelected && <Check size={14} className="text-orange-600 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>

            {filtered.total > maxVisibleOptions && (
              <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 text-[10px] font-semibold text-slate-500 text-center">
                Showing top {maxVisibleOptions} of {filtered.total} — type keywords to narrow
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
