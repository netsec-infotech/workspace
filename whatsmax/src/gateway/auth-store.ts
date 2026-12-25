/**
 * Prisma-backed Baileys `AuthenticationState`.
 *
 * Replaces `useMultiFileAuthState`, which writes one JSON file per Signal key
 * to local disk — unusable here because sessions must survive a redeploy and be
 * readable by whichever gateway process owns the account.
 *
 * Two performance notes that matter:
 *
 *  - `keys.get` is on the per-message decryption path. Without the in-memory
 *    map below, every inbound message would become a fistful of round trips to
 *    MySQL. The cache is only safe because one gateway owns a session at a time
 *    (see lock.ts, which fails closed for exactly this reason).
 *  - `keys.set` is debounced. Baileys writes keys in bursts during a session
 *    handshake; flushing each one individually turns a link into hundreds of
 *    tiny transactions. `app-state-sync-key` is exempt: losing one costs a full
 *    re-sync, so it is written immediately.
 */

import type { AuthenticationCreds, AuthenticationState, SignalDataTypeMap } from "baileys"
import { initAuthCreds } from "baileys"
import { prisma } from "@/lib/db"
import { encodeAuth, decodeAuth } from "./codec"

type KeyData = Record<string, unknown>

/** Flushed without waiting — see the note above. */
const IMMEDIATE_FLUSH_TYPES = new Set<string>(["app-state-sync-key"])

const FLUSH_DEBOUNCE_MS = 200

export interface PrismaAuthState {
  state: AuthenticationState
  /** Persist `creds` (call from the `creds.update` event). */
  saveCreds: () => Promise<void>
  /** Write any pending key mutations. Call before shutdown. */
  flush: () => Promise<void>
  /** Wipe credentials and keys — logout / bad session. */
  clear: () => Promise<void>
}

export async function createPrismaAuthState(sessionId: number): Promise<PrismaAuthState> {
  const row = await prisma.whatsappQrSession.findUnique({
    where: { id: sessionId },
    select: { creds_enc: true },
  })

  const creds: AuthenticationCreds =
    decodeAuth<AuthenticationCreds>(row?.creds_enc) ?? initAuthCreds()

  /** type -> id -> value. Authoritative while this process owns the session. */
  const cache = new Map<string, Map<string, unknown>>()
  /** type -> set of ids awaiting write (value null means delete). */
  const dirty = new Map<string, Set<string>>()

  let flushTimer: ReturnType<typeof setTimeout> | null = null
  let flushing: Promise<void> | null = null

  const cacheFor = (type: string): Map<string, unknown> => {
    let bucket = cache.get(type)
    if (!bucket) {
      bucket = new Map()
      cache.set(type, bucket)
    }
    return bucket
  }

  const markDirty = (type: string, id: string): void => {
    let bucket = dirty.get(type)
    if (!bucket) {
      bucket = new Set()
      dirty.set(type, bucket)
    }
    bucket.add(id)
  }

  async function flush(): Promise<void> {
    if (flushTimer) {
      clearTimeout(flushTimer)
      flushTimer = null
    }
    // Serialize flushes so two overlapping calls cannot interleave writes.
    if (flushing) await flushing.catch(() => {})
    if (dirty.size === 0) return

    const pending = new Map(dirty)
    dirty.clear()

    flushing = (async () => {
      for (const [type, ids] of pending) {
        const bucket = cacheFor(type)
        const deletes: string[] = []
        const upserts: { key_id: string; value_enc: string }[] = []

        for (const id of ids) {
          const value = bucket.get(id)
          if (value === undefined || value === null) deletes.push(id)
          else upserts.push({ key_id: id, value_enc: encodeAuth(value) })
        }

        if (deletes.length) {
          await prisma.whatsappQrAuthKey.deleteMany({
            where: { session_id: sessionId, key_type: type, key_id: { in: deletes } },
          })
        }
        for (const entry of upserts) {
          await prisma.whatsappQrAuthKey.upsert({
            where: {
              session_id_key_type_key_id: {
                session_id: sessionId,
                key_type: type,
                key_id: entry.key_id,
              },
            },
            create: {
              session_id: sessionId,
              key_type: type,
              key_id: entry.key_id,
              value_enc: entry.value_enc,
            },
            update: { value_enc: entry.value_enc },
          })
        }
      }
    })()

    try {
      await flushing
    } catch (err) {
      // Re-arm the failed ids so a transient DB error does not silently drop
      // key material; losing a Signal key breaks decryption for that peer.
      for (const [type, ids] of pending) {
        for (const id of ids) markDirty(type, id)
      }
      console.error("[waqr:auth] key flush failed", {
        sessionId,
        error: (err as Error).message,
      })
    } finally {
      flushing = null
    }
  }

  function scheduleFlush(): void {
    if (flushTimer) return
    flushTimer = setTimeout(() => {
      flushTimer = null
      void flush()
    }, FLUSH_DEBOUNCE_MS)
  }

  const state: AuthenticationState = {
    creds,
    keys: {
      async get(type, ids) {
        const bucket = cacheFor(type)
        const result: KeyData = {}
        const missing: string[] = []

        for (const id of ids) {
          if (bucket.has(id)) {
            const value = bucket.get(id)
            if (value != null) result[id] = value
          } else {
            missing.push(id)
          }
        }

        if (missing.length) {
          const rows = await prisma.whatsappQrAuthKey.findMany({
            where: { session_id: sessionId, key_type: type, key_id: { in: missing } },
          })
          const found = new Set<string>()
          for (const row of rows) {
            const value = decodeAuth<unknown>(row.value_enc)
            bucket.set(row.key_id, value)
            found.add(row.key_id)
            if (value != null) result[row.key_id] = value
          }
          // Negative-cache genuine misses so a hot lookup for a key that does
          // not exist does not hit the database on every message.
          for (const id of missing) if (!found.has(id)) bucket.set(id, null)
        }

        return result as { [id: string]: SignalDataTypeMap[typeof type] }
      },

      async set(data) {
        let immediate = false
        for (const [type, entries] of Object.entries(data)) {
          if (!entries) continue
          const bucket = cacheFor(type)
          for (const [id, value] of Object.entries(entries)) {
            bucket.set(id, value ?? null)
            markDirty(type, id)
          }
          if (IMMEDIATE_FLUSH_TYPES.has(type)) immediate = true
        }
        if (immediate) await flush()
        else scheduleFlush()
      },
    },
  }

  return {
    state,
    async saveCreds() {
      await prisma.whatsappQrSession.update({
        where: { id: sessionId },
        data: { creds_enc: encodeAuth(creds) },
      })
    },
    flush,
    async clear() {
      if (flushTimer) {
        clearTimeout(flushTimer)
        flushTimer = null
      }
      dirty.clear()
      cache.clear()
      await prisma.whatsappQrAuthKey.deleteMany({ where: { session_id: sessionId } })
      await prisma.whatsappQrSession.update({
        where: { id: sessionId },
        data: { creds_enc: null },
      })
    },
  }
}
