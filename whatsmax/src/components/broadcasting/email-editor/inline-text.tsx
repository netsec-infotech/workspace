"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ClipboardEvent,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import { Bold, Italic, Link2, RemoveFormatting, Underline, Variable, X } from "lucide-react"
import type { ContactToken } from "@/modules/broadcasting/services/template-slots"

/**
 * Port of Components/EmailEditor/InlineText.jsx — a contentEditable region that
 * edits a slice of inline HTML in place, plus the floating SelectionToolbar
 * shared by every editable on the canvas.
 */

// Styles for the contentEditable surfaces + the empty-state placeholder.
export const EDITOR_CSS = `
[data-ee-text] { outline: none; min-height: 1em; word-break: break-word; }
[data-ee-text]:empty:before { content: attr(data-placeholder); color: #9ca3af; pointer-events: none; }
.dark [data-ee-text]:empty:before { color: #6b7280; }
[data-ee-text] a { color: #2563eb; text-decoration: underline; }
[data-ee-canvas] [data-ee-block] { transition: box-shadow .15s, border-color .15s; }
`

function placeCaretAtEnd(el: HTMLElement) {
  el.focus()
  const range = document.createRange()
  range.selectNodeContents(el)
  range.collapse(false)
  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(range)
}

function exec(cmd: string, value?: string) {
  document.execCommand(cmd, false, value)
}
function queryState(cmd: string): boolean {
  return document.queryCommandState(cmd)
}

export function InlineText({
  as = "div",
  html = "",
  onChange,
  placeholder = "",
  singleLine = false,
  autoFocus = false,
  className = "",
  style,
}: {
  as?: string
  html?: string
  onChange: (html: string) => void
  placeholder?: string
  singleLine?: boolean
  autoFocus?: boolean
  className?: string
  style?: CSSProperties
}) {
  const ref = useRef<HTMLElement | null>(null)
  const lastHtml = useRef(html)

  // The element is uncontrolled (innerHTML set imperatively) so the caret never
  // jumps while typing; `html` is only written back when it changes from the
  // outside and the field isn't focused.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (document.activeElement === el) return
    if (el.innerHTML !== (html ?? "")) {
      el.innerHTML = html ?? ""
      lastHtml.current = html ?? ""
    }
  }, [html])

  useEffect(() => {
    if (autoFocus && ref.current) placeCaretAtEnd(ref.current)
    // mount-only autofocus
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const emit = useCallback(() => {
    const el = ref.current
    if (!el) return
    const next = el.innerHTML
    if (next !== lastHtml.current) {
      lastHtml.current = next
      onChange(next)
    }
  }, [onChange])

  function handleKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (e.key === "Enter") {
      if (singleLine) {
        e.preventDefault()
        ref.current?.blur()
      } else if (!e.shiftKey) {
        // Keep paragraphs as a single node with <br> line breaks.
        e.preventDefault()
        exec("insertLineBreak")
        emit()
      }
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLElement>) {
    // Paste as plain text so foreign styles never leak into the email HTML.
    e.preventDefault()
    const text = e.clipboardData.getData("text/plain")
    exec("insertText", text)
    emit()
  }

  // Dynamic tag (h1…h3 / div / span) — typed as "div" so JSX accepts it.
  const Tag = as as "div"
  return (
    <Tag
      ref={ref as React.Ref<HTMLDivElement>}
      data-ee-text=""
      role="textbox"
      contentEditable
      suppressContentEditableWarning
      spellCheck
      data-placeholder={placeholder}
      className={className}
      style={style}
      onInput={emit}
      onBlur={emit}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
    />
  )
}

// ─── Floating rich-text toolbar ───────────────────────────────────────────────

function TBtn({
  active,
  onClick,
  title,
  children,
}: {
  active?: boolean
  onClick: () => void
  title: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition ${
        active ? "bg-primary/15 text-primary" : "text-foreground/70 hover:bg-muted"
      }`}
    >
      {children}
    </button>
  )
}

/**
 * SelectionToolbar — tracks which editable is focused and applies inline
 * formatting (bold / italic / underline / link / clear) plus variable
 * insertion to the live selection.
 */
export function SelectionToolbar({
  canvasRef,
  tokens = [],
}: {
  canvasRef: RefObject<HTMLDivElement | null>
  tokens?: ContactToken[]
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [pos, setPos] = useState({ top: 0, left: 0, below: false })
  const [active, setActive] = useState({ bold: false, italic: false, underline: false })
  const [linkMode, setLinkMode] = useState(false)
  const [linkUrl, setLinkUrl] = useState("")
  const [tokenOpen, setTokenOpen] = useState(false)
  const toolbarRef = useRef<HTMLDivElement | null>(null)
  const savedRange = useRef<Range | null>(null)

  const place = useCallback((el: HTMLElement | null) => {
    if (!el) return
    const r = el.getBoundingClientRect()
    const below = r.top < 64
    setPos({ top: below ? r.bottom : r.top, left: r.left + Math.min(r.width / 2, 160), below })
  }, [])

  const refreshActive = useCallback(() => {
    try {
      setActive({
        bold: queryState("bold"),
        italic: queryState("italic"),
        underline: queryState("underline"),
      })
    } catch {
      /* unsupported — ignore */
    }
  }, [])

  // Track which editable holds focus.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    function onFocusIn(e: FocusEvent) {
      const el = (e.target as HTMLElement | null)?.closest?.("[data-ee-text]") as HTMLElement | null
      if (el && canvas!.contains(el)) {
        setAnchor(el)
        place(el)
        setLinkMode(false)
        setTokenOpen(false)
      }
    }
    function onFocusOut() {
      setTimeout(() => {
        const ae = document.activeElement as HTMLElement | null
        if (toolbarRef.current && ae && toolbarRef.current.contains(ae)) return
        if (ae && ae.closest?.("[data-ee-text]") && canvas!.contains(ae)) return
        setAnchor(null)
        setLinkMode(false)
        setTokenOpen(false)
      }, 0)
    }
    canvas.addEventListener("focusin", onFocusIn)
    canvas.addEventListener("focusout", onFocusOut)
    return () => {
      canvas.removeEventListener("focusin", onFocusIn)
      canvas.removeEventListener("focusout", onFocusOut)
    }
  }, [canvasRef, place])

  // Keep the saved range + active states + position in sync with the selection.
  useEffect(() => {
    function onSel() {
      if (!anchor) return
      const sel = window.getSelection()
      if (sel && sel.rangeCount && anchor.contains(sel.anchorNode)) {
        savedRange.current = sel.getRangeAt(0).cloneRange()
      }
      refreshActive()
      place(anchor)
    }
    document.addEventListener("selectionchange", onSel)
    return () => document.removeEventListener("selectionchange", onSel)
  }, [anchor, place, refreshActive])

  // Follow the block while the page scrolls or resizes.
  useEffect(() => {
    if (!anchor) return
    const handler = () => place(anchor)
    window.addEventListener("scroll", handler, true)
    window.addEventListener("resize", handler)
    return () => {
      window.removeEventListener("scroll", handler, true)
      window.removeEventListener("resize", handler)
    }
  }, [anchor, place])

  if (!anchor) return null

  const blockType = (anchor.closest("[data-ee-block]") as HTMLElement | null)?.dataset.eeBlock
  const allowLink = blockType !== "button" // never nest <a> inside the button's own anchor

  function restore() {
    const r = savedRange.current
    if (!r || !anchor) return
    anchor.focus()
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(r)
  }

  function run(cmd: string, value?: string) {
    restore()
    try {
      exec("styleWithCSS", "false")
    } catch {
      /* not all engines expose styleWithCSS */
    }
    exec(cmd, value)
    anchor?.dispatchEvent(new Event("input", { bubbles: true }))
    refreshActive()
  }

  function applyLink() {
    let url = linkUrl.trim()
    if (!url) {
      setLinkMode(false)
      return
    }
    if (!/^(https?:|mailto:|tel:|#|\{\{)/i.test(url)) url = "https://" + url
    run("createLink", url)
    setLinkMode(false)
    setLinkUrl("")
  }

  return createPortal(
    <div
      ref={toolbarRef}
      data-ee-toolbar=""
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).tagName !== "INPUT") e.preventDefault()
      }}
      style={{
        position: "fixed",
        top: pos.top,
        left: pos.left,
        transform: pos.below ? "translate(-50%, 8px)" : "translate(-50%, calc(-100% - 8px))",
      }}
      className="bg-popover text-popover-foreground z-[60] flex items-center gap-0.5 rounded-lg border px-1 py-1 shadow-lg"
    >
      {linkMode ? (
        <div className="flex items-center gap-1 px-1">
          <input
            autoFocus
            type="text"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                applyLink()
              } else if (e.key === "Escape") {
                setLinkMode(false)
              }
            }}
            placeholder="https://example.com"
            className="bg-background w-52 rounded-md border px-2 py-1 text-xs focus:outline-none"
          />
          <button
            type="button"
            onClick={applyLink}
            className="bg-primary text-primary-foreground rounded-md px-2 py-1 text-xs font-medium"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={() => setLinkMode(false)}
            className="hover:bg-muted inline-flex h-7 w-7 items-center justify-center rounded-md"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <>
          <TBtn active={active.bold} onClick={() => run("bold")} title="Bold">
            <Bold className="h-3.5 w-3.5" />
          </TBtn>
          <TBtn active={active.italic} onClick={() => run("italic")} title="Italic">
            <Italic className="h-3.5 w-3.5" />
          </TBtn>
          <TBtn active={active.underline} onClick={() => run("underline")} title="Underline">
            <Underline className="h-3.5 w-3.5" />
          </TBtn>
          <span className="bg-border mx-0.5 h-5 w-px" />
          {allowLink && (
            <TBtn onClick={() => setLinkMode(true)} title="Insert link">
              <Link2 className="h-3.5 w-3.5" />
            </TBtn>
          )}
          <TBtn onClick={() => run("removeFormat")} title="Clear formatting">
            <RemoveFormatting className="h-3.5 w-3.5" />
          </TBtn>
          {tokens.length > 0 && (
            <div className="relative">
              <span className="bg-border mx-0.5 inline-block h-5 w-px align-middle" />
              <TBtn onClick={() => setTokenOpen((o) => !o)} title="Insert variable">
                <Variable className="h-3.5 w-3.5" />
              </TBtn>
              {tokenOpen && (
                <div className="bg-popover absolute top-full left-1/2 z-10 mt-1 w-56 -translate-x-1/2 rounded-lg border py-1 shadow-lg">
                  {tokens.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => {
                        run("insertText", t.key)
                        setTokenOpen(false)
                      }}
                      className="hover:bg-muted flex w-full items-center justify-between px-3 py-1.5 text-left text-xs"
                    >
                      <span>{t.label}</span>
                      <span className="text-muted-foreground font-mono text-[10px]">{t.key}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>,
    document.body
  )
}
