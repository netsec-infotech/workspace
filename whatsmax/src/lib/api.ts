import { NextResponse } from "next/server"
import { ZodError, type ZodType } from "zod"

/**
 * Helpers for Route Handlers: consistent JSON envelopes, zod validation, and
 * centralized error handling (auth, tenancy, validation).
 */

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init)
}

export function created<T>(data: T) {
  return NextResponse.json(data, { status: 201 })
}

export function noContent() {
  return new NextResponse(null, { status: 204 })
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ message, ...extra }, { status })
}

export class HttpError extends Error {
  status: number
  extra?: Record<string, unknown>
  /** Extra response headers (e.g. `Retry-After` on a 429). */
  headers?: Record<string, string>
  constructor(
    status: number,
    message: string,
    extra?: Record<string, unknown>,
    headers?: Record<string, string>
  ) {
    super(message)
    this.status = status
    this.extra = extra
    this.headers = headers
  }
}

export const unauthorized = (m = "Unauthenticated.") => new HttpError(401, m)
export const forbidden = (m = "This action is unauthorized.") => new HttpError(403, m)
export const notFound = (m = "Not found.") => new HttpError(404, m)
// `code` is the stable marker the front-end keys on (EnsureNotDemoMode.php:66-69).
export const demoBlocked = () =>
  new HttpError(403, "This action is disabled in demo mode.", { code: "demo_mode" })

/**
 * Parse a numeric route segment (`/resource/{id}`).
 *
 * A non-numeric segment can never identify a row, so it resolves to a plain
 * 404 instead of reaching Prisma as NaN — which surfaces as a logged 500.
 * Mirrors Laravel's implicit route-model binding, where `{id}` that fails to
 * resolve is a 404, not a server error.
 */
export function numericParam(value: string, resource = "Resource"): number {
  const n = Number(value)
  if (!Number.isInteger(n) || n <= 0) throw notFound(`${resource} not found.`)
  return n
}

/** Wrap a Route Handler with unified error handling. */
export function handler<Ctx = unknown>(
  fn: (req: Request, ctx: Ctx) => Promise<Response> | Response
) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    try {
      return await fn(req, ctx)
    } catch (err) {
      if (err instanceof ZodError) {
        return NextResponse.json(
          { message: "Validation failed.", errors: err.flatten().fieldErrors },
          { status: 422 }
        )
      }
      if (err instanceof HttpError) {
        return NextResponse.json(
          { message: err.message, ...err.extra },
          { status: err.status, headers: err.headers }
        )
      }
      console.error("[api] unhandled error:", err)
      return NextResponse.json({ message: "Server error." }, { status: 500 })
    }
  }
}

/** Parse + validate a JSON request body against a zod schema. */
export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    raw = {}
  }
  return schema.parse(raw)
}

/** Parse + validate query params against a zod schema. */
export function parseQuery<T>(req: Request, schema: ZodType<T>): T {
  const url = new URL(req.url)
  const obj = Object.fromEntries(url.searchParams.entries())
  return schema.parse(obj)
}
