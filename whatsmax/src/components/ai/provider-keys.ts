// Plain (non-client) module so server components can import the constant as a
// real value (importing it from a "use client" file turns it into a client ref).
export const AI_PROVIDER_KEYS = ["openai", "anthropic", "gemini"] as const
export type ProviderKey = (typeof AI_PROVIDER_KEYS)[number]
