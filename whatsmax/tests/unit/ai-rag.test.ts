import { describe, it, expect } from "vitest"
import { deflateRawSync } from "node:zlib"
import {
  ERROR_MESSAGE_MAX,
  IndexingError,
  chunkText,
  describeIndexingError,
  estimateTokens,
  keywordTerms,
  rankByKeywords,
} from "@/modules/ai/services/rag"
import { parseDocumentKey } from "@/modules/ai/services/kb-documents"
import { cosine, pickVectorBackend, pushTopK, unpackEmbedding } from "@/modules/ai/services/vector-store"
import {
  binaryStrings,
  docxToText,
  extractFileText,
  readZipEntry,
  xlsxToText,
} from "@/modules/ai/services/extraction"
import { kbFileContentMatches } from "@/modules/ai/services/kb-upload"

/**
 * Pure pieces of the knowledge-base pipeline: chunk/token accounting
 * (IndexDocumentJob), keyword fallback ranking, uuid/id route keys, vector
 * store selection + cosine ranking (EmbeddingStore), and the dependency-free
 * docx/xlsx extraction used for uploads.
 */

describe("ai/estimateTokens", () => {
  it("uses strlen / 4 like IndexDocumentJob, not the word count", () => {
    expect(estimateTokens("abcdefgh")).toBe(2)
    expect(estimateTokens("one two three")).toBe(3)
    expect(estimateTokens("")).toBe(0)
  })

  it("counts bytes so multi-byte text is not under-estimated", () => {
    expect(estimateTokens("ééééé")).toBe(Math.floor(10 / 4))
  })

  it("a chunk of 800 words is worth roughly its byte length / 4", () => {
    const words = Array.from({ length: 800 }, (_, i) => `w${i}`).join(" ")
    const [chunk] = chunkText(words)
    expect(estimateTokens(chunk)).toBe(Math.floor(Buffer.byteLength(chunk) / 4))
  })
})

describe("ai/describeIndexingError", () => {
  it("keeps a plain IndexingError message intact", () => {
    expect(describeIndexingError(new IndexingError("No text could be extracted."))).toBe(
      "No text could be extracted."
    )
  })

  it("accepts non-Error values and never returns an empty reason", () => {
    expect(describeIndexingError("fetch failed")).toBe("fetch failed")
    expect(describeIndexingError({ message: "quota exceeded" })).toBe("quota exceeded")
    expect(describeIndexingError(new Error(""))).toBe("Indexing failed for an unknown reason.")
    expect(describeIndexingError(undefined)).toBe("Indexing failed for an unknown reason.")
    expect(describeIndexingError("   \n\t ")).toBe("Indexing failed for an unknown reason.")
  })

  it("collapses whitespace and drops the stack (message only)", () => {
    const err = new Error("line one\n\n   line   two")
    err.stack = "Error: line one\n    at secretFunction (/srv/app/rag.ts:1:1)"
    const out = describeIndexingError(err)
    expect(out).toBe("line one line two")
    expect(out).not.toContain("/srv/app")
  })

  it("truncates to the 512-char column width", () => {
    const out = describeIndexingError("x".repeat(2000))
    expect(out.length).toBeLessThanOrEqual(ERROR_MESSAGE_MAX)
    expect(out.length).toBe(ERROR_MESSAGE_MAX)
    expect(out.endsWith("…")).toBe(true)
    expect(describeIndexingError("y".repeat(20), 10)).toBe("yyyyyyyyy…")
    expect(describeIndexingError("short")).toBe("short")
  })

  it("scrubs provider API keys and bearer tokens echoed by SDKs", () => {
    const key = "sk-proj-abcdefghijklmnopqrstuvwxyz0123456789"
    const out = describeIndexingError(
      new Error(`401 Incorrect API key provided: ${key}. Authorization: Bearer ${key}`)
    )
    expect(out).not.toContain(key)
    expect(out).not.toContain("abcdefghijklmnop")
    expect(out).toContain("[redacted]")
    expect(out).toMatch(/^401 Incorrect API key provided/)

    const anthropic = describeIndexingError("invalid x-api-key: sk-ant-api03-0123456789abcdef")
    expect(anthropic).not.toContain("sk-ant-api03")

    const google = describeIndexingError(
      "400 API key not valid AIzaSyD-abcdefghijklmnopqrstuvwxyz012345"
    )
    expect(google).not.toContain("AIzaSyD-abcdefghijklmnopqrstuvwxyz012345")
  })

  it("scrubs credentials in URLs and key/token query params, keeping the URL shape", () => {
    const out = describeIndexingError(
      "fetch failed https://user:hunter2@qdrant.example.com/collections?api_key=QDRANT123456&x=1"
    )
    expect(out).not.toContain("hunter2")
    expect(out).not.toContain("QDRANT123456")
    expect(out).toContain("https://[redacted]qdrant.example.com/collections?api_key=[redacted]&x=1")
  })

  it("leaves ordinary words like 'key' untouched when no value follows", () => {
    expect(describeIndexingError("The document key was not found in storage.")).toBe(
      "The document key was not found in storage."
    )
    expect(describeIndexingError("No readable content at https://example.com/help.")).toBe(
      "No readable content at https://example.com/help."
    )
  })
})

describe("ai/keyword fallback", () => {
  it("extracts lower-cased terms longer than two characters", () => {
    expect(keywordTerms("How DO I cancel my Gold membership?")).toEqual([
      "how",
      "cancel",
      "gold",
      "membership",
    ])
    expect(keywordTerms("How DO I cancel my Gold membership?")).not.toContain("do")
  })

  it("never returns chunks that match nothing (no score-0 context injection)", () => {
    const rows = [
      { id: 1, content: "Opening hours are 9am to 6pm." },
      { id: 2, content: "Gold membership includes one treatment per month." },
      { id: 3, content: "Parking is free for guests." },
    ]
    const ranked = rankByKeywords(rows, "cancel gold membership", 5)
    expect(ranked.map((r) => r.id)).toEqual([2])
    expect(ranked[0].score).toBeGreaterThan(0)
  })

  it("returns nothing for a query with no usable terms", () => {
    expect(rankByKeywords([{ content: "anything" }], "a b", 5)).toEqual([])
  })

  it("ranks an exact phrase match above a partial term match and honours topK", () => {
    const rows = [
      { id: 1, content: "hot stone massage" },
      { id: 2, content: "swedish massage 60 minutes" },
      { id: 3, content: "parking is free" },
      { id: 4, content: "a massage is nice" },
    ]
    const ranked = rankByKeywords(rows, "swedish massage", 2)
    expect(ranked).toHaveLength(2)
    expect(ranked[0].id).toBe(2)
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score)
    expect(ranked.map((r) => r.id)).not.toContain(3)
  })
})

describe("ai/parseDocumentKey", () => {
  it("accepts a uuid (Laravel route key) case-insensitively", () => {
    expect(parseDocumentKey("0F8FAD5B-D9CB-469F-A165-70867728950E")).toEqual({
      uuid: "0f8fad5b-d9cb-469f-a165-70867728950e",
    })
  })

  it("accepts a positive integer id", () => {
    expect(parseDocumentKey("42")).toEqual({ id: 42 })
  })

  it("rejects anything else instead of throwing", () => {
    for (const bad of ["", "0", "-1", "abc", "42abc", "1e3", "99999999999"]) {
      expect(parseDocumentKey(bad), bad).toBeNull()
    }
  })
})

describe("ai/vector store selection", () => {
  it("picks Qdrant only when a URL is configured", () => {
    expect(pickVectorBackend(null)).toBe("mysql")
    expect(pickVectorBackend(undefined)).toBe("mysql")
    expect(pickVectorBackend({ url: "" })).toBe("mysql")
    expect(pickVectorBackend({ url: "   " })).toBe("mysql")
    expect(pickVectorBackend({ url: "http://localhost:6333" })).toBe("qdrant")
  })

  it("cosine similarity matches EmbeddingStore::cosine", () => {
    expect(cosine([1, 0], [1, 0])).toBeCloseTo(1)
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0)
    expect(cosine([1, 2, 3], [1, 2])).toBe(0)
    expect(cosine([], [])).toBe(0)
    expect(cosine([0, 0], [1, 1])).toBe(0)
  })

  it("unpacks stored JSON embeddings defensively", () => {
    expect(unpackEmbedding("[0.1,0.2]")).toEqual([0.1, 0.2])
    expect(unpackEmbedding("not json")).toEqual([])
    expect(unpackEmbedding('{"a":1}')).toEqual([])
    expect(unpackEmbedding(null)).toEqual([])
  })

  it("keeps a bounded top-k while scanning", () => {
    const top: { id: number; score: number }[] = []
    const scores = [0.1, 0.9, 0.5, 0.95, 0.2, 0.7]
    scores.forEach((score, id) => pushTopK(top, { id, score }, 3))
    expect(top.map((t) => t.score)).toEqual([0.95, 0.9, 0.7])
  })
})

// ── Minimal zip writer (stored entries) for the docx/xlsx extraction tests ──

function crc32(buf: Buffer): number {
  let c = ~0
  for (const b of buf) {
    c ^= b
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}

function zip(entries: Record<string, string>, deflate = false): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(entries)) {
    const raw = Buffer.from(text, "utf8")
    const data = deflate ? deflateRawSync(raw) : raw
    const nameBuf = Buffer.from(name)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(deflate ? 8 : 0, 8)
    local.writeUInt32LE(crc32(raw), 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    locals.push(local, nameBuf, data)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(deflate ? 8 : 0, 10)
    central.writeUInt32LE(crc32(raw), 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, nameBuf)
    offset += local.length + nameBuf.length + data.length
  }
  const centralStart = offset
  const centralBuf = Buffer.concat(centrals)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(Object.keys(entries).length, 8)
  eocd.writeUInt16LE(Object.keys(entries).length, 10)
  eocd.writeUInt32LE(centralBuf.length, 12)
  eocd.writeUInt32LE(centralStart, 16)
  return Buffer.concat([...locals, centralBuf, eocd])
}

const DOCX_XML =
  '<?xml version="1.0"?><w:document xmlns:w="x"><w:body>' +
  "<w:p><w:r><w:t>Gold membership</w:t></w:r><w:tab/><w:r><w:t>$79/mo</w:t></w:r></w:p>" +
  "<w:p><w:r><w:t>Cancel any time &amp; pause once a year.</w:t></w:r></w:p>" +
  "</w:body></w:document>"

describe("ai/office extraction", () => {
  it("reads stored and deflated zip entries", () => {
    for (const deflate of [false, true]) {
      const archive = zip({ "a.txt": "hello", "dir/b.txt": "world" }, deflate)
      expect(readZipEntry(archive, "a.txt")?.toString()).toBe("hello")
      expect(readZipEntry(archive, "dir/b.txt")?.toString()).toBe("world")
      expect(readZipEntry(archive, "missing")).toBeNull()
    }
    expect(() => readZipEntry(Buffer.from("not a zip"), "a")).toThrow()
  })

  it("turns word/document.xml paragraphs into text", () => {
    const text = docxToText(zip({ "word/document.xml": DOCX_XML }, true))
    expect(text).toContain("Gold membership $79/mo")
    expect(text).toContain("Cancel any time & pause once a year.")
    expect(text.split("\n")).toHaveLength(2)
  })

  it("turns xl/sharedStrings.xml into one line per cell string", () => {
    const xml =
      '<sst><si><t>Treatment</t></si><si><r><t>Swedish</t></r><r><t> massage</t></r></si></sst>'
    expect(xlsxToText(zip({ "xl/sharedStrings.xml": xml }))).toBe("Treatment\nSwedish massage")
  })

  it("extractFileText reports a failure instead of returning empty text", async () => {
    const empty = await extractFileText(Buffer.from("   \n"), "txt")
    expect(empty.text).toBe("")
    expect(empty.error).toMatch(/no text/i)

    const broken = await extractFileText(Buffer.from("garbage"), "docx")
    expect(broken.error).toMatch(/could not parse/i)

    const ok = await extractFileText(Buffer.from("# Hours\nOpen 9-6"), "md")
    expect(ok).toEqual({ text: "# Hours\nOpen 9-6", error: null })
  })

  it("pulls readable strings out of legacy binary .doc content", () => {
    const bytes = Buffer.concat([
      Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 1, 2, 3]),
      Buffer.from("Opening hours are nine to six", "latin1"),
      Buffer.from([0, 0, 0xff, 0xfe]),
      Buffer.from("Parking is free", "utf16le"),
    ])
    const text = binaryStrings(bytes)
    expect(text).toContain("Opening hours are nine to six")
    expect(text).toContain("Parking is free")
  })
})

describe("ai/kbFileContentMatches", () => {
  it("sniffs the container/magic bytes for binary formats", () => {
    expect(kbFileContentMatches("pdf", Buffer.from("%PDF-1.4\n..."))).toBe(true)
    expect(kbFileContentMatches("pdf", Buffer.from("<html>"))).toBe(false)
    expect(kbFileContentMatches("docx", zip({ "word/document.xml": "<w:p/>" }))).toBe(true)
    expect(kbFileContentMatches("xlsx", Buffer.from("plain"))).toBe(false)
    expect(kbFileContentMatches("doc", Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1]))).toBe(true)
    expect(kbFileContentMatches("xls", Buffer.from("PK\x03\x04"))).toBe(false)
  })

  it("rejects binary content posing as a text upload", () => {
    expect(kbFileContentMatches("txt", Buffer.from("just text"))).toBe(true)
    expect(kbFileContentMatches("csv", Buffer.from([0x61, 0x00, 0x62]))).toBe(false)
  })
})
