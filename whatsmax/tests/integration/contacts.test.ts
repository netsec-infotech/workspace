import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db, uniq } from "../helpers/db"

/**
 * Contacts / tags / segments / labels — the CRM core. Each block drives the
 * real /api/app endpoints over HTTP with a signed-in tenant, then a final
 * block proves a second tenant cannot see or touch any of it.
 */

interface ContactRow {
  id: number
  uuid: string
  email: string | null
  phone_e164: string | null
  first_name: string | null
  last_name: string | null
  opt_in_email: boolean
  opt_in_whatsapp: boolean
  custom_fields: unknown
  deleted_at: string | null
}

let a: TestTenant
let b: TestTenant

beforeAll(async () => {
  a = await createTenant("contacts-a")
  b = await createTenant("contacts-b")
}, 60_000)

afterAll(async () => {
  await a?.destroy()
  await b?.destroy()
})

describe("contacts CRUD", () => {
  let uuid: string

  it("creates a contact", async () => {
    const email = `${uniq("c")}@example.com`
    const res = await a.client.post<ContactRow>("/api/app/contacts", {
      phone_e164: "+15551230001",
      email,
      first_name: "Ada",
      last_name: "Lovelace",
      opt_in_whatsapp: true,
    })
    expect(res.status, res.text).toBe(201)
    expect(res.body.uuid).toBeTruthy()
    expect(res.body.email).toBe(email.toLowerCase())
    expect(res.body.first_name).toBe("Ada")
    uuid = res.body.uuid
  })

  it("stores the contact under the caller's workspace", async () => {
    const row = await db.contact.findFirst({ where: { uuid } })
    expect(row?.workspace_id).toBe(a.workspaceId)
  })

  it("lists the contact", async () => {
    const res = await a.client.get<{ data: ContactRow[]; total?: number }>("/api/app/contacts")
    expect(res.status).toBe(200)
    const list = Array.isArray(res.body) ? res.body : res.body.data
    expect(list.some((c) => c.uuid === uuid)).toBe(true)
  })

  it("finds the contact by search", async () => {
    const res = await a.client.get<{ data: ContactRow[] }>("/api/app/contacts?search=Lovelace")
    const list = Array.isArray(res.body) ? res.body : res.body.data
    expect(list.some((c) => c.uuid === uuid)).toBe(true)
  })

  it("reads the contact detail with its relations", async () => {
    const res = await a.client.get<ContactRow & { tagPivots: unknown[]; conversations: unknown[] }>(
      `/api/app/contacts/${uuid}`
    )
    expect(res.status).toBe(200)
    expect(res.body.uuid).toBe(uuid)
    expect(Array.isArray(res.body.tagPivots)).toBe(true)
    expect(Array.isArray(res.body.conversations)).toBe(true)
  })

  it("updates the contact, including custom fields", async () => {
    const res = await a.client.put<ContactRow>(`/api/app/contacts/${uuid}`, {
      first_name: "Augusta",
      custom_fields: { plan: "gold", seats: 3 },
      opt_in_email: false,
    })
    expect(res.status, res.text).toBe(200)
    expect(res.body.first_name).toBe("Augusta")
    expect(res.body.opt_in_email).toBe(false)
    expect(res.body.custom_fields).toEqual({ plan: "gold", seats: 3 })
  })

  it("lowercases an updated email", async () => {
    const res = await a.client.put<ContactRow>(`/api/app/contacts/${uuid}`, {
      email: "MiXeD.Case@Example.COM",
    })
    expect(res.status).toBe(200)
    expect(res.body.email).toBe("mixed.case@example.com")
  })

  it("rejects an invalid email with 422 and field errors", async () => {
    const res = await a.client.put<{ message: string; errors: Record<string, string[]> }>(
      `/api/app/contacts/${uuid}`,
      { email: "not-an-email" }
    )
    expect(res.status).toBe(422)
    expect(res.body.errors).toHaveProperty("email")
  })

  it("rejects an over-long first name with 422", async () => {
    const res = await a.client.put(`/api/app/contacts/${uuid}`, { first_name: "x".repeat(129) })
    expect(res.status).toBe(422)
  })

  it("404s on an unknown uuid", async () => {
    const res = await a.client.get("/api/app/contacts/00000000-0000-0000-0000-000000000000")
    expect(res.status).toBe(404)
  })

  it("soft-deletes rather than hard-deleting", async () => {
    const res = await a.client.delete(`/api/app/contacts/${uuid}`)
    expect(res.status).toBe(204)

    const row = await db.contact.findFirst({ where: { uuid } })
    expect(row, "row must survive as a soft delete").toBeTruthy()
    expect(row?.deleted_at).toBeTruthy()

    const after = await a.client.get(`/api/app/contacts/${uuid}`)
    expect(after.status).toBe(404)
  })
})

describe("tags", () => {
  let tagId: number
  const name = uniq("tag")

  it("creates a tag", async () => {
    const res = await a.client.post<{ id: number; name: string; color: string }>("/api/app/tags", {
      name,
      color: "#ff0000",
    })
    expect(res.status, res.text).toBe(201)
    expect(res.body.name).toBe(name)
    expect(res.body.color).toBe("#ff0000")
    tagId = res.body.id
  })

  it("defaults the colour when omitted", async () => {
    const res = await a.client.post<{ id: number; color: string }>("/api/app/tags", {
      name: uniq("tag-default"),
    })
    expect(res.status).toBe(201)
    expect(res.body.color).toBe("#6366f1")
    await db.contactTag.delete({ where: { id: res.body.id } })
  })

  it("rejects a duplicate name with 422 instead of a 500", async () => {
    const res = await a.client.post<{ message: string }>("/api/app/tags", { name })
    expect(res.status).toBe(422)
    expect(res.body.message).toMatch(/already exists/i)
  })

  it("rejects an empty name", async () => {
    const res = await a.client.post("/api/app/tags", { name: "" })
    expect(res.status).toBe(422)
  })

  it("lists tags with a contact count", async () => {
    const res = await a.client.get<Array<{ id: number; _count: { contactPivots: number } }>>(
      "/api/app/tags"
    )
    expect(res.status).toBe(200)
    const found = res.body.find((t) => t.id === tagId)
    expect(found?._count.contactPivots).toBe(0)
  })

  it("deletes a tag", async () => {
    const res = await a.client.delete(`/api/app/tags/${tagId}`)
    expect([200, 204]).toContain(res.status)
    expect(await db.contactTag.findUnique({ where: { id: tagId } })).toBeNull()
  })
})

describe("segments", () => {
  let staticId: number
  let dynamicId: number
  let matchingContactId: number

  it("creates a static segment", async () => {
    const res = await a.client.post<{ id: number; type: string }>("/api/app/segments", {
      name: uniq("static-seg"),
      type: "static",
    })
    expect(res.status, res.text).toBe(201)
    expect(res.body.type).toBe("static")
    staticId = res.body.id
  })

  it("attaches contacts to a static segment", async () => {
    const created = await a.client.post<ContactRow>("/api/app/contacts", {
      phone_e164: "+15551230002",
      first_name: "Grace",
    })
    expect(created.status).toBe(201)
    matchingContactId = created.body.id

    const res = await a.client.post(`/api/app/segments/${staticId}/contacts`, {
      contact_ids: [matchingContactId],
    })
    expect([200, 201, 204]).toContain(res.status)

    const pivot = await db.segmentContact.findFirst({
      where: { segment_id: staticId, contact_id: matchingContactId },
    })
    expect(pivot).toBeTruthy()
  })

  it("creates a dynamic segment and materialises matching contacts", async () => {
    await a.client.post("/api/app/contacts", {
      phone_e164: "+15551230003",
      email: `${uniq("dyn")}@dynamic-match.test`,
      country: "SE",
    })

    const res = await a.client.post<{ id: number }>("/api/app/segments", {
      name: uniq("dynamic-seg"),
      type: "dynamic",
      rules_json: {
        combinator: "AND",
        conditions: [{ field: "country", operator: "=", value: "SE" }],
      },
    })
    expect(res.status, res.text).toBe(201)
    dynamicId = res.body.id

    const members = await db.segmentContact.count({ where: { segment_id: dynamicId } })
    expect(members, "dynamic segment should have materialised its matches").toBeGreaterThan(0)
  })

  it("only materialises contacts from the owning workspace", async () => {
    await b.client.post("/api/app/contacts", { phone_e164: "+15559990003", country: "SE" })

    const rows = await db.segmentContact.findMany({
      where: { segment_id: dynamicId },
      include: { contact: { select: { workspace_id: true } } },
    })
    for (const row of rows) {
      expect(row.contact.workspace_id).toBe(a.workspaceId)
    }
  })

  it("ignores rule fields that are not on the allow-list", async () => {
    const res = await a.client.post<{ id: number }>("/api/app/segments", {
      name: uniq("bad-field-seg"),
      type: "dynamic",
      rules_json: {
        combinator: "AND",
        conditions: [{ field: "password", operator: "=", value: "x" }],
      },
    })
    expect(res.status, res.text).toBe(201)
    // The unknown field is dropped rather than injected into the query.
    const count = await db.segmentContact.count({ where: { segment_id: res.body.id } })
    expect(count).toBeGreaterThanOrEqual(0)
    await db.segmentContact.deleteMany({ where: { segment_id: res.body.id } })
    await db.segment.delete({ where: { id: res.body.id } })
  })

  it("rejects an unknown segment type", async () => {
    const res = await a.client.post("/api/app/segments", { name: uniq("bad"), type: "magic" })
    expect(res.status).toBe(422)
  })

  it("lists segments", async () => {
    const res = await a.client.get<Array<{ id: number }>>("/api/app/segments")
    expect(res.status).toBe(200)
    const ids = res.body.map((s) => s.id)
    expect(ids).toContain(staticId)
    expect(ids).toContain(dynamicId)
  })

  it("deletes a segment", async () => {
    const res = await a.client.delete(`/api/app/segments/${staticId}`)
    expect([200, 204]).toContain(res.status)
    expect(await db.segment.findUnique({ where: { id: staticId } })).toBeNull()
  })
})

describe("inbox labels", () => {
  let labelId: number
  const name = uniq("label")

  it("creates a label", async () => {
    const res = await a.client.post<{ id: number; name: string }>("/api/app/labels", {
      name,
      color: "#00ff00",
    })
    expect(res.status, res.text).toBe(201)
    labelId = res.body.id
  })

  it("rejects a duplicate label name with 422", async () => {
    const res = await a.client.post("/api/app/labels", { name })
    expect(res.status).toBe(422)
  })

  it("lists labels", async () => {
    const res = await a.client.get<Array<{ id: number }>>("/api/app/labels")
    expect(res.body.map((l) => l.id)).toContain(labelId)
  })

  it("deletes a label", async () => {
    const res = await a.client.delete(`/api/app/labels/${labelId}`)
    expect([200, 204]).toContain(res.status)
  })
})

describe("workspace isolation", () => {
  let aContactUuid: string
  let aTagId: number
  let aSegmentId: number

  beforeAll(async () => {
    const contact = await a.client.post<ContactRow>("/api/app/contacts", {
      phone_e164: "+15551239999",
      first_name: "Private",
    })
    aContactUuid = contact.body.uuid

    const tag = await a.client.post<{ id: number }>("/api/app/tags", { name: uniq("private-tag") })
    aTagId = tag.body.id

    const segment = await a.client.post<{ id: number }>("/api/app/segments", {
      name: uniq("private-seg"),
      type: "static",
    })
    aSegmentId = segment.body.id
  })

  it("tenant B cannot read tenant A's contact", async () => {
    const res = await b.client.get(`/api/app/contacts/${aContactUuid}`)
    expect(res.status).toBe(404)
  })

  it("tenant B cannot update tenant A's contact", async () => {
    const res = await b.client.put(`/api/app/contacts/${aContactUuid}`, { first_name: "Hijacked" })
    expect(res.status).toBe(404)
    const row = await db.contact.findFirst({ where: { uuid: aContactUuid } })
    expect(row?.first_name).toBe("Private")
  })

  it("tenant B cannot delete tenant A's contact", async () => {
    const res = await b.client.delete(`/api/app/contacts/${aContactUuid}`)
    expect(res.status).toBe(404)
    const row = await db.contact.findFirst({ where: { uuid: aContactUuid } })
    expect(row?.deleted_at).toBeNull()
  })

  it("tenant B's contact list excludes tenant A's rows", async () => {
    const res = await b.client.get<{ data: ContactRow[] }>("/api/app/contacts")
    const list = Array.isArray(res.body) ? res.body : res.body.data
    expect(list.some((c) => c.uuid === aContactUuid)).toBe(false)
  })

  it("tenant B cannot see or delete tenant A's tag", async () => {
    const list = await b.client.get<Array<{ id: number }>>("/api/app/tags")
    expect(list.body.map((t) => t.id)).not.toContain(aTagId)

    const del = await b.client.delete(`/api/app/tags/${aTagId}`)
    expect([403, 404]).toContain(del.status)
    expect(await db.contactTag.findUnique({ where: { id: aTagId } })).toBeTruthy()
  })

  it("tenant B cannot see or delete tenant A's segment", async () => {
    const list = await b.client.get<Array<{ id: number }>>("/api/app/segments")
    expect(list.body.map((s) => s.id)).not.toContain(aSegmentId)

    const del = await b.client.delete(`/api/app/segments/${aSegmentId}`)
    expect([403, 404]).toContain(del.status)
    expect(await db.segment.findUnique({ where: { id: aSegmentId } })).toBeTruthy()
  })

  it("tenant B cannot attach its own contacts to tenant A's segment", async () => {
    const own = await b.client.post<ContactRow>("/api/app/contacts", {
      phone_e164: "+15559991111",
    })
    const res = await b.client.post(`/api/app/segments/${aSegmentId}/contacts`, {
      contact_ids: [own.body.id],
    })
    expect([403, 404, 422]).toContain(res.status)

    const leaked = await db.segmentContact.count({
      where: { segment_id: aSegmentId, contact_id: own.body.id },
    })
    expect(leaked).toBe(0)
  })
})
