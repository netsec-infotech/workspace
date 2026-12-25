import { env } from "@/lib/env"

/**
 * Outbound media helpers for the Telegram send driver.
 *
 * Telegram accepts a file three ways: an existing `file_id`, a public HTTPS URL
 * it fetches itself, or a raw multipart upload. The URL form is much cheaper,
 * but a self-hosted install often serves media from `http://localhost:3000` or a
 * private address that Telegram's servers cannot reach — so the driver has to
 * decide which form to use, and these are the rules it decides with.
 *
 * Kept separate from `channel-driver.ts` so the decision is testable without a
 * ChannelAccount or a network call.
 */

/**
 * Resolve a stored media reference to an absolute URL. Locally stored files come
 * back as app-relative paths (`/uploads/...`), which have to be absolute before
 * they can be fetched or handed to Telegram.
 */
export function absoluteMediaUrl(ref: string): string {
  if (/^https?:\/\//i.test(ref)) return ref
  return `${env.appUrl.replace(/\/+$/, "")}/${ref.replace(/^\/+/, "")}`
}

/**
 * Whether Telegram's servers could plausibly fetch this URL themselves.
 *
 * Telegram only accepts HTTPS, and loopback / RFC 1918 addresses resolve to
 * nothing from the outside. This is deliberately not exhaustive — a public
 * hostname can still resolve to a private address — which is why the driver
 * also falls back to uploading the bytes when a URL send fails.
 */
export function telegramCanFetch(url: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (parsed.protocol !== "https:") return false

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "")
  if (host === "localhost" || host === "::1" || host.endsWith(".local") || host.endsWith(".localhost")) {
    return false
  }
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host)) return false
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false
  return true
}

/** Default file extension per message type, for a file whose name we do not know. */
const TYPE_EXT: Record<string, string> = {
  image: "jpg",
  video: "mp4",
  audio: "mp3",
  document: "bin",
}

export interface OutboundFile {
  filename: string
  contentType: string
  bytes: Buffer
}

/** Read a stored media file so its bytes can be streamed to Telegram. */
export async function readMediaBytes(
  url: string,
  type: string,
  hints: { filename?: string; mimeType?: string } = {}
): Promise<OutboundFile> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`Could not read the media file (HTTP ${res.status}).`)
  return {
    contentType: hints.mimeType || res.headers.get("content-type") || "application/octet-stream",
    bytes: Buffer.from(await res.arrayBuffer()),
    filename: hints.filename || outboundFilename(url, type),
  }
}

/** Best available name for an upload: the URL's basename, else a typed default. */
export function outboundFilename(url: string, type: string): string {
  const basename = url.split("/").pop()?.split("?")[0] ?? ""
  return basename || `${type}.${TYPE_EXT[type] ?? "bin"}`
}
