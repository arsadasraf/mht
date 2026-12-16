import {
  createApi,
  fetchBaseQuery,
  BaseQueryFn,
  FetchArgs,
  FetchBaseQueryError
} from '@reduxjs/toolkit/query/react';
import { getSafeErrorMessage } from '../utils/sanitizeErrorMessage';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: '/api/v1',
  credentials: 'include',
  prepareHeaders: (headers) => {
    // Anti-CSRF Custom Header
    headers.set('X-Requested-With', 'XMLHttpRequest');

    let token: string | null = null;
    if (typeof window !== 'undefined') {
      token = localStorage.getItem('mht_access_token');
    }
    if (token) {
      headers.set('authorization', `Bearer ${token}`);
    }
    return headers;
  }
});

const dispatchSessionConflict = (errData: any) => {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('mht_access_token');
  localStorage.removeItem('mht_refresh_token');
  localStorage.removeItem('mht_user');
  window.dispatchEvent(
    new CustomEvent('mht:session-conflict', {
      detail: {
        device: errData?.device || 'another device',
        message:
          errData?.message ||
          'You were signed out because your account was logged in on another device.'
      }
    })
  );
};

const baseQueryWithReauth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions
) => {
  let result = await rawBaseQuery(args, api, extraOptions);

  // Immediately handle Single-Device Session Conflict without attempting token refresh
  if (result.error && (result.error.data as any)?.code === 'SESSION_CONFLICT_ANOTHER_DEVICE') {
    dispatchSessionConflict(result.error.data);
    return result;
  }

  if (result.error && (result.error.status === 401 || (result.error.data as any)?.code === 'TOKEN_EXPIRED')) {
    // Attempt session refresh via HttpOnly cookie
    let refreshToken: string | null = null;
    if (typeof window !== 'undefined') {
      refreshToken = localStorage.getItem('mht_refresh_token');
    }

    const refreshResult = await rawBaseQuery(
      {
        url: '/admin/auth/refresh',
        method: 'POST',
        body: refreshToken ? { refreshToken } : undefined
      },
      api,
      extraOptions
    );

    if (refreshResult.error && (refreshResult.error.data as any)?.code === 'SESSION_CONFLICT_ANOTHER_DEVICE') {
      dispatchSessionConflict(refreshResult.error.data);
      return result;
    }

    if (refreshResult.data && (refreshResult.data as any).success) {
      // If server rotated tokens and set new HttpOnly cookies, retry original request
      result = await rawBaseQuery(args, api, extraOptions);
    } else if (refreshResult.error) {
      // If refresh failed, purge stale local storage items if any exist
      if (typeof window !== 'undefined') {
        localStorage.removeItem('mht_access_token');
        localStorage.removeItem('mht_refresh_token');
      }
    }
  }

  // Central Defense-in-Depth Error Sanitization across all RTK Query endpoints
  if (result.error) {
    const safeMsg = getSafeErrorMessage(result.error);
    const errObj = result.error as any;
    if (errObj.data && typeof errObj.data === 'object') {
      errObj.data = {
        ...errObj.data,
        message: safeMsg
      };
    } else {
      errObj.data = {
        success: false,
        message: safeMsg
      };
    }
  }

  return result;
};

export const apiSlice = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: [
    'User',
    'Role',
    'Lead',
    'Quotation',
    'CustomerPo',
    'Customer',
    'Project',
    'Milestone',
    'Bom',
    'Drawing',
    'Eco',
    'Vendor',
    'PurchaseOrder',
    'GateEntry',
    'QcInspection',
    'Inventory',
    'Allocation',
    'ServiceTicket',
    'AuditLog',
    'CrmMaster',
    'Session',
    'StageMaster',
    'DesignMaster',
    'ElectricalBom',
    'ElectricalMaster',
    'ElectricalDrawing',
    'ElectricalEco',
    'ElectricalDashboard',
    'AutomationBom',
    'AutomationMaster',
    'AutomationDrawing',
    'AutomationEco',
    'AutomationDashboard',
    'MaterialRequest',
    'WipInventory',
    'DeliveryChallan',
    'StoreMaster',
    'DesignDashboard',
    'Governance'
  ],
  endpoints: () => ({})
});
