/**
 * Pure locale resolution — the decision half of App\Http\Middleware\SetLocale,
 * separated from Next's request APIs so it can be unit-tested.
 */

export interface ResolveInput {
  /** users.locale of the signed-in web user. */
  user?: string | null
  /** workspaces.default_locale of that user's active workspace. */
  workspace?: string | null
  /** The `locale` cookie (guests, admins, a user without a stored preference). */
  cookie?: string | null
  /** Raw Accept-Language header. */
  acceptLanguage?: string | null
  /** Enabled locale codes from the registry. */
  enabled: readonly string[]
  /** Default locale code from the registry. */
  defaultLocale: string
}

/** Parse `en-US,en;q=0.9,fr;q=0.8` → ["en-us", "en", "fr"] (q-ordered). */
export function parseAcceptLanguage(header: string | null | undefined): string[] {
  if (!header) return []
  return header
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";")
      const q = params
        .map((p) => p.trim())
        .find((p) => p.startsWith("q="))
      const weight = q ? Number(q.slice(2)) : 1
      return { tag: tag.trim().toLowerCase(), weight: Number.isFinite(weight) ? weight : 0, index }
    })
    .filter((e) => e.tag !== "" && e.tag !== "*" && e.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index)
    .map((e) => e.tag)
}

/** Match a language tag against enabled codes: exact, then base language. */
export function matchAcceptLanguage(tags: readonly string[], enabled: readonly string[]): string | null {
  const set = new Set(enabled.map((c) => c.toLowerCase()))
  for (const tag of tags) {
    if (set.has(tag)) return tag
    const base = tag.split("-")[0]
    if (set.has(base)) return base
  }
  return null
}

function pick(value: string | null | undefined, enabled: ReadonlySet<string>): string | null {
  if (typeof value !== "string") return null
  const code = value.trim().toLowerCase()
  return code !== "" && enabled.has(code) ? code : null
}

/**
 * SetLocale::handle: user → workspace → cookie → Accept-Language → default,
 * every candidate validated against the enabled set. The default itself is
 * coerced into the enabled set (first enabled, then "en") like the middleware.
 */
export function resolveLocale(input: ResolveInput): string {
  const enabledList = input.enabled.length > 0 ? input.enabled : ["en"]
  const enabled = new Set(enabledList.map((c) => c.toLowerCase()))
  const fallback = enabled.has(input.defaultLocale) ? input.defaultLocale : enabledList[0]

  return (
    pick(input.user, enabled) ??
    pick(input.workspace, enabled) ??
    pick(input.cookie, enabled) ??
    matchAcceptLanguage(parseAcceptLanguage(input.acceptLanguage), enabledList) ??
    fallback
  )
}
