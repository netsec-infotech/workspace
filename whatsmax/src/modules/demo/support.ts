/**
 * Shared helpers for the demo seeders.
 *
 * Everything random here comes from a fixed-seed PRNG, so `npm run db:seed`
 * produces the SAME demo dataset on every machine. That matters for two
 * reasons: screenshots in the docs stay stable, and any number shown in the UI
 * (a campaign delivery rate, a lead score, an order total) can be recomputed
 * by hand from the seeded rows and checked.
 *
 * No `@/` imports and no Prisma client of its own — `prisma/seed.ts` runs this
 * through tsx.
 */

// ── Deterministic RNG ───────────────────────────────────────────────────────

/** mulberry32 — small, fast, good enough for fixture data, fully reproducible. */
export function makeRand(seed: number): Rand {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const rand: Rand = {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    float: (min, max, decimals = 2) => {
      const v = min + next() * (max - min)
      const f = 10 ** decimals
      return Math.round(v * f) / f
    },
    bool: (probability = 0.5) => next() < probability,
    pick: <T,>(items: readonly T[]) => items[Math.floor(next() * items.length)],
    picks: <T,>(items: readonly T[], count: number) => rand.shuffle(items).slice(0, count),
    shuffle: <T,>(items: readonly T[]) => {
      const out = [...items]
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1))
        ;[out[i], out[j]] = [out[j], out[i]]
      }
      return out
    },
    weighted: <T,>(entries: readonly (readonly [T, number])[]) => {
      const total = entries.reduce((sum, [, w]) => sum + w, 0)
      let roll = next() * total
      for (const [value, weight] of entries) {
        roll -= weight
        if (roll <= 0) return value
      }
      return entries[entries.length - 1][0]
    },
  }
  return rand
}

export interface Rand {
  next(): number
  int(min: number, max: number): number
  float(min: number, max: number, decimals?: number): number
  bool(probability?: number): boolean
  pick<T>(items: readonly T[]): T
  picks<T>(items: readonly T[], count: number): T[]
  shuffle<T>(items: readonly T[]): T[]
  weighted<T>(entries: readonly (readonly [T, number])[]): T
}

// ── Dates ───────────────────────────────────────────────────────────────────

/** How far back the demo history reaches. Charts default to 30/90-day ranges. */
export const HISTORY_DAYS = 120

/** Local midnight `n` days ago (analytics buckets by the server's local day). */
export function dayStart(n: number, from = new Date()): Date {
  const d = new Date(from)
  d.setDate(d.getDate() - n)
  d.setHours(0, 0, 0, 0)
  return d
}

/** `n` days ago, at `hour:minute` local time. */
export function dayAt(n: number, hour: number, minute = 0, second = 0): Date {
  const d = dayStart(n)
  d.setHours(hour, minute, second, 0)
  return d
}

/** Integer YYYYMM — the `usage_meters.period` key (see src/lib/usage.ts). */
export function periodOf(date: Date): number {
  return date.getUTCFullYear() * 100 + (date.getUTCMonth() + 1)
}

/**
 * A believable contact-activity timestamp: business-weighted hour of day, and
 * roughly a third of the traffic on a weekend evening rather than never.
 */
export function activityAt(rand: Rand, daysAgo: number): Date {
  const base = dayStart(daysAgo)
  const weekend = base.getDay() === 0 || base.getDay() === 6
  const hour = weekend
    ? rand.weighted([
        [11, 2],
        [13, 3],
        [16, 3],
        [19, 4],
        [21, 2],
      ])
    : rand.weighted([
        [8, 2],
        [9, 5],
        [10, 7],
        [11, 7],
        [12, 4],
        [13, 5],
        [14, 7],
        [15, 6],
        [16, 6],
        [17, 4],
        [18, 3],
        [20, 2],
      ])
  base.setHours(hour, rand.int(0, 59), rand.int(0, 59), 0)
  return base
}

/**
 * Pick a day offset inside the history window with a mild recency bias — the
 * shape a growing account actually has, so the trend lines slope upward.
 */
export function recentDayOffset(rand: Rand, maxDaysAgo = HISTORY_DAYS): number {
  const r = rand.next()
  return Math.floor(r * r * maxDaysAgo)
}

// ── Misc ────────────────────────────────────────────────────────────────────

/** Deterministic hex-ish id for provider/external references. */
export function fakeId(rand: Rand, length = 16): string {
  const alphabet = "0123456789abcdef"
  let out = ""
  for (let i = 0; i < length; i++) out += alphabet[rand.int(0, 15)]
  return out
}

export function fakeToken(rand: Rand, length = 40): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
  let out = ""
  for (let i = 0; i < length; i++) out += alphabet[rand.int(0, alphabet.length - 1)]
  return out
}
