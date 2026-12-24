export const API_BASE_URL =
  typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL
    ? process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '')
    : 'http://localhost:5000';

export class ApiError extends Error {
  status: number;
  code: string;
  details: any;
  requestId: string | null;

  constructor(
    message: string,
    options: { status?: number; code?: string; details?: any; requestId?: string | null } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status ?? 0;
    this.code = options.code || (this.status ? `HTTP_${this.status}` : 'NETWORK_ERROR');
    this.details = options.details ?? null;
    this.requestId = options.requestId ?? null;
  }
}

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${cleanPath}`;
}

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

let handling401 = false;

function extractErrorMessage(parsed: any, status: number): { message: string; code: string; details: any } {
  if (parsed && typeof parsed === 'object') {
    if (parsed.error && typeof parsed.error === 'object') {
      return {
        message: parsed.error.message || `Request failed (${status})`,
        code: parsed.error.code || `HTTP_${status}`,
        details: parsed.error.details ?? null,
      };
    }
    if (typeof parsed.error === 'string' && parsed.error.trim()) {
      return { message: parsed.error.trim(), code: parsed.code || `HTTP_${status}`, details: parsed.details ?? null };
    }
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return { message: parsed.message.trim(), code: parsed.code || `HTTP_${status}`, details: parsed.details ?? null };
    }
  }

  if (typeof parsed === 'string') {
    const trimmed = parsed.trim();
    const isHtml = /^<!doctype html|^<html/i.test(trimmed);
    if (!isHtml && trimmed.length > 0 && trimmed.length < 220) {
      return { message: trimmed, code: `HTTP_${status}`, details: null };
    }
  }

  const friendly: Record<number, string> = {
    400: 'Invalid request data. Please check your inputs.',
    401: 'Session expired or authentication required. Please sign in again.',
    403: 'You do not have permission to perform this action.',
    404: 'Requested API endpoint or record was not found.',
    409: 'A conflicting record already exists.',
    422: 'Validation failed. Please review the form fields.',
    429: 'Too many requests. Please wait a moment and retry.',
    500: 'Server error occurred. Please check backend logs.',
    502: 'Backend gateway is unavailable. Confirm the server is running.',
    503: 'Service temporarily unavailable.',
  };

  return {
    message: friendly[status] || `Request failed (${status})`,
    code: `HTTP_${status}`,
    details: null,
  };
}

export async function parseApiResponse<T = any>(response: Response): Promise<T> {
  const requestId = response.headers.get('x-request-id');

  // Read body exactly ONCE to avoid body-already-read errors
  const rawBody = await response.text().catch(() => '');
  let parsed: any = null;

  if (rawBody) {
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      parsed = rawBody;
    }
  }

  if (!response.ok) {
    const info = extractErrorMessage(parsed, response.status);
    throw new ApiError(info.message, {
      status: response.status,
      code: info.code,
      details: info.details,
      requestId,
    });
  }

  // Handle empty 204/200 responses cleanly
  if (parsed === null || parsed === '') {
    return {} as T;
  }

  return parsed as T;
}

export async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  let res: Response;
  try {
    res = await fetch(apiUrl(path), { ...options, headers });
  } catch (err: any) {
    throw new ApiError(err?.message || 'Network error: unable to reach backend API.', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  if (res.status === 401 && typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
    const hadSession = Boolean(localStorage.getItem('token') || localStorage.getItem('netsec_user'));
    localStorage.removeItem('token');
    localStorage.removeItem('netsec_user');
    if (!handling401 && hadSession) {
      handling401 = true;
      window.dispatchEvent(new Event('netsec-auth-expired'));
      setTimeout(() => {
        handling401 = false;
      }, 1500);
    }
  }

  return res;
}

export async function apiJson<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await apiFetch(path, options);
  return parseApiResponse<T>(res);
}

export function downloadWithAuth(path: string, fallbackName = 'download'): void {
  const token = getAuthToken();
  const url = apiUrl(path);
  const sep = url.includes('?') ? '&' : '?';
  const finalUrl = token ? `${url}${sep}token=${encodeURIComponent(token)}` : url;
  const a = document.createElement('a');
  a.href = finalUrl;
  a.download = fallbackName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
