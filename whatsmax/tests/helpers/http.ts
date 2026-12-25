import { BASE_URL } from "../setup/env"

/**
 * Minimal cookie-jar HTTP client for the smoke suite.
 *
 * Auth.js v5 signs in over a plain form POST to /api/auth/callback/<provider>,
 * so we can drive the real login flow instead of forging a JWT: fetch the CSRF
 * token, post credentials, keep the resulting session cookie.
 */

export interface ApiResponse<T = unknown> {
  status: number
  ok: boolean
  body: T
  text: string
  headers: Headers
}

export class Client {
  private jar = new Map<string, string>()

  constructor(readonly baseUrl: string = BASE_URL) {}

  get cookieHeader(): string {
    return [...this.jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ")
  }

  private absorb(res: Response) {
    const raw = res.headers.getSetCookie?.() ?? []
    for (const line of raw) {
      const [pair] = line.split(";")
      const idx = pair.indexOf("=")
      if (idx === -1) continue
      const name = pair.slice(0, idx).trim()
      const value = pair.slice(idx + 1).trim()
      if (value === "" || /expires=Thu, 01 Jan 1970/i.test(line)) this.jar.delete(name)
      else this.jar.set(name, value)
    }
  }

  async raw(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers)
    // Merge the jar with any cookie the caller set explicitly (e.g. `locale=fr`)
    // instead of replacing it — overwriting silently dropped the caller's value.
    const explicit = headers.get("cookie") ?? ""
    const named = new Set(
      explicit
        .split(";")
        .map((c) => c.split("=")[0]?.trim())
        .filter(Boolean)
    )
    const fromJar = [...this.jar]
      .filter(([name]) => !named.has(name))
      .map(([name, value]) => `${name}=${value}`)
      .join("; ")
    const cookies = [explicit, fromJar].filter(Boolean).join("; ")
    if (cookies) headers.set("cookie", cookies)
    const res = await fetch(new URL(path, this.baseUrl), {
      ...init,
      headers,
      redirect: "manual",
    })
    this.absorb(res)
    return res
  }

  async request<T = unknown>(path: string, init: RequestInit = {}): Promise<ApiResponse<T>> {
    const res = await this.raw(path, init)
    const text = await res.text()
    let body: unknown = text
    try {
      body = text ? JSON.parse(text) : null
    } catch {
      /* non-JSON (HTML pages, redirects) — keep the raw text */
    }
    return { status: res.status, ok: res.status >= 200 && res.status < 300, body: body as T, text, headers: res.headers }
  }

  get<T = unknown>(path: string) {
    return this.request<T>(path)
  }

  post<T = unknown>(path: string, json?: unknown) {
    return this.request<T>(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(json ?? {}),
    })
  }

  put<T = unknown>(path: string, json?: unknown) {
    return this.request<T>(path, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(json ?? {}),
    })
  }

  patch<T = unknown>(path: string, json?: unknown) {
    return this.request<T>(path, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(json ?? {}),
    })
  }

  delete<T = unknown>(path: string, json?: unknown) {
    return this.request<T>(path, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: json === undefined ? undefined : JSON.stringify(json),
    })
  }

  /** Drive the real Auth.js credentials flow for the `web` or `admin` provider. */
  async login(provider: "web" | "admin", email: string, password: string): Promise<void> {
    const csrf = await this.request<{ csrfToken: string }>("/api/auth/csrf")
    const csrfToken = (csrf.body as { csrfToken?: string })?.csrfToken
    if (!csrfToken) throw new Error(`Could not obtain CSRF token (status ${csrf.status})`)

    const form = new URLSearchParams({
      csrfToken,
      email,
      password,
      callbackUrl: this.baseUrl,
      json: "true",
    })
    const res = await this.raw(`/api/auth/callback/${provider}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    })
    const location = res.headers.get("location") ?? ""
    const bodyText = await res.text().catch(() => "")
    if (/error=/i.test(location) || /error=/i.test(bodyText)) {
      throw new Error(`Login rejected for ${email} (${provider}): ${location || bodyText}`)
    }
    if (!this.hasSession()) {
      throw new Error(`No session cookie after login for ${email} (${provider}); status ${res.status}`)
    }
  }

  hasSession(): boolean {
    return [...this.jar.keys()].some((k) => k.includes("session-token"))
  }
}

/** Bearer-token client for the public /api/v1 surface (no cookies involved). */
export class BearerClient {
  constructor(
    private readonly token: string,
    readonly baseUrl: string = BASE_URL
  ) {}

  async request<T = unknown>(path: string, init: RequestInit = {}): Promise<ApiResponse<T>> {
    const headers = new Headers(init.headers)
    headers.set("authorization", `Bearer ${this.token}`)
    // Only default to JSON for a string body — a FormData body must keep the
    // multipart content-type (with its boundary) that fetch generates.
    if (typeof init.body === "string" && !headers.has("content-type")) {
      headers.set("content-type", "application/json")
    }
    const res = await fetch(new URL(path, this.baseUrl), { ...init, headers, redirect: "manual" })
    const text = await res.text()
    let body: unknown = text
    try {
      body = text ? JSON.parse(text) : null
    } catch {
      /* non-JSON */
    }
    return { status: res.status, ok: res.ok, body: body as T, text, headers: res.headers }
  }

  get<T = unknown>(path: string) {
    return this.request<T>(path)
  }

  post<T = unknown>(path: string, json?: unknown) {
    return this.request<T>(path, { method: "POST", body: JSON.stringify(json ?? {}) })
  }
}

/** Skip a suite (with a clear message) when the dev/prod server isn't reachable. */
export async function serverUp(baseUrl = BASE_URL): Promise<boolean> {
  try {
    const res = await fetch(new URL("/api/auth/csrf", baseUrl), {
      signal: AbortSignal.timeout(4000),
    })
    return res.ok
  } catch {
    return false
  }
}
