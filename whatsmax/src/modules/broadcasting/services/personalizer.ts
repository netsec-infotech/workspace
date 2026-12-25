/**
 * Substitutes per-recipient variables into campaign content — port of
 * app/Modules/Broadcasting/Services/CampaignPersonalizer.php.
 *
 * Supported tokens:
 *  - {{contact.first_name}}, {{contact.last_name}}, {{contact.email}},
 *    {{contact.phone_e164}}, {{contact.country}}, {{contact.language}}
 *  - {{contact.name}} shorthand for full name
 *  - {{contact.custom.<key>}} for keys inside custom_fields
 *  - {{context.<key>}} for runtime extras (e.g. unsubscribe link)
 */

export interface PersonalizerContact {
  first_name?: string | null
  last_name?: string | null
  email?: string | null
  phone_e164?: string | null
  country?: string | null
  language?: string | null
  custom_fields?: unknown
}

type P = Record<string, unknown>

function fullName(contact: PersonalizerContact): string {
  return [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim()
}

function customField(contact: PersonalizerContact, key: string): string {
  const cf = contact.custom_fields
  if (cf && typeof cf === "object" && !Array.isArray(cf)) {
    const v = (cf as P)[key]
    return v == null ? "" : String(v)
  }
  return ""
}

/** Render a free-form string with {{contact.*}} and {{context.*}} tokens. */
export function renderText(
  template: string,
  contact: PersonalizerContact,
  context: Record<string, string> = {}
): string {
  if (template === "" || !template.includes("{{")) return template

  // {{contact.name}} shorthand — full name
  let out = template.split("{{contact.name}}").join(fullName(contact))

  // {{contact.custom.foo}}
  out = out.replace(/\{\{\s*contact\.custom\.([a-zA-Z0-9_-]+)\s*\}\}/g, (_m, key: string) =>
    customField(contact, key)
  )

  // {{contact.<field>}}
  out = out.replace(/\{\{\s*contact\.([a-zA-Z0-9_]+)\s*\}\}/g, (_m, field: string) => {
    const v = (contact as P)[field]
    return v == null ? "" : String(v)
  })

  // {{context.<key>}}
  if (Object.keys(context).length > 0) {
    out = out.replace(/\{\{\s*context\.([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key: string) =>
      context[key] != null ? String(context[key]) : ""
    )
  }

  return out
}

/**
 * Walk a Meta WhatsApp template `components` array and render any placeholder
 * strings that reference contact fields (text, media links/filenames, and
 * currency / date_time fallback values).
 */
export function renderTemplateComponents(
  components: unknown[],
  contact: PersonalizerContact,
  context: Record<string, string> = {}
): unknown[] {
  if (!Array.isArray(components)) return []
  return components.map((component) => {
    if (
      !component ||
      typeof component !== "object" ||
      !Array.isArray((component as P).parameters)
    ) {
      return component
    }
    const comp = { ...(component as P) }
    comp.parameters = ((comp.parameters as unknown[]) ?? []).map((param) =>
      renderParameter(param, contact, context)
    )
    return comp
  })
}

function renderParameter(
  param: unknown,
  contact: PersonalizerContact,
  context: Record<string, string>
): unknown {
  if (!param || typeof param !== "object") return param
  const p = { ...(param as P) }

  if (typeof p.text === "string") {
    p.text = renderText(p.text, contact, context)
  }
  // copy_code buttons carry their value under `coupon_code` (Meta send-shape).
  if (typeof p.coupon_code === "string") {
    p.coupon_code = renderText(p.coupon_code, contact, context)
  }

  for (const mediaKey of ["image", "video", "document"]) {
    const media = p[mediaKey]
    if (media && typeof media === "object") {
      const m = { ...(media as P) }
      if (typeof m.link === "string") m.link = renderText(m.link, contact, context)
      if (typeof m.filename === "string") m.filename = renderText(m.filename, contact, context)
      p[mediaKey] = m
    }
  }

  for (const structuredKey of ["currency", "date_time"]) {
    const s = p[structuredKey]
    if (s && typeof s === "object" && typeof (s as P).fallback_value === "string") {
      p[structuredKey] = {
        ...(s as P),
        fallback_value: renderText((s as P).fallback_value as string, contact, context),
      }
    }
  }

  return p
}

/** Available contact token keys for the UI variable picker. */
export function availableContactTokens(): { key: string; label: string }[] {
  return [
    { key: "{{contact.first_name}}", label: "First name" },
    { key: "{{contact.last_name}}", label: "Last name" },
    { key: "{{contact.name}}", label: "Full name" },
    { key: "{{contact.email}}", label: "Email" },
    { key: "{{contact.phone_e164}}", label: "Phone (E.164)" },
    { key: "{{contact.country}}", label: "Country" },
    { key: "{{contact.language}}", label: "Language" },
  ]
}
