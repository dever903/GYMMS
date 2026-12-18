'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, clearStoredTokens, getStoredTokens, setStoredTokens } from './api';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'GYM_OWNER'
  | 'BRANCH_MANAGER'
  | 'RECEPTIONIST'
  | 'TRAINER'
  | 'ACCOUNTANT'
  | 'MEMBER';

export interface StaffPermissions {
  modules: Record<
    string,
    {
      view?: boolean;
      add?: boolean;
      edit?: boolean;
      delete?: boolean;
      export?: boolean;
      restore?: boolean;
    }
  >;
  restrictions?: {
    hidePhone?: boolean;
    hideFinancials?: boolean;
    hideDues?: boolean;
    ownMembersOnly?: boolean;
    maxDiscountPct?: number;
  };
}

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  fullName?: string;
  role: UserRole;
  gymId?: string | null;
  branchId?: string | null;
  gymName?: string;
  branchName?: string;
  isVerified?: boolean;
  emailVerified?: boolean;
  permissions?: StaffPermissions | null;
  featureFlags?: Record<string, boolean> | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refreshUser: () => Promise<AuthUser | null>;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  setSession: (accessToken: string, refreshToken?: string | null, user?: AuthUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const FEATURE_FLAG_MODULES = new Set([
  'dashboardMoney',
  'dashboardMembers',
  'enquiries',
  'members',
  'plans',
  'payments',
  'spend',
  'trainers',
  'staffAccess',
  'activityLog',
  'recycleBin',
  'settings',
  'biometric',
]);

export function hasModulePermission(
  user: AuthUser | null | undefined,
  module: string,
  action: 'view' | 'add' | 'edit' | 'delete' | 'export' | 'restore' = 'view'
): boolean {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  if (
    user.featureFlags &&
    FEATURE_FLAG_MODULES.has(module) &&
    user.featureFlags[module] === false
  ) {
    return false;
  }
  if (user.role === 'GYM_OWNER') return true;
  if (user.role === 'MEMBER') return false;
  if (user.permissions?.modules) {
    return Boolean(user.permissions.modules[module]?.[action]);
  }
  // Fallback if no custom matrix was attached
  return action === 'view';
}

export function getFirstAllowedRoute(user: AuthUser | null | undefined): string {
  if (!user) return '/login';
  if (user.role === 'MEMBER') return '/portal';
  if (user.role === 'SUPER_ADMIN') return '/admin';
  if (hasModulePermission(user, 'dashboardMoney', 'view') || hasModulePermission(user, 'dashboardMembers', 'view')) {
    return '/dashboard';
  }
  if (hasModulePermission(user, 'members', 'view')) return '/members';
  if (hasModulePermission(user, 'payments', 'view')) return '/billing';
  if (hasModulePermission(user, 'enquiries', 'view')) return '/enquiries';
  if (hasModulePermission(user, 'trainers', 'view')) return '/trainers';
  if (hasModulePermission(user, 'spend', 'view')) return '/spend';
  if (hasModulePermission(user, 'plans', 'view')) return '/plans';
  if (hasModulePermission(user, 'biometric', 'view')) return '/biometric';
  if (hasModulePermission(user, 'staffAccess', 'view')) return '/staff-access';
  if (hasModulePermission(user, 'activityLog', 'view')) return '/activity-log';
  if (hasModulePermission(user, 'recycleBin', 'view')) return '/recycle-bin';
  if (hasModulePermission(user, 'settings', 'view')) return '/settings';
  return '/dashboard';
}

export function getHomeRouteForRole(role?: UserRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return '/dashboard';
    case 'MEMBER':
      return '/portal';
    default:
      return '/dashboard';
  }
}

const USER_CACHE_KEY = 'gymos_user_cache';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  // Hydrate cached user immediately from sessionStorage so page reloads don't flicker
  useEffect(() => {
    try {
      if (localStorage.getItem(USER_CACHE_KEY)) {
        localStorage.removeItem(USER_CACHE_KEY);
      }
      const raw = sessionStorage.getItem(USER_CACHE_KEY);
      if (raw) {
        setUser(JSON.parse(raw) as AuthUser);
      }
    } catch {
      // ignore invalid cache
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const res = await apiFetch<{
        user?: AuthUser;
        gym?: { name?: string };
        branch?: { name?: string };
        data?: { user?: AuthUser };
      } & AuthUser>('/auth/me');
      const rawUser = res.user || res.data?.user || (res.id ? res : null);
      const resolved = rawUser
        ? {
            ...rawUser,
            gymName:
              rawUser.gymName ||
              (rawUser as { gym?: { name?: string } }).gym?.name ||
              res.gym?.name,
            branchName:
              rawUser.branchName ||
              (rawUser as { branch?: { name?: string } }).branch?.name ||
              res.branch?.name,
          }
        : null;
      setUser(resolved);
      if (typeof window !== 'undefined') {
        localStorage.removeItem(USER_CACHE_KEY);
        if (resolved) sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(resolved));
        else sessionStorage.removeItem(USER_CACHE_KEY);
      }
      return resolved;
    } catch {
      clearStoredTokens();
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(USER_CACHE_KEY);
        localStorage.removeItem(USER_CACHE_KEY);
      }
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const setSession = useCallback(
    (accessToken: string, refreshToken?: string | null, nextUser?: AuthUser | null) => {
      setStoredTokens(accessToken, refreshToken);
      if (nextUser) {
        setUser(nextUser);
        if (typeof window !== 'undefined') {
          localStorage.removeItem(USER_CACHE_KEY);
          sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(nextUser));
        }
      } else if (nextUser === null) {
        setUser(null);
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem(USER_CACHE_KEY);
          localStorage.removeItem(USER_CACHE_KEY);
        }
      }
    },
    []
  );

  const login = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    const res = await apiFetch<{
      accessToken?: string;
      refreshToken?: string;
      user?: AuthUser;
      data?: { accessToken?: string; refreshToken?: string; user?: AuthUser };
    }>('/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ email, password }),
    });

    const accessToken = res.accessToken || res.data?.accessToken;
    const refreshToken = res.refreshToken || res.data?.refreshToken;
    const loggedUser = res.user || res.data?.user;

    if (!accessToken || !loggedUser) {
      throw new Error('Invalid login response from server');
    }

    setStoredTokens(accessToken, refreshToken);
    setUser(loggedUser);
    if (typeof window !== 'undefined') {
      localStorage.removeItem(USER_CACHE_KEY);
      sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(loggedUser));
    }
    return loggedUser;
  }, []);

  const logout = useCallback(async () => {
    const { refreshToken } = getStoredTokens();
    try {
      if (refreshToken) {
        await apiFetch('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken }),
        });
      }
    } catch {
      // Ignore logout API errors when clearing local session
    } finally {
      clearStoredTokens();
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(USER_CACHE_KEY);
        localStorage.removeItem(USER_CACHE_KEY);
      }
      setUser(null);
      router.push('/login');
    }
  }, [router]);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, login, logout, setSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
