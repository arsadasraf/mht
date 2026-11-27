'use client';

import React, { useState } from 'react';
import { FileSpreadsheet, Loader2 } from 'lucide-react';
import { useAppDispatch } from '../../../store/hooks';
import { addToast } from '../../../store/uiSlice';
import {
  downloadWorkOrderExcel,
  DownloadWorkOrderExcelOptions
} from '../utils/downloadProjectExcel';

interface WorkOrderExcelButtonProps extends DownloadWorkOrderExcelOptions {
  /** 'toolbar' renders a full button with label; 'icon' renders a compact icon-only action button */
  variant?: 'toolbar' | 'icon';
  label?: string;
  title?: string;
  className?: string;
}

export default function WorkOrderExcelButton({
  projectId,
  status,
  search,
  modulePrefix = 'project-setup',
  fileNameHint,
  variant = 'toolbar',
  label = 'Download Excel',
  title,
  className = ''
}: WorkOrderExcelButtonProps) {
  const dispatch = useAppDispatch();
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const res = await downloadWorkOrderExcel({
        projectId,
        status,
        search,
        modulePrefix,
        fileNameHint
      });
      dispatch(
        addToast({
          type: 'success',
          title: 'Excel Downloaded',
          message: `All set! ${res.fileName || 'Work Order Excel tracker'} downloaded.`
        })
      );
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          title: 'Download Failed',
          message: err?.message || 'Could not download Excel tracker right now. Please try again.'
        })
      );
    } finally {
      setIsDownloading(false);
    }
  };

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={handleDownload}
        disabled={isDownloading}
        title={title || 'Download Excel Tracker'}
        className={`p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 border border-transparent hover:border-emerald-200 transition-colors cursor-pointer disabled:opacity-50 ${className}`}
      >
        {isDownloading ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={isDownloading}
      title={title || 'Download styled Excel tracker (.xlsx)'}
      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50 shrink-0 ${className}`}
    >
      {isDownloading ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
      <span>{isDownloading ? 'Exporting...' : label}</span>
    </button>
  );
}
