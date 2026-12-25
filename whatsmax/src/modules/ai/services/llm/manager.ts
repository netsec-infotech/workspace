import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { decryptJson } from "@/lib/crypto"
import { resolveSystemLlm } from "@/modules/integrations/credential-resolver"
import {
  AnthropicProvider,
  GeminiProvider,
  OpenAiProvider,
  type LlmProvider,
  type LlmProviderName,
} from "./providers"

/**
 * Port of app/Modules/AI/Services/Llm/LlmManager.php (+ the LLM part of
 * app/Modules/Integrations/Services/CredentialResolver.php).
 *
 * Resolution order (chat): workspace AiProviderConfig (enabled, priority
 * openai > anthropic > gemini) → per-provider system default (IntegrationConfig
 * `llm_<provider>_default` or `<provider>` row, then env) in the same order.
 * Embeddings resolve across embed-capable providers only (openai > gemini) —
 * Anthropic has no embedding API and is skipped automatically.
 */

const CHAT_PRIORITY: LlmProviderName[] = ["openai", "anthropic", "gemini"]

/** Providers that support embeddings natively. */
const EMBED_CAPABLE: LlmProviderName[] = ["openai", "gemini"]

interface LlmCreds {
  api_key?: string
  organization_id?: string | null
}

interface ModelOverrides {
  chat?: string | null
  embed?: string | null
}

/** Port of LlmManager::build(). */
export function buildProvider(
  provider: string,
  creds: LlmCreds,
  models: ModelOverrides = {}
): LlmProvider {
  switch (provider) {
    case "openai":
      return new OpenAiProvider(
        creds.api_key ?? "",
        models.chat ?? "gpt-4o-mini",
        models.embed ?? "text-embedding-3-small",
        creds.organization_id ?? null
      )
    case "anthropic":
      return new AnthropicProvider(
        creds.api_key ?? "",
        models.chat ?? "claude-3-haiku-20240307"
      )
    case "gemini":
      return new GeminiProvider(
        creds.api_key ?? "",
        models.chat ?? "gemini-1.5-flash",
        models.embed ?? "text-embedding-004"
      )
    default:
      throw new Error(`Unknown LLM provider: ${provider}`)
  }
}

// ---------------------------------------------------------------------------
// Credential sources
// ---------------------------------------------------------------------------

interface WorkspaceConfig {
  provider: LlmProviderName
  creds: LlmCreds
  models: ModelOverrides
}

/** Enabled workspace provider configs with decrypted credentials. */
async function workspaceConfigs(workspaceId: number): Promise<WorkspaceConfig[]> {
  const rows = await prisma.aiProviderConfig.findMany({
    where: { workspace_id: workspaceId, enabled: true },
  })
  return rows.map((r) => ({
    provider: r.provider as LlmProviderName,
    creds: decryptJson<LlmCreds>(r.credentials) ?? {},
    models: { chat: r.default_model_chat, embed: r.default_model_embed },
  }))
}

function sortByPriority(
  configs: WorkspaceConfig[],
  priority: LlmProviderName[]
): WorkspaceConfig[] {
  return [...configs].sort(
    (a, b) => priority.indexOf(a.provider) - priority.indexOf(b.provider)
  )
}

/**
 * System-level credentials for a provider — the WhatsMax equivalent of
 * CredentialResolver::system()->llm(): an enabled IntegrationConfig row
 * (Laravel-style `llm_<p>_default` or the WhatsMax catalog's plain `<p>` name),
 * then environment variables.
 */
async function systemCreds(provider: LlmProviderName): Promise<LlmCreds | null> {
  const creds = (await resolveSystemLlm(provider)) as LlmCreds | null
  if (creds?.api_key) return creds

  // Env fallback (mirrors the pre-existing rag.ts behavior for OpenAI).
  if (provider === "openai" && env.ai.openaiApiKey) {
    return { api_key: env.ai.openaiApiKey }
  }
  if (provider === "anthropic" && process.env.ANTHROPIC_API_KEY) {
    return { api_key: process.env.ANTHROPIC_API_KEY }
  }
  if (provider === "gemini" && process.env.GEMINI_API_KEY) {
    return { api_key: process.env.GEMINI_API_KEY }
  }
  return null
}

/** Default chat-model override for env-resolved system credentials. */
function systemModels(provider: LlmProviderName): ModelOverrides {
  return provider === "openai" ? { chat: env.ai.openaiModel } : {}
}

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------

/** Port of LlmManager::forWorkspace() — resolve a provider for chat completions. */
export async function forWorkspace(workspaceId: number): Promise<LlmProvider> {
  const configs = sortByPriority(await workspaceConfigs(workspaceId), CHAT_PRIORITY)

  const first = configs[0]
  if (first?.creds.api_key) {
    return buildProvider(first.provider, first.creds, first.models)
  }

  // Fallback per provider: workspace override first, then system default
  // (mirrors CredentialResolver::for($workspace)->llm($provider)).
  for (const provider of CHAT_PRIORITY) {
    const ws = configs.find((c) => c.provider === provider && c.creds.api_key)
    if (ws) return buildProvider(provider, ws.creds, ws.models)

    const creds = await systemCreds(provider)
    if (creds) return buildProvider(provider, creds, systemModels(provider))
  }

  throw new Error(`No AI provider configured for workspace ${workspaceId}`)
}

/**
 * Port of LlmManager::forWorkspaceEmbed() — resolve a provider for embeddings
 * only. Anthropic is skipped; falls back OpenAI → Gemini across workspace
 * config, then system defaults.
 */
export async function forWorkspaceEmbed(workspaceId: number): Promise<LlmProvider> {
  const configs = sortByPriority(await workspaceConfigs(workspaceId), [
    "openai",
    "gemini",
    "anthropic",
  ])

  for (const config of configs) {
    if (!EMBED_CAPABLE.includes(config.provider)) continue
    if (!config.creds.api_key) continue
    return buildProvider(config.provider, config.creds, config.models)
  }

  // System-level fallback (embed-capable only)
  for (const provider of EMBED_CAPABLE) {
    const creds = await systemCreds(provider)
    if (creds) return buildProvider(provider, creds, systemModels(provider))
  }

  throw new Error(
    `No embedding-capable AI provider (OpenAI or Gemini) configured for workspace ${workspaceId}. ` +
      "Anthropic does not support embeddings."
  )
}
