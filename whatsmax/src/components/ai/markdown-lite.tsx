import type { ReactNode } from "react"

/**
 * MarkdownLite — a tiny, dependency-free Markdown renderer for chat/LLM output
 * (port of resources/js/Components/MarkdownLite.jsx).
 *
 * Covers the subset chat models actually emit: headings, ordered/unordered
 * lists, bold, italic, inline code, links and paragraphs. XSS-safe by
 * construction: text goes into React text nodes (never dangerouslySetInnerHTML)
 * and link hrefs are restricted to http(s)/mailto.
 */

const SAFE_HREF = /^(https?:|mailto:)/i

type InlineType = "bold" | "code" | "link" | "italic"

const INLINE_PATTERNS: { type: InlineType; re: RegExp }[] = [
  { type: "bold", re: /\*\*([^*]+)\*\*/ },
  { type: "bold", re: /__([^_]+)__/ },
  { type: "code", re: /`([^`]+)`/ },
  { type: "link", re: /\[([^\]]+)\]\(([^)\s]+)\)/ },
  { type: "italic", re: /\*([^*\n]+)\*/ },
]

function parseInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let remaining = String(text)
  let key = 0
  let guard = 0

  while (remaining.length > 0 && guard++ < 500) {
    let earliest: { type: InlineType; m: RegExpExecArray } | null = null
    for (const p of INLINE_PATTERNS) {
      const m = p.re.exec(remaining)
      if (m && (earliest === null || m.index < earliest.m.index)) {
        earliest = { type: p.type, m }
      }
    }
    if (!earliest) {
      nodes.push(remaining)
      break
    }

    const { type, m } = earliest
    if (m.index > 0) nodes.push(remaining.slice(0, m.index))
    const k = `${keyPrefix}-${key++}`

    if (type === "bold") {
      nodes.push(
        <strong key={k} className="font-semibold">
          {m[1]}
        </strong>
      )
    } else if (type === "code") {
      nodes.push(
        <code key={k} className="bg-muted rounded px-1 py-0.5 font-mono text-[0.85em]">
          {m[1]}
        </code>
      )
    } else if (type === "link") {
      nodes.push(
        SAFE_HREF.test(m[2]) ? (
          <a
            key={k}
            href={m[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand break-words underline underline-offset-2"
          >
            {m[1]}
          </a>
        ) : (
          <span key={k}>{m[1]}</span>
        )
      )
    } else {
      nodes.push(<em key={k}>{m[1]}</em>)
    }

    remaining = remaining.slice(m.index + m[0].length)
  }
  return nodes
}

const isHeading = (l: string) => /^#{1,6}\s+/.test(l.trim())
const isOl = (l: string) => /^\s*\d+[.)]\s+/.test(l)
const isUl = (l: string) => /^\s*[-*+]\s+/.test(l)

type Block =
  | { type: "h"; level: number; text: string }
  | { type: "ol" | "ul"; items: string[] }
  | { type: "p"; text: string }

export function MarkdownLite({
  content,
  className = "",
}: {
  content: string | null | undefined
  className?: string
}) {
  if (content === null || content === undefined || content === "") return null

  const lines = String(content).replace(/\r\n/g, "\n").split("\n")
  const blocks: Block[] = []
  let i = 0

  while (i < lines.length) {
    const trimmed = lines[i].trim()
    if (trimmed === "") {
      i++
      continue
    }

    const h = /^(#{1,6})\s+(.*)$/.exec(trimmed)
    if (h) {
      blocks.push({ type: "h", level: h[1].length, text: h[2] })
      i++
      continue
    }

    if (isOl(lines[i])) {
      const items: string[] = []
      while (i < lines.length && isOl(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ""))
        i++
      }
      blocks.push({ type: "ol", items })
      continue
    }

    if (isUl(lines[i])) {
      const items: string[] = []
      while (i < lines.length && isUl(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ""))
        i++
      }
      blocks.push({ type: "ul", items })
      continue
    }

    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !isHeading(lines[i]) &&
      !isOl(lines[i]) &&
      !isUl(lines[i])
    ) {
      paraLines.push(lines[i].trim())
      i++
    }
    blocks.push({ type: "p", text: paraLines.join("\n") })
  }

  return (
    <div className={`space-y-2 ${className}`}>
      {blocks.map((b, bi) => {
        if (b.type === "h") {
          return (
            <p key={bi} className={`font-semibold ${b.level <= 2 ? "text-[1.05em]" : ""}`}>
              {parseInline(b.text, `h${bi}`)}
            </p>
          )
        }
        if (b.type === "ol") {
          return (
            <ol key={bi} className="marker:text-muted-foreground list-decimal space-y-1 pl-5">
              {b.items.map((it, ii) => (
                <li key={ii} className="pl-1">
                  {parseInline(it, `o${bi}-${ii}`)}
                </li>
              ))}
            </ol>
          )
        }
        if (b.type === "ul") {
          return (
            <ul key={bi} className="marker:text-muted-foreground list-disc space-y-1 pl-5">
              {b.items.map((it, ii) => (
                <li key={ii} className="pl-1">
                  {parseInline(it, `u${bi}-${ii}`)}
                </li>
              ))}
            </ul>
          )
        }
        if (b.type === "p") {
          return (
            <p key={bi} className="whitespace-pre-wrap break-words">
              {parseInline(b.text, `p${bi}`)}
            </p>
          )
        }
        return null
      })}
    </div>
  )
}
