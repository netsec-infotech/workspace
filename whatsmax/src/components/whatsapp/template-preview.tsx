import { Image as ImageIcon, FileVideo, FileText, Reply, ExternalLink, Phone } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * WhatsApp-style preview bubble for a template `components` array — port of
 * resources/js/Components/TemplatePreview.jsx.
 *
 * `{{n}}` placeholders are resolved from (in order) the caller's `variables`,
 * the component's stored example values, else the raw token is shown.
 *
 * Stable contract — reused by the template editor/index, the broadcast wizard
 * and the inbox template picker. No hooks, so it renders in RSC and client trees.
 */

export interface TemplatePreviewButton {
  type?: string | null
  text?: string | null
  url?: string | null
  phone_number?: string | null
  example?: string[] | null
}

export interface TemplatePreviewComponent {
  type: string
  format?: string | null
  text?: string | null
  example?: {
    header_text?: unknown
    header_handle?: string[] | null
    body_text?: unknown
    /** Editor-only: object URL of a just-uploaded header image. */
    _preview?: string | null
    [k: string]: unknown
  } | null
  buttons?: TemplatePreviewButton[] | null
}

/**
 * Values for `{{n}}` placeholders. Either a flat map applied to every section
 * (`{ "1": "Ada" }` / `["Ada"]`), or per-section maps (`{ header, body }`).
 */
export type TemplatePreviewVariables =
  | Record<string, string | number | null | undefined>
  | (string | number | null | undefined)[]
  | {
      header?: Record<string, string | number | null | undefined> | (string | number | null | undefined)[]
      body?: Record<string, string | number | null | undefined> | (string | number | null | undefined)[]
    }

export interface TemplatePreviewProps {
  components: TemplatePreviewComponent[] | null | undefined
  variables?: TemplatePreviewVariables
  /** Image URL shown for an IMAGE header (e.g. the campaign's chosen media). */
  headerMediaUrl?: string | null
  className?: string
}

export function extractPlaceholders(text = ""): string[] {
  return [...new Set([...text.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]))].sort(
    (a, b) => Number(a) - Number(b)
  )
}

/** Meta stores examples positionally: body_text = [[...]], header_text = [...] (or [[...]] from older rows). */
function exampleRow(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const row = Array.isArray(raw[0]) ? (raw[0] as unknown[]) : raw
  return row.map((v) => (v === null || v === undefined ? "" : String(v)))
}

type SectionVars = Record<string, unknown> | unknown[] | undefined

function sectionVariables(variables: TemplatePreviewVariables | undefined, section: "header" | "body"): SectionVars {
  if (!variables) return undefined
  if (Array.isArray(variables)) return variables
  const v = variables as Record<string, unknown>
  const scoped = "header" in v || "body" in v
  if (scoped) {
    const s = v[section]
    return s && typeof s === "object" ? (s as SectionVars) : undefined
  }
  return v
}

function lookup(vars: SectionVars, token: string, position: number): string | undefined {
  if (!vars) return undefined
  const raw = Array.isArray(vars) ? vars[position] : (vars[token] ?? vars[`{{${token}}}`])
  if (raw === null || raw === undefined || raw === "") return undefined
  return String(raw)
}

/** Substitute `{{n}}` tokens: variables → positional examples → raw token. */
export function substitutePlaceholders(text: string, examples: string[], vars?: SectionVars): string {
  if (!text) return text
  const phs = extractPlaceholders(text)
  return text.replace(/\{\{(\d+)\}\}/g, (raw, n: string) => {
    const pos = phs.indexOf(n)
    return lookup(vars, n, pos) ?? (pos >= 0 && examples[pos] ? examples[pos] : raw)
  })
}

const MEDIA_ICON: Record<string, React.ReactNode> = {
  IMAGE: <ImageIcon className="h-7 w-7" />,
  VIDEO: <FileVideo className="h-7 w-7" />,
  DOCUMENT: <FileText className="h-7 w-7" />,
}

const BTN_ICON: Record<string, React.ReactNode> = {
  QUICK_REPLY: <Reply className="h-3.5 w-3.5" />,
  URL: <ExternalLink className="h-3.5 w-3.5" />,
  PHONE_NUMBER: <Phone className="h-3.5 w-3.5" />,
}

function HeaderPreview({
  comp,
  vars,
  mediaUrl,
}: {
  comp: TemplatePreviewComponent
  vars: SectionVars
  mediaUrl?: string | null
}) {
  const format = (comp.format ?? "TEXT").toUpperCase()

  if (format === "TEXT") {
    const text = substitutePlaceholders(comp.text ?? "", exampleRow(comp.example?.header_text), vars)
    if (!text) return null
    return <p className="mb-1 text-[13px] font-semibold text-neutral-900 dark:text-neutral-100">{text}</p>
  }

  // Media header — the uploaded preview if present, else a typed placeholder tile.
  const preview = mediaUrl || comp.example?._preview
  return (
    <div className="-mx-2.5 -mt-1 mb-1.5 overflow-hidden rounded-t-md">
      {format === "IMAGE" && preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className="h-32 w-full object-cover" />
      ) : (
        <div className="flex h-24 w-full items-center justify-center bg-neutral-200 text-neutral-500 dark:bg-neutral-700 dark:text-neutral-400">
          {MEDIA_ICON[format] ?? MEDIA_ICON.IMAGE}
        </div>
      )}
    </div>
  )
}

export function TemplatePreview({ components, variables, headerMediaUrl, className }: TemplatePreviewProps) {
  const list = Array.isArray(components) ? components : []
  const find = (type: string) => list.find((c) => String(c?.type ?? "").toUpperCase() === type)
  const header = find("HEADER")
  const body = find("BODY")
  const footer = find("FOOTER")
  const buttons = find("BUTTONS")?.buttons ?? []

  const bodyText = substitutePlaceholders(
    body?.text ?? "",
    exampleRow(body?.example?.body_text),
    sectionVariables(variables, "body")
  )
  const isEmpty = !header && !bodyText && !footer?.text && buttons.length === 0

  return (
    <div className={cn("rounded-lg bg-[#e5ddd5] p-3 dark:bg-neutral-800", className)}>
      <div className="ml-auto max-w-[85%] rounded-md rounded-tr-none bg-[#dcf8c6] px-2.5 py-1.5 shadow-sm dark:bg-emerald-900/40">
        {header && (
          <HeaderPreview comp={header} vars={sectionVariables(variables, "header")} mediaUrl={headerMediaUrl} />
        )}

        {bodyText ? (
          <p className="text-[13px] leading-snug break-words whitespace-pre-wrap text-neutral-800 dark:text-neutral-100">
            {bodyText}
          </p>
        ) : (
          isEmpty && (
            <p className="text-[13px] text-neutral-500 italic dark:text-neutral-400">
              Your message preview appears here.
            </p>
          )
        )}

        {footer?.text && <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">{footer.text}</p>}

        <span className="mt-0.5 block text-right text-[10px] text-neutral-500 dark:text-neutral-400">12:00</span>
      </div>

      {buttons.length > 0 && (
        <div className="mt-1 ml-auto max-w-[85%] space-y-1">
          {buttons.map((btn, i) => (
            <div
              key={i}
              className="flex items-center justify-center gap-1.5 rounded-md bg-white px-2 py-1.5 text-[13px] font-medium text-[#0277bd] shadow-sm dark:bg-neutral-700 dark:text-sky-300"
            >
              {BTN_ICON[String(btn.type ?? "")] ?? BTN_ICON.QUICK_REPLY}
              <span className="truncate">{btn.text || "Button"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default TemplatePreview
