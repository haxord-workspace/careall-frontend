import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { clearFileCache, lastProfile, onAuthLost, post, refresh, setToken } from './api';

export type Flags = { view: boolean; create: boolean; edit: boolean; delete: boolean; approve: boolean };
export interface Profile {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  type: 'staff' | 'client';
  mustChangePassword: boolean;
  role: { id: string; code: string; name: string };
  organisation: { id: string; name: string; shortName: string } | null;
  partner: { id: string; name: string } | null;
  permissions: Record<string, Flags>;
}

interface AuthState {
  user: Profile | null;
  ready: boolean;
  login: (username: string, password: string, portal: 'staff' | 'client') => Promise<Profile>;
  logout: (next?: string) => Promise<void>;
  setUser: (p: Profile) => void;
  can: (module: string, action?: keyof Flags) => boolean;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onAuthLost(() => {
      setToken(null);
      setUser(null);
    });
    refresh().then((ok) => {
      if (ok) setUser(lastProfile as Profile);
      setReady(true);
    });
  }, []);

  const login = useCallback(async (username: string, password: string, portal: 'staff' | 'client') => {
    const r = await post<{ accessToken: string; user: Profile }>('/auth/login', { username, password, portal });
    setToken(r.accessToken);
    setUser(r.user);
    return r.user;
  }, []);

  /** Signs out and reloads, so nothing of the previous user (cached data, file blobs) stays in memory. */
  const logout = useCallback(async (next = '/login') => {
    try {
      await post('/auth/logout');
    } catch {
      // already signed out
    }
    setToken(null);
    clearFileCache();
    window.location.replace(next);
  }, []);

  const can = useCallback(
    (module: string, action: keyof Flags = 'view') => {
      if (!user) return false;
      if (user.role.code === 'super_admin') return true;
      return Boolean(user.permissions?.[module]?.[action]);
    },
    [user],
  );

  return <Ctx.Provider value={{ user, ready, login, logout, setUser, can }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}
