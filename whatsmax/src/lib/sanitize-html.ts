import sanitize from "sanitize-html"

/**
 * Allow-list sanitiser for every place the app renders stored HTML through
 * `dangerouslySetInnerHTML` — CMS pages, email/campaign bodies and their
 * previews, and the release notes the license server returns.
 *
 * All of those are rich text written in the product's own editors, so the
 * allow-list covers formatting, links, images, tables and lists, and nothing
 * that executes: no `<script>`, `<style>`, `<iframe>`, `<object>`, no `on*`
 * handlers, and no `javascript:` / `data:` URLs outside inline images.
 *
 * Inline `style` survives because the email editor writes colours and spacing
 * that way, but only for the properties listed below — an attacker cannot reach
 * `position`, `behavior` or a `url()` with it.
 */
const OPTIONS: sanitize.IOptions = {
  allowedTags: [
    "p", "br", "hr", "div", "span", "section", "article",
    "h1", "h2", "h3", "h4", "h5", "h6",
    "strong", "b", "em", "i", "u", "s", "strike", "del", "ins", "mark", "small", "sub", "sup",
    "blockquote", "pre", "code", "kbd", "samp",
    "ul", "ol", "li", "dl", "dt", "dd",
    "a", "img", "figure", "figcaption",
    "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "colgroup", "col",
  ],
  allowedAttributes: {
    "*": ["style", "class", "dir", "lang", "title", "id"],
    a: ["href", "name", "target", "rel"],
    img: ["src", "srcset", "alt", "width", "height", "loading"],
    td: ["colspan", "rowspan", "align", "valign"],
    th: ["colspan", "rowspan", "align", "valign", "scope"],
    table: ["border", "cellpadding", "cellspacing", "align", "width"],
    col: ["span", "width"],
    ol: ["start", "type"],
  },
  // http(s) and mailto/tel for links; `data:` is additionally permitted on
  // `img` below so pasted inline images keep working.
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesByTag: { img: ["http", "https", "data"] },
  allowProtocolRelative: false,
  // Anything not on the tag list loses its wrapper but keeps its text, so
  // stripping a stray `<font>` does not silently delete a paragraph. The
  // script-bearing tags are the exception: their contents go too.
  nonTextTags: ["script", "style", "textarea", "option", "noscript", "iframe", "object", "embed"],
  allowedStyles: {
    "*": {
      color: [/^[^;{}()]*$/],
      "background-color": [/^[^;{}()]*$/],
      "font-size": [/^[\d.]+(px|pt|em|rem|%)$/],
      "font-weight": [/^(normal|bold|bolder|lighter|[1-9]00)$/],
      "font-family": [/^[^;{}()]*$/],
      "font-style": [/^(normal|italic|oblique)$/],
      "text-align": [/^(left|right|center|justify)$/],
      "text-decoration": [/^[a-z\s-]+$/],
      "line-height": [/^[\d.]+(px|pt|em|rem|%)?$/],
      "letter-spacing": [/^-?[\d.]+(px|pt|em|rem)$/],
      margin: [/^[\d.\s]+(px|pt|em|rem|%)?( auto)?$/, /^auto$/],
      "margin-top": [/^[\d.]+(px|pt|em|rem|%)$/],
      "margin-bottom": [/^[\d.]+(px|pt|em|rem|%)$/],
      "margin-left": [/^([\d.]+(px|pt|em|rem|%)|auto)$/],
      "margin-right": [/^([\d.]+(px|pt|em|rem|%)|auto)$/],
      padding: [/^[\d.\s]+(px|pt|em|rem|%)?$/],
      "padding-top": [/^[\d.]+(px|pt|em|rem|%)$/],
      "padding-bottom": [/^[\d.]+(px|pt|em|rem|%)$/],
      "padding-left": [/^[\d.]+(px|pt|em|rem|%)$/],
      "padding-right": [/^[\d.]+(px|pt|em|rem|%)$/],
      width: [/^[\d.]+(px|pt|em|rem|%)$/, /^auto$/],
      "max-width": [/^[\d.]+(px|pt|em|rem|%)$/],
      height: [/^[\d.]+(px|pt|em|rem|%)$/, /^auto$/],
      border: [/^[\d.]+(px|pt)\s+(solid|dashed|dotted|none)(\s+[^;{}()]+)?$/],
      "border-radius": [/^[\d.\s]+(px|pt|em|rem|%)?$/],
      "border-collapse": [/^(collapse|separate)$/],
      "vertical-align": [/^(top|middle|bottom|baseline)$/],
      display: [/^(block|inline|inline-block|none|table|table-row|table-cell|flex)$/],
      "list-style-type": [/^[a-z-]+$/],
    },
  },
  // A stored link that opens in a new tab must not keep a handle on this
  // window; `noopener` is added rather than trusted from the input.
  transformTags: {
    a: (tagName, attribs) => {
      const out: Record<string, string> = { ...attribs }
      if (out.target) out.rel = "noopener noreferrer"
      return { tagName, attribs: out }
    },
  },
}

/** Sanitise stored rich text for rendering with `dangerouslySetInnerHTML`. */
export function sanitizeHtml(input: string | null | undefined): string {
  if (!input) return ""
  return sanitize(input, OPTIONS)
}
