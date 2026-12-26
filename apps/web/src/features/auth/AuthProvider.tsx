import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AuthContext, type SessionView } from './context';
import { authService } from '../../services/auth';
import { ServiceError } from '../../services/http';
import { useLocation } from 'react-router';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionView>({ status: 'loading' });
  const { pathname } = useLocation();
  const pending = useRef<AbortController | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const refresh = useCallback(() => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    return authService
      .session(controller.signal)
      .then((session) => {
        if (!controller.signal.aborted) setState(session);
        return controller.signal.aborted ? null : session;
      })
      .catch((error) => {
        if (controller.signal.aborted) return null;
        const message = error instanceof Error ? error.message : 'No se pudo comprobar la sesión.';
        setState(
          error instanceof ServiceError && error.code === 'AUTH_UNAVAILABLE'
            ? { status: 'unavailable', message }
            : { status: 'error', message },
        );
        return null;
      })
      .finally(() => {
        if (pending.current === controller) pending.current = null;
      });
  }, []);
  const changed = useCallback(async () => {
    channel.current?.postMessage('changed');
    return refresh();
  }, [refresh]);
  useEffect(() => {
    const current = new BroadcastChannel('el-flaco-session');
    channel.current = current;
    current.onmessage = () => void refresh();
    const onFocus = () => {
      if (!document.hidden) void refresh();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      pending.current?.abort();
      current.close();
      channel.current = null;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refresh]);
  useEffect(() => {
    void refresh();
  }, [pathname, refresh]);
  useEffect(() => {
    if (state.status !== 'authenticated') return;
    const timer = window.setTimeout(
      () => void refresh(),
      Math.max(1000, new Date(state.expiresAt).getTime() - Date.now() + 100),
    );
    return () => window.clearTimeout(timer);
  }, [state, refresh]);
  return <AuthContext value={{ state, refresh, changed }}>{children}</AuthContext>;
}
