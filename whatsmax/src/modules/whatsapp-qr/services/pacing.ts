/**
 * Anti-ban pacing math for QR-linked WhatsApp.
 *
 * Pure functions, no I/O and no clock of their own — every entry point takes
 * `now` and an injectable RNG so the behaviour is deterministic under test.
 * Enforcement (counters, sleeping, the per-account mutex) lives in
 * src/gateway/pacer.ts; the policy arithmetic lives here.
 *
 * The shape of the warmup curve is folklore rather than documented behaviour —
 * WhatsApp publishes nothing about how it flags unofficial clients. It is
 * deliberately conservative: the cost of being slow is a campaign that takes an
 * extra day, the cost of being fast is someone's number being banned.
 */

import { DEFAULT_PACING, INTERACTIVE_MAX_DELAY_MS, INTERACTIVE_MIN_DELAY_MS } from "../constants"

export interface PacingPolicy {
  dailyCap: number
  warmupStartedAt: Date | null
  warmupDays: number
  warmupDay1Cap: number
  minDelayMs: number
  maxDelayMs: number
  typingSimulation: boolean
  /** [startHour, endHour) in the account's local timezone; null disables. */
  quietHours: [number, number] | null
  verifyDailyCap: number
}

export type Rng = () => number

/** Build a policy from a stored `pacing_json` blob, filling gaps with defaults. */
export function resolvePacing(
  stored: unknown,
  warmupStartedAt: Date | null = null
): PacingPolicy {
  const raw = (stored && typeof stored === "object" && !Array.isArray(stored)
    ? (stored as Record<string, unknown>)
    : {}) as Record<string, unknown>

  const num = (key: string, fallback: number, min: number, max: number): number => {
    const value = Number(raw[key])
    if (!Number.isFinite(value)) return fallback
    return Math.min(Math.max(value, min), max)
  }

  const minDelayMs = num("minDelayMs", DEFAULT_PACING.minDelayMs, 0, 600_000)
  // A max below the min would make nextDelayMs produce a negative span.
  const maxDelayMs = Math.max(minDelayMs, num("maxDelayMs", DEFAULT_PACING.maxDelayMs, 0, 600_000))

  return {
    dailyCap: num("dailyCap", DEFAULT_PACING.dailyCap, 1, 100_000),
    warmupStartedAt: parseDate(raw.warmupStartedAt) ?? warmupStartedAt,
    warmupDays: num("warmupDays", DEFAULT_PACING.warmupDays, 0, 365),
    warmupDay1Cap: num("warmupDay1Cap", DEFAULT_PACING.warmupDay1Cap, 1, 100_000),
    minDelayMs,
    maxDelayMs,
    typingSimulation:
      typeof raw.typingSimulation === "boolean"
        ? raw.typingSimulation
        : DEFAULT_PACING.typingSimulation,
    quietHours: parseQuietHours(raw.quietHours),
    verifyDailyCap: num("verifyDailyCap", DEFAULT_PACING.verifyDailyCap, 0, 100_000),
  }
}

function parseDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

function parseQuietHours(value: unknown): [number, number] | null {
  if (value === null) return null
  if (!Array.isArray(value) || value.length !== 2) {
    return DEFAULT_PACING.quietHours ? [...DEFAULT_PACING.quietHours] : null
  }
  const [a, b] = value.map((v) => Number(v))
  if (!Number.isInteger(a) || !Number.isInteger(b)) return null
  if (a < 0 || a > 23 || b < 0 || b > 23) return null
  if (a === b) return null // a zero-width window would pause forever or never
  return [a, b]
}

/** Whole days since warmup started, 1-based (day 1 is the first day). */
export function warmupDay(policy: PacingPolicy, now: Date): number {
  if (!policy.warmupStartedAt) return policy.warmupDays + 1 // no warmup recorded → treat as finished
  const elapsedMs = now.getTime() - policy.warmupStartedAt.getTime()
  if (elapsedMs < 0) return 1
  return Math.floor(elapsedMs / 86_400_000) + 1
}

/**
 * Messages allowed today. Ramps geometrically from `warmupDay1Cap` to
 * `dailyCap` across `warmupDays`, then sits at `dailyCap`.
 *
 * Geometric rather than linear because the risk is multiplicative: going from
 * 30 to 60 a day is a far bigger relative jump than 470 to 500.
 */
export function effectiveDailyCap(policy: PacingPolicy, now: Date): number {
  const { dailyCap, warmupDays, warmupDay1Cap } = policy
  if (warmupDays <= 0) return dailyCap
  if (warmupDay1Cap >= dailyCap) return dailyCap

  const day = warmupDay(policy, now)
  if (day >= warmupDays) return dailyCap
  if (day <= 1) return warmupDay1Cap

  const ratio = dailyCap / warmupDay1Cap
  const capped = warmupDay1Cap * Math.pow(ratio, (day - 1) / (warmupDays - 1))
  return Math.min(dailyCap, Math.max(warmupDay1Cap, Math.round(capped)))
}

/** Randomized gap between two campaign sends, within [minDelayMs, maxDelayMs]. */
export function nextDelayMs(policy: PacingPolicy, rng: Rng = Math.random): number {
  const span = policy.maxDelayMs - policy.minDelayMs
  if (span <= 0) return policy.minDelayMs
  return Math.round(policy.minDelayMs + clamp01(rng()) * span)
}

/**
 * Gap before an interactive send (agent reply, auto-reply, automation). Short
 * on purpose — a human typing in the inbox must not be held for 20 seconds.
 */
export function interactiveDelayMs(rng: Rng = Math.random): number {
  const span = INTERACTIVE_MAX_DELAY_MS - INTERACTIVE_MIN_DELAY_MS
  return Math.round(INTERACTIVE_MIN_DELAY_MS + clamp01(rng()) * span)
}

/**
 * How long to show "typing…" before sending, scaled to the message length at a
 * plausible human rate (~12 chars/sec) with jitter, clamped so a long message
 * does not stall the queue.
 */
export function typingDurationMs(text: string | null | undefined, rng: Rng = Math.random): number {
  const length = (text ?? "").length
  const base = (length / 12) * 1000
  const jittered = base * (0.75 + clamp01(rng()) * 0.5)
  return Math.round(Math.min(4000, Math.max(800, jittered)))
}

/** Gap between two bulk-verification chunks. */
export function verifyGapMs(minMs: number, maxMs: number, rng: Rng = Math.random): number {
  const span = Math.max(0, maxMs - minMs)
  return Math.round(minMs + clamp01(rng()) * span)
}

/**
 * Is `now` inside the account's quiet hours?
 *
 * Uses the wall-clock hour in `timeZone`, so this follows DST automatically
 * rather than doing offset arithmetic that breaks twice a year. A window that
 * wraps midnight (22 → 8) is handled explicitly.
 */
export function isQuietHour(policy: PacingPolicy, now: Date, timeZone: string): boolean {
  if (!policy.quietHours) return false
  const [start, end] = policy.quietHours
  const hour = localHour(now, timeZone)
  return start < end ? hour >= start && hour < end : hour >= start || hour < end
}

/** Wall-clock hour (0-23) in a timezone; falls back to UTC for a bad zone. */
export function localHour(now: Date, timeZone: string): number {
  try {
    const formatted = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour12: false,
      hour: "2-digit",
    }).format(now)
    const hour = Number(formatted)
    // "24" is how some ICU builds render midnight under hour12:false.
    return Number.isFinite(hour) ? hour % 24 : now.getUTCHours()
  } catch {
    return now.getUTCHours()
  }
}

/**
 * Milliseconds until quiet hours end — what to delay a job by rather than
 * failing it. Returns 0 when not currently in quiet hours.
 */
export function msUntilQuietHoursEnd(
  policy: PacingPolicy,
  now: Date,
  timeZone: string
): number {
  if (!isQuietHour(policy, now, timeZone)) return 0
  const end = policy.quietHours![1]
  const hour = localHour(now, timeZone)
  const hoursAhead = hour < end ? end - hour : 24 - hour + end
  // Align to the top of the hour, then add a small random offset so every
  // paused job in the workspace does not resume in the same second.
  const minutesPast = now.getUTCMinutes()
  return Math.max(60_000, hoursAhead * 3_600_000 - minutesPast * 60_000)
}

/** The `waqr:sent:{accountId}:{YYYYMMDD}` day key, in the account's timezone. */
export function dayKey(now: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .format(now)
      .replace(/-/g, "")
  } catch {
    return now.toISOString().slice(0, 10).replace(/-/g, "")
  }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(0.999999, Math.max(0, value))
}
