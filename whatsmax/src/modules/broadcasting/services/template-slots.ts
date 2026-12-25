/**
 * WhatsApp template parameter "slots" — port of the pure helpers in
 * CampaignForm.jsx (deriveSlotsFromTemplate / slotsToMetaComponents /
 * renderPreview) plus the definition helpers from SendCampaignMessageJob
 * (buildTemplateDefinition / summariseTemplateForInbox).
 *
 * A template synced from Meta carries its canonical `components` (BODY text
 * with {{N}} placeholders, HEADER format, BUTTONS…). The wizard turns those into
 * editable slots, and marshals the filled slots back into the Meta Cloud API
 * send-shape that is stored on `campaign.template_ref.components`.
 *
 * Pure module — shared by the wizard (client), delivery (server) and tests.
 */

type P = Record<string, unknown>

export type SlotKind = "static" | "variable"
export type MediaKind = "image" | "video" | "document"

export interface Slot {
  kind: SlotKind
  value: string
  label: string
  mediaKind?: MediaKind
  filename?: string
}

export interface SlotSection {
  section: "header" | "body" | "button"
  sub_type: string
  button_index?: number
  slots: Slot[]
}

export interface ContactToken {
  key: string
  label: string
}

const PLACEHOLDER = /\{\{\s*\d+\s*\}\}/g

function lower(v: unknown): string {
  return typeof v === "string" ? v.toLowerCase() : ""
}

function extractTextSlots(text: string): Slot[] {
  const matches = (text || "").match(PLACEHOLDER) ?? []
  return matches.map((m, i) => ({
    kind: "static" as const,
    value: "",
    label: `Variable ${m.replace(/\s+/g, "")} (slot ${i + 1})`,
  }))
}

/** Canonical Meta components → editable per-parameter sections. */
export function deriveSlotsFromTemplate(components: unknown): SlotSection[] {
  const out: SlotSection[] = []
  if (!Array.isArray(components)) return out

  for (const raw of components) {
    if (!raw || typeof raw !== "object") continue
    const c = raw as P
    const type = lower(c.type)

    if (type === "header") {
      const format = String(c.format ?? "").toUpperCase()
      if (format === "TEXT") {
        const slots = extractTextSlots(String(c.text ?? ""))
        if (slots.length) out.push({ section: "header", sub_type: "text", slots })
      } else if (format === "IMAGE" || format === "VIDEO" || format === "DOCUMENT") {
        const kind = format.toLowerCase() as MediaKind
        out.push({
          section: "header",
          sub_type: kind,
          slots: [{ kind: "static", value: "", label: `${kind} URL`, mediaKind: kind }],
        })
      }
    } else if (type === "body") {
      const slots = extractTextSlots(String(c.text ?? ""))
      if (slots.length) out.push({ section: "body", sub_type: "text", slots })
    } else if (type === "buttons" && Array.isArray(c.buttons)) {
      ;(c.buttons as unknown[]).forEach((rawBtn, idx) => {
        if (!rawBtn || typeof rawBtn !== "object") return
        const btn = rawBtn as P
        const btnType = lower(btn.type)
        if (btnType === "url" && typeof btn.url === "string" && btn.url.includes("{{")) {
          out.push({
            section: "button",
            sub_type: "url",
            button_index: idx,
            slots: [{ kind: "static", value: "", label: `Button ${idx + 1} URL parameter` }],
          })
        }
        if (btnType === "copy_code") {
          out.push({
            section: "button",
            sub_type: "copy_code",
            button_index: idx,
            slots: [{ kind: "static", value: "", label: `Button ${idx + 1} copy code` }],
          })
        }
      })
    }
  }
  return out
}

/** Editable sections → Meta Cloud API send-shape `components`. */
export function slotsToMetaComponents(sections: SlotSection[]): P[] {
  const out: P[] = []
  for (const section of sections) {
    if (!section.slots || section.slots.length === 0) continue

    if (section.section === "header" && section.sub_type === "text") {
      out.push({
        type: "header",
        parameters: section.slots.map((s) => ({ type: "text", text: s.value })),
      })
    } else if (
      section.section === "header" &&
      (section.sub_type === "image" || section.sub_type === "video" || section.sub_type === "document")
    ) {
      const slot = section.slots[0]
      const media: P = { link: slot.value }
      if (section.sub_type === "document" && slot.filename) media.filename = slot.filename
      out.push({
        type: "header",
        parameters: [{ type: section.sub_type, [section.sub_type]: media }],
      })
    } else if (section.section === "body") {
      out.push({
        type: "body",
        parameters: section.slots.map((s) => ({ type: "text", text: s.value })),
      })
    } else if (section.section === "button") {
      out.push({
        type: "button",
        sub_type: section.sub_type,
        index: String(section.button_index ?? 0),
        parameters: section.slots.map((s) =>
          section.sub_type === "copy_code"
            ? { type: "coupon_code", coupon_code: s.value }
            : { type: "text", text: s.value }
        ),
      })
    }
  }
  return out
}

function paramValue(param: unknown): { value: string; filename?: string } {
  if (!param || typeof param !== "object") return { value: "" }
  const p = param as P
  if (typeof p.text === "string") return { value: p.text }
  if (typeof p.coupon_code === "string") return { value: p.coupon_code }
  for (const key of ["image", "video", "document"] as const) {
    const media = p[key]
    if (media && typeof media === "object") {
      const m = media as P
      return {
        value: typeof m.link === "string" ? m.link : "",
        filename: typeof m.filename === "string" ? m.filename : undefined,
      }
    }
  }
  return { value: "" }
}

/**
 * Fill freshly derived sections with the values already saved on the campaign
 * (`template_ref.components`, send-shape) so editing never wipes them. A value
 * that is a `{{contact.*}}` token re-opens in "variable" mode.
 */
export function hydrateSlots(sections: SlotSection[], savedComponents: unknown): SlotSection[] {
  if (!Array.isArray(savedComponents) || savedComponents.length === 0) return sections
  const saved = savedComponents.filter((c): c is P => !!c && typeof c === "object")

  return sections.map((section) => {
    const match = saved.find((c) => {
      const type = lower(c.type)
      if (section.section === "button") {
        return (
          type === "button" &&
          lower(c.sub_type) === section.sub_type &&
          String(c.index ?? "0") === String(section.button_index ?? 0)
        )
      }
      return type === section.section
    })
    const params = match && Array.isArray(match.parameters) ? (match.parameters as unknown[]) : []
    if (params.length === 0) return section

    return {
      ...section,
      slots: section.slots.map((slot, i) => {
        const { value, filename } = paramValue(params[i])
        if (!value) return slot
        const isToken = !slot.mediaKind && /^\{\{\s*contact\.[^}]+\}\}$/.test(value)
        return { ...slot, value, filename, kind: isToken ? "variable" : "static" }
      }),
    }
  })
}

/** Same template "shape" → keep what the user already typed (CampaignForm.jsx:314-327). */
export function sameSlotShape(a: SlotSection[], b: SlotSection[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (p, i) =>
        p.section === b[i].section &&
        p.sub_type === b[i].sub_type &&
        (p.button_index ?? null) === (b[i].button_index ?? null) &&
        p.slots.length === b[i].slots.length
    )
  )
}

/** First slot that still needs a value, as a human label — null when complete. */
export function firstMissingSlot(sections: SlotSection[]): string | null {
  for (const section of sections) {
    for (const slot of section.slots) {
      if (!slot.value.trim()) return `${section.section} · ${slot.label}`
    }
  }
  return null
}

/** True when the canonical template needs parameters (variables / media / button params). */
export function templateNeedsParameters(components: unknown): boolean {
  return deriveSlotsFromTemplate(components).length > 0
}

export function pickTemplateBodyText(components: unknown): string {
  if (!Array.isArray(components)) return ""
  const body = components.find(
    (c) => c && typeof c === "object" && lower((c as P).type) === "body"
  ) as P | undefined
  return typeof body?.text === "string" ? body.text : ""
}

/** Live preview of the BODY with the filled slots (tokens shown as [Label]). */
export function renderSlotPreview(
  text: string,
  sections: SlotSection[],
  section: "body" | "header",
  tokens: ContactToken[]
): string {
  if (!text) return ""
  const flat = sections.flatMap((s) => (s.section === section ? s.slots : []))
  let i = 0
  return text.replace(/\{\{\s*(\d+)\s*\}\}/g, () => {
    const slot = flat[i++]
    if (!slot || !slot.value) return "___"
    if (slot.value.startsWith("{{")) {
      const tok = tokens.find((t) => t.key === slot.value)
      return tok ? `[${tok.label}]` : slot.value
    }
    return slot.value
  })
}

/** Positional variables for <TemplatePreview variables> from the filled slots. */
export function slotPreviewVariables(
  sections: SlotSection[],
  tokens: ContactToken[]
): Record<string, string> {
  const vars: Record<string, string> = {}
  const body = sections.find((s) => s.section === "body")
  body?.slots.forEach((slot, i) => {
    if (!slot.value) return
    const tok = slot.value.startsWith("{{") ? tokens.find((t) => t.key === slot.value) : null
    vars[String(i + 1)] = tok ? `[${tok.label}]` : slot.value
  })
  return vars
}

// ── Server-side: inbox mirror definition (SendCampaignMessageJob) ────────────

/**
 * Merge the per-recipient rendered parameters back into the template's
 * canonical definition — the shape the inbox renderer expects under
 * `payload.template.definition`. Null when the template is not synced locally.
 */
export function buildTemplateDefinition(canonical: unknown, rendered: unknown[]): P[] | null {
  if (!Array.isArray(canonical) || canonical.length === 0) return null

  const paramsByType: Record<string, unknown> = {}
  for (const comp of rendered) {
    if (comp && typeof comp === "object" && "type" in (comp as P)) {
      paramsByType[lower((comp as P).type)] = (comp as P).parameters ?? []
    }
  }

  return canonical.map((comp) => {
    if (!comp || typeof comp !== "object") return comp as P
    const c = { ...(comp as P) }
    const type = lower(c.type)
    if ((type === "header" || type === "body") && type in paramsByType) {
      c.parameters = paramsByType[type]
    }
    return c
  })
}

/**
 * One-liner for the inbox conversation list: the resolved BODY text, else the
 * first body parameter, else `[template: name]`.
 */
export function summariseTemplate(
  name: string,
  rendered: unknown[],
  definition: P[] | null
): string {
  for (const comp of definition ?? []) {
    if (!comp || typeof comp !== "object") continue
    if (String(comp.type ?? "").toUpperCase() !== "BODY") continue
    const text = typeof comp.text === "string" ? comp.text : ""
    if (text === "") continue
    const params = Array.isArray(comp.parameters) ? (comp.parameters as unknown[]) : []
    return text.replace(/\{\{\s*(\d+)\s*\}\}/g, (whole, n: string) => {
      const param = params[Number(n) - 1]
      return param && typeof param === "object" && typeof (param as P).text === "string"
        ? String((param as P).text)
        : whole
    })
  }

  for (const comp of rendered) {
    if (!comp || typeof comp !== "object") continue
    const c = comp as P
    if (lower(c.type) !== "body") continue
    for (const param of (Array.isArray(c.parameters) ? c.parameters : []) as unknown[]) {
      if (param && typeof param === "object") {
        const text = (param as P).text
        if (typeof text === "string" && text !== "") return text
      }
    }
  }
  return `[template: ${name}]`
}
