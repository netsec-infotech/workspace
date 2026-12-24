'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  user: any | null;
  token: string | null;
  status: AuthStatus;
  refreshUser: () => Promise<any | null>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  token: null,
  status: 'loading',
  refreshUser: async () => null,
  logout: () => {},
});

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

const PUBLIC_AUTH_PATHS = [
  '/api/auth/login',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/health',
];

let patched = false;
let handlingUnauthorized = false;
const inFlightGetRequests = new Map<string, Promise<Response>>();
let lastFailedToken: string | null = null;
let originalFetchRef: typeof window.fetch | null = null;
const rateLimitCooldownUntil = new Map<string, number>();
const devRequestTimestamps = new Map<string, number[]>();

function isPublicApiUrl(url: string): boolean {
  return PUBLIC_AUTH_PATHS.some((p) => url.includes(p));
}

function getRetryAfterMs(res: Response): number {
  const retryAfter = res.headers.get('Retry-After');
  if (!retryAfter) return 10_000;
  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, 120_000);
  }
  const dateMs = Date.parse(retryAfter);
  if (Number.isFinite(dateMs)) {
    return Math.max(1000, Math.min(dateMs - Date.now(), 120_000));
  }
  return 10_000;
}

function clearStoredSession(): boolean {
  if (typeof window === 'undefined') return false;
  const hadSession = Boolean(
    localStorage.getItem('token') || localStorage.getItem('netsec_user')
  );
  localStorage.removeItem('token');
  localStorage.removeItem('netsec_user');
  return hadSession;
}

function handleUnauthorizedOnce(failedToken: string | null) {
  if (typeof window === 'undefined') return;
  if (failedToken) {
    lastFailedToken = failedToken;
  }
  const hadSession = clearStoredSession();
  const onLoginPage = window.location.pathname.startsWith('/login');

  if (!handlingUnauthorized) {
    handlingUnauthorized = true;
    window.dispatchEvent(new Event('netsec-auth-expired'));
    if (hadSession) {
      window.dispatchEvent(new Event('netsec-auth-change'));
    }
    if (!onLoginPage && hadSession) {
      window.location.replace('/login?reason=expired');
    }
    setTimeout(() => {
      handlingUnauthorized = false;
    }, 1500);
  }
}

export function installAuthFetchInterceptor() {
  if (typeof window === 'undefined' || patched) return;
  patched = true;
  originalFetchRef = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const baseFetch = originalFetchRef || window.fetch;
    const urlStr =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    const isApiCall =
      urlStr.startsWith('/api/') ||
      urlStr.includes('://localhost:5000/api/');

    if (!isApiCall) {
      return baseFetch(input, init);
    }

    const normalizedUrl = urlStr.replace(/^https?:\/\/localhost:5000\/api\//, '/api/');
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const isPublic = isPublicApiUrl(normalizedUrl);
    const isGet = method === 'GET';

    // Development-only repeated request burst warning
    if (process.env.NODE_ENV !== 'production') {
      const now = Date.now();
      const epKey = `${method}:${normalizedUrl.split('?')[0]}`;
      const list = (devRequestTimestamps.get(epKey) || []).filter((t) => now - t < 2000);
      list.push(now);
      devRequestTimestamps.set(epKey, list);
      if (list.length === 10) {
        console.warn(`[NetSec API Diagnostics] Burst detected on ${epKey}: ${list.length} calls in 2s`);
      }
    }

    const token = localStorage.getItem('token');
    const headers = new Headers(
      init?.headers || (input instanceof Request ? input.headers : undefined)
    );
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const endpointKey = `${method}:${normalizedUrl.split('?')[0]}`;
    const cooldownUntil = rateLimitCooldownUntil.get(endpointKey);
    if (cooldownUntil && Date.now() < cooldownUntil) {
      const waitSec = Math.ceil((cooldownUntil - Date.now()) / 1000);
      return new Response(
        JSON.stringify({ error: `Rate limited. Retry in ${waitSec}s.` }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'Retry-After': String(waitSec),
          },
        }
      );
    }

    // Never send unauthenticated requests to protected APIs from the browser
    if (!isPublic && !token) {
      return new Response(JSON.stringify({ error: 'Authentication required' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // If a token was just rejected with 401 and has not been replaced, avoid hammering the server
    if (!isPublic && token && lastFailedToken && token === lastFailedToken) {
      return new Response(JSON.stringify({ error: 'Authentication required' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Reset failed-token marker when user receives/stores a fresh token
    if (token && lastFailedToken && token !== lastFailedToken) {
      lastFailedToken = null;
    }

    // Deduplicate concurrent identical GET requests (e.g. /api/auth/me, /api/employees)
    if (isGet) {
      const existing = inFlightGetRequests.get(normalizedUrl);
      if (existing) {
        const sharedRes = await existing;
        return sharedRes.clone();
      }
    }

    const doFetch = async () => {
      const res = await baseFetch(
        typeof input === 'string' ? normalizedUrl : input,
        { ...init, headers }
      );

      // Never retry 401/403 automatically
      if (res.status === 401 && !isPublic) {
        handleUnauthorizedOnce(token);
      }

      // Never immediately retry 429 — respect Retry-After cooldown
      if (res.status === 429) {
        rateLimitCooldownUntil.set(endpointKey, Date.now() + getRetryAfterMs(res));
      }

      return res;
    };

    if (isGet) {
      const promise = doFetch().finally(() => {
        inFlightGetRequests.delete(normalizedUrl);
      });
      inFlightGetRequests.set(normalizedUrl, promise);
      const res = await promise;
      return res.clone();
    }

    return doFetch();
  };
}

// Install synchronously on client module evaluation so child useEffects always see the interceptor
if (typeof window !== 'undefined') {
  installAuthFetchInterceptor();
}

export default function AuthFetchProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname?.startsWith('/login') ?? false;
  const [user, setUser] = useState<any | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  const refreshUser = useCallback(async (): Promise<any | null> => {
    if (typeof window === 'undefined') return null;
    const storedToken = localStorage.getItem('token');
    if (!storedToken) {
      setToken(null);
      setUser(null);
      setStatus('unauthenticated');
      return null;
    }

    try {
      const res = await fetch('/api/auth/me');
      if (!res.ok) {
        setToken(null);
        setUser(null);
        setStatus('unauthenticated');
        return null;
      }
      const liveUser = await res.json();
      if (liveUser && liveUser.id) {
        lastFailedToken = null;
        localStorage.setItem('netsec_user', JSON.stringify(liveUser));
        setToken(storedToken);
        setUser(liveUser);
        setStatus('authenticated');
        return liveUser;
      }
    } catch {
      // Transient network error: preserve cached session if present
      const cached = localStorage.getItem('netsec_user');
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          setToken(storedToken);
          setUser(parsed);
          setStatus('authenticated');
          return parsed;
        } catch {}
      }
    }
    return null;
  }, []);

  const logout = useCallback(() => {
    if (typeof window === 'undefined') return;
    lastFailedToken = null;
    clearStoredSession();
    setToken(null);
    setUser(null);
    setStatus('unauthenticated');
    window.dispatchEvent(new Event('netsec-auth-change'));
    window.location.replace('/login');
  }, []);

  useEffect(() => {
    installAuthFetchInterceptor();

    // Coordinated single auth initialization on mount
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('netsec_user');

    if (!storedToken) {
      setToken(null);
      setUser(null);
      setStatus('unauthenticated');
    } else {
      setToken(storedToken);
      if (storedUser) {
        try {
          setUser(JSON.parse(storedUser));
        } catch {}
      }
      refreshUser();
    }

    const handleExpired = () => {
      setToken(null);
      setUser(null);
      setStatus('unauthenticated');
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key !== 'token' && e.key !== 'netsec_user') return;
      const nextToken = localStorage.getItem('token');
      if (!nextToken) {
        setToken(null);
        setUser(null);
        setStatus('unauthenticated');
        if (!window.location.pathname.startsWith('/login')) {
          window.location.replace('/login');
        }
      } else {
        lastFailedToken = null;
        setToken(nextToken);
        const nextUser = localStorage.getItem('netsec_user');
        if (nextUser) {
          try {
            setUser(JSON.parse(nextUser));
          } catch {}
        }
        setStatus('authenticated');
      }
    };

    const handleAuthChange = () => {
      const nextToken = localStorage.getItem('token');
      const nextUser = localStorage.getItem('netsec_user');
      if (nextToken) {
        lastFailedToken = null;
        setToken(nextToken);
        if (nextUser) {
          try {
            setUser(JSON.parse(nextUser));
          } catch {}
        }
        setStatus('authenticated');
      } else {
        setToken(null);
        setUser(null);
        setStatus('unauthenticated');
      }
    };

    window.addEventListener('netsec-auth-expired', handleExpired);
    window.addEventListener('netsec-auth-change', handleAuthChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('netsec-auth-expired', handleExpired);
      window.removeEventListener('netsec-auth-change', handleAuthChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [refreshUser]);

  useEffect(() => {
    if (!isLoginPage && status === 'unauthenticated' && typeof window !== 'undefined') {
      window.location.replace('/login');
    }
  }, [isLoginPage, status]);

  const shouldShowGate = !isLoginPage && status !== 'authenticated';

  return (
    <AuthContext.Provider value={{ user, token, status, refreshUser, logout }}>
      {shouldShowGate ? (
        <div className="min-h-screen w-full flex items-center justify-center bg-[#f8fafc] dark:bg-[#0b1120]">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-[#5423b8] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-medium text-slate-500">
              {status === 'loading' ? 'Verifying session...' : 'Redirecting to sign in...'}
            </p>
          </div>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
}
