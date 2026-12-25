/**
 * Request input for the public automation webhook — the port of Laravel's
 * `$request->all()`: query-string parameters merged with the body, where the
 * body may be JSON, `application/x-www-form-urlencoded` or multipart form data.
 * Body values win over query values (Laravel merges query first, then input).
 * A caller may send anything, so every branch is defensive and never throws.
 */

type Input = Record<string, unknown>

/** `a[b]=1&a[c]=2&tags[]=x` → { a: { b: "1", c: "2" }, tags: ["x"] } (PHP-style keys). */
export function assignBracketKey(target: Input, rawKey: string, value: unknown): void {
  const parts = rawKey.match(/^[^[\]]+|\[[^[\]]*\]/g)
  if (!parts || parts.length === 1 || parts.join("") !== rawKey) {
    target[rawKey] = value
    return
  }
  const keys = parts.map((p, i) => (i === 0 ? p : p.slice(1, -1)))
  if (keys.some((k) => k === "__proto__" || k === "constructor" || k === "prototype")) return

  let node: Record<string, unknown> | unknown[] = target
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]
    const last = i === keys.length - 1
    const nextIsList = !last && keys[i + 1] === ""
    if (Array.isArray(node)) {
      if (last) node.push(value)
      else {
        const child: Record<string, unknown> | unknown[] = nextIsList ? [] : {}
        node.push(child)
        node = child
      }
      continue
    }
    if (last) {
      node[key] = value
    } else {
      const existing = node[key]
      if (existing && typeof existing === "object") {
        node = existing as Record<string, unknown> | unknown[]
      } else {
        const child: Record<string, unknown> | unknown[] = nextIsList ? [] : {}
        node[key] = child
        node = child
      }
    }
  }
}

export function paramsToObject(params: Iterable<[string, unknown]>): Input {
  const out: Input = {}
  for (const [key, value] of params) {
    if (typeof value !== "string") continue // uploaded files are not part of the payload
    assignBracketKey(out, key, value)
  }
  return out
}

export function parseWebhookBody(contentType: string, raw: string): Input {
  const type = contentType.toLowerCase()
  const text = raw.trim()
  if (text === "") return {}

  if (type.includes("application/x-www-form-urlencoded")) {
    return paramsToObject(new URLSearchParams(raw))
  }

  // JSON (declared, or undeclared but looks like it).
  if (type.includes("json") || text.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(text)
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Input
    } catch {
      /* fall through */
    }
    return {}
  }

  // No / unknown content type: a body shaped like a form is treated as one.
  if (!type.includes("multipart/") && /^[^=&\s]+=/.test(text)) {
    return paramsToObject(new URLSearchParams(raw))
  }
  return {}
}

export async function parseWebhookInput(req: Request): Promise<Input> {
  let query: Input = {}
  try {
    query = paramsToObject(new URL(req.url).searchParams)
  } catch {
    /* malformed URL → no query input */
  }

  let body: Input = {}
  const contentType = req.headers.get("content-type") ?? ""
  try {
    if (contentType.toLowerCase().includes("multipart/form-data")) {
      const form = await req.formData()
      body = paramsToObject(form as unknown as Iterable<[string, unknown]>)
    } else {
      body = parseWebhookBody(contentType, await req.text())
    }
  } catch {
    /* unreadable body → empty payload */
  }

  return { ...query, ...body }
}
