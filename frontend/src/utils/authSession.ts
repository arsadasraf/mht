import { AppDispatch } from '../store';
import { clearCredentials } from '../store/authSlice';
import { apiSlice } from '../store/apiSlice';
import { User } from '../types/auth';
import { getFirstAccessibleRoute, isRouteAllowed, hasRootAccess } from './rbac';

export const AUTH_SYNC_KEY = 'mht_auth_sync_event';

export function broadcastAuthEvent(type: 'LOGIN' | 'LOGOUT') {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(AUTH_SYNC_KEY, JSON.stringify({ type, ts: Date.now() }));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function clearLocalAuthStorage() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('mht_access_token');
    localStorage.removeItem('mht_refresh_token');
    localStorage.removeItem('mht_user');
  } catch {
    // ignore
  }
}

export function resolvePostLoginRoute(user: User | null | undefined, nextParam?: string | null): string {
  const defaultRoute = getFirstAccessibleRoute(user);
  if (!nextParam || typeof nextParam !== 'string') return defaultRoute;

  const trimmed = nextParam.trim();
  // Security: only allow safe internal relative paths, never external URLs or /login loop
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/login') || trimmed === '/') {
    return defaultRoute;
  }

  if (hasRootAccess(user) || isRouteAllowed(trimmed, user)) {
    return trimmed;
  }

  return defaultRoute;
}

export async function performLogout(
  dispatch: AppDispatch,
  router: { replace: (href: string) => void }
) {
  try {
    await fetch('/api/v1/admin/auth/logout', {
      method: 'POST',
      credentials: 'include'
    });
  } catch {
    // Always proceed with client cleanup even if network fails
  }

  clearLocalAuthStorage();
  dispatch(clearCredentials());
  dispatch(apiSlice.util.resetApiState());
  broadcastAuthEvent('LOGOUT');
  router.replace('/login');
}
