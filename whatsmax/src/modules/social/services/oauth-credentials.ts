import { resolveOAuthClient } from "@/modules/integrations/credential-resolver"

/**
 * Resolves OAuth client credentials for a social network — the Next.js port of
 * CredentialResolver::oauth($network). The lookup itself (canonical slugs,
 * legacy aliases, enabled/mode checks) lives in the central credential resolver.
 *
 *   facebook / instagram → provider "meta_app"  (creds.app_id / app_secret)
 *   linkedin/twitter/... → provider "oauth_<network>" (creds.client_id / client_secret)
 *   tiktok               → provider "oauth_tiktok" (creds.client_key / client_secret)
 *   youtube              → provider "oauth_youtube" (falls back to google_workspace)
 *
 * Returns null when not configured or disabled.
 */

export interface OAuthClientCredentials {
  clientId: string
  clientSecret: string
}

export async function resolveOAuthCredentials(
  network: string
): Promise<OAuthClientCredentials | null> {
  const creds = await resolveOAuthClient(network)
  return creds ? { clientId: creds.clientId, clientSecret: creds.clientSecret } : null
}
