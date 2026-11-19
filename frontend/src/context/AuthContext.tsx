import { createContext, useContext, useEffect, useState, type FC, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, tokens, onAuthFailure, unwrap, errorMessage, type ApiEnvelope } from '../lib/api';
import { queryKeys } from '../lib/queries';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'AGENT';
  organizationId: string;
  isActive?: boolean;
}

interface AuthResponse {
  token: string;
  refreshToken: string | null;
  userId: string;
  fullName: string;
  email: string;
  role: 'ADMIN' | 'AGENT';
  organizationId: string;
  mustChangePassword: boolean;
}

interface UserProfileResponse {
  id: string;
  organizationId: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: 'ADMIN' | 'AGENT';
  isActive: boolean;
}

type Result = { ok: true } | { ok: false; error: string };

interface AuthContextValue {
  currentUser: AuthUser | null;
  mustChangePassword: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<Result>;
  logout: () => void;
  changePassword: (currentPassword: string, newPassword: string) => Promise<Result>;
}

const MUST_CHANGE_KEY = 'finotero_must_change';
const readMustChange = () => { try { return localStorage.getItem(MUST_CHANGE_KEY) === '1'; } catch { return false; } };
const writeMustChange = (v: boolean) => { try { if (v) localStorage.setItem(MUST_CHANGE_KEY, '1'); else localStorage.removeItem(MUST_CHANGE_KEY); } catch { } };

const fetchMe = async (): Promise<AuthUser> => {
  const p = unwrap((await api.get<ApiEnvelope<UserProfileResponse>>('/api/auth/me')).data);
  return { id: p.id, email: p.email, fullName: p.fullName, role: p.role, organizationId: p.organizationId, isActive: p.isActive };
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [hasToken, setHasToken] = useState(() => !!tokens.access());
  const [mustChangePassword, setMustChange] = useState(readMustChange);

  const me = useQuery({ queryKey: queryKeys.me, queryFn: fetchMe, enabled: hasToken, retry: false, staleTime: Infinity });

  const clearSession = () => {
    tokens.clear();
    writeMustChange(false);
    setMustChange(false);
    setHasToken(false);
    queryClient.clear();
  };

  useEffect(() => onAuthFailure(clearSession), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (me.isError) clearSession();
  }, [me.isError]); // eslint-disable-line react-hooks/exhaustive-deps

  const login: AuthContextValue['login'] = async (email, password) => {
    try {
      const res = unwrap((await api.post<ApiEnvelope<AuthResponse>>('/api/auth/login', { email: email.trim(), password })).data);
      if (!res.token) return { ok: false, error: 'Authentication failed: no token received.' };
      tokens.set(res.token, res.refreshToken);
      queryClient.setQueryData<AuthUser>(queryKeys.me, {
        id: res.userId, email: res.email, fullName: res.fullName, role: res.role, organizationId: res.organizationId,
      });
      writeMustChange(res.mustChangePassword);
      setMustChange(res.mustChangePassword);
      setHasToken(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: errorMessage(err, 'Invalid email or password.') };
    }
  };

  const logout = () => {
    const rt = tokens.refresh();
    if (rt) api.post('/api/auth/logout', { refreshToken: rt }).catch(() => {});
    clearSession();
  };

  const changePassword: AuthContextValue['changePassword'] = async (currentPassword, newPassword) => {
    try {
      await api.post('/api/auth/change-password', { currentPassword, newPassword });
      writeMustChange(false);
      setMustChange(false);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: errorMessage(err, 'Could not change password.') };
    }
  };

  const currentUser = hasToken ? me.data ?? null : null;
  const isLoading = hasToken && me.isPending;

  return (
    <AuthContext.Provider value={{ currentUser, mustChangePassword, isLoading, login, logout, changePassword }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
