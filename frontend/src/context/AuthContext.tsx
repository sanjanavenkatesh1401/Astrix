import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api, getToken, setToken } from '../lib/api';
import type { AuthUser } from '../lib/types';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (tenantCode: string, email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
  can: (permission: string) => boolean;
  canAny: (...permissions: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const me = await api<AuthUser>('/auth/me');
        if (!cancelled) setUser(me);
      } catch {
        setToken(null);
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      setToken(null);
      setUser(null);
    };
    window.addEventListener('astrix:unauthorized', onUnauthorized);
    return () => window.removeEventListener('astrix:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (tenantCode: string, email: string, password: string) => {
    const result = await api('/auth/login', {
      method: 'POST',
      auth: false,
      body: { tenantCode, email, password },
    });
    setToken(result.accessToken);
    const me = await api<AuthUser>('/auth/me');
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const can = useCallback(
    (permission: string) => !!user?.permissions?.includes(permission),
    [user],
  );

  const canAny = useCallback(
    (...permissions: string[]) =>
      permissions.some((p) => !!user?.permissions?.includes(p)),
    [user],
  );

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, can, canAny }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
