'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert, LogOut } from 'lucide-react';
import { useAppSelector, useAppDispatch } from '../../store/hooks';
import { clearCredentials } from '../../store/authSlice';
import { useSendHeartbeatMutation } from '../../modules/admin/api/adminApi';

interface ConflictPayload {
  device: string;
  message: string;
}

const playSecurityAlarmTone = () => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [880, 660, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.08, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.15);
    });
  } catch {
    // Browser autoplay policy may block audio if user hasn't interacted; visual alarm still shows
  }
};

export default function HeartbeatTracker() {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const [sendHeartbeat] = useSendHeartbeatMutation();
  const lastTabRef = useRef<string>('');
  const conflictTriggeredRef = useRef(false);

  const [conflict, setConflict] = useState<ConflictPayload | null>(null);
  const [countdown, setCountdown] = useState(3);

  const finishConflictLogout = useCallback(
    (deviceName?: string) => {
      dispatch(clearCredentials());
      const q = new URLSearchParams({
        reason: 'another_device',
        ...(deviceName ? { device: deviceName } : {})
      });
      router.replace(`/login?${q.toString()}`);
    },
    [dispatch, router]
  );

  // Listen for global single-device session conflict events from apiSlice
  useEffect(() => {
    const handleConflict = (ev: Event) => {
      if (conflictTriggeredRef.current) return;
      conflictTriggeredRef.current = true;
      const detail = (ev as CustomEvent<ConflictPayload>).detail || {
        device: 'another device',
        message: 'You were signed out because your account was logged in on another device.'
      };
      setConflict(detail);
      setCountdown(3);
      playSecurityAlarmTone();
    };

    window.addEventListener('mht:session-conflict', handleConflict);
    return () => window.removeEventListener('mht:session-conflict', handleConflict);
  }, []);

  // Auto-logout countdown once conflict alarm is active
  useEffect(() => {
    if (!conflict) return;
    if (countdown <= 0) {
      finishConflictLogout(conflict.device);
      return;
    }
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [conflict, countdown, finishConflictLogout]);

  // Periodic heartbeat (every 10 seconds) to track presence & detect logins on another device rapidly
  useEffect(() => {
    if (!isAuthenticated || conflict) return;

    if (lastTabRef.current !== pathname) {
      lastTabRef.current = pathname;
      sendHeartbeat({ currentActiveTab: pathname }).catch(() => {});
    }

    const interval = setInterval(() => {
      sendHeartbeat({ currentActiveTab: pathname }).catch(() => {});
    }, 10000);

    return () => clearInterval(interval);
  }, [pathname, isAuthenticated, conflict, sendHeartbeat]);

  if (!conflict) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-red-200 shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
        {/* Crisp White Header with Amber Top Accent Stripe */}
        <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 border border-red-200 flex items-center justify-center shrink-0 animate-pulse">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
              Signed In On Another Device
            </h3>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 font-semibold leading-relaxed">
            {conflict.message}
          </div>

          <p className="text-xs text-slate-600">
            For security, only one active session is allowed per account. Redirecting to sign in in{' '}
            <span className="font-mono font-extrabold text-orange-600">{countdown}s</span>...
          </p>

          <button
            type="button"
            onClick={() => finishConflictLogout(conflict.device)}
            className="w-full py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Go to Sign In Now</span>
          </button>
        </div>
      </div>
    </div>
  );
}
