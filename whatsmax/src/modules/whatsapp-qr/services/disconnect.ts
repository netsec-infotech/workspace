/**
 * What to do when a Baileys socket closes.
 *
 * This table is the single highest-risk piece of the channel. Get it wrong in
 * one direction and the gateway reconnect-loops against WhatsApp, which is
 * itself a ban signal; get it wrong in the other and a number sits silently
 * offline while the customer thinks their inbox is working.
 *
 * Pure and `baileys`-free on purpose — it takes the numeric status code, so it
 * is fully unit-testable without a socket. The codes mirror Baileys'
 * `DisconnectReason` enum; they are duplicated here rather than imported so
 * this module stays importable from the web process.
 */

export const DisconnectCode = {
  /** Device unlinked from the phone, or credentials rejected. */
  loggedOut: 401,
  /** Account action required / banned. */
  forbidden: 403,
  /** Another device or process took over this session. */
  connectionReplaced: 440,
  /** Same meaning on some builds. */
  connectionReplacedAlt: 405,
  /** Request timed out. */
  timedOut: 408,
  /** Server closed the connection. */
  connectionClosed: 428,
  /** The linked device is not multi-device capable / mismatch. */
  multideviceMismatch: 411,
  /** Session state is corrupt. */
  badSession: 500,
  /** WhatsApp asked us to reconnect — fires on every first link. */
  restartRequired: 515,
  /** Service temporarily unavailable. */
  unavailableService: 503,
} as const

export type DisconnectAction =
  /** Reconnect using the existing credentials. */
  | { action: "reconnect"; delayMs: number; reason: string }
  /** Reconnect immediately, no backoff — WhatsApp explicitly asked for it. */
  | { action: "restart"; delayMs: 0; reason: string }
  /** Stop. Credentials are dead; the user must link the number again. */
  | { action: "relink"; clearAuth: boolean; status: "logged_out" | "banned"; reason: string }
  /** Stop, but keep credentials — another owner has the session. */
  | { action: "stop"; status: "error"; reason: string }

/** Backoff ceiling; a dead network should retry once a minute, not faster. */
export const MAX_BACKOFF_MS = 60_000

/** Give up after this many consecutive failed reconnects. */
export const MAX_CONSECUTIVE_FAILURES = 10

/**
 * Exponential backoff with ±30% jitter. Jitter matters when a gateway restarts
 * with many sessions: without it they all retry in lockstep, which looks like a
 * bot farm from WhatsApp's side.
 */
export function backoffMs(
  consecutiveFailures: number,
  rng: () => number = Math.random,
  floorMs = 1000
): number {
  const exponent = Math.max(0, consecutiveFailures)
  const base = Math.min(floorMs * Math.pow(2, exponent), MAX_BACKOFF_MS)
  const jitter = 1 + (rng() - 0.5) * 0.6
  return Math.max(500, Math.round(base * jitter))
}

/**
 * Decide what to do about a closed socket.
 *
 * @param statusCode  HTTP-ish code from the Boom error Baileys attaches, or
 *                    null/undefined when the socket died without one.
 * @param consecutiveFailures  Reconnect attempts since the last successful open.
 */
export function decideOnClose(
  statusCode: number | null | undefined,
  consecutiveFailures: number,
  rng: () => number = Math.random
): DisconnectAction {
  switch (statusCode) {
    // Fires on EVERY first link, immediately after the QR is accepted. Treating
    // it as an error breaks the entire connect flow, so it is checked first.
    case DisconnectCode.restartRequired:
      return { action: "restart", delayMs: 0, reason: "restart_required" }

    case DisconnectCode.loggedOut:
      return {
        action: "relink",
        clearAuth: true,
        status: "logged_out",
        reason: "logged_out",
      }

    case DisconnectCode.forbidden:
      // Keep the credentials: if this turns out to be a temporary account
      // action rather than a ban, they are the only forensic evidence.
      return { action: "relink", clearAuth: false, status: "banned", reason: "forbidden" }

    case DisconnectCode.multideviceMismatch:
      return {
        action: "relink",
        clearAuth: true,
        status: "logged_out",
        reason: "multidevice_mismatch",
      }

    case DisconnectCode.badSession:
      return { action: "relink", clearAuth: true, status: "logged_out", reason: "bad_session" }

    case DisconnectCode.connectionReplaced:
    case DisconnectCode.connectionReplacedAlt:
      // Something else owns this session. Reconnecting starts a fight where
      // each side kicks the other forever, so stop and surface it instead.
      return { action: "stop", status: "error", reason: "connection_replaced" }

    case DisconnectCode.unavailableService:
      // Server-side outage: back off harder than a plain network blip.
      return {
        action: "reconnect",
        delayMs: backoffMs(consecutiveFailures, rng, 30_000),
        reason: "unavailable_service",
      }

    case DisconnectCode.timedOut:
    case DisconnectCode.connectionClosed:
      return {
        action: "reconnect",
        delayMs: backoffMs(consecutiveFailures, rng),
        reason: statusCode === DisconnectCode.timedOut ? "timed_out" : "connection_closed",
      }

    default:
      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        return { action: "stop", status: "error", reason: "too_many_failures" }
      }
      return {
        action: "reconnect",
        delayMs: backoffMs(consecutiveFailures, rng),
        reason: statusCode == null ? "unknown" : `status_${statusCode}`,
      }
  }
}

/** Human-readable copy for the notification sent when a session dies. */
export function disconnectMessage(reason: string): string {
  switch (reason) {
    case "logged_out":
      return "The WhatsApp number was unlinked from the phone. Scan the QR again to reconnect."
    case "forbidden":
      return "WhatsApp rejected this number. It may have been banned — contact WhatsApp support before relinking."
    case "multidevice_mismatch":
      return "This WhatsApp account is not multi-device enabled. Update WhatsApp on the phone and link again."
    case "bad_session":
      return "The WhatsApp session data was corrupt and has been cleared. Scan the QR again to reconnect."
    case "connection_replaced":
      return "Another device took over this WhatsApp session. Reconnect from Channel Setup if this was not expected."
    case "too_many_failures":
      return "The WhatsApp connection failed repeatedly and has been stopped. Reconnect from Channel Setup."
    default:
      return "The WhatsApp connection was lost."
  }
}
