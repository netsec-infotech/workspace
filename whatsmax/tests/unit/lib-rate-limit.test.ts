import { describe, it, expect } from "vitest"
import {
  MemoryRateLimitStore,
  evaluate,
  limiterKey,
  hitLimit,
  tooManyAttempts,
  clearLimit,
  tooManyRequests,
  loginThrottleKey,
  clientIp,
  LIMITS,
} from "@/lib/rate-limit"
import { isDemoAllowedWrite } from "@/lib/demo"
import { safeCallbackUrl } from "@/components/auth/safe-callback-url"

/**
 * Laravel RateLimiter semantics: a fixed window that starts on the first hit,
 * `hit` counts, `tooManyAttempts` peeks, `clear` resets. The in-memory store is
 * the Redis-down fallback, so it is exercised directly here.
 */
describe("lib/rate-limit window logic", () => {
  it("evaluate allows up to max and reports retry-after past it", () => {
    const now = 1_000_000
    expect(evaluate({ count: 5, resetAt: now + 30_000 }, 5, now)).toMatchObject({
      allowed: true,
      remaining: 0,
      retryAfter: 0,
    })
    expect(evaluate({ count: 6, resetAt: now + 30_000 }, 5, now)).toMatchObject({
      allowed: false,
      remaining: 0,
      retryAfter: 30,
    })
    // Never reports 0 seconds when blocked.
    expect(evaluate({ count: 6, resetAt: now - 1 }, 5, now).retryAfter).toBe(1)
  })

  it("starts the window on the first hit and resets after it expires", async () => {
    // The store gets a fake clock; retry-after is computed against real time,
    // so the fake clock starts at "now" and is advanced from there.
    let now = Date.now()
    const store = new MemoryRateLimitStore(() => now)
    const key = "t:first"
    for (let i = 1; i <= 5; i++) {
      const r = await hitLimit(key, 5, 60, store)
      expect(r.allowed).toBe(true)
      expect(r.remaining).toBe(5 - i)
    }
    const blocked = await hitLimit(key, 5, 60, store)
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfter).toBeGreaterThan(55)
    expect(blocked.retryAfter).toBeLessThanOrEqual(60)

    now += 61_000
    const fresh = await hitLimit(key, 5, 60, store)
    expect(fresh.allowed).toBe(true)
    expect(fresh.remaining).toBe(4)
  })

  it("tooManyAttempts peeks without counting, clear resets", async () => {
    const store = new MemoryRateLimitStore(() => Date.now())
    const key = "t:peek"
    expect((await tooManyAttempts(key, 2, store)).limited).toBe(false)
    await hitLimit(key, 2, 60, store)
    await hitLimit(key, 2, 60, store)
    expect((await tooManyAttempts(key, 2, store)).limited).toBe(true)
    const wait = (await tooManyAttempts(key, 2, store)).retryAfter
    expect(wait).toBeGreaterThan(55)
    expect(wait).toBeLessThanOrEqual(60)
    // Peeking did not add hits.
    expect((await store.peek(key)).count).toBe(2)
    await clearLimit(key, store)
    expect((await tooManyAttempts(key, 2, store)).limited).toBe(false)
  })

  it("builds normalised keys (LoginRequest::throttleKey)", () => {
    expect(limiterKey("login", "  Foo@Example.com ", "1.2.3.4")).toBe("login|foo@example.com|1.2.3.4")
    expect(loginThrottleKey("Foo@Example.com", "1.2.3.4")).toBe("login|foo@example.com|1.2.3.4|")
    expect(loginThrottleKey("a@b.c", "::1", "admin")).toBe("login|a@b.c|::1|admin")
    expect(limiterKey("x".repeat(300)).length).toBe(200)
  })

  it("429 carries Retry-After and the stable code", () => {
    const err = tooManyRequests({ retryAfter: 42, limit: 5 })
    expect(err.status).toBe(429)
    expect(err.headers?.["Retry-After"]).toBe("42")
    expect(err.headers?.["X-RateLimit-Limit"]).toBe("5")
    expect(err.extra).toMatchObject({ code: "too_many_requests", retry_after: 42 })
  })

  // Reads the hop OUR proxy appended, not the left-most one. The client can put
  // anything at the front of X-Forwarded-For, and trusting it let an attacker
  // pick a new identity per request and walk through the login lockout.
  it("reads the client IP from the trusted (right-most) forwarded hop", () => {
    const req = { headers: new Headers({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }) }
    expect(clientIp(req)).toBe("10.0.0.1")
    expect(clientIp({ headers: new Headers({ "x-forwarded-for": "10.0.0.1" }) })).toBe("10.0.0.1")
    expect(clientIp({ headers: new Headers({ "x-real-ip": "8.8.8.8" }) })).toBe("8.8.8.8")
    expect(clientIp({ headers: new Headers() })).toBe("unknown")
  })

  it("mirrors the Laravel limits", () => {
    expect(LIMITS.login).toEqual({ max: 5, windowSec: 60 })
    expect(LIMITS.verification.max).toBe(6)
    expect(LIMITS.apiLogin.max).toBe(10)
    expect(LIMITS.api.max).toBe(60)
    expect(LIMITS.webhooks.max).toBe(1000)
  })
})

describe("demo-mode write allowlist (EnsureNotDemoMode::ALLOWED_ROUTE_NAMES)", () => {
  it("allows impersonation start/stop only", () => {
    expect(isDemoAllowedWrite("/api/admin/clients/12/impersonate")).toBe(true)
    expect(isDemoAllowedWrite("/api/admin/impersonation/stop")).toBe(true)
    expect(isDemoAllowedWrite("/api/admin/clients/12")).toBe(false)
    expect(isDemoAllowedWrite("/api/app/contacts")).toBe(false)
    expect(isDemoAllowedWrite("/api/admin/clients/abc/impersonate")).toBe(false)
  })
})

describe("login callbackUrl same-origin check", () => {
  it("only follows relative same-origin paths", () => {
    expect(safeCallbackUrl("/app/inbox?x=1", "/app")).toBe("/app/inbox?x=1")
    expect(safeCallbackUrl("https://evil.example/app", "/app")).toBe("/app")
    expect(safeCallbackUrl("//evil.example/app", "/app")).toBe("/app")
    expect(safeCallbackUrl("/\\evil.example", "/app")).toBe("/app")
    expect(safeCallbackUrl("/app\r\nSet-Cookie: x", "/app")).toBe("/app")
    expect(safeCallbackUrl(null, "/app")).toBe("/app")
    expect(safeCallbackUrl("", "/app")).toBe("/app")
  })
})
