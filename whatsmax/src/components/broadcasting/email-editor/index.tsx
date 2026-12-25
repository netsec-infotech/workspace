"use client"

import { useEffect, useRef, useState } from "react"
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Eye,
  Layers,
  Loader2,
  Paintbrush,
  Sparkles,
  Variable,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { ContactToken } from "@/modules/broadcasting/services/template-slots"
import { blocksToHtml, htmlToBlocks, type Block } from "./blocks"
import { EMAIL_TEMPLATES, type EmailTemplate } from "./templates"
import { VisualCanvas } from "./visual-canvas"
import { sanitizeHtml } from "@/lib/sanitize-html"

/**
 * Email campaign editor — port of Components/EmailEditor/index.jsx:
 * starter templates, visual block canvas, raw HTML tab, side-by-side preview,
 * AI generator (POST campaigns/generate-email) and the subject improver
 * (POST campaigns/improve-subject).
 */

type Tab = "templates" | "visual" | "html" | "ai"

const TABS: { id: Tab; label: string; Icon: typeof Layers }[] = [
  { id: "templates", label: "Templates", Icon: Paintbrush },
  { id: "visual", label: "Visual", Icon: Layers },
  { id: "html", label: "HTML", Icon: Code2 },
  { id: "ai", label: "AI writer", Icon: Sparkles },
]

export function EmailEditor({
  subject,
  body,
  onSubjectChange,
  onBodyChange,
  contactTokens = [],
  campaignName = "",
}: {
  subject: string
  body: string
  onSubjectChange: (v: string) => void
  onBodyChange: (v: string) => void
  contactTokens?: ContactToken[]
  campaignName?: string
}) {
  const [activeTab, setActiveTab] = useState<Tab>(body.trim() ? "visual" : "templates")
  const [blocks, setBlocks] = useState<Block[]>(() => htmlToBlocks(body))
  const [showPreview, setShowPreview] = useState(false)
  const [justGenerated, setJustGenerated] = useState(false)
  const bodyRef = useRef<HTMLTextAreaElement | null>(null)
  const lastBlocksHtml = useRef(body)

  // Sync blocks → body while editing visually.
  useEffect(() => {
    if (activeTab !== "visual") return
    const html = blocksToHtml(blocks)
    if (html !== lastBlocksHtml.current) {
      lastBlocksHtml.current = html
      onBodyChange(html)
    }
  }, [blocks, activeTab, onBodyChange])

  // When switching to the visual tab, re-parse HTML → blocks.
  function handleTabChange(id: Tab) {
    if (id === "visual" && activeTab !== "visual") {
      setBlocks(htmlToBlocks(body))
      lastBlocksHtml.current = body
    }
    setActiveTab(id)
    setJustGenerated(false)
  }

  function applyContent(s: string, b: string, generated = false) {
    onSubjectChange(s)
    onBodyChange(b)
    setBlocks(htmlToBlocks(b))
    lastBlocksHtml.current = b
    setJustGenerated(generated)
    setActiveTab("visual")
  }

  function insertTokenAtCursor(token: string) {
    const el = bodyRef.current
    if (!el) {
      onBodyChange(body + token)
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    onBodyChange(body.slice(0, start) + token + body.slice(end))
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = start + token.length
      el.focus()
    })
  }

  const split = showPreview && (activeTab === "html" || activeTab === "visual")

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <Label>Subject</Label>
          <div className="flex items-center gap-2">
            <SubjectImprover subject={subject} body={body} onPick={onSubjectChange} />
            <TokenPickerInline tokens={contactTokens} onPick={(t) => onSubjectChange(subject + t)} />
          </div>
        </div>
        <Input
          value={subject}
          onChange={(e) => onSubjectChange(e.target.value)}
          placeholder="Welcome, {{contact.first_name}}"
        />
      </div>

      {justGenerated && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          AI draft applied — edit it visually below before sending.
        </div>
      )}

      <div className="flex items-center gap-1 border-b">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => handleTabChange(id)}
            className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition ${
              activeTab === id
                ? "border-primary text-primary"
                : "text-muted-foreground hover:text-foreground border-transparent"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
        {(activeTab === "html" || activeTab === "visual") && (
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className={`mb-1 ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              showPreview ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Eye className="h-3.5 w-3.5" /> Preview
          </button>
        )}
      </div>

      <div className={split ? "grid gap-4 lg:grid-cols-2" : ""}>
        <div>
          {activeTab === "templates" && <TemplatePicker onSelect={(t) => applyContent(t.subject, t.body)} />}
          {activeTab === "visual" && <VisualCanvas blocks={blocks} onChange={setBlocks} tokens={contactTokens} />}
          {activeTab === "html" && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <Label>
                  Email body <span className="text-muted-foreground font-normal">(HTML)</span>
                </Label>
                <TokenPickerInline tokens={contactTokens} onPick={insertTokenAtCursor} />
              </div>
              <Textarea
                ref={bodyRef}
                rows={14}
                value={body}
                onChange={(e) => onBodyChange(e.target.value)}
                placeholder="<p>Hi {{contact.first_name}},</p>"
                className="resize-y font-mono text-xs"
              />
            </div>
          )}
          {activeTab === "ai" && (
            <AiGeneratePanel campaignName={campaignName} onGenerated={(r) => applyContent(r.subject, r.body, true)} />
          )}
        </div>

        {split && (
          <div className="bg-card overflow-hidden rounded-xl border">
            <div className="text-muted-foreground flex items-center gap-1.5 border-b px-3 py-2 text-xs font-medium">
              <Eye className="h-3.5 w-3.5" /> Rendered preview
            </div>
            <div
              className="prose prose-sm dark:prose-invert max-h-[500px] max-w-none overflow-auto p-4"
              dangerouslySetInnerHTML={{
                __html:
                  sanitizeHtml(body) || '<p style="color:#9ca3af">Nothing to preview yet.</p>',
              }}
            />
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Template picker ──────────────────────────────────────────────────────────

function TemplatePicker({ onSelect }: { onSelect: (t: EmailTemplate) => void }) {
  const categories = [...new Set(EMAIL_TEMPLATES.map((t) => t.category))]
  const [active, setActive] = useState("all")
  const filtered = active === "all" ? EMAIL_TEMPLATES : EMAIL_TEMPLATES.filter((t) => t.category === active)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {["all", ...categories].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActive(cat)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              active === cat
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:border-primary border"
            }`}
          >
            {cat === "all" ? "All" : cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {filtered.map((tpl) => (
          <div
            key={tpl.id}
            className="group hover:border-primary cursor-pointer overflow-hidden rounded-xl border transition"
            onClick={() => onSelect(tpl)}
          >
            <div className="bg-muted/40 relative h-32 overflow-hidden p-3">
              <div
                className="pointer-events-none w-[182%] origin-top-left scale-[0.55] text-neutral-900"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(tpl.body) }}
              />
              <div className="to-muted/80 absolute inset-0 bg-gradient-to-b from-transparent" />
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <div>
                <div className="text-sm font-medium">{tpl.name}</div>
                <div className="text-muted-foreground text-xs">{tpl.category}</div>
              </div>
              <Button
                type="button"
                size="sm"
                className="opacity-0 transition group-hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation()
                  onSelect(tpl)
                }}
              >
                Use
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── AI generate panel ────────────────────────────────────────────────────────

function AiGeneratePanel({
  campaignName,
  onGenerated,
}: {
  campaignName: string
  onGenerated: (r: { subject: string; body: string }) => void
}) {
  const [prompt, setPrompt] = useState("")
  const [tone, setTone] = useState("professional")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function generate() {
    if (!prompt.trim()) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/app/campaigns/generate-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, tone, campaign_name: campaignName }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error ?? data?.message ?? "Generation failed. Please try again.")
      onGenerated(data)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="border-primary/30 bg-primary/5 rounded-xl border p-4">
        <div className="text-primary mb-1 flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="h-4 w-4" /> AI email generator
        </div>
        <p className="text-muted-foreground text-xs">
          Describe the email you want and the assistant drafts a subject line and an HTML body you can
          edit visually.
        </p>
      </div>

      <div className="space-y-1">
        <Label>What should the email say?</Label>
        <Textarea
          rows={4}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="e.g. Announce our summer sale — 30% off all plans until Friday, with a button to the pricing page."
          className="resize-none"
        />
      </div>

      <div className="space-y-1">
        <Label>Tone</Label>
        <Select value={tone} onValueChange={setTone}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="professional">Professional</SelectItem>
            <SelectItem value="friendly">Friendly</SelectItem>
            <SelectItem value="urgent">Urgent</SelectItem>
            <SelectItem value="informative">Informative</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <Button type="button" className="w-full" disabled={loading || !prompt.trim()} onClick={generate}>
        {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
        {loading ? "Generating…" : "Generate email"}
      </Button>

      <p className="text-muted-foreground text-center text-xs">
        Uses the AI provider configured under AI → Providers. Review the draft before sending.
      </p>
    </div>
  )
}

// ─── Subject improver ─────────────────────────────────────────────────────────

function SubjectImprover({
  subject,
  body,
  onPick,
}: {
  subject: string
  body: string
  onPick: (s: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  async function fetchSuggestions() {
    if (!subject.trim()) return
    setLoading(true)
    setError(null)
    setSuggestions([])
    setOpen(true)
    try {
      const res = await fetch("/api/app/campaigns/improve-subject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, body }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error ?? data?.message ?? "Could not get suggestions.")
      setSuggestions(data.suggestions ?? [])
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        disabled={!subject.trim()}
        onClick={fetchSuggestions}
        title="Improve with AI"
        className="border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition disabled:opacity-40"
      >
        {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
        Improve
      </button>

      {open && (
        <div className="bg-popover absolute right-0 z-40 mt-1 w-96 max-w-[90vw] rounded-xl border shadow-xl">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="text-primary h-4 w-4" /> Subject suggestions
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-muted-foreground hover:text-foreground text-lg leading-none"
            >
              ×
            </button>
          </div>
          <div className="space-y-2 p-3">
            {loading && (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" /> Generating suggestions…
              </div>
            )}
            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </div>
            )}
            {suggestions.map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  onPick(s)
                  setOpen(false)
                  setSuggestions([])
                }}
                className="group hover:border-primary hover:bg-primary/5 w-full rounded-lg border px-3 py-2.5 text-left text-sm transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <span>{s}</span>
                  <span className="text-primary mt-0.5 shrink-0 text-xs opacity-0 transition group-hover:opacity-100">
                    Use →
                  </span>
                </div>
                <div className="text-muted-foreground mt-1 text-xs">{s.length} characters</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Inline token picker ──────────────────────────────────────────────────────

export function TokenPickerInline({ tokens, onPick }: { tokens: ContactToken[]; onPick: (t: string) => void }) {
  const [open, setOpen] = useState(false)
  if (tokens.length === 0) return null
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="hover:bg-muted inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium"
      >
        <Variable className="h-3 w-3" /> Insert variable
      </button>
      {open && (
        <div className="bg-popover absolute right-0 z-30 mt-1 w-56 rounded-lg border shadow-lg" onMouseLeave={() => setOpen(false)}>
          {tokens.map((token) => (
            <button
              key={token.key}
              type="button"
              onClick={() => {
                onPick(token.key)
                setOpen(false)
              }}
              className="hover:bg-muted flex w-full items-center justify-between px-3 py-1.5 text-left text-xs"
            >
              <span>{token.label}</span>
              <span className="text-muted-foreground font-mono">{token.key}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
