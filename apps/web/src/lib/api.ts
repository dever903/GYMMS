const API_BASE =
  typeof window !== 'undefined'
    ? '/api'
    : process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:4000/api';

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

const ACCESS_TOKEN_KEY = 'gymos_access_token';
const REFRESH_TOKEN_KEY = 'gymos_refresh_token';
const WB_HANDOFF_KEY = 'gymos_wb_handoff';

export function prepareWebsiteBuilderHandoff() {
  if (typeof window === 'undefined') return;
  const accessToken = sessionStorage.getItem(ACCESS_TOKEN_KEY);
  const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_KEY);
  if (!accessToken) return;
  localStorage.setItem(
    WB_HANDOFF_KEY,
    JSON.stringify({ accessToken, refreshToken, expiresAt: Date.now() + 15_000 })
  );
}

export function getStoredTokens() {
  if (typeof window === 'undefined') return { accessToken: null, refreshToken: null };
  // Consume one-time Website Builder new-tab handoff when explicitly opened via #wb_handoff=1
  const hash = window.location.hash;
  if (hash && hash.includes('wb_handoff=1')) {
    try {
      const raw = localStorage.getItem(WB_HANDOFF_KEY);
      localStorage.removeItem(WB_HANDOFF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { accessToken?: string; refreshToken?: string | null; expiresAt?: number };
        if (parsed.accessToken && parsed.expiresAt && parsed.expiresAt > Date.now()) {
          sessionStorage.setItem(ACCESS_TOKEN_KEY, parsed.accessToken);
          if (parsed.refreshToken) sessionStorage.setItem(REFRESH_TOKEN_KEY, parsed.refreshToken);
          cacheGeneration++;
          getCache.clear();
          inFlightGets.clear();
        }
      }
    } catch {
      // ignore invalid handoff
    }
    const cleanUrl = window.location.pathname + window.location.search;
    window.history.replaceState(null, '', cleanUrl);
  }
  // Clear legacy localStorage tokens so opening a new tab always requires login
  if (localStorage.getItem(ACCESS_TOKEN_KEY) || localStorage.getItem(REFRESH_TOKEN_KEY)) {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  }
  // Consume #impersonate_token=... from Super Admin impersonation into sessionStorage
  if (hash && hash.includes('impersonate_token=')) {
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const impersonateToken = params.get('impersonate_token');
    if (impersonateToken) {
      sessionStorage.setItem(ACCESS_TOKEN_KEY, impersonateToken);
      sessionStorage.removeItem(REFRESH_TOKEN_KEY);
      sessionStorage.removeItem('gymos_user_cache');
      sessionStorage.removeItem('gymos_branding_cache');
      cacheGeneration++;
      getCache.clear();
      inFlightGets.clear();
      const cleanUrl = window.location.pathname + window.location.search;
      window.history.replaceState(null, '', cleanUrl);
    }
  }
  return {
    accessToken: sessionStorage.getItem(ACCESS_TOKEN_KEY),
    refreshToken: sessionStorage.getItem(REFRESH_TOKEN_KEY),
  };
}

const getCache = new Map<string, { data: unknown; expiresAt: number }>();
const inFlightGets = new Map<string, Promise<unknown>>();
const GET_CACHE_TTL_MS = 20_000;
let cacheGeneration = 0;

export function invalidateApiCache() {
  cacheGeneration++;
  getCache.clear();
  inFlightGets.clear();
}

export function setStoredTokens(accessToken: string, refreshToken?: string | null) {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) {
    sessionStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  } else {
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  }
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  cacheGeneration++;
  getCache.clear();
  inFlightGets.clear();
}

export function clearStoredTokens() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(WB_HANDOFF_KEY);
  cacheGeneration++;
  getCache.clear();
  inFlightGets.clear();
}

let refreshPromise: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const { refreshToken } = getStoredTokens();
    if (!refreshToken) return null;

    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        clearStoredTokens();
        return null;
      }

      const data = await res.json();
      const newAccess = data.accessToken || data.data?.accessToken;
      const newRefresh = data.refreshToken || data.data?.refreshToken;
      if (newAccess) {
        setStoredTokens(newAccess, newRefresh);
        return newAccess;
      }
      clearStoredTokens();
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit & { skipAuth?: boolean; noCache?: boolean } = {}
): Promise<T> {
  const { skipAuth, noCache, headers: customHeaders, ...rest } = options;
  const method = (rest.method || 'GET').toUpperCase();
  const url = path.startsWith('http') ? path : `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;

  if (method !== 'GET') {
    cacheGeneration++;
    getCache.clear();
  } else if (typeof window !== 'undefined' && !noCache && !path.startsWith('/auth/')) {
    const cached = getCache.get(url);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    const existingFlight = inFlightGets.get(url);
    if (existingFlight) {
      return existingFlight as Promise<T>;
    }
  }

  const reqGen = cacheGeneration;
  const execFetch = async (): Promise<T> => {

  const buildHeaders = (token: string | null): HeadersInit => {
    const base: Record<string, string> = {};
    if (rest.body !== undefined && !(rest.body instanceof FormData)) {
      base['Content-Type'] = 'application/json';
    }
    if (!skipAuth && token) {
      base['Authorization'] = `Bearer ${token}`;
    }
    return {
      ...base,
      ...(customHeaders as Record<string, string> | undefined),
    };
  };

  let { accessToken } = getStoredTokens();
  let res = await fetch(url, {
    ...rest,
    headers: buildHeaders(accessToken),
  });

  if (res.status === 401 && !skipAuth) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      res = await fetch(url, {
        ...rest,
        headers: buildHeaders(refreshed),
      });
    } else if (
      typeof window !== 'undefined' &&
      !['/login', '/register', '/verify-otp', '/forgot-password', '/site/', '/offline'].some((p) =>
        window.location.pathname.startsWith(p)
      )
    ) {
      clearStoredTokens();
      window.location.href = '/login';
    }
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/csv') || contentType.includes('application/octet-stream')) {
    if (!res.ok) {
      throw new ApiError('Export failed', res.status);
    }
    return (await res.text()) as unknown as T;
  }

  const payload = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};

  if (!res.ok) {
    const detailsArr = Array.isArray(payload?.error?.details)
      ? (payload.error.details as Array<{ path?: string; message?: string }>)
      : [];
    const baseMsg =
      payload?.error?.message ||
      payload?.message ||
      payload?.error ||
      `Request failed (${res.status})`;
    const detailSuffix =
      detailsArr.length > 0
        ? ` (${detailsArr.map((d) => `${d.path || 'field'}: ${d.message || 'invalid'}`).join(', ')})`
        : '';
    const message = typeof baseMsg === 'string' ? `${baseMsg}${detailSuffix}` : 'Request failed';
    throw new ApiError(
      message,
      res.status,
      payload?.error?.details || payload?.details || payload?.errors
    );
  }

  if (
    payload &&
    typeof payload === 'object' &&
    'success' in payload &&
    payload.success === true &&
    'data' in payload
  ) {
    const result = payload.data as T;
    if (
      method === 'GET' &&
      typeof window !== 'undefined' &&
      !noCache &&
      !path.startsWith('/auth/') &&
      reqGen === cacheGeneration
    ) {
      getCache.set(url, { data: result, expiresAt: Date.now() + GET_CACHE_TTL_MS });
    }
    return result;
  }

  if (
    method === 'GET' &&
    typeof window !== 'undefined' &&
    !noCache &&
    !path.startsWith('/auth/') &&
    reqGen === cacheGeneration
  ) {
    getCache.set(url, { data: payload, expiresAt: Date.now() + GET_CACHE_TTL_MS });
  }
  return payload as T;
  };

  if (method === 'GET' && typeof window !== 'undefined' && !noCache && !path.startsWith('/auth/')) {
    const promise = execFetch().finally(() => {
      inFlightGets.delete(url);
    });
    inFlightGets.set(url, promise);
    return promise;
  }

  return execFetch();
}

export { API_BASE };
