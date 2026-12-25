/**
 * Web ↔ gateway request/reply bridge.
 *
 * The outbound driver runs in the web process; the Baileys socket lives in the
 * gateway. `sendReply` is synchronous and wants a provider message id back, so
 * this turns a BullMQ job into a request/response call:
 *
 *   web:     dispatch(whatsapp-qr, job) → BRPOP waqr:reply:<id>
 *   gateway: run the job               → LPUSH waqr:reply:<id> + PEXPIRE
 *
 * BRPOP rather than pub/sub: with pub/sub the reply is lost if the gateway
 * publishes before the web process has subscribed, which is a real race when
 * the send is fast and the event loop is busy. A value pushed onto a list is
 * still there whenever the reader arrives.
 *
 * IMPORTANT: correctness must not depend on the reply arriving. The gateway
 * writes the terminal message status itself; a timeout here means "unknown",
 * never "failed" — see GatewayTimeoutError and its handling in sendReply.
 */

import { randomUUID } from "crypto"
import { QUEUES, dispatch } from "@/lib/queue"
import { getBlockingRedis } from "@/lib/redis"
import {
  GATEWAY_REPLY_PREFIX,
  GATEWAY_REPLY_TTL_MS,
  GATEWAY_SEND_TIMEOUT_MS,
} from "../constants"

export type GatewayJobName =
  | "send"
  | "control"
  | "pairing-code"
  | "verify-lookup"
  | "verify-batch"
  | "campaign-send"

export interface GatewayJob {
  name: GatewayJobName
  data: Record<string, unknown>
}

export interface GatewayReply<T = unknown> {
  ok: boolean
  result?: T
  error?: string
  /** Set when the gateway rejected the job outright rather than failing a send. */
  code?: string
}

/** The gateway did not answer in time. The send may still have succeeded. */
export class GatewayTimeoutError extends Error {
  readonly code = "gateway_timeout"
  constructor(message = "The WhatsApp gateway did not respond in time.") {
    super(message)
    this.name = "GatewayTimeoutError"
  }
}

/** The gateway answered, and the answer was a failure. This one is terminal. */
export class GatewayError extends Error {
  readonly code: string
  constructor(message: string, code = "gateway_error") {
    super(message)
    this.name = "GatewayError"
    this.code = code
  }
}

/**
 * In-process short-circuit. The gateway registers itself at boot so that jobs
 * it runs for itself (campaign sends, verification chunks) skip the Redis round
 * trip entirely — one code path, no duplicated send logic.
 */
export type LocalGatewayHandler = <T>(job: GatewayJob) => Promise<T>

let localHandler: LocalGatewayHandler | null = null

export function registerLocalGateway(handler: LocalGatewayHandler): void {
  localHandler = handler
}

export function clearLocalGateway(): void {
  localHandler = null
}

export function hasLocalGateway(): boolean {
  return localHandler !== null
}

/**
 * Call the gateway and wait for its answer.
 *
 * @throws GatewayTimeoutError when no reply arrives (outcome unknown)
 * @throws GatewayError        when the gateway reports a failure (terminal)
 */
export async function callGateway<T>(
  job: GatewayJob,
  timeoutMs: number = GATEWAY_SEND_TIMEOUT_MS
): Promise<T> {
  if (localHandler) return localHandler<T>(job)

  const replyId = randomUUID()
  const key = `${GATEWAY_REPLY_PREFIX}${replyId}`
  const deadlineAt = Date.now() + timeoutMs

  await dispatch(
    QUEUES.whatsappQr,
    job.name,
    { ...job.data, replyId, deadlineAt },
    // One attempt: a retried send would deliver the message twice. Retry policy
    // for sends lives in the campaign layer, which tracks recipient state.
    { attempts: 1, removeOnComplete: true, removeOnFail: 100 }
  )

  const raw = await brpopWithDeadline(key, timeoutMs)
  if (raw === null) throw new GatewayTimeoutError()

  let parsed: GatewayReply<T>
  try {
    parsed = JSON.parse(raw) as GatewayReply<T>
  } catch {
    throw new GatewayError("The WhatsApp gateway returned an unreadable reply.")
  }

  if (!parsed.ok) {
    throw new GatewayError(parsed.error || "The WhatsApp gateway rejected the request.", parsed.code)
  }
  return parsed.result as T
}

/**
 * BRPOP with a hard wall-clock ceiling.
 *
 * BRPOP's own timeout only covers "no value arrived". It does nothing when
 * Redis is unreachable: the shared config uses `maxRetriesPerRequest: null`, so
 * an offline command sits in the offline queue indefinitely. The race below is
 * what actually bounds this call.
 */
async function brpopWithDeadline(key: string, timeoutMs: number): Promise<string | null> {
  const seconds = Math.max(1, Math.ceil(timeoutMs / 1000))
  let timer: ReturnType<typeof setTimeout> | undefined

  const command = getBlockingRedis().brpop(key, seconds)
  // A late rejection after we've stopped waiting must not crash the process.
  void command.catch(() => {})

  try {
    const result = await Promise.race([
      command,
      new Promise<null>((resolve) => {
        // Small grace period so BRPOP gets a chance to return on its own.
        timer = setTimeout(() => resolve(null), timeoutMs + 500)
      }),
    ])
    if (!result) return null
    // ioredis returns [key, value].
    return Array.isArray(result) ? (result[1] ?? null) : null
  } catch {
    return null
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/** Gateway side: hand a reply back to whoever is waiting. Never throws. */
export async function replyToCaller(
  redis: { lpush: (k: string, v: string) => Promise<number>; pexpire: (k: string, ms: number) => Promise<number> },
  replyId: string | null | undefined,
  reply: GatewayReply
): Promise<void> {
  if (!replyId) return
  const key = `${GATEWAY_REPLY_PREFIX}${replyId}`
  try {
    await redis.lpush(key, JSON.stringify(reply))
    await redis.pexpire(key, GATEWAY_REPLY_TTL_MS)
  } catch (err) {
    console.warn("[waqr:bridge] failed to deliver reply", {
      replyId,
      error: (err as Error).message,
    })
  }
}
