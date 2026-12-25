import { NextResponse } from "next/server"
import { ZodError, type ZodType } from "zod"
import { HttpError } from "@/lib/api"

/**
 * HTTP plumbing for the public /api/v1 surface — reproduces the JSON contract
 * of the Laravel API so existing API clients and the Flutter agent app keep
 * working unchanged:
 *
 *  - business errors use the `error` key (`response()->json(['error' => …])`),
 *    framework errors (auth, route-model binding, abort(), validation, demo,
 *    throttle) use `message`;
 *  - scope failures carry `required_scope` (CheckApiAbility.php:30-33);
 *  - demo mode is `{message, code:"demo_mode"}` (EnsureNotDemoMode.php:66-69);
 *  - validation is `{message: <first rule message (and N more errors)>, errors}`;
 *  - bodies may be JSON, multipart/form-data or urlencoded (Laravel's
 *    `$request->validate()` reads all three).
 */

export type ErrorKey = "error" | "message"

/** An HttpError that pins which envelope key carries its text. */
export class V1Error extends HttpError {
  key: ErrorKey
  constructor(status: number, text: string, key: ErrorKey, extra?: Record<string, unknown>) {
    super(status, text, extra)
    this.key = key
  }
}

/** `response()->json(['error' => $text] + $extra, $status)` */
export const apiError = (status: number, text: string, extra?: Record<string, unknown>) =>
  new V1Error(status, text, "error", extra)

/** `abort($status, $text)` / `findOrFail()` — rendered by Laravel's handler as `{message}`. */
export const abortError = (status: number, text: string, extra?: Record<string, unknown>) =>
  new V1Error(status, text, "message", extra)

export const SCOPE_FORBIDDEN = "Forbidden. This token does not have the required scope."
export const DEMO_MESSAGE = "Demo mode: changes are disabled."

/** Pull the scope out of a bearer 403 that predates the `required_scope` extra. */
function scopeFromMessage(message: string): string | null {
  const m = /required ability: ([a-z_*]+:[a-z_*]+)\.?$/i.exec(message)
  return m ? m[1] : null
}

function attributeName(path: PropertyKey[]): string {
  return path
    .filter((p) => typeof p !== "number")
    .map(String)
    .join(" ")
    .replace(/_/g, " ")
}

/** Translate one zod issue into the wording of the matching Laravel rule. */
function laravelMessage(issue: ZodError["issues"][number]): string {
  const attr = attributeName(issue.path) || "value"
  const anyIssue = issue as unknown as Record<string, unknown>
  switch (issue.code) {
    case "invalid_type":
      if (anyIssue.input === undefined || anyIssue.input === null || /received (undefined|null)/.test(issue.message)) {
        return `The ${attr} field is required.`
      }
      if (anyIssue.expected === "array") return `The ${attr} field must be an array.`
      if (anyIssue.expected === "boolean") return `The ${attr} field must be true or false.`
      if (anyIssue.expected === "number" || anyIssue.expected === "int") {
        return `The ${attr} field must be an integer.`
      }
      if (anyIssue.expected === "string") return `The ${attr} field must be a string.`
      return `The ${attr} field is invalid.`
    case "invalid_value":
      return `The selected ${attr} is invalid.`
    case "too_small":
      if (anyIssue.origin === "string" && Number(anyIssue.minimum) <= 1) {
        return `The ${attr} field is required.`
      }
      if (anyIssue.origin === "array") {
        return `The ${attr} field must have at least ${anyIssue.minimum} items.`
      }
      return `The ${attr} field must be at least ${anyIssue.minimum}${anyIssue.origin === "string" ? " characters" : ""}.`
    case "too_big":
      if (anyIssue.origin === "array") {
        return `The ${attr} field must not have more than ${anyIssue.maximum} items.`
      }
      return `The ${attr} field must not be greater than ${anyIssue.maximum}${anyIssue.origin === "string" ? " characters" : ""}.`
    case "invalid_format":
      if (anyIssue.format === "email") return `The ${attr} field must be a valid email address.`
      if (anyIssue.format === "url") return `The ${attr} field must be a valid URL.`
      return `The ${attr} field format is invalid.`
    case "custom":
      return issue.message
    default:
      return issue.message || `The ${attr} field is invalid.`
  }
}

/**
 * Laravel's ValidationException body: `errors` keyed by dotted attribute
 * (`abilities.0`), `message` = first message + " (and N more error[s])".
 */
export function validationBody(err: ZodError): {
  message: string
  errors: Record<string, string[]>
} {
  const errors: Record<string, string[]> = {}
  for (const issue of err.issues) {
    const key = issue.path.map(String).join(".") || "_"
    ;(errors[key] ??= []).push(laravelMessage(issue))
  }
  return { message: validationHeadline(errors), errors }
}

export function validationHeadline(errors: Record<string, string[]>): string {
  const all = Object.values(errors).flat()
  if (!all.length) return "The given data was invalid."
  const more = all.length - 1
  if (more <= 0) return all[0]
  return `${all[0]} (and ${more} more ${more === 1 ? "error" : "errors"})`
}

/** Throw a Laravel-shaped 422 for hand-rolled rules (`after:now`, file rules, …). */
export function validationError(errors: Record<string, string[]>): V1Error {
  return new V1Error(422, validationHeadline(errors), "message", { errors })
}

export function errorResponse(err: unknown, opts: { mobile?: boolean } = {}): Response {
  if (err instanceof ZodError) {
    return NextResponse.json(validationBody(err), { status: 422 })
  }
  if (err instanceof HttpError) {
    const extra = { ...(err.extra ?? {}) }
    const init = { status: err.status, headers: err.headers }

    if (extra.code === "demo_mode") {
      return NextResponse.json({ message: DEMO_MESSAGE, code: "demo_mode" }, init)
    }
    if (err.status === 403) {
      const scope =
        typeof extra.required_scope === "string" ? extra.required_scope : scopeFromMessage(err.message)
      if (scope) {
        return NextResponse.json({ error: SCOPE_FORBIDDEN, required_scope: scope }, init)
      }
    }

    let key: ErrorKey
    if (err instanceof V1Error) key = err.key
    else if (err.status === 401 || err.status === 429) key = "message"
    else if (extra.errors) key = "message" // ValidationException::withMessages
    else if (opts.mobile && (err.status === 404 || err.status === 403)) key = "message" // firstOrFail()
    else key = "error"

    return NextResponse.json({ [key]: err.message, ...extra }, init)
  }
  console.error("[api/v1] unhandled error:", err)
  return NextResponse.json({ message: "Server Error" }, { status: 500 })
}

/**
 * Route wrapper for /api/v1 — same role as `handler()` from `@/lib/api`, with
 * the Laravel API error contract. `mobile: true` is for the agent-app routes,
 * whose controllers 404 through `firstOrFail()` (`message` key).
 */
export function v1Handler<Ctx = unknown>(
  fn: (req: Request, ctx: Ctx) => Promise<Response> | Response,
  opts: { mobile?: boolean } = {}
) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    try {
      return await fn(req, ctx)
    } catch (err) {
      return errorResponse(err, opts)
    }
  }
}

export const mobileHandler = <Ctx = unknown>(
  fn: (req: Request, ctx: Ctx) => Promise<Response> | Response
) => v1Handler(fn, { mobile: true })

/** Numeric `{id}` segment — a non-numeric value is a 404 (never a Prisma 500). */
export function idParam(value: string, resource: string, key: ErrorKey = "error"): number {
  const n = Number(value)
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(n) || n <= 0) {
    throw new V1Error(404, `${resource} not found.`, key)
  }
  return n
}

// ── Request input ────────────────────────────────────────────────────────────

type Bag = Record<string, unknown>

/**
 * Segments that must never be used as a key: writing them walks out of the bag
 * and into `Object.prototype`, so one crafted field name (`a[__proto__][x]=1`)
 * would change every object in the process. A request carrying one is dropped
 * rather than sanitised — no legitimate client sends these.
 */
const FORBIDDEN_SEGMENTS = new Set(["__proto__", "constructor", "prototype"])

/** PHP-style keys: `payload[caption]`, `abilities[]`, `abilities[0]`. */
function assignPath(target: Bag, rawKey: string, value: unknown) {
  const isList = rawKey.endsWith("[]")
  const base = isList ? rawKey.slice(0, -2) : rawKey
  const segments = base.split(/[\[\]]+/).filter(Boolean)
  if (!segments.length) return
  if (segments.some((seg) => FORBIDDEN_SEGMENTS.has(seg))) return
  // Arrays are plain objects keyed by index here and normalised afterwards.
  let node = target
  for (let i = 0; i < segments.length - 1; i++) {
    const seg = segments[i]
    // `hasOwn` so an inherited member (`toString`, …) is never mistaken for a
    // bag we may descend into.
    if (!Object.hasOwn(node, seg) || typeof node[seg] !== "object" || node[seg] === null) {
      node[seg] = {}
    }
    node = node[seg] as Bag
  }
  const leaf = segments[segments.length - 1]
  if (isList) {
    const list = (Array.isArray(node[leaf]) ? node[leaf] : []) as unknown[]
    list.push(value)
    node[leaf] = list
  } else {
    node[leaf] = value
  }
}

/** Turn `{0: a, 1: b}` bags (from `key[0]`, `key[1]`) into real arrays. */
function normaliseLists(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normaliseLists)
  if (!value || typeof value !== "object" || value instanceof Blob) return value
  const bag = value as Bag
  const keys = Object.keys(bag)
  if (keys.length && keys.every((k, i) => k === String(i))) {
    return keys.map((k) => normaliseLists(bag[k]))
  }
  for (const k of keys) bag[k] = normaliseLists(bag[k])
  return bag
}

/**
 * Read the request input as a plain object regardless of encoding. File parts
 * stay `File` instances. A missing / malformed body yields `{}` so the schema
 * reports the missing fields (as Laravel's validator would).
 */
export async function readInput(req: Request): Promise<Record<string, unknown>> {
  const type = (req.headers.get("content-type") ?? "").toLowerCase()
  if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
    let form: FormData
    try {
      form = await req.formData()
    } catch {
      return {}
    }
    const out: Bag = {}
    for (const [key, value] of form.entries()) assignPath(out, key, value)
    return normaliseLists(out) as Bag
  }
  try {
    const raw = await req.json()
    return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** `readInput()` + zod. Drop-in for `parseBody()` that also accepts form encodings. */
export async function parseInput<T>(req: Request, schema: ZodType<T>): Promise<T> {
  return schema.parse(await readInput(req))
}

/** Laravel `boolean` rule / `$request->boolean()`: true, "true", 1, "1", "on", "yes". */
export function inputBoolean(value: unknown): boolean {
  if (typeof value === "boolean") return value
  if (typeof value === "number") return value === 1
  if (typeof value === "string") return ["1", "true", "on", "yes"].includes(value.toLowerCase())
  return false
}
