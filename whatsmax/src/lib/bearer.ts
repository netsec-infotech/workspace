import type { User } from "@prisma/client"
import { prisma } from "@/lib/db"
import { unauthorized, forbidden, HttpError } from "@/lib/api"
import { sha256, randomToken } from "@/lib/crypto"
import { TOKENABLE_TYPE } from "@/modules/developer/constants"
import { LIMITS, throttle } from "@/lib/rate-limit"

/**
 * Bearer-token authentication for the public /api/v1 surface — the Next.js
 * port of Laravel Sanctum's PersonalAccessToken guard + the `api.ability`
 * middleware (App\Http\Middleware\CheckApiAbility).
 *
 * Tokens are stored HASHED (sha256 hex, 64 chars) in personal_access_tokens.token.
 * The plaintext returned to the client once is the Sanctum "{id}|{plain}" format:
 * the id locates the row, the sha256 of the plain part is compared to the stored
 * hash. Raw (hash-only) tokens are also accepted for robustness.
 */

export interface BearerContext {
  user: User
  workspaceId: number
  abilities: string[]
  tokenId: number
}

/**
 * Parse the stored abilities JSON string into an array. Like Sanctum, a
 * missing, empty or malformed list grants NOTHING — never a `*` wildcard (only
 * `createToken()` decides on `*`, at mint time).
 */
export function parseAbilities(raw: string | null): string[] {
  if (!raw) return []
  try {
    const v = JSON.parse(raw)
    if (!Array.isArray(v)) return []
    return v.filter((a): a is string => typeof a === "string" && a.trim() !== "")
  } catch {
    return []
  }
}

/**
 * True when the ability list grants the requested scope (or holds the `*`
 * wildcard). A token with no abilities at all can do nothing, even on an
 * endpoint that names no ability.
 */
export function tokenCan(abilities: string[], ability?: string): boolean {
  if (abilities.length === 0) return false
  if (abilities.includes("*")) return true
  if (!ability) return true
  return abilities.includes(ability)
}

/** routes/api.php `throttle:60,1` on messages/send, on top of `throttle:api`. */
const EXTRA_ROUTE_LIMITS: { pattern: RegExp; name: string; max: number }[] = [
  { pattern: /^\/api\/v1\/messages\/send\/?$/, name: "api-messages-send", max: LIMITS.apiMessagesSend.max },
]

function safePathname(req: Request): string {
  try {
    return new URL(req.url).pathname
  } catch {
    return ""
  }
}

function extractBearer(req: Request): string | null {
  const header = req.headers.get("authorization") || req.headers.get("Authorization")
  if (!header) return null
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  return match ? match[1].trim() : null
}

/**
 * Resolve the PersonalAccessToken behind a request's Authorization header,
 * enforce the (optional) ability scope, update last_used_at, and return the
 * owning user + active workspace. Throws 401 when the token is missing /
 * invalid / expired, 403 when the ability is not granted.
 */
export async function requireBearer(req: Request, ability?: string): Promise<BearerContext> {
  const presented = extractBearer(req)
  if (!presented) throw unauthorized()

  // Sanctum "{id}|{plain}" format → look up by id + hash of the plain part.
  // Fall back to hashing the whole string (raw hash tokens).
  let record: Awaited<ReturnType<typeof prisma.personalAccessToken.findFirst>> = null
  const pipe = presented.indexOf("|")
  if (pipe !== -1) {
    const id = Number(presented.slice(0, pipe))
    const plain = presented.slice(pipe + 1)
    if (Number.isInteger(id) && id > 0 && plain) {
      record = await prisma.personalAccessToken.findFirst({
        where: { id, token: sha256(plain) },
      })
    }
  } else {
    record = await prisma.personalAccessToken.findFirst({
      where: { token: sha256(presented) },
    })
  }

  if (!record) throw unauthorized()

  // Expiry (Sanctum: expired tokens are rejected).
  if (record.expires_at && record.expires_at.getTime() <= Date.now()) {
    throw unauthorized()
  }

  // Only user-owned tokens authenticate against the tenant API.
  if (record.tokenable_type !== TOKENABLE_TYPE) throw unauthorized()

  const abilities = parseAbilities(record.abilities)
  if (abilities.length === 0) throw forbidden("This token has no abilities.")
  if (!tokenCan(abilities, ability)) {
    // CheckApiAbility.php:30-33 — the v1 error envelope reads `required_scope`.
    throw new HttpError(403, "This token is missing the required ability: " + ability + ".", {
      required_scope: ability,
    })
  }

  const user = await prisma.user.findUnique({ where: { id: record.tokenable_id } })
  if (!user || user.status !== "active") throw unauthorized()

  // Resolve the active workspace (user.workspace_id → first membership).
  let workspaceId = user.workspace_id ?? null
  if (!workspaceId) {
    const membership = await prisma.workspaceUser.findFirst({
      where: { user_id: user.id },
      orderBy: { id: "asc" },
      select: { workspace_id: true },
    })
    workspaceId = membership?.workspace_id ?? null
  }
  if (!workspaceId) throw forbidden("No active workspace for this token.")

  // RateLimiter::for('api'): 60/min keyed by the authenticated user — applied
  // centrally so every /api/v1 route is covered. Some routes stack a second,
  // route-specific limit (routes/api.php).
  await throttle(req, "api", LIMITS.api.max, LIMITS.api.windowSec, user.id)
  const pathname = safePathname(req)
  for (const extra of EXTRA_ROUTE_LIMITS) {
    if (extra.pattern.test(pathname)) {
      await throttle(req, extra.name, extra.max, LIMITS.api.windowSec, user.id)
    }
  }

  // Touch last_used_at (fire-and-forget; never blocks the request).
  prisma.personalAccessToken
    .update({ where: { id: record.id }, data: { last_used_at: new Date() } })
    .catch(() => {})

  return { user, workspaceId, abilities, tokenId: record.id }
}

export interface MintedToken {
  id: number
  plainTextToken: string
  createdAt: Date
}

/**
 * Issue a new personal access token: stores the sha256 hash, returns the
 * plaintext "{id}|{plain}" exactly once. Port of Sanctum's
 * HasApiTokens::createToken() — reused by the token-management route and the
 * mobile login endpoint.
 */
export async function mintToken(
  userId: number,
  name: string,
  abilities: string[] = ["*"],
  expiresAt: Date | null = null
): Promise<MintedToken> {
  const plain = randomToken(24) // ~32 url-safe chars, like Sanctum's 40-char default
  const record = await prisma.personalAccessToken.create({
    data: {
      tokenable_type: TOKENABLE_TYPE,
      tokenable_id: userId,
      name,
      token: sha256(plain),
      abilities: JSON.stringify(abilities.length ? abilities : ["*"]),
      expires_at: expiresAt,
    },
  })
  return {
    id: record.id,
    plainTextToken: `${record.id}|${plain}`,
    createdAt: record.created_at,
  }
}
