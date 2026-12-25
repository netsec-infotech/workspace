import path from "path"
import { inflateRawSync } from "zlib"
import { read as readStored } from "@/lib/storage-manager"
import { isPublicHttpUrl } from "@/lib/ssrf-guard"

/**
 * Knowledge-base document text extraction — port of the extractText/fetchUrl/
 * readFile/processSitemap helpers in app/Modules/AI/Jobs/IndexDocumentJob.php.
 *
 * Runs inside the queued `index-document` worker so hundreds of HTTP fetches
 * (URL crawling, sitemap fan-out) never block the request thread.
 *
 * Native deps: PDF parsing needs the `pdf-parse` package. It is loaded lazily
 * via a non-literal specifier so the app still compiles/runs without it — PDF
 * documents are then marked as errored (never "indexed" with no text).
 */

const FETCH_TIMEOUT_MS = 30_000
const SITEMAP_TIMEOUT_MS = 20_000
const FETCH_RETRIES = 2

// ---------------------------------------------------------------------------
// HTTP helper (global fetch + retry/backoff, mirrors Http::retry(2, 500))
// ---------------------------------------------------------------------------

async function httpGet(
  url: string,
  timeoutMs: number
): Promise<{ ok: boolean; buffer: Buffer; text: () => string } | null> {
  // The URL comes from a tenant's knowledge base, so it must not be able to
  // pull pages out of the operator's private network. Guarded here rather than
  // at each caller so URL documents, sitemaps and the sitemap fan-out are all
  // covered. Redirects are followed, so each hop is re-checked below.
  if (!(await isPublicHttpUrl(url))) return null

  for (let attempt = 0; attempt <= FETCH_RETRIES; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { "User-Agent": "WhatsMax-KB-Indexer/1.0" },
        redirect: "follow",
      })
      // `redirect: "follow"` can land somewhere private even when the first
      // hop was public: re-check whatever answered.
      if (res.url && res.url !== url && !(await isPublicHttpUrl(res.url))) return null
      if (!res.ok) {
        // Retry on 5xx; give up on 4xx.
        if (res.status >= 500 && attempt < FETCH_RETRIES) {
          await sleep(500 * (attempt + 1))
          continue
        }
        return null
      }
      const buffer = Buffer.from(await res.arrayBuffer())
      return { ok: true, buffer, text: () => buffer.toString("utf8") }
    } catch {
      if (attempt < FETCH_RETRIES) {
        await sleep(500 * (attempt + 1))
        continue
      }
      return null
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

// ---------------------------------------------------------------------------
// HTML → text (lightweight; matches strip_tags fallback in the source)
// ---------------------------------------------------------------------------

/**
 * Convert an HTML document to plain, embeddable text. Drops script/style/nav
 * boilerplate, turns block-level tags into line breaks, decodes common HTML
 * entities and collapses whitespace. This is the `strip_tags` fallback path in
 * IndexDocumentJob::fetchUrl (the league/html-to-markdown converter is a PHP
 * dependency with no lightweight JS equivalent worth bundling).
 */
export function htmlToText(html: string): string {
  let text = html
  // Remove non-content elements entirely.
  text = text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
  text = text.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
  text = text.replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
  text = text.replace(/<!--[\s\S]*?-->/g, " ")
  text = text.replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, " ")
  // Block elements → newlines so words don't run together.
  text = text.replace(/<\/(p|div|section|article|header|footer|li|tr|h[1-6]|br)\s*>/gi, "\n")
  text = text.replace(/<br\s*\/?>/gi, "\n")
  // Strip all remaining tags.
  text = text.replace(/<[^>]+>/g, " ")
  // Decode a handful of common entities.
  text = text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  // Collapse whitespace.
  text = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n")
  return text.trim()
}

/** Fetch a URL and return its extracted text (empty string on any failure). */
export async function fetchUrlAsText(url: string): Promise<string> {
  const trimmed = (url ?? "").trim()
  if (!trimmed) return ""
  const resp = await httpGet(trimmed, FETCH_TIMEOUT_MS)
  if (!resp) return ""
  return htmlToText(resp.text())
}

// ---------------------------------------------------------------------------
// Stored file reading (active storage backend — local disk or S3-compatible)
// ---------------------------------------------------------------------------

/** File extensions accepted for KB uploads (AiKnowledgeBaseController@addDocument `mimes:`). */
export const KB_FILE_EXTENSIONS = [
  "pdf",
  "txt",
  "md",
  "csv",
  "docx",
  "doc",
  "xlsx",
  "xls",
  "json",
] as const

/** Upload cap in bytes (Laravel `max:20480` KB = 20 MB). */
export const KB_FILE_MAX_BYTES = 20 * 1024 * 1024

export interface ExtractedFile {
  text: string
  /** Set when the file could not be read/parsed — the caller marks the doc as errored. */
  error: string | null
}

/**
 * Read an uploaded document back from the active storage disk and extract its
 * text. Port of IndexDocumentJob::readFile — PDFs go through `pdf-parse`,
 * docx/xlsx are unzipped and their XML text pulled out (Laravel indexes their
 * raw bytes, which is useless for retrieval), everything else is UTF-8.
 */
export async function extractStoredFile(key: string): Promise<ExtractedFile> {
  const trimmed = (key ?? "").trim()
  if (!trimmed) return { text: "", error: "No file reference stored for this document." }

  const bytes = await readStored(trimmed).catch(() => null)
  if (!bytes) return { text: "", error: "The uploaded file could not be found in storage." }

  return extractFileText(bytes, path.extname(trimmed).replace(/^\./, "").toLowerCase())
}

/** Extract text from raw file bytes by extension (pure — unit-tested). */
export async function extractFileText(bytes: Buffer, ext: string): Promise<ExtractedFile> {
  try {
    let text: string
    switch (ext) {
      case "pdf":
        text = await parsePdf(bytes)
        break
      case "docx":
        text = docxToText(bytes)
        break
      case "xlsx":
        text = xlsxToText(bytes)
        break
      case "doc":
      case "xls":
        text = binaryStrings(bytes)
        break
      default:
        text = bytes.toString("utf8")
    }
    if (!text.trim()) {
      return { text: "", error: `No text could be extracted from the .${ext || "file"} upload.` }
    }
    return { text, error: null }
  } catch (err) {
    return { text: "", error: `Could not parse the .${ext} file: ${(err as Error).message}` }
  }
}

/** Back-compat string variant: empty string on any failure. */
export async function readStoredFile(key: string): Promise<string> {
  return (await extractStoredFile(key)).text
}

// ---------------------------------------------------------------------------
// Office formats (zip + XML) — dependency-free
// ---------------------------------------------------------------------------

/** Read one entry out of a zip archive (stored/deflate), or null when absent. */
export function readZipEntry(zip: Buffer, name: string): Buffer | null {
  // End of central directory record: scan backwards for its signature.
  let eocd = -1
  for (let i = zip.length - 22; i >= 0 && i >= zip.length - 65_557; i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error("not a zip archive")

  const entries = zip.readUInt16LE(eocd + 10)
  let ptr = zip.readUInt32LE(eocd + 16)
  for (let n = 0; n < entries; n++) {
    if (ptr + 46 > zip.length || zip.readUInt32LE(ptr) !== 0x02014b50) break
    const method = zip.readUInt16LE(ptr + 10)
    const compressedSize = zip.readUInt32LE(ptr + 20)
    const nameLen = zip.readUInt16LE(ptr + 28)
    const extraLen = zip.readUInt16LE(ptr + 30)
    const commentLen = zip.readUInt16LE(ptr + 32)
    const localOffset = zip.readUInt32LE(ptr + 42)
    const entryName = zip.toString("utf8", ptr + 46, ptr + 46 + nameLen)

    if (entryName === name) {
      if (zip.readUInt32LE(localOffset) !== 0x04034b50) throw new Error("corrupt zip entry")
      const dataStart =
        localOffset + 30 + zip.readUInt16LE(localOffset + 26) + zip.readUInt16LE(localOffset + 28)
      const data = zip.subarray(dataStart, dataStart + compressedSize)
      if (method === 0) return Buffer.from(data)
      if (method === 8) return inflateRawSync(data)
      throw new Error(`unsupported zip compression method ${method}`)
    }
    ptr += 46 + nameLen + extraLen + commentLen
  }
  return null
}

function xmlToText(xml: string): string {
  return decodeXmlEntities(xml.replace(/<[^>]+>/g, ""))
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/** word/document.xml → paragraphs of plain text. */
export function docxToText(bytes: Buffer): string {
  const xml = readZipEntry(bytes, "word/document.xml")
  if (!xml) throw new Error("word/document.xml missing")
  return xmlToText(
    xml
      .toString("utf8")
      .replace(/<w:tab\b[^>]*\/>/g, "\t")
      .replace(/<w:br\b[^>]*\/>/g, "\n")
      .replace(/<\/w:p>/g, "\n")
  )
}

/** xl/sharedStrings.xml → one line per shared string (cell text; numbers are skipped). */
export function xlsxToText(bytes: Buffer): string {
  const xml = readZipEntry(bytes, "xl/sharedStrings.xml")
  if (!xml) return ""
  return xmlToText(xml.toString("utf8").replace(/<\/si>/g, "\n"))
}

/**
 * Legacy binary .doc/.xls: pull out runs of printable text (8-bit and UTF-16LE)
 * instead of indexing raw bytes like the Laravel job does.
 */
export function binaryStrings(bytes: Buffer, minLen = 6): string {
  const runs: string[] = []
  // UTF-16 runs can start on either byte boundary, so decode both alignments.
  const views = [
    bytes.toString("latin1"),
    bytes.toString("utf16le"),
    bytes.subarray(1).toString("utf16le"),
  ]
  for (const decoded of views) {
    const matches = decoded.match(/[\x20-\x7E\u00A0-\u024F\t]{4,}/g) ?? []
    for (const m of matches) {
      const t = m.trim()
      if (t.length >= minLen && /[A-Za-z\u00C0-\u024F]{3,}/.test(t)) runs.push(t)
    }
  }
  return runs.join("\n")
}

/* eslint-disable @typescript-eslint/no-explicit-any */
let pdfParseModule: any | null | undefined

async function loadPdfParse(): Promise<any | null> {
  if (pdfParseModule !== undefined) return pdfParseModule
  try {
    const specifier = "pdf-parse"
    const mod = await import(specifier)
    pdfParseModule = mod.default ?? mod
  } catch {
    pdfParseModule = null
    console.warn(
      "[ai/extraction] pdf-parse package not installed — PDF documents cannot be indexed."
    )
  }
  return pdfParseModule
}

async function parsePdf(bytes: Buffer): Promise<string> {
  const pdfParse = await loadPdfParse()
  if (!pdfParse) throw new Error("the pdf-parse package is not installed")
  const data = await pdfParse(bytes)
  return typeof data?.text === "string" ? data.text : ""
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------------------------------------------------------------------------
// Sitemap parsing (XML → child URLs, cap 200)
// ---------------------------------------------------------------------------

export interface SitemapResult {
  /** Child document source_type: "sitemap" for a <sitemapindex>, "url" otherwise. */
  childType: "url" | "sitemap"
  /** De-duplicated child URLs (already capped at 200). */
  locs: string[]
  /** True when the XML could not be parsed (caller should fall back to fetchUrl). */
  failed: boolean
}

/**
 * Fetch + parse a sitemap. Handles both <urlset> (flat page list) and
 * <sitemapindex> (nested sitemaps, e.g. Yoast/WordPress). Returns up to 200
 * de-duplicated child URLs. Port of IndexDocumentJob::processSitemap — the
 * caller (ingestDocument) creates child documents and enqueues child jobs.
 */
export async function parseSitemap(url: string): Promise<SitemapResult> {
  const trimmed = (url ?? "").trim()
  if (!trimmed) return { childType: "url", locs: [], failed: false }

  const resp = await httpGet(trimmed, SITEMAP_TIMEOUT_MS)
  if (!resp) return { childType: "url", locs: [], failed: false }

  const xml = resp.text()
  if (!xml || !/<(urlset|sitemapindex)\b/i.test(xml)) {
    // Unparseable / not a sitemap — signal the caller to fall back to fetchUrl.
    return { childType: "url", locs: [], failed: true }
  }

  const isIndex = /<sitemapindex\b/i.test(xml)
  const childType: "url" | "sitemap" = isIndex ? "sitemap" : "url"

  const seen = new Set<string>()
  const locRe = /<loc>\s*([\s\S]*?)\s*<\/loc>/gi
  let m: RegExpExecArray | null
  while ((m = locRe.exec(xml)) !== null) {
    const loc = decodeXmlEntities(m[1].trim())
    if (loc) seen.add(loc)
    if (seen.size >= 200) break
  }

  return { childType, locs: Array.from(seen).slice(0, 200), failed: false }
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
}
