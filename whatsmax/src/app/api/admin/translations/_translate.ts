import "server-only"
import { env } from "@/lib/env"
import { resolveSystemLlm } from "@/modules/integrations/credential-resolver"
import { buildProvider } from "@/modules/ai/services/llm"
import type { LlmProvider, LlmProviderName } from "@/modules/ai/services/llm"

/**
 * Admin-level machine translation for the locale editor. There is no workspace
 * context here, so — mirroring CredentialResolver::system()->llm() — this
 * resolves a system-default LLM provider from IntegrationConfig (Laravel-style
 * `llm_<provider>_default` or the plain `<provider>` catalog row), then env.
 *
 * Port of TranslationController::autoTranslateMissing's use of a
 * TranslationProviderInterface — here backed by the LLM gateway. Returns null
 * when no provider is configured (caller falls back to the English source).
 */

const CHAT_PRIORITY: LlmProviderName[] = ["openai", "anthropic", "gemini"]

interface LlmCreds {
  api_key?: string
  organization_id?: string | null
}

async function systemCreds(provider: LlmProviderName): Promise<LlmCreds | null> {
  const creds = (await resolveSystemLlm(provider)) as LlmCreds | null
  if (creds?.api_key) return creds
  if (provider === "openai" && env.ai.openaiApiKey) return { api_key: env.ai.openaiApiKey }
  if (provider === "anthropic" && process.env.ANTHROPIC_API_KEY)
    return { api_key: process.env.ANTHROPIC_API_KEY }
  if (provider === "gemini" && process.env.GEMINI_API_KEY)
    return { api_key: process.env.GEMINI_API_KEY }
  return null
}

/** Resolve a system LLM provider for translation, or null if none configured. */
export async function systemTranslator(): Promise<LlmProvider | null> {
  for (const provider of CHAT_PRIORITY) {
    const creds = await systemCreds(provider)
    if (creds) {
      const models = provider === "openai" ? { chat: env.ai.openaiModel } : {}
      return buildProvider(provider, creds, models)
    }
  }
  return null
}

/** Human-readable language names for a nicer prompt. */
const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  es: "Spanish",
  fr: "French",
  de: "German",
  it: "Italian",
  pt: "Portuguese",
  ru: "Russian",
  ja: "Japanese",
  zh: "Chinese",
  cn: "Chinese",
  ar: "Arabic",
  hi: "Hindi",
  bn: "Bengali",
  tr: "Turkish",
  nl: "Dutch",
  pl: "Polish",
  id: "Indonesian",
  ko: "Korean",
  vi: "Vietnamese",
  th: "Thai",
  fa: "Persian",
  ur: "Urdu",
}

function languageName(code: string): string {
  return LANGUAGE_NAMES[code.toLowerCase()] ?? code
}

/**
 * Translate a single UI string. Returns null on any failure so the caller can
 * fall back to the source text (mirrors the FallbackTranslationProvider
 * contract). Placeholders like {name} and {{count}} are preserved by the prompt.
 */
export async function translateString(
  provider: LlmProvider,
  text: string,
  sourceLocale: string,
  targetLocale: string
): Promise<string | null> {
  if (text.trim() === "") return ""
  try {
    const result = await provider.chat(
      [
        {
          role: "system",
          content:
            `You are a professional software localization engine. Translate UI ` +
            `strings from ${languageName(sourceLocale)} to ${languageName(targetLocale)}. ` +
            `Preserve any placeholders such as {name}, {{count}}, %s, :attribute and HTML tags exactly. ` +
            `Keep the tone concise and product-appropriate. Reply with ONLY the translated string, no quotes or commentary.`,
        },
        { role: "user", content: text },
      ],
      { temperature: 0, max_tokens: 400 }
    )
    const out = result.text.trim()
    return out === "" ? null : out
  } catch {
    return null
  }
}
