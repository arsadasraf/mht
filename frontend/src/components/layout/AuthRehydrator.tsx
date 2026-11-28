'use client';

import { useEffect, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAppDispatch } from '../../store/hooks';
import { setCredentials, clearCredentials } from '../../store/authSlice';
import { apiSlice } from '../../store/apiSlice';
import { AUTH_SYNC_KEY, clearLocalAuthStorage } from '../../utils/authSession';

export default function AuthRehydrator() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pathname = usePathname();
  const hasInitialized = useRef(false);

  useEffect(() => {
    if (hasInitialized.current) return;
    hasInitialized.current = true;

    if (typeof window === 'undefined') return;

    const storedToken = localStorage.getItem('mht_access_token');
    const storedUserStr = localStorage.getItem('mht_user');

    // 1. Instant optimistic rehydration from localStorage (supports HttpOnly cookie sessions too)
    if (storedUserStr) {
      try {
        const storedUser = JSON.parse(storedUserStr);
        if (storedUser && (storedUser.id || storedUser._id || storedUser.email)) {
          dispatch(
            setCredentials({
              user: storedUser,
              accessToken: storedToken || undefined
            })
          );
        }
      } catch {
        // invalid JSON
      }
    }

    const hydrateSession = async () => {
      try {
        const meRes = await fetch('/api/v1/admin/auth/me', {
          headers: storedToken ? { Authorization: `Bearer ${storedToken}` } : {},
          credentials: 'include'
        });

        if (meRes.ok) {
          const data = await meRes.json();
          if (data?.success && data?.user) {
            if (data.accessToken) {
              localStorage.setItem('mht_access_token', data.accessToken);
            }
            localStorage.setItem('mht_user', JSON.stringify(data.user));
            dispatch(
              setCredentials({
                user: data.user,
                accessToken: data.accessToken || storedToken || undefined
              })
            );
            return;
          }
        }

        // 2. Access cookie expired or missing — attempt silent refresh via HttpOnly refreshToken cookie
        const refreshToken = localStorage.getItem('mht_refresh_token');
        const refreshRes = await fetch('/api/v1/admin/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(refreshToken ? { refreshToken } : {}),
          credentials: 'include'
        });

        if (refreshRes.ok) {
          const refData = await refreshRes.json();
          if (refData?.success) {
            if (refData.accessToken) {
              localStorage.setItem('mht_access_token', refData.accessToken);
            }
            if (refData.refreshToken) {
              localStorage.setItem('mht_refresh_token', refData.refreshToken);
            }
            if (refData.user) {
              localStorage.setItem('mht_user', JSON.stringify(refData.user));
              dispatch(
                setCredentials({
                  user: refData.user,
                  accessToken: refData.accessToken || undefined
                })
              );
              return;
            }
            // Fallback: fetch /me with newly rotated cookie
            const retryMe = await fetch('/api/v1/admin/auth/me', { credentials: 'include' });
            if (retryMe.ok) {
              const retryData = await retryMe.json();
              if (retryData?.success && retryData?.user) {
                localStorage.setItem('mht_user', JSON.stringify(retryData.user));
                dispatch(setCredentials({ user: retryData.user }));
                return;
              }
            }
          }
        }

        // 3. Session is genuinely unauthenticated / expired — cleanly finish loading
        clearLocalAuthStorage();
        dispatch(clearCredentials());
      } catch {
        clearLocalAuthStorage();
        dispatch(clearCredentials());
      }
    };

    hydrateSession();
  }, [dispatch]);

  // Cross-tab auth synchronization (logging out or logging in syncs all open tabs)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleStorage = (e: StorageEvent) => {
      if (e.key !== AUTH_SYNC_KEY || !e.newValue) return;
      try {
        const evt = JSON.parse(e.newValue);
        if (evt?.type === 'LOGOUT') {
          clearLocalAuthStorage();
          dispatch(clearCredentials());
          dispatch(apiSlice.util.resetApiState());
          if (pathname !== '/login') {
            router.replace('/login');
          }
        } else if (evt?.type === 'LOGIN') {
          const userStr = localStorage.getItem('mht_user');
          if (userStr) {
            const parsedUser = JSON.parse(userStr);
            dispatch(setCredentials({ user: parsedUser }));
          }
        }
      } catch {
        // ignore
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [dispatch, router, pathname]);

  return null;
}
