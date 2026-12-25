import type { NextConfig } from "next"
import path from "path"

// ---- Security headers — port of App\Http\Middleware\SecureHeaders -----------
// Static headers live here so they cover every response (pages, API, assets).
// The per-request parts (no-store on authenticated pages, X-Request-Id) are set
// in src/proxy.ts.
const isProd = process.env.NODE_ENV === "production"
const extra = (key: string) => (process.env[key] ? ` ${process.env[key]}` : "")

function contentSecurityPolicy(widen = ""): string {
  // Next.js emits inline bootstrap scripts/styles without a nonce, so
  // 'unsafe-inline' is required (Laravel's policy allows it too). Dev adds
  // 'unsafe-eval' + websockets for HMR, like the Vite allowances upstream.
  const script =
    "'self' 'unsafe-inline'" +
    (isProd ? "" : " 'unsafe-eval'") +
    // Meta JS SDK (Embedded Signup), Firebase Auth SDK, Cloudflare analytics, OneSignal.
    " https://connect.facebook.net https://www.gstatic.com https://apis.google.com" +
    " https://static.cloudflareinsights.com https://cdn.onesignal.com https://*.onesignal.com" +
    extra("CSP_EXTRA_SCRIPT_SRC") +
    widen
  const style =
    "'self' 'unsafe-inline' https://fonts.googleapis.com https://fonts.bunny.net" +
    " https://onesignal.com https://*.onesignal.com" +
    widen
  const connect =
    "'self'" +
    (isProd ? "" : " ws: wss:") +
    // Pusher realtime, Meta Graph (Embedded Signup), Firebase Auth, OneSignal.
    " wss://*.pusher.com https://*.pusher.com" +
    " https://graph.facebook.com https://www.facebook.com https://web.facebook.com" +
    " https://business.facebook.com https://connect.facebook.net" +
    " https://identitytoolkit.googleapis.com https://securetoken.googleapis.com" +
    " https://www.googleapis.com https://onesignal.com https://*.onesignal.com" +
    extra("CSP_EXTRA_CONNECT_SRC") +
    widen
  const frame =
    "'self' https://www.facebook.com https://web.facebook.com https://business.facebook.com" +
    " https://connect.facebook.net https://*.firebaseapp.com" +
    extra("CSP_EXTRA_FRAME_SRC") +
    widen
  return [
    "default-src 'self'",
    `script-src ${script}`,
    `script-src-elem ${script}`,
    `style-src ${style}`,
    `style-src-elem ${style}`,
    "img-src 'self' data: https: blob:",
    // Inbox media / uploads may be served from the configured storage backend (S3, CDN).
    "media-src 'self' data: blob: https:",
    `font-src 'self' data: https://fonts.gstatic.com https://fonts.googleapis.com https://fonts.bunny.net${widen}`,
    `connect-src ${connect}`,
    `frame-src ${frame}`,
    "worker-src 'self' blob:",
    "frame-ancestors 'self'",
  ].join("; ")
}

function securityHeaders(widen = "") {
  const headers = [
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-XSS-Protection", value: "1; mode=block" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "geolocation=(), microphone=(), camera=()" },
  ]
  // HSTS only in production: sending it from a plain-HTTP dev server would pin
  // localhost to https for the browser's whole cache lifetime. Two years with
  // preload is the submission threshold at hstspreload.org.
  if (isProd && process.env.HSTS_DISABLED !== "true") {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    })
  }
  // Escape hatch for deployments that inject scripts the policy cannot know about.
  if (process.env.CSP_DISABLED !== "true") {
    headers.push({ key: "Content-Security-Policy", value: contentSecurityPolicy(widen) })
  }
  return headers
}

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders() },
      // Uploaded files are served straight from public/uploads by the static
      // file server. Upload validation already refuses anything scriptable, but
      // these headers make the origin useless as an XSS vector even if a file
      // slips through: no sniffing, no script execution, no framing.
      {
        source: "/uploads/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Content-Security-Policy", value: "default-src 'none'; img-src 'self'; media-src 'self'; sandbox" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        source: "/branding/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Content-Security-Policy", value: "default-src 'none'; img-src 'self'; sandbox" },
        ],
      },
      // iyzico's checkout form pulls its own scripts + 3-D Secure frames from
      // iyzipay.com — widen the policy only there (SecureHeaders::buildCsp).
      {
        source: "/billing/iyzico/:path*",
        headers: securityHeaders(" https://iyzipay.com https://*.iyzipay.com"),
      },
    ]
  },
  // Pin the workspace root to this app (the parent Laravel dir also has a lockfile).
  turbopack: {
    root: path.join(__dirname),
  },
  // Dev only: let phones / other machines on the LAN load `/_next/*` dev
  // resources. Without this the page renders but never hydrates, so forms are dead.
  allowedDevOrigins: ["192.168.*.*"],
  // "baileys" is a guard, not a requirement: the gateway runs under tsx, not
  // Next's bundler. Listing it means an accidental import from an app route
  // fails loudly instead of pulling libsignal and protobufjs into the server
  // bundle.
  serverExternalPackages: ["bullmq", "ioredis", "baileys"],
  images: {
    // No wildcard host: an open `remotePatterns` turns /_next/image into a proxy
    // that will fetch and cache any URL on the internet on an attacker's behalf.
    // Nothing in the app needs the optimizer for a remote image (store product
    // thumbnails are served straight from the shop's own CDN), so the allow-list
    // starts empty and a deployment that really needs one opts in by listing its
    // hostnames in IMAGE_ALLOWED_HOSTS (comma-separated, https only).
    remotePatterns: (process.env.IMAGE_ALLOWED_HOSTS ?? "")
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean)
      .map((hostname) => ({ protocol: "https" as const, hostname })),
    // A remote SVG reaching the optimizer is a stored-XSS vector, and an
    // inline-rendered one runs its own scripts. Keep both off.
    dangerouslyAllowSVG: false,
    contentDispositionType: "attachment",
  },
}

export default nextConfig
