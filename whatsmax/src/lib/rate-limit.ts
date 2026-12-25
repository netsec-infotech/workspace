import { NextResponse } from "next/server"
import { HttpError } from "@/lib/api"
import type { Redis } from "ioredis"
import { tryRedis } from "@/lib/redis"

/**
 * Request rate limiting — the Next.js port of Laravel's `RateLimiter` facade and
 * the `throttle:*` middleware (AppServiceProvider::boot + routes/*.php).
 *
 * Semantics match Laravel's cache-backed limiter: a FIXED window that starts on
 * the first hit and lasts `windowSec`; `hit()` increments, `tooManyAttempts()`
 * peeks, `clear()` resets (used by the login lockout, LoginRequest.php:60-84).
 *
 * Backing store is Redis. The shared ioredis connection retries forever
 * (`maxRetriesPerRequest: null`, required by BullMQ), so every command is raced
 * against a short timeout through `tryRedis`. When Redis is down the limiter
 * never blocks and never throws: it trips a short circuit breaker (so requests
 * do not each pay the timeout) and degrades to a per-process in-memory window.
 */

export interface RateLimitState {
  /** Hits recorded in the current window (including this one for `hit`). */
  count: number
  /** Epoch ms at which the current window ends. */
  resetAt: number
}

export interface RateLimitStore {
  /** Increment the counter, starting a window on the first hit. null = store unavailable. */
  hit(key: string, windowSec: number): Promise<RateLimitState | null>
  /** Read the counter without incrementing. null = store unavailable. */
  peek(key: string): Promise<RateLimitState | null>
  clear(key: string): Promise<void>
}

export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  /** Whole seconds until the window resets (0 when allowed). */
  retryAfter: number
}

const PREFIX = "rl:"
const REDIS_TIMEOUT_MS = Number(process.env.RATE_LIMIT_REDIS_TIMEOUT_MS || 400)
const BREAKER_MS = 15_000

// ---- Pure logic ------------------------------------------------------------

/** Decide the outcome of a request that has just been counted. */
export function evaluate(
  state: RateLimitState,
  max: number,
  now: number = Date.now()
): RateLimitResult {
  const allowed = state.count <= max
  return {
    allowed,
    limit: max,
    remaining: Math.max(0, max - state.count),
    retryAfter: allowed ? 0 : Math.max(1, Math.ceil((state.resetAt - now) / 1000)),
  }
}

/** Normalise a limiter key: lower-case, no whitespace, bounded length. */
export function limiterKey(...parts: (string | number | null | undefined)[]): string {
  return parts
    .map((p) => String(p ?? "").toLowerCase().trim().replace(/\s+/g, ""))
    .join("|")
    .slice(0, 200)
}

// ---- Stores ----------------------------------------------------------------

/** Per-process fixed-window store. Used as the Redis-down fallback and in unit tests. */
export class MemoryRateLimitStore implements RateLimitStore {
  private windows = new Map<string, RateLimitState>()
  constructor(private now: () => number = Date.now) {}

  private live(key: string): RateLimitState | undefined {
    const w = this.windows.get(key)
    if (w && w.resetAt <= this.now()) {
      this.windows.delete(key)
      return undefined
    }
    return w
  }

  async hit(key: string, windowSec: number): Promise<RateLimitState> {
    if (this.windows.size > 10_000) this.prune()
    const existing = this.live(key)
    if (existing) {
      existing.count += 1
      return { ...existing }
    }
    const fresh = { count: 1, resetAt: this.now() + windowSec * 1000 }
    this.windows.set(key, fresh)
    return { ...fresh }
  }

  async peek(key: string): Promise<RateLimitState> {
    const w = this.live(key)
    return w ? { ...w } : { count: 0, resetAt: this.now() }
  }

  async clear(key: string): Promise<void> {
    this.windows.delete(key)
  }

  private prune() {
    const now = this.now()
    for (const [k, w] of this.windows) if (w.resetAt <= now) this.windows.delete(k)
  }
}

// INCR + start the window on the first hit, atomically. Returns {count, pttl}.
const HIT_SCRIPT = `
local c = redis.call('INCR', KEYS[1])
if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local t = redis.call('PTTL', KEYS[1])
if t < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  t = tonumber(ARGV[1])
end
return {c, t}
`

let redisDownUntil = 0

const UNAVAILABLE = Symbol("unavailable")

/**
 * Run a Redis op with a short timeout. Yields null when Redis is unavailable and
 * trips a breaker so the following requests skip Redis instead of each waiting
 * out the timeout. Shared with the session denylist (auth/session-registry.ts).
 */
export async function quickRedis<T>(op: (redis: Redis) => Promise<T>): Promise<T | null> {
  if (Date.now() < redisDownUntil) return null
  const result = await tryRedis<T | typeof UNAVAILABLE>(op, UNAVAILABLE, REDIS_TIMEOUT_MS)
  if (result === UNAVAILABLE) {
    redisDownUntil = Date.now() + BREAKER_MS
    return null
  }
  return result as T
}

export const redisRateLimitStore: RateLimitStore = {
  async hit(key, windowSec) {
    const res = await quickRedis<[number, number]>(
      (redis) =>
        redis.eval(HIT_SCRIPT, 1, PREFIX + key, String(windowSec * 1000)) as Promise<
          [number, number]
        >
    )
    if (!res) return null
    return { count: Number(res[0]), resetAt: Date.now() + Number(res[1]) }
  },
  async peek(key) {
    const res = await quickRedis<[string | null, number]>(async (redis) => {
      const [count, ttl] = await Promise.all([redis.get(PREFIX + key), redis.pttl(PREFIX + key)])
      return [count, ttl]
    })
    if (!res) return null
    return { count: Number(res[0] || 0), resetAt: Date.now() + Math.max(0, Number(res[1])) }
  },
  async clear(key) {
    await quickRedis((redis) => redis.del(PREFIX + key))
  },
}

const memoryFallback = new MemoryRateLimitStore()

// ---- Limiter API (RateLimiter::hit / tooManyAttempts / clear) ---------------

/** Count one attempt against `key` and report whether it is within `max` per window. */
export async function hitLimit(
  key: string,
  max: number,
  windowSec = 60,
  store: RateLimitStore = redisRateLimitStore
): Promise<RateLimitResult> {
  const state = (await store.hit(key, windowSec)) ?? (await memoryFallback.hit(key, windowSec))
  return evaluate(state, max)
}

/** Peek: has `key` already used up `max` attempts? Does not count an attempt. */
export async function tooManyAttempts(
  key: string,
  max: number,
  store: RateLimitStore = redisRateLimitStore
): Promise<{ limited: boolean; retryAfter: number }> {
  const state = (await store.peek(key)) ?? (await memoryFallback.peek(key))
  const limited = state.count >= max
  return {
    limited,
    retryAfter: limited ? Math.max(1, Math.ceil((state.resetAt - Date.now()) / 1000)) : 0,
  }
}

export async function clearLimit(
  key: string,
  store: RateLimitStore = redisRateLimitStore
): Promise<void> {
  await store.clear(key)
  await memoryFallback.clear(key)
}

// ---- HTTP helpers ------------------------------------------------------------

/**
 * How many reverse proxies sit in front of the app. `1` is a single Nginx (the
 * documented deployment); put `2` behind Cloudflare → Nginx, and so on.
 */
const TRUSTED_PROXY_HOPS = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS ?? "1") || 1)

/**
 * Client IP for rate limiting and lockouts.
 *
 * `X-Forwarded-For` is a list the *client* can seed: a request may arrive with
 * `X-Forwarded-For: 1.2.3.4` already set, and the proxy appends the real peer.
 * Reading the left-most entry therefore lets an attacker pick a fresh identity
 * per request and walk straight through the login lockout. We count from the
 * right instead — that end is written by our own proxies — and skip one entry
 * per trusted hop.
 */
export function clientIp(req: { headers: Headers } | null | undefined): string {
  const h = req?.headers
  if (!h || typeof h.get !== "function") return "unknown"

  const forwarded = h.get("x-forwarded-for")
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((hop) => hop.trim())
      .filter(Boolean)
    if (hops.length) {
      // hops=1 → last entry (what our proxy saw). Clamp so a short header (a
      // direct request, or fewer proxies than configured) still yields a value.
      const index = Math.max(0, hops.length - TRUSTED_PROXY_HOPS)
      return hops[index]
    }
  }
  return h.get("x-real-ip")?.trim() || "unknown"
}

/** 429 response matching Laravel's ThrottleRequestsException (message + Retry-After). */
export function tooManyRequests(result: { retryAfter: number; limit?: number }): HttpError {
  const headers: Record<string, string> = { "Retry-After": String(result.retryAfter) }
  if (result.limit !== undefined) {
    headers["X-RateLimit-Limit"] = String(result.limit)
    headers["X-RateLimit-Remaining"] = "0"
  }
  return new HttpError(
    429,
    "Too Many Attempts.",
    { code: "too_many_requests", retry_after: result.retryAfter },
    headers
  )
}

/**
 * `throttle:{max},{minutes}` middleware equivalent. Counts the request and
 * throws a 429 (caught by `handler()`) once the window is exhausted.
 * `by` defaults to the client IP, like Laravel's unauthenticated throttle key.
 */
export async function throttle(
  req: Request,
  name: string,
  max: number,
  windowSec = 60,
  by?: string | number | null
): Promise<RateLimitResult> {
  const result = await hitLimit(limiterKey(name, by ?? clientIp(req)), max, windowSec)
  if (!result.allowed) throw tooManyRequests(result)
  return result
}

/** Named limiters from AppServiceProvider::boot and routes/*.php. */
export const LIMITS = {
  /** LoginRequest / AdminLoginRequest: 5 failed attempts per email|ip, 60s lockout. */
  login: { max: 5, windowSec: 60 },
  /**
   * Per-account backstop, independent of the client's address: 20 failures in
   * 15 minutes locks the account itself. The per-email|ip limiter above stops
   * one attacker; this one stops the same account being sprayed from many.
   */
  loginAccount: { max: 20, windowSec: 900 },
  /** routes/auth.php `throttle:5,1` — forgot/reset password, magic link. */
  passwordReset: { max: 5, windowSec: 60 },
  /** routes/auth.php `throttle:6,1` — verify email + resend notification. */
  verification: { max: 6, windowSec: 60 },
  /** routes/api.php `throttle:10,1` — /api/v1/auth login. */
  apiLogin: { max: 10, windowSec: 60 },
  /** RateLimiter::for('api') — 60/min per user (else IP). */
  api: { max: 60, windowSec: 60 },
  /** routes/api.php `throttle:60,1` on messages/send. */
  apiMessagesSend: { max: 60, windowSec: 60 },
  /** RateLimiter::for('webhooks') — 1000/min per IP (Meta egress pool is small). */
  webhooks: { max: 1000, windowSec: 60 },
  /** Self-service sign-up: enough for a shared office NAT, not for a bot farm. */
  register: { max: 5, windowSec: 600 },
  /** Public marketing contact form. */
  contactForm: { max: 5, windowSec: 600 },
} as const

/** Throttle key for the login lockout — LoginRequest::throttleKey(). */
export function loginThrottleKey(email: string, ip: string, guard: "web" | "admin" = "web") {
  return limiterKey("login", email, ip, guard === "admin" ? "admin" : "")
}

/** `throttle:webhooks` — call at the top of inbound webhook handlers wrapped in `handler()`. */
export function throttleWebhook(req: Request) {
  return throttle(req, "webhooks", LIMITS.webhooks.max, LIMITS.webhooks.windowSec)
}

/**
 * `throttle:webhooks` for bare (un-wrapped) route functions: resolves to a 429
 * Response to return, or null when the request may proceed.
 */
export async function webhookRateLimited(req: Request): Promise<Response | null> {
  try {
    await throttleWebhook(req)
    return null
  } catch (err) {
    if (err instanceof HttpError) {
      return NextResponse.json(
        { message: err.message, ...err.extra },
        { status: err.status, headers: err.headers }
      )
    }
    return null
  }
}
