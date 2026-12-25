import { prisma } from "@/lib/db"
import { refreshToken, type OAuthTokens } from "@/modules/social/services/oauth"
import {
  decodeRefreshToken,
  encodeAccessToken,
  encodeRefreshToken,
} from "@/modules/social/services/token"
import type { ScheduledTask } from "./index"

/** Networks that support programmatic token refresh. */
const REFRESHABLE = ["twitter", "youtube", "tiktok", "linkedin"] as const

/** Refresh anything expiring within this window (or already expired). */
export const REFRESH_WINDOW_MINUTES = 45

/**
 * OAuth error markers that mean the refresh token itself is dead and the user
 * must reconnect. Anything else (network blip, provider 5xx, OAuth client not
 * configured) is transient — keep the account active and retry next run
 * (RefreshSocialTokensJob::PERMANENT_ERROR_MARKERS).
 */
export const PERMANENT_ERROR_MARKERS = [
  "invalid_grant",
  "invalid_request",
  "invalid_client",
  "unauthorized",
]

export function isPermanentRefreshFailure(err: unknown): boolean {
  const message = (err instanceof Error ? err.message : String(err)).toLowerCase()
  return PERMANENT_ERROR_MARKERS.some((marker) => message.includes(marker))
}

export interface RefreshableAccount {
  id: number
  network: string
  /** Decrypted refresh token. */
  refreshToken: string
}

export interface RefreshStore {
  dueAccounts(cutoff: Date): Promise<RefreshableAccount[]>
  saveTokens(
    id: number,
    tokens: { accessToken: string; refreshToken: string; expiresAt: Date | null }
  ): Promise<void>
  deactivate(id: number): Promise<void>
}

export const prismaRefreshStore: RefreshStore = {
  async dueAccounts(cutoff) {
    const rows = await prisma.socialMediaAccount.findMany({
      where: {
        active: true,
        network: { in: [...REFRESHABLE] },
        token_expires_at: { lt: cutoff },
        refresh_token: { not: null },
      },
      select: { id: true, network: true, refresh_token: true },
      orderBy: { id: "asc" },
    })
    return rows.flatMap((a) => {
      const rt = decodeRefreshToken(a.refresh_token)
      return rt ? [{ id: a.id, network: a.network, refreshToken: rt }] : []
    })
  },
  async saveTokens(id, tokens) {
    await prisma.socialMediaAccount.update({
      where: { id },
      data: {
        access_token: encodeAccessToken(tokens.accessToken),
        refresh_token: encodeRefreshToken(tokens.refreshToken),
        token_expires_at: tokens.expiresAt,
      },
    })
  },
  async deactivate(id) {
    await prisma.socialMediaAccount.update({ where: { id }, data: { active: false } })
  },
}

export interface RefreshDeps {
  store?: RefreshStore
  refresh?: (network: string, refreshToken: string) => Promise<OAuthTokens>
  now?: () => Date
}

/** Port of RefreshSocialTokensJob::handle. */
export async function runRefreshSocialTokens(
  deps: RefreshDeps = {}
): Promise<{ refreshed: number[]; deactivated: number[]; retried: number[] }> {
  const store = deps.store ?? prismaRefreshStore
  const refresh = deps.refresh ?? refreshToken
  const now = (deps.now ?? (() => new Date()))()
  const cutoff = new Date(now.getTime() + REFRESH_WINDOW_MINUTES * 60_000)

  const outcome = { refreshed: [] as number[], deactivated: [] as number[], retried: [] as number[] }

  for (const account of await store.dueAccounts(cutoff)) {
    try {
      const refreshed = await refresh(account.network, account.refreshToken)
      if (!refreshed.access_token) throw new Error("No access_token returned.")

      await store.saveTokens(account.id, {
        accessToken: refreshed.access_token,
        refreshToken: refreshed.refresh_token ?? account.refreshToken,
        expiresAt:
          refreshed.expires_in != null
            ? new Date(now.getTime() + Number(refreshed.expires_in) * 1000)
            : null,
      })
      outcome.refreshed.push(account.id)
      console.info("[scheduler] refresh-social-tokens: refreshed", {
        network: account.network,
        account_id: account.id,
      })
    } catch (err) {
      const permanent = isPermanentRefreshFailure(err)
      console.warn("[scheduler] refresh-social-tokens: failed", {
        network: account.network,
        account_id: account.id,
        permanent,
        error: err instanceof Error ? err.message : String(err),
      })
      // Only a dead refresh token warrants deactivating the account; a
      // transient failure will be retried in 15 minutes.
      if (permanent) {
        await store.deactivate(account.id)
        outcome.deactivated.push(account.id)
      } else {
        outcome.retried.push(account.id)
      }
    }
  }

  return outcome
}

/**
 * Refresh social tokens nearing expiry — port of RefreshSocialTokensJob
 * (routes/console.php, everyFifteenMinutes). X and Google access tokens last
 * only 1–2 hours, so a daily pass would leave them expired most of the day.
 */
export const refreshSocialTokens: ScheduledTask = {
  name: "refresh-social-tokens",
  cron: "*/15 * * * *",
  async run() {
    await runRefreshSocialTokens()
  },
}
