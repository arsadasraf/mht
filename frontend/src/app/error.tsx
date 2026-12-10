'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';
import Link from 'next/link';

export default function GlobalAppError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log technical diagnostics to console only — never render raw error details to UI
    console.error('[App Error Boundary]:', error?.digest || 'unexpected-ui-error');
  }, [error]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 border-t-4 border-t-amber-400 shadow-sm overflow-hidden">
        <div className="p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center mx-auto">
            <AlertTriangle size={24} />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
              Something went sideways
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              We hit an unexpected snag while loading this screen. Your data is safe — try refreshing this view or head back to the dashboard.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              <RotateCcw size={14} />
              <span>Try Again</span>
            </button>
            <Link
              href="/crm/dashboard"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all"
            >
              <Home size={14} />
              <span>Go to Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
