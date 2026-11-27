'use client';

export interface DownloadWorkOrderExcelOptions {
  /** Single Work Order ID / workOrderNumber / projectId. Omit or pass 'ALL' to export multiple Work Orders. */
  projectId?: string;
  /** Optional status filter when exporting multiple Work Orders */
  status?: string;
  /** Optional search keyword when exporting multiple Work Orders */
  search?: string;
  /** Module endpoint prefix: 'project-setup' (default) or 'production-trial' */
  modulePrefix?: 'project-setup' | 'production-trial';
  /** Optional friendly label for filename fallback */
  fileNameHint?: string;
}

/**
 * Downloads a styled .xlsx Work Order Tracker (1 tab per Work Order with
 * Purchase Sub-Categories, Assembly Parallel Lines, and Attached Stages & Sub-Stages).
 */
export async function downloadWorkOrderExcel(
  options: DownloadWorkOrderExcelOptions = {}
): Promise<{ success: boolean; fileName?: string; message?: string }> {
  const {
    projectId,
    status,
    search,
    modulePrefix = 'project-setup',
    fileNameHint
  } = options;

  const isSingle = Boolean(projectId && projectId !== 'ALL');
  let url = '';

  if (isSingle) {
    url = `/api/v1/${modulePrefix}/projects/${encodeURIComponent(projectId!)}/export-excel`;
  } else {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.set('status', status);
    if (search && search.trim()) params.set('search', search.trim());
    const qs = params.toString();
    url = `/api/v1/${modulePrefix}/projects/export-excel${qs ? `?${qs}` : ''}`;
  }

  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest'
  };
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('mht_access_token');
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    headers
  });

  if (!response.ok) {
    let errMsg = 'We could not download the Excel sheet right now. Please try again.';
    try {
      const json = await response.json();
      if (json?.message) errMsg = json.message;
    } catch {
      // ignore non-json error body
    }
    throw new Error(errMsg);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName =
    match?.[1] ||
    (fileNameHint ? `${fileNameHint.replace(/[^a-zA-Z0-9_-]/g, '_')}_Tracker.xlsx` : `WorkOrders_Tracker_${dateStamp}.xlsx`);

  const blobUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(blobUrl);

  return { success: true, fileName };
}
