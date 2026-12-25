import { describe, it, expect } from "vitest"
import fs from "node:fs"
import path from "node:path"
import { htmlToText, readStoredFile } from "@/modules/ai/services/extraction"
import { chunkText, formatFaq } from "@/modules/ai/services/rag"

/**
 * Knowledge-base ingestion: HTML→text, PDF extraction and chunking. If these
 * silently produce empty strings the RAG chatbot answers from nothing, with no
 * error anywhere to show for it.
 */

describe("ai/htmlToText", () => {
  it("drops script, style, noscript and head content", () => {
    const html = `
      <html><head><title>Ignored</title></head>
      <body>
        <script>var secret = "do not index"</script>
        <style>.a{color:red}</style>
        <noscript>enable js</noscript>
        <p>Real content here.</p>
      </body></html>`
    const text = htmlToText(html)
    expect(text).toContain("Real content here.")
    expect(text).not.toContain("do not index")
    expect(text).not.toContain("color:red")
    expect(text).not.toContain("enable js")
  })

  it("drops HTML comments", () => {
    expect(htmlToText("<p>Visible</p><!-- hidden note -->")).not.toContain("hidden note")
  })

  it("turns block elements into line breaks so words do not run together", () => {
    const text = htmlToText("<p>First</p><p>Second</p><li>Third</li>")
    expect(text).toMatch(/First\s*\n+\s*Second/)
    expect(text).not.toContain("FirstSecond")
    expect(text).toContain("Third")
  })

  it("handles <br> in both forms", () => {
    expect(htmlToText("a<br>b<br/>c")).toBe("a\nb\nc")
  })

  it("decodes common entities including numeric ones", () => {
    expect(htmlToText("<p>Tom &amp; Jerry &lt;3 &quot;quotes&quot; &#39;x&#39; &#65;</p>")).toBe(
      `Tom & Jerry <3 "quotes" 'x' A`
    )
  })

  it("collapses runs of whitespace and blank lines", () => {
    const text = htmlToText("<p>a</p>\n\n\n\n<p>b</p>   \t  <p>c</p>")
    expect(text).not.toMatch(/\n{3,}/)
    expect(text).not.toMatch(/ {2,}/)
  })

  it("returns an empty string for markup with no text", () => {
    expect(htmlToText("<div><span></span></div>")).toBe("")
    expect(htmlToText("")).toBe("")
  })
})

describe("ai/chunkText", () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ")

  it("returns no chunks for empty input", () => {
    expect(chunkText("")).toEqual([])
    expect(chunkText("   \n  ")).toEqual([])
  })

  it("returns a single chunk when the text fits", () => {
    expect(chunkText(words(10), 800, 100)).toHaveLength(1)
  })

  it("splits long text into overlapping chunks", () => {
    const chunks = chunkText(words(2000), 800, 100)
    expect(chunks.length).toBeGreaterThan(1)
    // Step = size - overlap, so chunk 2 starts 700 words in.
    expect(chunks[1].split(" ")[0]).toBe("w700")
  })

  it("keeps overlap between consecutive chunks so context is not cut mid-idea", () => {
    const chunks = chunkText(words(1000), 500, 100)
    const firstTail = chunks[0].split(" ").slice(-100)
    const secondHead = chunks[1].split(" ").slice(0, 100)
    expect(secondHead).toEqual(firstTail)
  })

  it("terminates even when overlap >= size instead of looping forever", () => {
    const chunks = chunkText(words(50), 10, 10)
    expect(chunks.length).toBeGreaterThan(0)
    expect(chunks.length).toBeLessThan(100)
  })

  it("covers every word across the chunk set", () => {
    const chunks = chunkText(words(1500), 400, 50)
    const seen = new Set(chunks.flatMap((c) => c.split(" ")))
    expect(seen.size).toBe(1500)
  })
})

describe("ai/formatFaq", () => {
  it("formats question/answer pairs for embedding", () => {
    expect(formatFaq([{ question: "Hours?", answer: "9-5" }])).toBe("Q: Hours?\nA: 9-5")
  })

  it("joins multiple pairs with a blank line", () => {
    const out = formatFaq([
      { question: "A", answer: "1" },
      { question: "B", answer: "2" },
    ])
    expect(out).toBe("Q: A\nA: 1\n\nQ: B\nA: 2")
  })

  it("skips entries that are entirely empty", () => {
    expect(formatFaq([{ question: "", answer: "" }, { question: "Q", answer: "A" }])).toBe("Q: Q\nA: A")
  })

  it("tolerates a missing question or answer", () => {
    expect(formatFaq([{ answer: "orphan" }])).toBe("Q: \nA: orphan")
  })
})

describe("ai/readStoredFile", () => {
  it("returns an empty string for a blank key rather than throwing", async () => {
    await expect(readStoredFile("")).resolves.toBe("")
    await expect(readStoredFile("   ")).resolves.toBe("")
  })

  it("returns an empty string for a key that does not exist", async () => {
    await expect(readStoredFile("does/not/exist.txt")).resolves.toBe("")
  })
})

describe("ai/pdf extraction dependency", () => {
  it("has the pdf-parse loader available so PDF uploads index real text", async () => {
    // The extractor imports pdf-parse dynamically and degrades to "" when the
    // package is absent — which makes every uploaded PDF index as empty.
    const mod = await import("pdf-parse")
    const pdfParse = mod.default ?? mod
    expect(typeof pdfParse).toBe("function")
  })

  it("extracts text from a real PDF", async () => {
    const mod = await import("pdf-parse")
    const pdfParse = mod.default ?? mod
    const pdf = fs.readFileSync(path.resolve(process.cwd(), "tests/fixtures/sample.pdf"))
    const result = await pdfParse(pdf)
    expect(result.text).toContain("WhatsMax PDF probe")
  })

  it("readStoredFile routes a .pdf key through the PDF parser", async () => {
    // Copy the fixture into the configured local storage root so the real
    // storage lookup (not a mock) resolves it.
    const key = `storage/tests/${Date.now()}-sample.pdf`
    const root = path.resolve(process.cwd(), "public")
    const dest = path.join(root, key)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.copyFileSync(path.resolve(process.cwd(), "tests/fixtures/sample.pdf"), dest)
    try {
      const text = await readStoredFile(key)
      expect(text).toContain("WhatsMax PDF probe")
    } finally {
      fs.rmSync(dest, { force: true })
    }
  })
})
