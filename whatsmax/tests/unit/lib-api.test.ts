import { describe, it, expect } from "vitest"
import { z } from "zod"
import {
  handler,
  parseBody,
  parseQuery,
  ok,
  created,
  noContent,
  fail,
  HttpError,
  unauthorized,
  forbidden,
  notFound,
  demoBlocked,
} from "@/lib/api"

/**
 * Every route handler in the app is wrapped in `handler()`, so its error
 * mapping is the single contract the whole API surface depends on.
 */

const req = (url = "http://x/api/app/test", init?: RequestInit) => new Request(url, init)

describe("lib/api responses", () => {
  it("ok() returns 200 JSON", async () => {
    const res = ok({ a: 1 })
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({ a: 1 })
  })

  it("created() returns 201", async () => {
    const res = created({ id: 7 })
    expect(res.status).toBe(201)
    await expect(res.json()).resolves.toEqual({ id: 7 })
  })

  it("noContent() returns an empty 204", async () => {
    const res = noContent()
    expect(res.status).toBe(204)
    expect(await res.text()).toBe("")
  })

  it("fail() carries a message plus extras", async () => {
    const res = fail("Nope.", 409, { code: "conflict" })
    expect(res.status).toBe(409)
    await expect(res.json()).resolves.toEqual({ message: "Nope.", code: "conflict" })
  })
})

describe("lib/api error factories", () => {
  it("maps to the documented status codes", () => {
    expect(unauthorized().status).toBe(401)
    expect(forbidden().status).toBe(403)
    expect(notFound().status).toBe(404)
    expect(demoBlocked().status).toBe(403)
    expect(demoBlocked().message).toMatch(/demo mode/i)
  })
})

describe("lib/api handler()", () => {
  it("passes a successful response through untouched", async () => {
    const res = await handler(async () => ok({ hello: "world" }))(req(), {})
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({ hello: "world" })
  })

  it("converts a ZodError to 422 with flattened field errors", async () => {
    const schema = z.object({ email: z.string().email(), age: z.number() })
    const res = await handler(async () => {
      schema.parse({ email: "nope", age: "x" })
      return ok({})
    })(req(), {})
    expect(res.status).toBe(422)
    const body = (await res.json()) as { message: string; errors: Record<string, string[]> }
    expect(body.message).toBe("Validation failed.")
    expect(Object.keys(body.errors).sort()).toEqual(["age", "email"])
  })

  it("converts an HttpError to its own status and message", async () => {
    const res = await handler(async () => {
      throw new HttpError(418, "Teapot.", { hint: "brew" })
    })(req(), {})
    expect(res.status).toBe(418)
    await expect(res.json()).resolves.toEqual({ message: "Teapot.", hint: "brew" })
  })

  it("converts an unexpected throw to an opaque 500", async () => {
    const res = await handler(async () => {
      throw new Error("db exploded with secret connection string")
    })(req(), {})
    expect(res.status).toBe(500)
    const body = (await res.json()) as { message: string }
    expect(body.message).toBe("Server error.")
    // The internal message must not leak to the client.
    expect(JSON.stringify(body)).not.toMatch(/connection string/)
  })

  it("forwards the route context to the wrapped function", async () => {
    const wrapped = handler<{ params: Promise<{ id: string }> }>(async (_r, ctx) => {
      const { id } = await ctx.params
      return ok({ id })
    })
    const res = await wrapped(req(), { params: Promise.resolve({ id: "42" }) })
    await expect(res.json()).resolves.toEqual({ id: "42" })
  })
})

describe("lib/api parseBody", () => {
  const schema = z.object({ name: z.string().min(1) })

  it("parses and validates a JSON body", async () => {
    const r = req("http://x/", { method: "POST", body: JSON.stringify({ name: "Ada" }) })
    await expect(parseBody(r, schema)).resolves.toEqual({ name: "Ada" })
  })

  it("treats an unparseable body as {} so the schema reports the real problem", async () => {
    const r = req("http://x/", { method: "POST", body: "<<not json>>" })
    await expect(parseBody(r, schema)).rejects.toBeInstanceOf(z.ZodError)
  })

  it("rejects a body that fails validation", async () => {
    const r = req("http://x/", { method: "POST", body: JSON.stringify({ name: "" }) })
    await expect(parseBody(r, schema)).rejects.toBeInstanceOf(z.ZodError)
  })
})

describe("lib/api parseQuery", () => {
  it("parses query params through a schema", () => {
    const schema = z.object({ page: z.coerce.number().int().positive() })
    expect(parseQuery(req("http://x/api?page=3"), schema)).toEqual({ page: 3 })
  })

  it("rejects invalid query params", () => {
    const schema = z.object({ page: z.coerce.number().int().positive() })
    expect(() => parseQuery(req("http://x/api?page=-1"), schema)).toThrow(z.ZodError)
  })

  it("applies schema defaults when a param is absent", () => {
    const schema = z.object({ per_page: z.coerce.number().default(25) })
    expect(parseQuery(req("http://x/api"), schema)).toEqual({ per_page: 25 })
  })
})
