"use client"

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Copy,
  GripVertical,
  Image as ImageIcon,
  Plus,
  Settings2,
  Trash2,
} from "lucide-react"
import { MediaUpload } from "@/components/automation/media-upload"
import type { ContactToken } from "@/modules/broadcasting/services/template-slots"
import {
  BLOCK_LABELS,
  BLOCK_TYPES,
  defaultBlock,
  isTextBlock,
  uid,
  type Align,
  type Block,
  type BlockType,
} from "./blocks"
import { EDITOR_CSS, InlineText, SelectionToolbar } from "./inline-text"

/** Port of Components/EmailEditor/VisualCanvas.jsx — WYSIWYG block canvas. */

const fieldClass =
  "bg-background w-full rounded-lg border px-2.5 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
const labelClass = "text-muted-foreground mb-1 block text-xs font-medium"

const HEADING_CLASS: Record<number, string> = {
  1: "text-3xl font-bold leading-tight",
  2: "text-2xl font-bold leading-tight",
  3: "text-xl font-semibold leading-snug",
}

type RowRef = RefObject<HTMLDivElement | null>

export function VisualCanvas({
  blocks,
  onChange,
  tokens = [],
}: {
  blocks: Block[]
  onChange: (blocks: Block[]) => void
  tokens?: ContactToken[]
}) {
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [settings, setSettings] = useState<{ id: string; anchorEl: HTMLElement } | null>(null)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)

  const updateBlock = useCallback(
    (id: string, patch: Partial<Block>) =>
      onChange(blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as Block) : b))),
    [blocks, onChange]
  )

  const removeBlock = useCallback(
    (id: string) => {
      onChange(blocks.filter((b) => b.id !== id))
      setSelectedId((s) => (s === id ? null : s))
      setSettings((s) => (s && s.id === id ? null : s))
    },
    [blocks, onChange]
  )

  const duplicateBlock = useCallback(
    (id: string) => {
      const i = blocks.findIndex((b) => b.id === id)
      if (i < 0) return
      const clone = { ...blocks[i], id: uid() } as Block
      const next = [...blocks]
      next.splice(i + 1, 0, clone)
      onChange(next)
      setSelectedId(clone.id)
    },
    [blocks, onChange]
  )

  const insertBlock = useCallback(
    (type: BlockType, at: number) => {
      const nb = defaultBlock(type)
      const next = [...blocks]
      next.splice(at, 0, nb)
      onChange(next)
      setSelectedId(nb.id)
      if (isTextBlock(type)) setFocusId(nb.id)
    },
    [blocks, onChange]
  )

  const move = useCallback(
    (from: number, to: number) => {
      const next = [...blocks]
      const [item] = next.splice(from, 1)
      const insertAt = from < to ? to - 1 : to
      next.splice(Math.max(0, Math.min(insertAt, next.length)), 0, item)
      onChange(next)
    },
    [blocks, onChange]
  )

  function handleDragStart(e: DragEvent, index: number, rowRef: RowRef) {
    setDragIndex(index)
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("text/plain", String(index))
    if (rowRef.current) e.dataTransfer.setDragImage(rowRef.current, 24, 16)
  }
  function handleDragOver(e: DragEvent, index: number, rowRef: RowRef) {
    if (dragIndex == null || !rowRef.current) return
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
    const rect = rowRef.current.getBoundingClientRect()
    const after = e.clientY > rect.top + rect.height / 2
    setDropIndex(after ? index + 1 : index)
  }
  function resetDrag() {
    setDragIndex(null)
    setDropIndex(null)
  }
  function handleDrop(e: DragEvent) {
    e.preventDefault()
    if (dragIndex != null && dropIndex != null) move(dragIndex, dropIndex)
    resetDrag()
  }

  const openSettings = useCallback((id: string, anchorEl: HTMLElement) => {
    setSelectedId(id)
    setSettings({ id, anchorEl })
  }, [])

  const settingsBlock = settings ? blocks.find((b) => b.id === settings.id) : null

  return (
    <div>
      <style>{EDITOR_CSS}</style>

      <div
        ref={canvasRef}
        data-ee-canvas=""
        onDragOver={(e) => dragIndex != null && e.preventDefault()}
        onDrop={handleDrop}
        onClick={(e) => {
          if (e.target === e.currentTarget) setSelectedId(null)
        }}
        className="mx-auto max-w-[640px] rounded-xl border bg-white p-4 text-neutral-900 shadow-sm sm:p-6"
      >
        {blocks.length === 0 && (
          <div className="rounded-lg border-2 border-dashed border-neutral-300 p-10 text-center text-sm text-neutral-400">
            Your email is empty — add a block below to get started.
          </div>
        )}

        {blocks.map((block, idx) => (
          <div key={block.id}>
            <InsertZone onPick={(type) => insertBlock(type, idx)} />
            {dragIndex != null && dropIndex === idx && <DropLine />}
            <BlockRow
              block={block}
              index={idx}
              selected={selectedId === block.id}
              dragging={dragIndex === idx}
              autoFocus={focusId === block.id}
              onSelect={setSelectedId}
              onUpdate={updateBlock}
              onRemove={removeBlock}
              onDuplicate={duplicateBlock}
              onOpenSettings={openSettings}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDragEnd={resetDrag}
            />
          </div>
        ))}
        {dragIndex != null && dropIndex === blocks.length && <DropLine />}

        <AddBar
          onAdd={(type) => insertBlock(type, blocks.length)}
          onDragOver={(e) => {
            if (dragIndex == null) return
            e.preventDefault()
            setDropIndex(blocks.length)
          }}
        />
      </div>

      <SelectionToolbar canvasRef={canvasRef} tokens={tokens} />

      {settings && settingsBlock && (
        <FloatingPanel anchorEl={settings.anchorEl} onClose={() => setSettings(null)}>
          <div className="mb-3 flex items-center justify-between">
            <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              {BLOCK_LABELS[settingsBlock.type]} settings
            </span>
            <button
              type="button"
              onClick={() => setSettings(null)}
              className="text-muted-foreground hover:text-foreground"
            >
              <Plus className="h-4 w-4 rotate-45" />
            </button>
          </div>
          <BlockSettings block={settingsBlock} onChange={(patch) => updateBlock(settingsBlock.id, patch)} />
        </FloatingPanel>
      )}
    </div>
  )
}

// ─── A single block row (WYSIWYG + hover controls) ────────────────────────────

function BlockRow({
  block,
  index,
  selected,
  dragging,
  autoFocus,
  onSelect,
  onUpdate,
  onRemove,
  onDuplicate,
  onOpenSettings,
  onDragStart,
  onDragOver,
  onDragEnd,
}: {
  block: Block
  index: number
  selected: boolean
  dragging: boolean
  autoFocus: boolean
  onSelect: (id: string) => void
  onUpdate: (id: string, patch: Partial<Block>) => void
  onRemove: (id: string) => void
  onDuplicate: (id: string) => void
  onOpenSettings: (id: string, el: HTMLElement) => void
  onDragStart: (e: DragEvent, index: number, rowRef: RowRef) => void
  onDragOver: (e: DragEvent, index: number, rowRef: RowRef) => void
  onDragEnd: () => void
}) {
  const rowRef = useRef<HTMLDivElement | null>(null)

  return (
    <div
      ref={rowRef}
      data-ee-block={block.type}
      onDragOver={(e) => onDragOver(e, index, rowRef)}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(block.id)
      }}
      className={`group relative my-0.5 rounded-lg border px-3 py-1.5 transition ${dragging ? "opacity-40" : ""} ${
        selected ? "border-primary ring-primary ring-1" : "hover:border-primary/40 border-transparent"
      }`}
    >
      <div
        className={`bg-popover absolute -top-3 right-2 z-20 flex items-center gap-0.5 rounded-lg border px-0.5 py-0.5 shadow-md transition ${
          selected ? "opacity-100" : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100"
        }`}
      >
        <button
          type="button"
          draggable
          onDragStart={(e) => onDragStart(e, index, rowRef)}
          onDragEnd={onDragEnd}
          onClick={(e) => e.stopPropagation()}
          title="Drag to reorder"
          className="text-muted-foreground hover:bg-muted flex h-6 w-6 cursor-grab items-center justify-center rounded active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
        <RowBtn title="Settings" onClick={(e) => onOpenSettings(block.id, e.currentTarget)}>
          <Settings2 className="h-3.5 w-3.5" />
        </RowBtn>
        <RowBtn title="Duplicate" onClick={() => onDuplicate(block.id)}>
          <Copy className="h-3.5 w-3.5" />
        </RowBtn>
        <RowBtn title="Delete" danger onClick={() => onRemove(block.id)}>
          <Trash2 className="h-3.5 w-3.5" />
        </RowBtn>
      </div>

      <BlockContent
        block={block}
        autoFocus={autoFocus}
        onChange={(patch) => onUpdate(block.id, patch)}
        onRequestSettings={(el) => onOpenSettings(block.id, el)}
      />
    </div>
  )
}

function RowBtn({
  title,
  danger,
  onClick,
  children,
}: {
  title: string
  danger?: boolean
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={(e) => {
        e.stopPropagation()
        onClick(e)
      }}
      className={`flex h-6 w-6 items-center justify-center rounded transition ${
        danger
          ? "text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      {children}
    </button>
  )
}

// ─── WYSIWYG rendering for each block type ────────────────────────────────────

function BlockContent({
  block,
  autoFocus,
  onChange,
  onRequestSettings,
}: {
  block: Block
  autoFocus: boolean
  onChange: (patch: Partial<Block>) => void
  onRequestSettings: (el: HTMLElement) => void
}) {
  switch (block.type) {
    case "heading":
      return (
        <InlineText
          as={`h${block.level || 2}`}
          singleLine
          autoFocus={autoFocus}
          html={block.text}
          placeholder="Heading"
          onChange={(text) => onChange({ text })}
          className={HEADING_CLASS[block.level] || HEADING_CLASS[2]}
          style={{ margin: 0, textAlign: block.align, color: block.color || "#111111" }}
        />
      )
    case "paragraph":
      return (
        <InlineText
          as="div"
          autoFocus={autoFocus}
          html={block.text}
          placeholder="Type your text…"
          onChange={(text) => onChange({ text })}
          className="text-[15px] leading-relaxed text-neutral-700"
          style={{ textAlign: block.align }}
        />
      )
    case "button":
      return (
        <div style={{ textAlign: block.align || "center" }}>
          <span
            className="inline-flex items-center rounded-md px-5 py-2.5 text-sm font-semibold shadow-sm"
            style={{ background: block.color || "#2563eb", color: block.textColor || "#ffffff" }}
          >
            <InlineText
              as="span"
              singleLine
              autoFocus={autoFocus}
              html={block.text}
              placeholder="Button"
              onChange={(text) => onChange({ text })}
              style={{ minWidth: "3ch", textAlign: "center" }}
            />
          </span>
        </div>
      )
    case "image":
      return block.src ? (
        <div style={{ textAlign: block.align || "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={block.src}
            alt={block.alt || ""}
            style={{ width: block.width || undefined, maxWidth: "100%" }}
            className="inline-block rounded"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onRequestSettings(e.currentTarget)
          }}
          className="hover:border-primary hover:text-primary flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-neutral-300 py-8 text-sm text-neutral-400 transition"
        >
          <ImageIcon className="h-5 w-5" /> Click to add an image
        </button>
      )
    case "divider":
      return (
        <hr
          className="border-0 border-t"
          style={{ borderTopColor: block.color || "#e5e7eb", borderTopWidth: 1 }}
        />
      )
    case "spacer":
      return (
        <div
          className="flex items-center justify-center rounded border border-dashed border-neutral-200 text-[10px] tracking-wide text-neutral-300 uppercase"
          style={{ height: Math.max(16, Math.min(block.height ?? 24, 120)) }}
        >
          Spacer · {block.height ?? 24}px
        </div>
      )
    default:
      return null
  }
}

// ─── Insert-between zone + drop indicator ─────────────────────────────────────

function DropLine() {
  return <div className="bg-primary pointer-events-none mx-1 my-0.5 h-0.5 rounded-full" />
}

function InsertZone({ onPick }: { onPick: (type: BlockType) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="group/iz relative h-2" onMouseLeave={() => setOpen(false)}>
      <div className="bg-primary/40 pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 opacity-0 transition group-hover/iz:opacity-100" />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setOpen((o) => !o)
        }}
        title="Insert block here"
        className="bg-primary text-primary-foreground absolute top-1/2 left-1/2 z-10 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full opacity-0 shadow transition group-hover/iz:opacity-100"
      >
        <Plus className="h-3 w-3" />
      </button>
      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-popover absolute top-full left-1/2 z-30 mt-1 flex -translate-x-1/2 gap-0.5 rounded-lg border p-1 shadow-lg"
        >
          {BLOCK_TYPES.map(({ type, Icon }) => (
            <button
              key={type}
              type="button"
              title={BLOCK_LABELS[type]}
              onClick={() => {
                onPick(type)
                setOpen(false)
              }}
              className="hover:bg-muted hover:text-primary flex h-8 w-8 items-center justify-center rounded-md transition"
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Bottom add bar ───────────────────────────────────────────────────────────

function AddBar({
  onAdd,
  onDragOver,
}: {
  onAdd: (type: BlockType) => void
  onDragOver: (e: DragEvent) => void
}) {
  return (
    <div onDragOver={onDragOver} className="mt-3 flex flex-wrap gap-2 border-t border-dashed border-neutral-200 pt-3">
      {BLOCK_TYPES.map(({ type, Icon }) => (
        <button
          key={type}
          type="button"
          onClick={() => onAdd(type)}
          className="hover:border-primary hover:text-primary inline-flex items-center gap-1.5 rounded-lg border border-dashed border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-600 transition"
        >
          <Plus className="h-3.5 w-3.5" />
          <Icon className="h-3.5 w-3.5" />
          {BLOCK_LABELS[type]}
        </button>
      ))}
    </div>
  )
}

// ─── Settings popover (portal, anchored to the gear button) ───────────────────

function FloatingPanel({
  anchorEl,
  onClose,
  children,
  width = 300,
}: {
  anchorEl: HTMLElement
  onClose: () => void
  children: React.ReactNode
  width?: number
}) {
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<{ left: number; top: number; placeBelow: boolean; maxHeight: number } | null>(null)

  useLayoutEffect(() => {
    function place() {
      const r = anchorEl.getBoundingClientRect()
      const spaceBelow = window.innerHeight - r.bottom - 16
      const spaceAbove = r.top - 16
      const placeBelow = spaceBelow >= 260 || spaceBelow >= spaceAbove
      let left = r.right - width
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8))
      setPos({
        left,
        top: placeBelow ? r.bottom + 6 : r.top - 6,
        placeBelow,
        maxHeight: (placeBelow ? spaceBelow : spaceAbove) - 8,
      })
    }
    place()
    window.addEventListener("scroll", place, true)
    window.addEventListener("resize", place)
    return () => {
      window.removeEventListener("scroll", place, true)
      window.removeEventListener("resize", place)
    }
  }, [anchorEl, width])

  useEffect(() => {
    function onDown(e: MouseEvent) {
      const target = e.target as Node
      if (panelRef.current?.contains(target)) return
      if (anchorEl.contains(target)) return
      onClose()
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [anchorEl, onClose])

  if (!pos) return null

  return createPortal(
    <div
      ref={panelRef}
      style={{
        position: "fixed",
        top: pos.top,
        left: pos.left,
        width,
        maxHeight: pos.maxHeight,
        transform: pos.placeBelow ? "none" : "translateY(-100%)",
        overflowY: "auto",
      }}
      className="bg-popover text-popover-foreground z-[55] rounded-xl border p-3 shadow-xl"
    >
      {children}
    </div>,
    document.body
  )
}

// ─── Per-type settings fields ─────────────────────────────────────────────────

function AlignControl({ value = "left", onChange }: { value?: Align; onChange: (v: Align) => void }) {
  const opts: [Align, typeof AlignLeft][] = [
    ["left", AlignLeft],
    ["center", AlignCenter],
    ["right", AlignRight],
  ]
  return (
    <div className="inline-flex rounded-lg border p-0.5">
      {opts.map(([v, Ico]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`flex h-7 w-7 items-center justify-center rounded-md transition ${
            value === v ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted"
          }`}
        >
          <Ico className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
  )
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value || "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-10 shrink-0 cursor-pointer rounded border p-0.5"
        />
        <input type="text" value={value || ""} onChange={(e) => onChange(e.target.value)} className={fieldClass} />
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={`${labelClass} mb-0`}>{label}</span>
      {children}
    </div>
  )
}

function BlockSettings({ block, onChange }: { block: Block; onChange: (patch: Partial<Block>) => void }) {
  switch (block.type) {
    case "heading":
      return (
        <div className="space-y-3">
          <div>
            <label className={labelClass}>Level</label>
            <div className="flex gap-1">
              {([1, 2, 3] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => onChange({ level: l })}
                  className={`flex-1 rounded-md py-1 text-xs font-bold transition ${
                    block.level === l ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted border"
                  }`}
                >
                  H{l}
                </button>
              ))}
            </div>
          </div>
          <Row label="Alignment">
            <AlignControl value={block.align} onChange={(align) => onChange({ align })} />
          </Row>
          <ColorField label="Text color" value={block.color} onChange={(color) => onChange({ color })} />
        </div>
      )
    case "paragraph":
      return (
        <Row label="Alignment">
          <AlignControl value={block.align} onChange={(align) => onChange({ align })} />
        </Row>
      )
    case "button":
      return (
        <div className="space-y-3">
          <div>
            <label className={labelClass}>Link URL</label>
            <input
              type="text"
              value={block.url || ""}
              onChange={(e) => onChange({ url: e.target.value })}
              placeholder="https://example.com"
              className={fieldClass}
            />
          </div>
          <Row label="Alignment">
            <AlignControl value={block.align} onChange={(align) => onChange({ align })} />
          </Row>
          <ColorField label="Background" value={block.color} onChange={(color) => onChange({ color })} />
          <ColorField label="Text color" value={block.textColor} onChange={(textColor) => onChange({ textColor })} />
        </div>
      )
    case "image":
      return (
        <div className="space-y-3">
          <MediaUpload value={block.src} onChange={(src) => onChange({ src })} accept="image/*" placeholder="https://…/image.jpg" />
          <div>
            <label className={labelClass}>Alt text</label>
            <input
              type="text"
              value={block.alt || ""}
              onChange={(e) => onChange({ alt: e.target.value })}
              placeholder="Describe the image"
              className={fieldClass}
            />
          </div>
          <div>
            <label className={labelClass}>Link URL (optional)</label>
            <input
              type="text"
              value={block.url || ""}
              onChange={(e) => onChange({ url: e.target.value })}
              placeholder="https://example.com"
              className={fieldClass}
            />
          </div>
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className={labelClass}>Width</label>
              <input
                type="text"
                value={block.width || ""}
                onChange={(e) => onChange({ width: e.target.value })}
                placeholder="e.g. 100% or 300px"
                className={fieldClass}
              />
            </div>
            <AlignControl value={block.align} onChange={(align) => onChange({ align })} />
          </div>
        </div>
      )
    case "divider":
      return <ColorField label="Line color" value={block.color} onChange={(color) => onChange({ color })} />
    case "spacer":
      return (
        <div>
          <label className={labelClass}>Height ({block.height ?? 24}px)</label>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={8}
              max={120}
              value={block.height ?? 24}
              onChange={(e) => onChange({ height: parseInt(e.target.value, 10) })}
              className="accent-primary flex-1"
            />
            <input
              type="number"
              min={8}
              max={200}
              value={block.height ?? 24}
              onChange={(e) => onChange({ height: parseInt(e.target.value, 10) || 24 })}
              className={`${fieldClass} w-20`}
            />
          </div>
        </div>
      )
    default:
      return null
  }
}
