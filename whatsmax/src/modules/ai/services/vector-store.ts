import { prisma } from "@/lib/db"
import { resolveQdrant } from "@/modules/integrations/credential-resolver"

/**
 * Vector storage and similarity search — port of
 * app/Modules/AI/Services/EmbeddingStore.php.
 *
 * Uses Qdrant when the admin has configured it (Admin › Integrations › Qdrant,
 * resolved through the credential resolver); otherwise falls back to MySQL JSON
 * storage with in-process cosine similarity. Embeddings are ALWAYS persisted to
 * MySQL too, so chunks stay queryable when Qdrant is removed or unreachable.
 */

export const QDRANT_COLLECTION = "kb_chunks"

const QDRANT_TIMEOUT_MS = 10_000
const QDRANT_RETRIES = 2
const MYSQL_SCAN_BATCH = 500

export interface QdrantConfig {
  url: string
  apiKey: string
}

export interface VectorChunkRef {
  id: number
  kb_id: number | null
  document_id: number
}

export interface VectorHit {
  id: number
  document_id: number
  ord: number
  content: string
  score: number
}

export type VectorBackend = "qdrant" | "mysql"

/** Which backend serves vector search for a given Qdrant config (pure). */
export function pickVectorBackend(
  qdrant: { url?: string | null } | null | undefined
): VectorBackend {
  return qdrant && typeof qdrant.url === "string" && qdrant.url.trim() !== ""
    ? "qdrant"
    : "mysql"
}

async function qdrantConfig(): Promise<QdrantConfig | null> {
  try {
    const cfg = await resolveQdrant()
    return pickVectorBackend(cfg) === "qdrant" ? cfg : null
  } catch {
    return null
  }
}

/** The backend currently in effect (used by the admin AI dashboard). */
export async function activeVectorBackend(): Promise<VectorBackend> {
  return (await qdrantConfig()) ? "qdrant" : "mysql"
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** EmbeddingStore::storeEmbedding — MySQL always, Qdrant when configured. */
export async function storeEmbedding(
  chunk: VectorChunkRef,
  embedding: number[]
): Promise<void> {
  await prisma.aiKbChunk.update({
    where: { id: chunk.id },
    data: { embedding: JSON.stringify(embedding) },
  })

  const cfg = await qdrantConfig()
  if (cfg) await qdrantUpsert(cfg, chunk, embedding)
}

/** EmbeddingStore::search — top-k most similar chunks to the query embedding. */
export async function searchVectors(
  kbId: number,
  queryEmbedding: number[],
  topK = 5
): Promise<VectorHit[]> {
  const cfg = await qdrantConfig()
  if (cfg) {
    const results = await qdrantSearch(cfg, kbId, queryEmbedding, topK)
    if (results.length > 0) return results
    // Fall through to MySQL if Qdrant returns nothing (e.g. collection empty).
  }
  return mysqlSearch(kbId, queryEmbedding, topK)
}

/**
 * Drop the Qdrant points of a document / knowledge base. Best-effort: the
 * MySQL rows are the source of truth (search re-joins hits against them, so a
 * stale point can never surface deleted content).
 */
export async function deleteVectors(filter: {
  documentId?: number
  kbId?: number
}): Promise<void> {
  const cfg = await qdrantConfig()
  if (!cfg) return
  const must: unknown[] = []
  if (filter.documentId) {
    must.push({ key: "document_id", match: { value: filter.documentId } })
  }
  if (filter.kbId) must.push({ key: "kb_id", match: { value: filter.kbId } })
  if (must.length === 0) return
  try {
    await qdrantRequest(cfg, "POST", `/collections/${QDRANT_COLLECTION}/points/delete`, {
      filter: { must },
    })
  } catch (err) {
    console.warn("[vector-store] Qdrant delete failed:", (err as Error).message)
  }
}

/** Qdrant status for the admin AI dashboard (AiDashboardController `qdrant`). */
export async function qdrantStatus(): Promise<{
  configured: boolean
  healthy: boolean
  url: string | null
}> {
  const cfg = await qdrantConfig()
  if (!cfg) return { configured: false, healthy: false, url: null }
  let healthy = false
  try {
    const res = await fetch(`${cfg.url}/healthz`, {
      signal: AbortSignal.timeout(3000),
      headers: cfg.apiKey ? { "api-key": cfg.apiKey } : {},
    })
    healthy = res.ok
  } catch {
    healthy = false
  }
  return { configured: true, healthy, url: cfg.url }
}

// ---------------------------------------------------------------------------
// Qdrant
// ---------------------------------------------------------------------------

async function qdrantRequest(
  cfg: QdrantConfig,
  method: "GET" | "PUT" | "POST",
  path: string,
  body?: unknown
): Promise<Response> {
  let lastError: unknown
  // Mirrors Http::timeout(10)->retry(2, 300).
  for (let attempt = 0; attempt <= QDRANT_RETRIES; attempt++) {
    try {
      const res = await fetch(`${cfg.url}${path}`, {
        method,
        signal: AbortSignal.timeout(QDRANT_TIMEOUT_MS),
        headers: {
          "Content-Type": "application/json",
          ...(cfg.apiKey ? { "api-key": cfg.apiKey } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      })
      if (res.status >= 500 && attempt < QDRANT_RETRIES) {
        await new Promise((r) => setTimeout(r, 300))
        continue
      }
      return res
    } catch (err) {
      lastError = err
      if (attempt < QDRANT_RETRIES) await new Promise((r) => setTimeout(r, 300))
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Qdrant request failed")
}

const ensuredCollections = new Set<string>()

async function ensureQdrantCollection(cfg: QdrantConfig, dimensions: number): Promise<void> {
  if (ensuredCollections.has(cfg.url)) return
  const check = await qdrantRequest(cfg, "GET", `/collections/${QDRANT_COLLECTION}`)
  if (!check.ok) {
    const res = await qdrantRequest(cfg, "PUT", `/collections/${QDRANT_COLLECTION}`, {
      vectors: { size: dimensions, distance: "Cosine" },
    })
    if (!res.ok) throw new Error(`could not create collection (HTTP ${res.status})`)
  }
  ensuredCollections.add(cfg.url)
}

async function qdrantUpsert(
  cfg: QdrantConfig,
  chunk: VectorChunkRef,
  embedding: number[]
): Promise<void> {
  try {
    await ensureQdrantCollection(cfg, embedding.length)
    const res = await qdrantRequest(cfg, "PUT", `/collections/${QDRANT_COLLECTION}/points`, {
      points: [
        {
          id: chunk.id,
          vector: embedding,
          payload: {
            kb_id: chunk.kb_id,
            document_id: chunk.document_id,
            chunk_id: chunk.id,
          },
        },
      ],
    })
    if (!res.ok) {
      // The collection may have been dropped since we last checked.
      ensuredCollections.delete(cfg.url)
      throw new Error(`HTTP ${res.status}`)
    }
  } catch (err) {
    console.warn(
      "[vector-store] Qdrant upsert failed, embedding stored in MySQL only:",
      (err as Error).message
    )
  }
}

async function qdrantSearch(
  cfg: QdrantConfig,
  kbId: number,
  queryEmbedding: number[],
  topK: number
): Promise<VectorHit[]> {
  try {
    const res = await qdrantRequest(
      cfg,
      "POST",
      `/collections/${QDRANT_COLLECTION}/points/search`,
      {
        vector: queryEmbedding,
        limit: topK,
        filter: { must: [{ key: "kb_id", match: { value: kbId } }] },
        with_payload: true,
      }
    )
    if (!res.ok) return []

    const json = (await res.json()) as { result?: { id: number; score: number }[] }
    const hits = Array.isArray(json.result) ? json.result : []
    const ids = hits.map((h) => Number(h.id)).filter((id) => Number.isInteger(id))
    if (ids.length === 0) return []

    // Re-join against MySQL, scoped to the KB, so stale points never leak.
    const rows = await prisma.aiKbChunk.findMany({
      where: { id: { in: ids }, kb_id: kbId },
      select: { id: true, document_id: true, ord: true, content: true },
    })
    const byId = new Map(rows.map((r) => [r.id, r]))
    const results: VectorHit[] = []
    for (const hit of hits) {
      const row = byId.get(Number(hit.id))
      if (row) results.push({ ...row, score: Number(hit.score) })
    }
    return results
  } catch (err) {
    console.warn(
      "[vector-store] Qdrant search failed, falling back to MySQL:",
      (err as Error).message
    )
    return []
  }
}

// ---------------------------------------------------------------------------
// MySQL fallback
// ---------------------------------------------------------------------------

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb)
  return denom > 0 ? dot / denom : 0
}

export function unpackEmbedding(json: string | null | undefined): number[] {
  if (!json) return []
  try {
    const decoded = JSON.parse(json)
    return Array.isArray(decoded) ? (decoded as number[]) : []
  } catch {
    return []
  }
}

/** Keep the k best-scoring items seen so far (pure; k is small). */
export function pushTopK<T extends { score: number }>(top: T[], item: T, k: number): void {
  if (top.length < k) {
    top.push(item)
    top.sort((a, b) => b.score - a.score)
    return
  }
  if (item.score <= top[top.length - 1].score) return
  top[top.length - 1] = item
  top.sort((a, b) => b.score - a.score)
}

/**
 * EmbeddingStore::mysqlSearch. Unlike the PHP version this never holds the
 * whole KB in memory: embeddings are scanned in id-ordered pages (id +
 * embedding only), a running top-k is kept, and chunk content is loaded for
 * the k winners alone.
 */
async function mysqlSearch(
  kbId: number,
  queryEmbedding: number[],
  topK: number
): Promise<VectorHit[]> {
  const top: { id: number; score: number }[] = []
  let cursor = 0
  for (;;) {
    const page = await prisma.aiKbChunk.findMany({
      where: { kb_id: kbId, embedding: { not: null }, id: { gt: cursor } },
      select: { id: true, embedding: true },
      orderBy: { id: "asc" },
      take: MYSQL_SCAN_BATCH,
    })
    if (page.length === 0) break
    for (const row of page) {
      pushTopK(
        top,
        { id: row.id, score: cosine(queryEmbedding, unpackEmbedding(row.embedding)) },
        topK
      )
    }
    cursor = page[page.length - 1].id
    if (page.length < MYSQL_SCAN_BATCH) break
  }
  if (top.length === 0) return []

  const rows = await prisma.aiKbChunk.findMany({
    where: { id: { in: top.map((t) => t.id) } },
    select: { id: true, document_id: true, ord: true, content: true },
  })
  const byId = new Map(rows.map((r) => [r.id, r]))
  const results: VectorHit[] = []
  for (const t of top) {
    const row = byId.get(t.id)
    if (row) results.push({ ...row, score: t.score })
  }
  return results
}
