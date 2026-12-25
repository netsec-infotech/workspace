/**
 * Email compliance + tracking — port of the tracking logic in
 * SendCampaignMessageJob::sendEmail and EmailTrackingController.
 *
 * Responsibilities:
 *  - build absolute tracking URLs (open pixel, signed click redirect, unsubscribe)
 *  - inject the open pixel, click-tracking wrappers, and unsubscribe footer
 *  - produce RFC 2369 / RFC 8058 List-Unsubscribe headers
 *  - verify click-redirect signatures
 *
 * Signatures use HMAC-SHA256 over `token|url` with APP_ENCRYPTION_KEY, so the
 * ?url= parameter cannot be tampered into an open-redirect vector.
 */

import crypto from "crypto"
import { env } from "@/lib/env"

function baseUrl(): string {
  return env.appUrl.replace(/\/$/, "")
}

function secret(): string {
  return process.env.APP_ENCRYPTION_KEY || env.authSecret || "insecure-dev-key"
}

export function signClick(token: string, url: string): string {
  return crypto.createHmac("sha256", secret()).update(`${token}|${url}`).digest("hex")
}

export function verifyClickSignature(token: string, url: string, sig: string): boolean {
  const expected = signClick(token, url)
  if (expected.length !== sig.length) return false
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))
}

export function openPixelUrl(token: string): string {
  return `${baseUrl()}/api/track/email/open/${encodeURIComponent(token)}`
}

export function unsubscribeUrl(token: string): string {
  return `${baseUrl()}/api/track/email/unsubscribe/${encodeURIComponent(token)}`
}

export function clickUrl(token: string, url: string): string {
  const qs = new URLSearchParams({ token, url, sig: signClick(token, url) })
  return `${baseUrl()}/api/track/email/click?${qs.toString()}`
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

/** Wrap every <a href> with a signed click-tracking redirect. */
export function wrapLinksForClickTracking(html: string, token: string): string {
  return html.replace(
    /<a(\s[^>]*?)href=["']([^"']+)["']/gi,
    (match, attrs: string, url: string) => {
      if (
        url.startsWith("mailto:") ||
        url.startsWith("tel:") ||
        url.startsWith("#") ||
        url.includes("track/email/")
      ) {
        return match
      }
      return `<a${attrs}href="${escapeHtml(clickUrl(token, url))}"`
    }
  )
}

/** Inject a 1×1 transparent open-tracking pixel. */
export function injectOpenPixel(html: string, token: string): string {
  const pixel = `<img src="${escapeHtml(
    openPixelUrl(token)
  )}" width="1" height="1" alt="" style="display:none;border:0;" />`
  return html.includes("</body>") ? html.replace("</body>", `${pixel}</body>`) : html + pixel
}

export function buildUnsubscribeFooter(url: string): string {
  return `
<div style="margin-top:32px;padding-top:16px;border-top:1px solid #e5e7eb;text-align:center;font-family:sans-serif;font-size:12px;color:#6b7280;">
    You received this email because you opted in to our mailing list.<br>
    <a href="${escapeHtml(url)}" style="color:#6b7280;text-decoration:underline;" target="_blank">Unsubscribe</a>
</div>`
}

/** Inject the unsubscribe footer unless the author already placed the token. */
export function injectUnsubscribeFooter(html: string, token: string, url: string): string {
  if (html.includes(token)) return html
  const footer = buildUnsubscribeFooter(url)
  return html.includes("</body>") ? html.replace("</body>", `${footer}</body>`) : html + footer
}

/** RFC 2369 / RFC 8058 List-Unsubscribe headers. */
export function listUnsubscribeHeaders(url: string, replyTo?: string | null): Record<string, string> {
  const mailto = replyTo || env.mail.fromAddress
  return {
    "List-Unsubscribe": `<${url}>, <mailto:${mailto}?subject=unsubscribe>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  }
}

// 1×1 transparent GIF (binary).
export const TRACKING_PIXEL = Buffer.from(
  "R0lGODlhAQABAIAAAP///wAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==",
  "base64"
)

const BOT_UA_PATTERNS = [
  "googlebot", "bingbot", "yandexbot", "duckduckbot", "slurp",
  "facebookexternalhit", "twitterbot", "linkedinbot", "whatsapp",
  "telegrambot", "semrushbot", "ahrefsbot", "mj12bot",
  "barracuda", "proofpoint", "mimecast", "cloudmark",
  "symantec", "sophos", "eset mail security",
  "url-scanner", "safebrowsing", "preview", "link-checker", "linkcheck",
]

/** Mail-scanner / prefetch detection so bot opens/clicks don't inflate metrics. */
export function isLikelyBot(ua: string | null | undefined): boolean {
  if (!ua) return true
  const lower = ua.toLowerCase()
  return BOT_UA_PATTERNS.some((p) => lower.includes(p))
}
