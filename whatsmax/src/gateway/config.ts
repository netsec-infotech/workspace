/**
 * Gateway process configuration.
 *
 * Read from the environment rather than the database: the gateway must be able
 * to decide whether to boot at all before it can be trusted to reach MySQL, and
 * an operator needs a kill switch that does not depend on the app being healthy.
 */

import os from "node:os"

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value == null || value === "") return fallback
  return ["1", "true", "yes", "on"].includes(value.toLowerCase())
}

function int(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const gatewayConfig = {
  /**
   * Master switch. When false the gateway exits immediately and the channel is
   * hidden in the UI. Off by default — this transport carries real ban risk and
   * an operator must opt in deliberately.
   */
  enabled: bool(process.env.WHATSAPP_QR_ENABLED, false),

  /**
   * Which transport the session manager builds. `scripted` is a real in-repo
   * implementation used by integration tests; see transport-scripted.ts.
   */
  transport: (process.env.WHATSAPP_QR_TRANSPORT || "baileys") as "baileys" | "scripted",

  /** Identifies this process in the ownership lock and the session heartbeat. */
  gatewayId: process.env.WHATSAPP_QR_GATEWAY_ID || `${os.hostname()}:${process.pid}`,

  /** Refuse to hold more than this many sockets in one process. */
  maxSessions: int(process.env.WHATSAPP_QR_MAX_SESSIONS, 25),

  /** Gap between starting each session on boot, so N reconnects are not simultaneous. */
  bootStaggerMs: int(process.env.WHATSAPP_QR_BOOT_STAGGER_MS, 2000),

  /** How often owned sessions write `owner_seen_at`. */
  heartbeatMs: int(process.env.WHATSAPP_QR_HEARTBEAT_MS, 60_000),

  /** Jobs processed concurrently. Sends serialize per account inside the pacer anyway. */
  concurrency: int(process.env.WHATSAPP_QR_CONCURRENCY, 4),

  /** Hard deadline for graceful shutdown before the process exits anyway. */
  shutdownTimeoutMs: int(process.env.WHATSAPP_QR_SHUTDOWN_TIMEOUT_MS, 20_000),

  /** Baileys' pino logger level. "error" — the default prints every frame. */
  logLevel: process.env.WHATSAPP_QR_LOG_LEVEL || "error",

  /** Browser triple shown in the user's WhatsApp → Linked Devices list. */
  browser: [
    process.env.WHATSAPP_QR_BROWSER_NAME || "WhatsMax",
    process.env.WHATSAPP_QR_BROWSER_CLIENT || "Chrome",
    process.env.WHATSAPP_QR_BROWSER_VERSION || "120.0.0",
  ] as [string, string, string],
} as const

export type GatewayConfig = typeof gatewayConfig
