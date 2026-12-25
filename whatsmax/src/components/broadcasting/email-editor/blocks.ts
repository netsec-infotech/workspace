import {
  Heading,
  Image as ImageIcon,
  Minus,
  MousePointerClick,
  StretchVertical,
  Type,
  type LucideIcon,
} from "lucide-react"

/**
 * Block model — port of resources/js/Components/EmailEditor/blocks.js.
 *
 * A block is { id, type, ...props }. Text-bearing blocks (heading, paragraph,
 * button) store *inline HTML* in `text` so the inline rich-text editor can keep
 * bold, italic, links and {{tokens}} round-tripping through the same field that
 * blocksToHtml() interpolates straight into the tag.
 */

export type BlockType = "heading" | "paragraph" | "button" | "image" | "divider" | "spacer"
export type Align = "left" | "center" | "right"

export interface HeadingBlock {
  id: string
  type: "heading"
  level: 1 | 2 | 3
  text: string
  align: Align
  color: string
}
export interface ParagraphBlock {
  id: string
  type: "paragraph"
  text: string
  align: Align
}
export interface ButtonBlock {
  id: string
  type: "button"
  text: string
  url: string
  align: Align
  color: string
  textColor: string
}
export interface ImageBlock {
  id: string
  type: "image"
  src: string
  alt: string
  align: Align
  width: string
  url: string
}
export interface DividerBlock {
  id: string
  type: "divider"
  color: string
}
export interface SpacerBlock {
  id: string
  type: "spacer"
  height: number
}

export type Block =
  | HeadingBlock
  | ParagraphBlock
  | ButtonBlock
  | ImageBlock
  | DividerBlock
  | SpacerBlock

export function uid(): string {
  return Math.random().toString(36).slice(2, 9)
}

export const BLOCK_TYPES: { type: BlockType; label: string; Icon: LucideIcon }[] = [
  { type: "heading", label: "Heading", Icon: Heading },
  { type: "paragraph", label: "Text", Icon: Type },
  { type: "button", label: "Button", Icon: MousePointerClick },
  { type: "image", label: "Image", Icon: ImageIcon },
  { type: "divider", label: "Divider", Icon: Minus },
  { type: "spacer", label: "Spacer", Icon: StretchVertical },
]

export const BLOCK_LABELS: Record<BlockType, string> = {
  heading: "Heading",
  paragraph: "Text",
  button: "Button",
  image: "Image",
  divider: "Divider",
  spacer: "Spacer",
}

export function defaultBlock(type: BlockType): Block {
  switch (type) {
    case "heading":
      return { id: uid(), type: "heading", level: 2, text: "", align: "left", color: "#111111" }
    case "paragraph":
      return { id: uid(), type: "paragraph", text: "", align: "left" }
    case "button":
      return {
        id: uid(),
        type: "button",
        text: "Click Here",
        url: "#",
        align: "center",
        color: "#2563eb",
        textColor: "#ffffff",
      }
    case "image":
      return { id: uid(), type: "image", src: "", alt: "", align: "center", width: "", url: "" }
    case "divider":
      return { id: uid(), type: "divider", color: "#e5e7eb" }
    case "spacer":
      return { id: uid(), type: "spacer", height: 24 }
  }
}

export function isTextBlock(type: BlockType): boolean {
  return type === "heading" || type === "paragraph" || type === "button"
}

// ─── Blocks → HTML ──────────────────────────────────────────────────────────

export function blocksToHtml(blocks: Block[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case "heading": {
          const align = b.align && b.align !== "left" ? `text-align:${b.align};` : ""
          const color = b.color || "#111"
          return `<h${b.level} style="margin:0 0 12px;font-family:sans-serif;color:${color};${align}">${b.text}</h${b.level}>`
        }
        case "paragraph": {
          const align = b.align && b.align !== "left" ? `text-align:${b.align};` : ""
          return `<p style="margin:0 0 12px;font-family:sans-serif;font-size:15px;line-height:1.6;color:#333;${align}">${b.text}</p>`
        }
        case "button": {
          const align = b.align ?? "center"
          const bg = b.color ?? "#2563eb"
          const fg = b.textColor ?? "#ffffff"
          return `<div style="text-align:${align};margin:16px 0;"><a href="${b.url || "#"}" style="display:inline-block;padding:12px 24px;background:${bg};color:${fg};text-decoration:none;border-radius:6px;font-family:sans-serif;font-size:15px;font-weight:600;">${b.text}</a></div>`
        }
        case "divider":
          return `<hr style="border:none;border-top:1px solid ${b.color || "#e5e7eb"};margin:20px 0;" />`
        case "spacer": {
          const h = b.height ?? 20
          return `<div style="height:${h}px;line-height:${h}px;font-size:1px;">&nbsp;</div>`
        }
        case "image": {
          if (!b.src) return ""
          const align = b.align ?? "center"
          const width = b.width ? `width:${b.width};` : ""
          const img = `<img src="${b.src}" alt="${b.alt ?? ""}" style="${width}max-width:100%;border-radius:4px;display:inline-block;" />`
          const inner = b.url ? `<a href="${b.url}" style="text-decoration:none;">${img}</a>` : img
          return `<div style="text-align:${align};margin:12px 0;">${inner}</div>`
        }
        default:
          return ""
      }
    })
    .join("\n")
}

// ─── HTML → Blocks ──────────────────────────────────────────────────────────
//
// A real DOM walk rather than regex matching, so it copes with whatever the AI
// generator, a paste, or the HTML tab throws at it. Each top-level node maps to
// the closest block; unknown containers are flattened into their inner blocks.

const INLINE_TAGS = new Set([
  "span", "b", "strong", "i", "em", "u", "s", "strike", "del", "ins",
  "small", "mark", "code", "sub", "sup", "font", "label", "time", "abbr",
  "q", "cite", "big", "tt", "var", "kbd", "samp", "wbr",
])

function styleProp(style: string, prop: string): string {
  const m = (style || "").match(new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*([^;]+)`, "i"))
  return m ? m[1].trim() : ""
}

function colorFromStyle(style: string, prop: string): string {
  const v = styleProp(style, prop)
  if (!v) return ""
  const c = v.match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)/i)
  if (c) return c[0]
  return /^[a-z]+$/i.test(v) ? v : ""
}

function styleAlign(style: string): Align {
  const a = styleProp(style, "text-align").toLowerCase()
  return a === "center" || a === "right" ? a : "left"
}

function isButtonLink(a: Element): boolean {
  const s = (a.getAttribute("style") || "").toLowerCase()
  return /background(-color)?\s*:/.test(s) || /padding\s*:/.test(s) || /display\s*:\s*(inline-)?block/.test(s)
}

function escapeText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

function buttonBlockFrom(a: Element, align: Align): ButtonBlock {
  const s = a.getAttribute("style") || ""
  return {
    id: uid(),
    type: "button",
    text: a.innerHTML.trim() || "Button",
    url: a.getAttribute("href") || "#",
    align: align || "center",
    color: colorFromStyle(s, "background-color") || colorFromStyle(s, "background") || "#2563eb",
    textColor: colorFromStyle(s, "color") || "#ffffff",
  }
}

function imageBlockFrom(img: Element, href: string | null | undefined, align: Align | ""): ImageBlock {
  const s = img.getAttribute("style") || ""
  const w = styleProp(s, "width")
  return {
    id: uid(),
    type: "image",
    src: img.getAttribute("src") || "",
    alt: img.getAttribute("alt") || "",
    align: align || styleAlign(s),
    width: w || (img.getAttribute("width") ? `${img.getAttribute("width")}px` : ""),
    url: href || "",
  }
}

function walkNodes(parent: Element, blocks: Block[]): void {
  let buf: Node[] = []
  const flush = () => {
    if (!buf.length) return
    const html = buf
      .map((n) => (n.nodeType === 3 ? escapeText(n.textContent ?? "") : (n as Element).outerHTML))
      .join("")
      .trim()
    buf = []
    if (html) blocks.push({ id: uid(), type: "paragraph", text: html, align: "left" })
  }

  parent.childNodes.forEach((node) => {
    if (node.nodeType === 3) {
      if ((node.textContent ?? "").trim()) buf.push(node)
      return
    }
    if (node.nodeType !== 1) return
    const el = node as Element
    const tag = el.tagName.toLowerCase()
    const style = el.getAttribute("style") || ""

    if (/^h[1-6]$/.test(tag)) {
      flush()
      blocks.push({
        id: uid(),
        type: "heading",
        level: Math.min(3, parseInt(tag[1], 10)) as 1 | 2 | 3,
        text: el.innerHTML.trim(),
        align: styleAlign(style),
        color: colorFromStyle(style, "color") || "#111111",
      })
    } else if (tag === "p") {
      flush()
      const t = el.innerHTML.trim()
      if (t) blocks.push({ id: uid(), type: "paragraph", text: t, align: styleAlign(style) })
    } else if (tag === "hr") {
      flush()
      blocks.push({
        id: uid(),
        type: "divider",
        color: colorFromStyle(style, "border-top") || colorFromStyle(style, "border") || "#e5e7eb",
      })
    } else if (tag === "ul" || tag === "ol") {
      flush()
      el.querySelectorAll(":scope > li").forEach((li) => {
        const t = li.innerHTML.trim()
        if (t) blocks.push({ id: uid(), type: "paragraph", text: `• ${t}`, align: "left" })
      })
    } else if (tag === "img") {
      flush()
      blocks.push(imageBlockFrom(el, "", styleAlign(style)))
    } else if (tag === "br") {
      flush()
    } else if (tag === "a") {
      const img = el.querySelector("img")
      if (img) {
        flush()
        blocks.push(imageBlockFrom(img, el.getAttribute("href"), "center"))
      } else if (isButtonLink(el)) {
        flush()
        blocks.push(buttonBlockFrom(el, "left"))
      } else {
        buf.push(node)
      }
    } else if (INLINE_TAGS.has(tag)) {
      buf.push(node)
    } else {
      flush()
      const heightStyle = styleProp(style, "height")
      const hasChild = el.querySelector("img,a,h1,h2,h3,h4,h5,h6,p,ul,ol,hr")
      if (heightStyle && !(el.textContent ?? "").trim() && !hasChild) {
        blocks.push({ id: uid(), type: "spacer", height: parseInt(heightStyle, 10) || 20 })
        return
      }
      const imgs = el.querySelectorAll("img")
      const buttonA = [...el.querySelectorAll("a")].find((a) => isButtonLink(a))
      const visibleText = (el.textContent ?? "").replace(/\s+/g, "")
      if (imgs.length === 1 && !visibleText) {
        blocks.push(imageBlockFrom(imgs[0], el.querySelector("a")?.getAttribute("href"), styleAlign(style)))
      } else if (buttonA && (el.textContent ?? "").trim() === (buttonA.textContent ?? "").trim()) {
        blocks.push(buttonBlockFrom(buttonA, styleAlign(style)))
      } else {
        walkNodes(el, blocks)
      }
    }
  })
  flush()
}

export function htmlToBlocks(html: string): Block[] {
  if (!html || !html.trim()) return []
  if (typeof DOMParser === "undefined") {
    // No DOM (SSR) — keep the markup in a single editable block.
    return [{ id: uid(), type: "paragraph", text: html, align: "left" }]
  }
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html")
  const blocks: Block[] = []
  walkNodes(doc.body, blocks)
  if (blocks.length === 0) {
    blocks.push({ id: uid(), type: "paragraph", text: html, align: "left" })
  }
  return blocks
}
