import { describe, it, expect } from "vitest"
import fs from "node:fs"
import path from "node:path"
import {
  API_CATALOGUE,
  API_QUICKSTART,
  API_SCOPES,
  allEndpoints,
  buildOpenApiDocument,
  renderExample,
} from "@/modules/developer/api-catalogue"
import { TOKEN_ABILITIES, TOKEN_ABILITY_LABELS } from "@/modules/developer/constants"

/**
 * The API reference page and /api/v1/openapi.json are both rendered from
 * API_CATALOGUE. This sweep keeps the catalogue honest: every documented
 * endpoint must exist as a real `route.ts` export under src/app/api/v1, so the
 * docs cannot advertise routes that 404 (the old page listed five of those).
 */

const V1_ROOT = path.resolve(import.meta.dirname, "../../src/app/api/v1")

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : e.name === "route.ts" ? [path.join(dir, e.name)] : []
  )
}

/** `ai/knowledge-bases/[id]/documents/[docId]` → regex matching `/api/v1/ai/knowledge-bases/{x}/documents/{y}`. */
const ROUTES = walk(V1_ROOT).map((file) => {
  const rel = path.relative(V1_ROOT, path.dirname(file)).split(path.sep).join("/")
  const pattern = rel
    .split("/")
    .map((seg) => (/^\[.+\]$/.test(seg) ? "\\{[A-Za-z]+\\}" : seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("/")
  const source = fs.readFileSync(file, "utf8")
  const methods = [...source.matchAll(/^export (?:const|async function|function) (GET|POST|PATCH|PUT|DELETE)\b/gm)].map(
    (m) => m[1]
  )
  return { file, regex: new RegExp(`^/api/v1/${pattern}$`), methods }
})

const endpoints = allEndpoints()

describe("API catalogue", () => {
  it("documents the 35 public endpoints", () => {
    expect(endpoints).toHaveLength(35)
    expect(API_CATALOGUE.map((s) => s.title)).toEqual([
      "Authentication",
      "Contacts",
      "Segments",
      "Campaigns",
      "Messages",
      "Conversations",
      "Webhooks",
      "AI Chatbots",
      "AI Knowledge Bases",
      "Automations",
      "Social",
    ])
  })

  it("has unique ids and unique method + path pairs", () => {
    const ids = endpoints.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    const keys = endpoints.map((e) => `${e.method} ${e.path}`)
    expect(new Set(keys).size).toBe(keys.length)
    const sectionIds = API_CATALOGUE.map((s) => s.id)
    expect(new Set(sectionIds).size).toBe(sectionIds.length)
  })

  it("only uses scopes from the token ability allow-list", () => {
    for (const ep of endpoints) {
      if (ep.scope === null) continue
      expect(TOKEN_ABILITIES as readonly string[], `${ep.id} scope`).toContain(ep.scope)
    }
    expect(API_SCOPES).toEqual(TOKEN_ABILITIES.map((scope) => ({ scope, label: TOKEN_ABILITY_LABELS[scope] })))
  })

  it("declares a path param for every {placeholder}, and no extras", () => {
    for (const ep of endpoints) {
      const inPath = [...ep.path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]).sort()
      const declared = ep.params.filter((p) => p.in === "path").map((p) => p.name).sort()
      expect(declared, ep.id).toEqual(inPath)
      for (const p of ep.params.filter((x) => x.in === "path")) expect(p.required, `${ep.id} ${p.name}`).toBe(true)
    }
  })

  it("gives every endpoint a summary, a success status and a response example", () => {
    for (const ep of endpoints) {
      expect(ep.path.startsWith("/api/v1/"), ep.id).toBe(true)
      expect(ep.summary.length, ep.id).toBeGreaterThan(0)
      expect([200, 201], ep.id).toContain(ep.responseStatus)
      expect(ep.responseExample, ep.id).toBeDefined()
      const names = ep.params.map((p) => `${p.in}:${p.name}`)
      expect(new Set(names).size, `${ep.id} duplicate params`).toBe(names.length)
      if (ep.method === "GET" || ep.method === "DELETE") {
        expect(ep.params.filter((p) => p.in === "body"), `${ep.id} body on ${ep.method}`).toEqual([])
      }
    }
  })

  it("dropped the wrong entries the old page had", () => {
    const keys = endpoints.map((e) => `${e.method} ${e.path}`)
    expect(keys).not.toContain("GET /api/v1/contacts/{uuid}")
    expect(keys).not.toContain("POST /api/v1/messages")
    expect(keys).not.toContain("GET /api/v1/conversations/{uuid}/messages")
    expect(keys).not.toContain("POST /api/v1/campaigns/{id}/send")
    expect(endpoints.some((e) => e.path.includes("{uuid}"))).toBe(false)

    const paramNames = endpoints.flatMap((e) => e.params.map((p) => p.name))
    expect(paramNames).not.toContain("perPage")
    expect(paramNames).not.toContain("per_page")
    expect(paramNames).not.toContain("contact_uuid")

    const send = endpoints.find((e) => e.id === "messages.send")!
    expect(send.path).toBe("/api/v1/messages/send")
    expect(send.params.find((p) => p.name === "channel")?.enum).toEqual(["whatsapp", "sms", "email"])
    expect(send.params.find((p) => p.name === "contact_id")?.required).toBe(true)
    expect(send.params.map((p) => p.name)).toContain("body")

    const conversations = endpoints.find((e) => e.id === "conversations.list")!
    expect(conversations.params.find((p) => p.name === "status")?.enum).toEqual([
      "open",
      "pending",
      "resolved",
      "snoozed",
    ])

    expect(keys).toContain("POST /api/v1/campaigns/{id}/launch")
  })

  it("marks contacts and conversations as cursor paginated", () => {
    const cursor = endpoints.filter((e) => e.paginated === "cursor").map((e) => e.path)
    expect(cursor.sort()).toEqual(["/api/v1/contacts", "/api/v1/conversations"])
    for (const ep of endpoints.filter((e) => e.paginated === "cursor")) {
      expect(ep.params.map((p) => p.name)).toContain("cursor")
      expect(ep.params.map((p) => p.name)).not.toContain("page")
      const example = ep.responseExample as { meta: Record<string, unknown> }
      expect(Object.keys(example.meta).sort()).toEqual(["next_cursor", "path", "per_page", "prev_cursor"])
    }
    for (const ep of endpoints.filter((e) => e.paginated === "page")) {
      expect(ep.params.map((p) => p.name), ep.id).toContain("page")
      const example = ep.responseExample as { meta: Record<string, unknown>; links: Record<string, unknown> }
      expect(Object.keys(example.meta).sort(), ep.id).toEqual(
        ["current_page", "from", "last_page", "links", "path", "per_page", "to", "total"].sort()
      )
      expect(Object.keys(example.links).sort(), ep.id).toEqual(["first", "last", "next", "prev"])
    }
  })

  it("maps every endpoint to a real route.ts exporting that method", () => {
    expect(ROUTES.length).toBeGreaterThan(0)
    for (const ep of endpoints) {
      const matches = ROUTES.filter((r) => r.regex.test(ep.path))
      expect(matches.length, `${ep.method} ${ep.path} has no route.ts`).toBeGreaterThan(0)
      expect(
        matches.some((r) => r.methods.includes(ep.method)),
        `${ep.method} ${ep.path}: ${matches.map((r) => path.relative(V1_ROOT, r.file)).join(", ")} does not export ${ep.method}`
      ).toBe(true)
    }
  })

  it("substitutes placeholders in quickstart and examples", () => {
    expect(API_QUICKSTART).toHaveLength(4)
    for (const step of API_QUICKSTART) {
      expect(step.curl).toContain("{BASE_URL}")
      expect(step.curl).toContain("{TOKEN}")
    }
    const rendered = renderExample(endpoints.find((e) => e.id === "segments.list")!.responseExample, "https://x.test/api/v1")
    expect(rendered).toContain("https://x.test/api/v1/segments?page=1")
    expect(rendered).not.toContain("{BASE_URL}")
  })
})

describe("OpenAPI document", () => {
  const doc = buildOpenApiDocument({ baseUrl: "https://app.example.com/", appName: "WhatsMax" }) as {
    openapi: string
    info: { title: string }
    servers: { url: string }[]
    tags: { name: string }[]
    paths: Record<string, Record<string, Record<string, unknown>>>
    components: { securitySchemes: Record<string, Record<string, unknown>>; responses: Record<string, unknown> }
  }

  it("is OpenAPI 3.1 with a bearerAuth scheme", () => {
    expect(doc.openapi).toBe("3.1.0")
    expect(doc.info.title).toBe("WhatsMax REST API")
    expect(doc.servers).toEqual([{ url: "https://app.example.com" }])
    expect(doc.components.securitySchemes.bearerAuth).toMatchObject({ type: "http", scheme: "bearer" })
    expect(doc.tags.map((t) => t.name)).toEqual(API_CATALOGUE.map((s) => s.title))
  })

  it("has a path item and operation for every endpoint", () => {
    let operations = 0
    for (const item of Object.values(doc.paths)) operations += Object.keys(item).length
    expect(operations).toBe(endpoints.length)

    for (const section of API_CATALOGUE) {
      for (const ep of section.endpoints) {
        const op = doc.paths[ep.path]?.[ep.method.toLowerCase()]
        expect(op, `${ep.method} ${ep.path}`).toBeDefined()
        expect(op.operationId).toBe(ep.id)
        expect(op.tags).toEqual([section.title])
        expect(op["x-required-scope"]).toBe(ep.scope)
        expect(op.security).toEqual([{ bearerAuth: [] }])

        const responses = op.responses as Record<string, { content?: Record<string, { example?: unknown }> }>
        const success = responses[String(ep.responseStatus)]
        expect(success?.content?.["application/json"]?.example, ep.id).toBeDefined()
        expect(JSON.stringify(success), ep.id).not.toContain("{BASE_URL}")

        const parameters = op.parameters as { name: string; in: string; required: boolean }[]
        expect(parameters.map((p) => `${p.in}:${p.name}`).sort()).toEqual(
          ep.params.filter((p) => p.in !== "body").map((p) => `${p.in}:${p.name}`).sort()
        )
        for (const p of parameters.filter((x) => x.in === "path")) expect(p.required).toBe(true)

        const bodyParams = ep.params.filter((p) => p.in === "body")
        if (bodyParams.length === 0) {
          expect(op.requestBody, ep.id).toBeUndefined()
        } else {
          const schema = (op.requestBody as { content: Record<string, { schema: Record<string, unknown> }> }).content[
            "application/json"
          ].schema
          expect(Object.keys(schema.properties as object).sort()).toEqual(bodyParams.map((p) => p.name).sort())
          expect(schema.required ?? []).toEqual(bodyParams.filter((p) => p.required).map((p) => p.name))
        }
      }
    }
  })

  it("resolves every error $ref", () => {
    const refs = JSON.stringify(doc.paths).match(/#\/components\/responses\/[A-Za-z0-9]+/g) ?? []
    expect(refs.length).toBeGreaterThan(0)
    for (const ref of new Set(refs)) {
      expect(doc.components.responses[ref.split("/").pop()!], ref).toBeDefined()
    }
  })
})
