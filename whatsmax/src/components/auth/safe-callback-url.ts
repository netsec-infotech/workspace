/**
 * Only follow a same-origin path (`redirect()->intended()` is session-backed in
 * Laravel, so it can never point off-site). Rejects absolute URLs, protocol-
 * relative `//host`, backslash tricks and header-injection characters.
 */
export function safeCallbackUrl(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback
  if (/[\r\n\\]/.test(raw)) return fallback
  return raw
}
