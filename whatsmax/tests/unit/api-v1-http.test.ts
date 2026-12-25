import { describe, it, expect } from "vitest"
import { z } from "zod"
import { HttpError, demoBlocked, notFound, unauthorized } from "@/lib/api"
import {
  apiError,
  abortError,
  errorResponse,
  idParam,
  readInput,
  parseInput,
  validationBody,
  validationError,
  v1Handler,
  mobileHandler,
  SCOPE_FORBIDDEN,
  DEMO_MESSAGE,
} from "@/app/api/v1/_lib/http"

/**
 * The /api/v1 error contract (Laravel's API responses, consumed by the Flutter
 * agent app through api_exception.dart): business errors → `error`, framework
 * errors → `message`, scope 403 → `required_scope`, demo → `code`.
 */

const json = async (res: Response) => ({ status: res.status, body: await res.json() })

describe("api/v1 error envelope", () => {
  it("apiError() renders under the `error` key", async () => {
    const r = await json(errorResponse(apiError(404, "Contact not found.")))
    expect(r).toEqual({ status: 404, body: { error: "Contact not found." } })
  })

  it("keeps extras such as window_closed next to `error`", async () => {
    const r = await json(
      errorResponse(apiError(422, "WhatsApp 24-hour session is closed.", { window_closed: true }))
    )
    expect(r.body).toEqual({ error: "WhatsApp 24-hour session is closed.", window_closed: true })
  })

  it("abortError() / firstOrFail-style errors render under `message`", async () => {
    const r = await json(errorResponse(abortError(422, "User not found in workspace.")))
    expect(r.body).toEqual({ message: "User not found in workspace." })
  })

  it("maps a plain HttpError to `error` on the API and to `message` for mobile 404s", async () => {
    expect((await json(errorResponse(notFound("Campaign not found.")))).body).toEqual({
      error: "Campaign not found.",
    })
    expect(
      (await json(errorResponse(notFound("Conversation not found."), { mobile: true }))).body
    ).toEqual({ message: "Conversation not found." })
    expect((await json(errorResponse(new HttpError(422, "Nope."), { mobile: true }))).body).toEqual({
      error: "Nope.",
    })
  })

  it("401 stays `message` (Sanctum's Unauthenticated.)", async () => {
    const r = await json(errorResponse(unauthorized()))
    expect(r).toEqual({ status: 401, body: { message: "Unauthenticated." } })
  })

  it("scope failures use the CheckApiAbility wording + required_scope", async () => {
    const withExtra = await json(
      errorResponse(new HttpError(403, "missing", { required_scope: "contacts:write" }))
    )
    expect(withExtra.body).toEqual({ error: SCOPE_FORBIDDEN, required_scope: "contacts:write" })

    const legacy = await json(
      errorResponse(new HttpError(403, "This token is missing the required ability: ai:read."))
    )
    expect(legacy.body).toEqual({ error: SCOPE_FORBIDDEN, required_scope: "ai:read" })
  })

  it("demo mode is {message, code:'demo_mode'} (EnsureNotDemoMode)", async () => {
    const r = await json(errorResponse(demoBlocked()))
    expect(r).toEqual({ status: 403, body: { message: DEMO_MESSAGE, code: "demo_mode" } })
  })

  it("plan limits keep Laravel's EnforceLimit extras under `error`", async () => {
    const r = await json(
      errorResponse(
        new HttpError(402, "Plan limit reached.", {
          upgrade_required: true,
          limit: 5,
          current: 5,
          key: "campaigns_per_month",
        })
      )
    )
    expect(r.body).toEqual({
      error: "Plan limit reached.",
      upgrade_required: true,
      limit: 5,
      current: 5,
      key: "campaigns_per_month",
    })
  })

  it("unknown errors are a 500 `Server Error` without leaking details", async () => {
    const r = await json(errorResponse(new Error("boom: secret")))
    expect(r).toEqual({ status: 500, body: { message: "Server Error" } })
  })
})

describe("api/v1 validation envelope", () => {
  const schema = z.object({
    name: z.string().min(1).max(100),
    email: z.string().email(),
    abilities: z.array(z.string()).optional(),
  })

  it("uses the first rule message as the headline and a dotted errors map", () => {
    const result = schema.safeParse({ email: "nope" })
    expect(result.success).toBe(false)
    if (result.success) return
    const body = validationBody(result.error)
    expect(body.errors.name).toEqual(["The name field is required."])
    expect(body.errors.email).toEqual(["The email field must be a valid email address."])
    expect(body.message).toBe("The name field is required. (and 1 more error)")
  })

  it("a single error has no '(and N more errors)' suffix", () => {
    const result = schema.safeParse({ name: "x", email: "bad" })
    if (result.success) throw new Error("expected failure")
    expect(validationBody(result.error).message).toBe("The email field must be a valid email address.")
  })

  it("validationError() builds the same shape for hand-rolled rules", async () => {
    const r = await json(
      errorResponse(validationError({ expires_at: ["The expires at field must be a date after now."] }))
    )
    expect(r).toEqual({
      status: 422,
      body: {
        message: "The expires at field must be a date after now.",
        errors: { expires_at: ["The expires at field must be a date after now."] },
      },
    })
  })

  it("v1Handler turns a ZodError into a 422 with `message` + `errors`", async () => {
    const route = v1Handler(async (req) => {
      await parseInput(req, schema)
      return new Response("unreachable")
    })
    const res = await route(
      new Request("http://x/api/v1/contacts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
      {}
    )
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.message).toMatch(/^The name field is required\./)
    expect(Object.keys(body.errors).sort()).toEqual(["email", "name"])
  })

  it("mobileHandler renders a 404 under `message`", async () => {
    const route = mobileHandler(async () => {
      throw notFound("Conversation not found.")
    })
    const res = await route(new Request("http://x/api/v1/mobile/conversations/abc"), {})
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ message: "Conversation not found." })
  })
})

describe("api/v1 request input", () => {
  it("reads JSON bodies", async () => {
    const req = new Request("http://x", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ a: 1 }),
    })
    expect(await readInput(req)).toEqual({ a: 1 })
  })

  it("treats a missing or malformed body as an empty object", async () => {
    const bad = new Request("http://x", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not json",
    })
    expect(await readInput(bad)).toEqual({})
  })

  it("reads multipart bodies, keeping files and expanding PHP-style keys", async () => {
    const form = new FormData()
    form.append("name", "Agent")
    form.append("avatar", new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }), "a.png")
    form.append("payload[template][name]", "hello")
    form.append("abilities[]", "contacts:read")
    form.append("abilities[]", "contacts:write")
    form.append("tags[0]", "x")
    form.append("tags[1]", "y")
    const req = new Request("http://x", { method: "POST", body: form })
    const input = await readInput(req)
    expect(input.name).toBe("Agent")
    expect(input.avatar).toBeInstanceOf(File)
    expect(input.payload).toEqual({ template: { name: "hello" } })
    expect(input.abilities).toEqual(["contacts:read", "contacts:write"])
    expect(input.tags).toEqual(["x", "y"])
  })

  it("reads urlencoded bodies", async () => {
    const req = new Request("http://x", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "is_typing=1&status=open",
    })
    expect(await readInput(req)).toEqual({ is_typing: "1", status: "open" })
  })
})

describe("idParam()", () => {
  it("accepts positive integers only", () => {
    expect(idParam("42", "Contact")).toBe(42)
    for (const bad of ["abc", "0", "-1", "1.5", "1e3", "", " 1"]) {
      expect(() => idParam(bad, "Contact"), bad).toThrow(HttpError)
    }
  })

  it("throws a 404 under the requested key", async () => {
    let err: unknown
    try {
      idParam("abc", "Campaign", "message")
    } catch (e) {
      err = e
    }
    expect((err as HttpError).status).toBe(404)
    expect((await errorResponse(err).json())).toEqual({ message: "Campaign not found." })
  })
})
