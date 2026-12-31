import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, getStoredToken, setStoredToken } from '../lib/api';
import type { TokenResponse, User, UserRole } from '../types';

export interface GoogleAuthResult {
  status: 'authenticated' | 'needs_role' | 'needs_password';
  access_token?: string | null;
  user?: User | null;
  email?: string | null;
  full_name?: string | null;
  message_bn?: string | null;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  demoLogin: (role: UserRole) => Promise<User>;
  googleLogin: (payload: {
    id_token: string;
    role?: 'family' | 'supporter';
    password?: string;
  }) => Promise<GoogleAuthResult>;
  register: (payload: {
    email: string;
    password: string;
    full_name: string;
    role: 'family' | 'supporter';
    organization_name?: string;
    phone?: string;
    district?: string;
  }) => Promise<User>;
  logout: () => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshMe = async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<User>('/auth/me');
      setUser(me);
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshMe();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiFetch<TokenResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.access_token);
    setUser(res.user);
    return res.user;
  };

  const demoLogin = async (role: UserRole) => {
    const res = await apiFetch<TokenResponse>('/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    setStoredToken(res.access_token);
    setUser(res.user);
    return res.user;
  };

  const googleLogin = async (payload: {
    id_token: string;
    role?: 'family' | 'supporter';
    password?: string;
  }) => {
    const res = await apiFetch<GoogleAuthResult>('/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.status === 'authenticated' && res.access_token && res.user) {
      setStoredToken(res.access_token);
      setUser(res.user);
    }
    return res;
  };

  const register = async (payload: {
    email: string;
    password: string;
    full_name: string;
    role: 'family' | 'supporter';
    organization_name?: string;
    phone?: string;
    district?: string;
  }) => {
    const res = await apiFetch<TokenResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(res.access_token);
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    void apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    setStoredToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, demoLogin, googleLogin, register, logout, refreshMe }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
