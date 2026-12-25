import { prisma } from "@/lib/db"

/**
 * Knowledge-base document lookup by route key.
 *
 * Laravel binds `{document}` by uuid (AiKbDocument::getRouteKeyName), so the
 * web UI sends the uuid; the numeric id is accepted too for API callers. This
 * deliberately does not use `numericParam()`, which 404s on anything that is
 * not a positive integer.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type DocumentKey = { uuid: string } | { id: number } | null

/** Classify a `[docId]` route param (pure — unit-tested). */
export function parseDocumentKey(param: string): DocumentKey {
  const raw = (param ?? "").trim()
  if (UUID_RE.test(raw)) return { uuid: raw.toLowerCase() }
  if (/^[1-9]\d{0,9}$/.test(raw)) {
    const id = Number(raw)
    return id <= 2_147_483_647 ? { id } : null
  }
  return null
}

/** Find a document inside a (workspace-verified) knowledge base, or null. */
export async function findKbDocument(kbId: number, param: string) {
  const key = parseDocumentKey(param)
  if (!key) return null
  return prisma.aiKbDocument.findFirst({ where: { kb_id: kbId, ...key } })
}
