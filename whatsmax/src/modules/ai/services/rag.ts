import { randomUUID } from "crypto"
import type { AiKbDocument } from "@prisma/client"
import { prisma } from "@/lib/db"
import { QUEUES, dispatch } from "@/lib/queue"
import * as storage from "@/lib/storage-manager"
import { llmEmbed } from "./llm/gateway"
import { forWorkspaceEmbed } from "./llm/manager"
import { fetchUrlAsText, extractStoredFile, parseSitemap } from "./extraction"
import { deleteVectors, searchVectors, storeEmbedding } from "./vector-store"

/**
 * Retrieval-Augmented Generation service.
 *
 * Mirrors the Laravel IndexDocumentJob + EmbeddingStore: a document's text is
 * chunked (~800 words/chunk with overlap), persisted as AiKbChunk rows, and —
 * when an embedding-capable provider (OpenAI or Gemini) resolves for the
 * workspace — embedded via the LLM gateway (which meters usage) and handed to
 * the vector store (Qdrant when configured, MySQL otherwise). With no
 * embeddings, retrieval falls back to keyword scoring, and only ever returns
 * chunks that actually match.
 */

const CHUNK_WORDS = 800
const CHUNK_OVERLAP = 100

// ---------------------------------------------------------------------------
// Chunking
// ---------------------------------------------------------------------------

/** Split text into ~CHUNK_WORDS-word chunks with overlap (word-based). */
export function chunkText(
  text: string,
  size = CHUNK_WORDS,
  overlap = CHUNK_OVERLAP
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const chunks: string[] = []
  let i = 0
  const step = Math.max(1, size - overlap)
  while (i < words.length) {
    const slice = words.slice(i, i + size)
    const joined = slice.join(" ").trim()
    if (joined) chunks.push(joined)
    i += step
  }
  return chunks
}

/** Token estimate — `(int) (strlen($chunk) / 4)` in IndexDocumentJob (byte length). */
export function estimateTokens(text: string): number {
  return Math.floor(Buffer.byteLength(text, "utf8") / 4)
}

/** Turn FAQ pairs into clean, embeddable Q/A text. */
export function formatFaq(pairs: { question?: string; answer?: string }[]): string {
  return pairs
    .map((p) => {
      const q = (p.question ?? "").trim()
      const a = (p.answer ?? "").trim()
      if (!q && !a) return ""
      return `Q: ${q}\nA: ${a}`
    })
    .filter(Boolean)
    .join("\n\n")
}

// ---------------------------------------------------------------------------
// Embeddings (via the LLM gateway; provider resolved by the manager)
// ---------------------------------------------------------------------------

/**
 * Whether the workspace has an embedding-capable provider (manager resolution:
 * OpenAI → Gemini; Anthropic skipped). Used to skip vectorization quietly —
 * documents still index as plain text and retrieval falls back to keywords.
 */
async function canEmbed(workspaceId: number): Promise<boolean> {
  try {
    await forWorkspaceEmbed(workspaceId)
    return true
  } catch {
    return false
  }
}

/**
 * Embed texts through the LLM gateway (llmEmbed → LlmManager, OpenAI → Gemini),
 * which meters `ai_tokens` usage and records an AiRun — matching the Laravel
 * IndexDocumentJob/ChatbotRunner flow. The resolved provider's embedding model
 * applies (kb.embedding_model is advisory); index-time and query-time vectors
 * stay consistent because both go through the same resolution.
 */
async function embedTexts(
  workspaceId: number,
  texts: string[]
): Promise<number[][]> {
  return llmEmbed(workspaceId, texts)
}

// ---------------------------------------------------------------------------
// Ingest
// ---------------------------------------------------------------------------

export type KbSourceType = "file" | "url" | "text" | "sitemap" | "faq"

export interface CreateDocumentInput {
  source_type: KbSourceType
  title?: string | null
  source_ref?: string | null
}

/** Storage prefix for KB uploads (Laravel: `kb-docs/<hash>` on the active disk). */
export const KB_DOCS_PREFIX = "uploads/kb-docs"

/** source_ref column width (VarChar 512). */
const SOURCE_REF_MAX = 512

/**
 * Marker for an inline text/faq body that did not fit in `source_ref` and was
 * written to storage instead: `@stored:<storage key>`.
 */
const STORED_BODY_PREFIX = "@stored:"

/**
 * Persist an inline text / FAQ-JSON body so re-indexing works (Laravel keeps it
 * in `source_ref`). Bodies that fit the 512-char column are stored verbatim;
 * longer ones go to a `.txt`/`.json` object under the kb-docs prefix and
 * `source_ref` holds a `@stored:` pointer to it.
 */
export async function persistInlineBody(
  body: string,
  ext: "txt" | "json" = "txt"
): Promise<string> {
  if (body.length <= SOURCE_REF_MAX && !body.startsWith(STORED_BODY_PREFIX)) return body
  const stored = await storage.put(
    `${KB_DOCS_PREFIX}/${randomUUID()}.${ext}`,
    body,
    ext === "json" ? "application/json" : "text/plain; charset=utf-8"
  )
  return `${STORED_BODY_PREFIX}${stored.path}`
}

/** Resolve a stored inline body (see persistInlineBody). */
async function loadInlineBody(ref: string): Promise<string> {
  if (!ref.startsWith(STORED_BODY_PREFIX)) return ref
  const bytes = await storage.read(ref.slice(STORED_BODY_PREFIX.length))
  if (!bytes) throw new IndexingError("The stored document body could not be found in storage.")
  return bytes.toString("utf8")
}

/** Store an uploaded KB file on the active disk; returns the key for `source_ref`. */
export async function storeKbFile(
  bytes: Buffer,
  ext: string,
  contentType: string
): Promise<string> {
  const stored = await storage.put(
    `${KB_DOCS_PREFIX}/${randomUUID()}.${ext}`,
    bytes,
    contentType || "application/octet-stream"
  )
  return stored.path
}

/**
 * Remove a document together with its chunks, vector-store points and any
 * object it owns in storage (uploaded file / overflow text body).
 */
export async function deleteDocument(doc: {
  id: number
  source_type: string
  source_ref: string | null
}): Promise<void> {
  await prisma.aiKbChunk.deleteMany({ where: { document_id: doc.id } })
  await prisma.aiKbDocument.delete({ where: { id: doc.id } })
  await deleteVectors({ documentId: doc.id })

  const key = ownedStorageKey(doc)
  if (key) await storage.remove(key).catch(() => {})
}

/** Storage key a document owns (upload / overflow body), or "" — kb-docs prefix only. */
function ownedStorageKey(doc: { source_type: string; source_ref: string | null }): string {
  const ref = doc.source_ref ?? ""
  const key =
    doc.source_type === "file"
      ? ref
      : ref.startsWith(STORED_BODY_PREFIX)
        ? ref.slice(STORED_BODY_PREFIX.length)
        : ""
  return key.includes(`${KB_DOCS_PREFIX}/`) ? key : ""
}

/** Remove a knowledge base with everything its documents own (port-only endpoint). */
export async function deleteKnowledgeBase(kbId: number): Promise<void> {
  const docs = await prisma.aiKbDocument.findMany({
    where: { kb_id: kbId },
    select: { source_type: true, source_ref: true },
  })
  // Documents (and their chunks) cascade-delete via the schema relations.
  await prisma.aiKnowledgeBase.delete({ where: { id: kbId } })
  await deleteVectors({ kbId })
  for (const doc of docs) {
    const key = ownedStorageKey(doc)
    if (key) await storage.remove(key).catch(() => {})
  }
}

/**
 * Create a pending AiKbDocument row (no chunks yet). The heavy extraction +
 * embedding is done asynchronously by the `index-document` worker via
 * `ingestDocument(documentId)`. Mirrors the Laravel controller that creates the
 * document then dispatches IndexDocumentJob onQueue('ai').
 */
export async function createDocument(kbId: number, input: CreateDocumentInput) {
  return prisma.aiKbDocument.create({
    data: {
      uuid: randomUUID(),
      kb_id: kbId,
      source_type: input.source_type,
      source_ref: input.source_ref ?? null,
      title: input.title ? input.title.slice(0, 256) : null,
      status: "pending",
      tokens: 0,
    },
  })
}

/**
 * A deterministic extraction failure (file missing, unparseable, empty page).
 * The document is marked `error` and the job is NOT retried — retrying cannot
 * help, and marking it `indexed` with zero chunks would be a silent lie.
 */
export class IndexingError extends Error {}

/** `error_message` column width (VarChar 512). */
export const ERROR_MESSAGE_MAX = 512

/**
 * Patterns that must never land in a user-visible error: bearer/basic auth
 * headers, provider API keys (OpenAI `sk-…`, Google `AIza…`, Qdrant/Anthropic
 * style keys), credentials embedded in URLs and `key=`/`token=` query params.
 * Upstream SDKs happily echo request headers and URLs in their messages.
 */
const SECRET_PATTERNS: RegExp[] = [
  // Every pattern captures exactly one prefix group (possibly empty) that is
  // kept, so the redacted text stays recognisable (`api_key=[redacted]`).
  /(\b(?:bearer|basic)\s+)[a-z0-9._~+/=-]{8,}/gi,
  /()\bsk-[a-z0-9_-]{8,}/gi,
  /()\b(?:rk|pk)-[a-z0-9_-]{8,}/gi,
  /()\bAIza[0-9A-Za-z_-]{20,}/g,
  /(\b(?:api[_-]?key|apikey|access[_-]?token|auth[_-]?token|secret|password|passwd|pwd|token|key|signature|sig)\s*[=:]\s*"?)[^\s&"',;]+/gi,
  /(\bx-(?:api-key|goog-api-key|qdrant-api-key)\s*[=:]\s*)[^\s,;]+/gi,
  /(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi,
]

/**
 * Turn an indexing failure into a reason safe to persist in
 * `AiKbDocument.error_message` and show in the KB UI: message only (no stack),
 * whitespace collapsed, secrets scrubbed, cut to the 512-char column.
 */
export function describeIndexingError(err: unknown, max = ERROR_MESSAGE_MAX): string {
  let raw: string
  if (err instanceof Error) raw = err.message || (err.name !== "Error" ? err.name : "")
  else if (typeof err === "string") raw = err
  else if (err && typeof err === "object" && "message" in err) raw = String(err.message)
  else raw = String(err ?? "")
  let msg = raw.replace(/\s+/g, " ").trim()
  if (!msg) msg = "Indexing failed for an unknown reason."
  for (const re of SECRET_PATTERNS) {
    msg = msg.replace(re, (_m, prefix: string) => `${prefix}[redacted]`)
  }
  if (msg.length > max) msg = `${msg.slice(0, Math.max(0, max - 1))}…`
  return msg
}

export interface IngestResult {
  document: AiKbDocument | null
  chunks: number
  /** Set when the document was marked `error` without throwing. */
  error?: string
}

/**
 * Index a knowledge-base document by id — the Next.js port of
 * IndexDocumentJob::handle. Resolves the document's text from its source
 * (stored body for text/faq, fetched live for url/file/sitemap), chunks it
 * (~800 words, 100 overlap), replaces its AiKbChunk rows, embeds them in
 * batches of 20 when an embedding-capable provider resolves, and marks the
 * document indexed. Sitemaps fan out one child document (+ child job) per page
 * URL (cap 200) instead of indexing text directly.
 *
 * `providedText` is a legacy queue-payload override (jobs enqueued before inline
 * bodies were persisted in source_ref); new jobs never pass it.
 */
export async function ingestDocument(
  documentId: number,
  providedText?: string
): Promise<IngestResult> {
  const doc = await prisma.aiKbDocument.findUnique({
    where: { id: documentId },
    include: { kb: true },
  })
  // Deleted while queued — nothing to do (IndexDocumentJob returns silently).
  if (!doc) return { document: null, chunks: 0 }

  // A fresh attempt clears the previous failure reason (re-index / retry).
  await prisma.aiKbDocument.update({
    where: { id: doc.id },
    data: { status: "indexing", error_message: null },
  })

  try {
    // ── Sitemap: fan out child documents/jobs, index no text directly. ──
    if (doc.source_type === "sitemap") {
      const { childType, locs, failed } = await parseSitemap(doc.source_ref ?? "")
      if (!failed && locs.length > 0) {
        for (const loc of locs) {
          const child = await prisma.aiKbDocument.create({
            data: {
              uuid: randomUUID(),
              kb_id: doc.kb_id,
              title: loc.slice(0, 256),
              source_type: childType,
              source_ref: loc.slice(0, 512),
              status: "pending",
              tokens: 0,
            },
          })
          await dispatch(QUEUES.ai, "index-document", { documentId: child.id })
        }
        await prisma.aiKbChunk.deleteMany({ where: { document_id: doc.id } })
        await deleteVectors({ documentId: doc.id })
        const parent = await prisma.aiKbDocument.update({
          where: { id: doc.id },
          data: {
            status: "indexed",
            tokens: 0,
            last_indexed_at: new Date(),
            error_message: null,
          },
        })
        return { document: parent, chunks: 0 }
      }
      if (!failed) {
        throw new IndexingError("The sitemap could not be fetched or lists no URLs.")
      }
      // Malformed sitemap → fall through and treat the URL as an HTML page.
    }

    const text = (providedText ?? (await resolveText(doc))).trim()
    const chunks = chunkText(text)
    if (chunks.length === 0) {
      throw new IndexingError("No text could be extracted from this document.")
    }

    // Replace any previous chunks (re-index safe).
    await prisma.aiKbChunk.deleteMany({ where: { document_id: doc.id } })
    await deleteVectors({ documentId: doc.id })

    const chunkRows = chunks.map((content, ord) => ({
      kb_id: doc.kb_id,
      document_id: doc.id,
      ord,
      content,
      tokens: estimateTokens(content),
    }))
    await prisma.aiKbChunk.createMany({ data: chunkRows })

    // Embed all chunks. A missing embedding provider is non-fatal: the document
    // still indexes as plain text. A transient embedding API error, by
    // contrast, propagates so the queue retries — rather than silently marking
    // the document "indexed" with no vectors (IndexDocumentJob.php:61-83).
    if (doc.kb) {
      if (await canEmbed(doc.kb.workspace_id)) {
        const stored = await prisma.aiKbChunk.findMany({
          where: { document_id: doc.id },
          orderBy: { ord: "asc" },
          select: { id: true, kb_id: true, document_id: true, content: true },
        })
        for (let i = 0; i < stored.length; i += 20) {
          const batch = stored.slice(i, i + 20)
          const vectors = await embedTexts(
            doc.kb.workspace_id,
            batch.map((c) => c.content)
          )
          for (let j = 0; j < batch.length; j++) {
            if (vectors[j]) await storeEmbedding(batch[j], vectors[j])
          }
        }
      } else {
        console.warn(
          "[rag] indexed without embeddings — no embedding-capable provider configured",
          { document_id: doc.id, kb_id: doc.kb_id, workspace_id: doc.kb.workspace_id }
        )
      }
    }

    const tokens = chunkRows.reduce((sum, c) => sum + c.tokens, 0)
    const updated = await prisma.aiKbDocument.update({
      where: { id: doc.id },
      data: { status: "indexed", tokens, last_indexed_at: new Date(), error_message: null },
    })
    return { document: updated, chunks: chunkRows.length }
  } catch (err) {
    // Persist a scrubbed, truncated reason so the KB UI / API can show why a
    // document is in `error` (Laravel only flips the status). Transient
    // embedding errors record it too — the next queue attempt clears it.
    const reason = describeIndexingError(err)
    const updated = await prisma.aiKbDocument
      .update({ where: { id: doc.id }, data: { status: "error", error_message: reason } })
      .catch(() => null)
    if (err instanceof IndexingError) {
      // Deterministic failure: drop stale chunks so the bot never answers from
      // a previous version, and do not retry.
      await prisma.aiKbChunk.deleteMany({ where: { document_id: doc.id } }).catch(() => {})
      await deleteVectors({ documentId: doc.id })
      console.warn("[rag] document not indexed:", { document_id: doc.id, error: reason })
      return { document: updated, chunks: 0, error: reason }
    }
    throw err
  }
}

/**
 * Resolve a document's raw text by source type (port of
 * IndexDocumentJob::extractText). text/faq read the body persisted in
 * source_ref, so re-indexing is lossless.
 */
async function resolveText(doc: {
  source_type: string
  source_ref: string | null
}): Promise<string> {
  const ref = doc.source_ref ?? ""
  switch (doc.source_type) {
    case "text":
      return loadInlineBody(ref)
    case "faq":
      return faqRefToText(await loadInlineBody(ref))
    case "file": {
      const extracted = await extractStoredFile(ref)
      if (extracted.error) throw new IndexingError(extracted.error)
      return extracted.text
    }
    case "url":
    case "sitemap": {
      // "sitemap" is reached only when the XML was malformed — treat as HTML.
      const text = await fetchUrlAsText(ref)
      if (!text.trim()) throw new IndexingError(`No readable content at ${ref || "the URL"}.`)
      return text
    }
    default:
      return ref
  }
}

/** Parse a stored FAQ payload (JSON array of {question, answer}) into Q/A text. */
function faqRefToText(raw: string): string {
  const trimmed = (raw ?? "").trim()
  if (!trimmed) return ""
  try {
    const decoded = JSON.parse(trimmed)
    if (Array.isArray(decoded)) {
      return formatFaq(decoded as { question?: string; answer?: string }[])
    }
  } catch {
    /* not JSON — treat as plain text */
  }
  return trimmed
}

// ---------------------------------------------------------------------------
// Retrieve
// ---------------------------------------------------------------------------

export interface RetrievedChunk {
  id: number
  document_id: number
  ord: number
  content: string
  score: number
}

/** Keyword/substring score: fraction of query terms present + phrase bonus. */
export function keywordScore(content: string, terms: string[], query: string): number {
  const lc = content.toLowerCase()
  if (terms.length === 0) return 0
  let hits = 0
  for (const term of terms) {
    if (lc.includes(term)) hits++
  }
  let score = hits / terms.length
  if (query && lc.includes(query.toLowerCase())) score += 0.5
  return score
}

/** Query → lower-cased keyword terms (3+ chars, de-duplicated, capped). */
export function keywordTerms(query: string): string[] {
  return [
    ...new Set(
      query
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((t) => t.length > 2)
    ),
  ].slice(0, 12)
}

/** Rank keyword candidates; chunks that match nothing are never returned. */
export function rankByKeywords<T extends { content: string }>(
  rows: T[],
  query: string,
  topK: number
): (T & { score: number })[] {
  const terms = keywordTerms(query)
  return rows
    .map((r) => ({ ...r, score: keywordScore(r.content, terms, query.trim()) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
}

const KEYWORD_CANDIDATE_LIMIT = 200

/**
 * Retrieve the top-K most relevant chunks for a query within a knowledge base.
 *
 * Vector path (ChatbotRunner + EmbeddingStore::search): embed the query and ask
 * the vector store (Qdrant when configured, MySQL cosine otherwise). When the
 * KB has no vectors / no embedding provider, a port-only keyword fallback runs
 * — filtered in SQL and restricted to chunks that actually match, so unrelated
 * context is never injected (Laravel injects nothing in that case).
 */
export async function retrieve(
  kbId: number,
  query: string,
  topK = 5
): Promise<RetrievedChunk[]> {
  const q = query.trim()
  if (!q) return []

  const hasVectors = await prisma.aiKbChunk.findFirst({
    where: { kb_id: kbId, embedding: { not: null } },
    select: { id: true },
  })

  if (hasVectors) {
    const kb = await prisma.aiKnowledgeBase.findUnique({
      where: { id: kbId },
      select: { workspace_id: true },
    })
    if (kb && (await canEmbed(kb.workspace_id))) {
      try {
        const [queryVec] = await embedTexts(kb.workspace_id, [q])
        if (queryVec && queryVec.length > 0) {
          const hits = await searchVectors(kbId, queryVec, topK)
          if (hits.length > 0) return hits
        }
      } catch (err) {
        console.warn("[rag] vector retrieve failed, falling back to keyword:", err)
      }
    }
  }

  // Keyword fallback — candidates narrowed in SQL instead of loading the KB.
  const terms = keywordTerms(q)
  if (terms.length === 0) return []
  const candidates = await prisma.aiKbChunk.findMany({
    where: { kb_id: kbId, OR: terms.map((t) => ({ content: { contains: t } })) },
    select: { id: true, document_id: true, ord: true, content: true },
    orderBy: { id: "asc" },
    take: KEYWORD_CANDIDATE_LIMIT,
  })
  return rankByKeywords(candidates, q, topK)
}
