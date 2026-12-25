import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db, uniq } from "../helpers/db"

/**
 * Contact import / export / bulk organisation / segments / avatars / media —
 * the parity fixes from the shared-contacts audit, driven over the real
 * /api/app endpoints with a signed-in tenant plus a second tenant for isolation.
 */

interface Stats {
  created: number
  updated: number
  skipped: number
  errors?: { row: number; message: string }[]
}
interface ContactRow {
  id: number
  uuid: string
  phone_e164: string | null
  email: string | null
  first_name: string | null
  last_name: string | null
  country: string | null
  opt_in_whatsapp: boolean
  opt_in_sms: boolean
  opt_in_email: boolean
  tagPivots?: { tag: { name: string } }[]
  segmentPivots?: { segment: { id: number } }[]
}
interface SegmentRow {
  id: number
  name: string
  type: string
  contact_count: number
}

let a: TestTenant
let b: TestTenant
const P = (n: number) => `+1555${String(7000000 + n).padStart(7, "0")}`

beforeAll(async () => {
  a = await createTenant("import-a")
  b = await createTenant("import-b")
}, 60_000)

afterAll(async () => {
  await db.media.deleteMany({ where: { mediable_type: "workspace", mediable_id: { in: [a.workspaceId, b.workspaceId] } } })
  await a?.destroy()
  await b?.destroy()
})

async function contactByPhone(phone: string) {
  return db.contact.findFirst({ where: { workspace_id: a.workspaceId, phone_e164: phone } })
}

describe("CSV wizard chunks — POST /api/app/contacts/import-rows", () => {
  it("normalises phones, validates emails and defaults opt-ins from what the row carries", async () => {
    const res = await a.client.post<Stats>("/api/app/contacts/import-rows", {
      rows: [
        { "First Name": "Ada", Phone: "1 (555) 700-0001", "E-mail": "ADA@Example.com", Country: "gb" },
        { name: "Email Only", email: "only@example.com" },
        { name: "Bare digits", phone: "0015557000003" },
        { name: "No identifier" },
        { name: "Bad phone", phone: "12" },
      ],
    })
    expect(res.status, res.text).toBe(200)
    expect(res.body).toMatchObject({ created: 3, updated: 0, skipped: 2 })
    expect(res.body.errors).toHaveLength(2)
    expect(res.body.errors![0]).toEqual({ row: 4, message: expect.stringMatching(/phone|email/i) })

    const ada = await contactByPhone(P(1))
    expect(ada).toMatchObject({
      first_name: "Ada",
      email: "ada@example.com",
      country: "GB",
      opt_in_whatsapp: true,
      opt_in_sms: true,
      opt_in_email: true,
      source: "import",
    })
    const emailOnly = await db.contact.findFirst({
      where: { workspace_id: a.workspaceId, email: "only@example.com" },
    })
    expect(emailOnly).toMatchObject({ opt_in_whatsapp: false, opt_in_sms: false, opt_in_email: true })
    expect(await contactByPhone(P(3))).toMatchObject({ first_name: "Bare" })
  })

  it("dedupes on phone OR email and never nulls an existing name", async () => {
    const res = await a.client.post<Stats>("/api/app/contacts/import-rows", {
      rows: [
        { phone: P(1) }, // phone match, no name column
        { email: "only@example.com", phone: P(9), first_name: "Now" }, // email match gains a phone
      ],
    })
    expect(res.status, res.text).toBe(200)
    expect(res.body).toMatchObject({ created: 0, updated: 2 })
    expect(await contactByPhone(P(1))).toMatchObject({ first_name: "Ada", last_name: null })
    const merged = await db.contact.findFirst({
      where: { workspace_id: a.workspaceId, email: "only@example.com" },
    })
    expect(merged).toMatchObject({ phone_e164: P(9), first_name: "Now" })
    expect(await db.contact.count({ where: { workspace_id: a.workspaceId, email: "only@example.com" } })).toBe(1)
  })

  it("honours opt-in columns and per-row tags, plus tag_names / segment_ids for every row", async () => {
    const seg = await a.client.post<SegmentRow>("/api/app/segments", { name: uniq("imp-seg"), type: "static" })
    expect(seg.status).toBe(201)

    const res = await a.client.post<Stats>("/api/app/contacts/import-rows", {
      rows: [
        { phone: P(10), "Opt-in WhatsApp": "no", opt_in_sms: "1", tags: "vip; beta" },
        { phone: P(11) },
      ],
      tag_names: ["imported"],
      segment_ids: [seg.body.id],
    })
    expect(res.status, res.text).toBe(200)
    expect(res.body).toMatchObject({ created: 2 })

    const c10 = await db.contact.findFirst({
      where: { workspace_id: a.workspaceId, phone_e164: P(10) },
      include: { tagPivots: { include: { tag: true } }, segmentPivots: true },
    })
    expect(c10).toMatchObject({ opt_in_whatsapp: false, opt_in_sms: true })
    expect(c10!.tagPivots.map((p) => p.tag.name).sort()).toEqual(["beta", "imported", "vip"])
    expect(c10!.segmentPivots.map((p) => p.segment_id)).toEqual([seg.body.id])

    const fresh = await db.segment.findUnique({ where: { id: seg.body.id } })
    expect(fresh?.contact_count).toBe(2)
  })

  it("rejects a segment of another workspace or a dynamic one with 422", async () => {
    const foreign = await b.client.post<SegmentRow>("/api/app/segments", { name: uniq("b-seg"), type: "static" })
    const res = await a.client.post("/api/app/contacts/import-rows", {
      rows: [{ phone: P(12) }],
      segment_ids: [foreign.body.id],
    })
    expect(res.status).toBe(422)
    expect(await contactByPhone(P(12))).toBeNull()
  })

  it("caps a chunk at 500 rows", async () => {
    const res = await a.client.post("/api/app/contacts/import-rows", {
      rows: Array.from({ length: 501 }, (_, i) => ({ phone: P(100000 + i) })),
    })
    expect(res.status).toBe(422)
  })
})

describe("server-side CSV — POST /api/app/contacts/import", () => {
  async function upload(name: string, content: string | Uint8Array, type = "text/csv") {
    const form = new FormData()
    form.append("file", new Blob([content as BlobPart], { type }), name)
    const res = await a.client.raw("/api/app/contacts/import", { method: "POST", body: form })
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Stats & { message?: string } }
  }

  it("imports a BOM-prefixed, semicolon-delimited file with quoted cells", async () => {
    const csv = `﻿Name;Phone;Tags\n"Doe, Jane";${P(20)};"a,b"\nJohn Smith;${P(21)};\n`
    const res = await upload("list.csv", csv)
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    expect(res.body).toMatchObject({ created: 2, updated: 0, skipped: 0 })
    expect(await contactByPhone(P(20))).toMatchObject({ first_name: "Doe,", last_name: "Jane" })
    const john = await db.contact.findFirst({
      where: { workspace_id: a.workspaceId, phone_e164: P(21) },
      include: { tagPivots: true },
    })
    expect(john).toMatchObject({ first_name: "John", last_name: "Smith", opt_in_whatsapp: true })
    expect(john!.tagPivots).toHaveLength(0)
  })

  it("rejects non-CSV content, wrong extensions and empty files", async () => {
    expect((await upload("evil.csv", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 1, 2]))).status).toBe(422)
    expect((await upload("sheet.xlsx", "a,b", "application/octet-stream")).status).toBe(422)
    expect((await upload("empty.csv", "phone\n")).status).toBe(422)
  })
})

describe("bulk-import grid — POST /api/app/contacts/bulk", () => {
  it("imports rows with a phone and applies the row's tag / segment", async () => {
    const tag = await db.contactTag.create({ data: { workspace_id: a.workspaceId, name: uniq("grid-tag") } })
    const seg = await a.client.post<SegmentRow>("/api/app/segments", { name: uniq("grid-seg"), type: "static" })
    const res = await a.client.post<Stats>("/api/app/contacts/bulk", {
      rows: [
        { name: "Grid One", phone_e164: P(30), tag_id: tag.id, segment_id: seg.body.id },
        { name: "No phone" },
        { name: "Formatted", phone_e164: `+1 (555) 700-0031` },
      ],
    })
    expect(res.status, res.text).toBe(200)
    expect(res.body).toMatchObject({ created: 2, skipped: 0 })
    const one = await db.contact.findFirst({
      where: { workspace_id: a.workspaceId, phone_e164: P(30) },
      include: { tagPivots: true, segmentPivots: true },
    })
    expect(one).toMatchObject({ first_name: "Grid", last_name: "One", source: "import" })
    expect(one!.tagPivots.map((p) => p.tag_id)).toEqual([tag.id])
    expect(one!.segmentPivots.map((p) => p.segment_id)).toEqual([seg.body.id])
    expect(await contactByPhone(P(31))).toMatchObject({ first_name: "Formatted" })
  })

  it("422s when no row has a phone or a tag belongs to another workspace", async () => {
    expect((await a.client.post("/api/app/contacts/bulk", { rows: [{ name: "x" }] })).status).toBe(422)
    const bTag = await db.contactTag.create({ data: { workspace_id: b.workspaceId, name: uniq("b-tag") } })
    expect(
      (await a.client.post("/api/app/contacts/bulk", { rows: [{ phone_e164: P(32), tag_id: bTag.id }] })).status
    ).toBe(422)
    expect(await contactByPhone(P(32))).toBeNull()
  })
})

describe("upsert never wipes existing values", () => {
  it("POST /contacts with the same phone and blank fields keeps the stored name", async () => {
    await a.client.post("/api/app/contacts", { phone_e164: P(40), first_name: "Keep", email: "keep@example.com" })
    const res = await a.client.post<ContactRow>("/api/app/contacts", { phone_e164: P(40), first_name: "", email: "" })
    expect(res.status, res.text).toBe(201)
    expect(res.body).toMatchObject({ first_name: "Keep", email: "keep@example.com" })
    expect(await db.contact.count({ where: { workspace_id: a.workspaceId, phone_e164: P(40) } })).toBe(1)
  })

  it("PUT with a phone another contact owns is a 422, not a 500", async () => {
    const other = await a.client.post<ContactRow>("/api/app/contacts", { phone_e164: P(41) })
    const res = await a.client.put(`/api/app/contacts/${other.body.uuid}`, { phone_e164: P(40) })
    expect(res.status).toBe(422)
  })
})

describe("bulk tags / segments", () => {
  let uuids: string[]
  let seg: SegmentRow

  beforeAll(async () => {
    const rows = await db.contact.findMany({
      where: { workspace_id: a.workspaceId, phone_e164: { in: [P(1), P(20), P(21)] } },
      select: { uuid: true },
    })
    uuids = rows.map((r) => r.uuid)
    const res = await a.client.post<SegmentRow>("/api/app/segments", { name: uniq("bulk-seg"), type: "static" })
    seg = res.body
  })

  it("adds (creating) and removes tags", async () => {
    const add = await a.client.post<{ updated: number }>("/api/app/contacts/bulk-tags", {
      uuids,
      action: "add",
      tag_names: ["  Bulk-VIP ", "vip"],
    })
    expect(add.status, add.text).toBe(200)
    expect(add.body.updated).toBe(3)
    const tag = await db.contactTag.findFirst({ where: { workspace_id: a.workspaceId, name: "Bulk-VIP" } })
    expect(tag).not.toBeNull()
    expect(await db.contactTagPivot.count({ where: { tag_id: tag!.id } })).toBe(3)

    const remove = await a.client.post("/api/app/contacts/bulk-tags", {
      uuids: uuids.slice(0, 1),
      action: "remove",
      tag_names: ["Bulk-VIP", "does-not-exist"],
    })
    expect(remove.status).toBe(200)
    expect(await db.contactTagPivot.count({ where: { tag_id: tag!.id } })).toBe(2)
    expect(await db.contactTag.count({ where: { workspace_id: a.workspaceId, name: "does-not-exist" } })).toBe(0)
  })

  it("adds / removes static segment membership and recounts", async () => {
    const add = await a.client.post("/api/app/contacts/bulk-segments", { uuids, action: "add", segment_ids: [seg.id] })
    expect(add.status, add.text).toBe(200)
    expect((await db.segment.findUnique({ where: { id: seg.id } }))?.contact_count).toBe(3)

    const remove = await a.client.post("/api/app/contacts/bulk-segments", {
      uuids: uuids.slice(0, 2),
      action: "remove",
      segment_ids: [seg.id],
    })
    expect(remove.status).toBe(200)
    expect((await db.segment.findUnique({ where: { id: seg.id } }))?.contact_count).toBe(1)
  })

  it("rejects dynamic or foreign segments with 422", async () => {
    const dyn = await a.client.post<SegmentRow>("/api/app/segments", {
      name: uniq("dyn"),
      type: "dynamic",
      rules_json: { combinator: "AND", conditions: [] },
    })
    expect((await a.client.post("/api/app/contacts/bulk-segments", { uuids, action: "add", segment_ids: [dyn.body.id] })).status).toBe(422)
    const foreign = await b.client.post<SegmentRow>("/api/app/segments", { name: uniq("b-seg2"), type: "static" })
    expect((await a.client.post("/api/app/contacts/bulk-segments", { uuids, action: "add", segment_ids: [foreign.body.id] })).status).toBe(422)
  })

  it("another tenant's uuids resolve to nothing", async () => {
    const res = await b.client.post<{ updated: number }>("/api/app/contacts/bulk-tags", {
      uuids,
      action: "add",
      tag_names: ["stolen"],
    })
    expect(res.status).toBe(200)
    expect(res.body.updated).toBe(0)
    expect(await db.contactTag.count({ where: { workspace_id: a.workspaceId, name: "stolen" } })).toBe(0)
  })
})

describe("contact form tags / segments", () => {
  it("POST attaches tag_names + segment_ids without detaching, PUT syncs them", async () => {
    const seg = await a.client.post<SegmentRow>("/api/app/segments", { name: uniq("form-seg"), type: "static" })
    const created = await a.client.post<ContactRow>("/api/app/contacts", {
      phone_e164: P(50),
      tag_names: ["form-a", "form-b"],
      segment_ids: [seg.body.id],
    })
    expect(created.status, created.text).toBe(201)
    expect(created.body.tagPivots!.map((p) => p.tag.name).sort()).toEqual(["form-a", "form-b"])
    expect(created.body.segmentPivots!.map((p) => p.segment.id)).toEqual([seg.body.id])

    const updated = await a.client.put<ContactRow>(`/api/app/contacts/${created.body.uuid}`, {
      tag_names: ["form-b"],
      segment_ids: [],
    })
    expect(updated.status, updated.text).toBe(200)
    expect(updated.body.tagPivots!.map((p) => p.tag.name)).toEqual(["form-b"])
    expect(updated.body.segmentPivots).toEqual([])

    const untouched = await a.client.put<ContactRow>(`/api/app/contacts/${created.body.uuid}`, { first_name: "Z" })
    expect(untouched.body.tagPivots!.map((p) => p.tag.name)).toEqual(["form-b"])
  })
})

describe("export", () => {
  it("formats Created At as Y-m-d H:i:s and honours ?uuids", async () => {
    const one = await db.contact.findFirst({ where: { workspace_id: a.workspaceId, phone_e164: P(1) } })
    const res = await a.client.raw(`/api/app/contacts/export?uuids=${one!.uuid}`)
    expect(res.status).toBe(200)
    const lines = (await res.text()).trim().split("\n")
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain('"Created At"')
    expect(lines[1]).toContain(`"${P(1)}"`)
    expect(lines[1]).toMatch(/"\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}"$/)
  })
})

describe("segments", () => {
  it('a boolean rule with value "1" matches opted-IN contacts', async () => {
    const res = await a.client.post<SegmentRow>("/api/app/segments", {
      name: uniq("wa-on"),
      type: "dynamic",
      rules_json: { combinator: "AND", conditions: [{ field: "opt_in_whatsapp", operator: "=", value: "1" }] },
    })
    expect(res.status, res.text).toBe(201)
    const optedIn = await db.contact.count({ where: { workspace_id: a.workspaceId, deleted_at: null, opt_in_whatsapp: true } })
    expect(optedIn).toBeGreaterThan(0)
    expect(res.body.contact_count).toBe(optedIn)
  })

  it("rejects un-evaluable rules with 422 instead of 500", async () => {
    const bad = await a.client.post("/api/app/segments", {
      name: uniq("bad"),
      type: "dynamic",
      rules_json: { combinator: "AND", conditions: [{ field: "opt_in_sms", operator: "like", value: "y" }] },
    })
    expect(bad.status).toBe(422)
    const badDate = await a.client.post("/api/app/segments", {
      name: uniq("bad-date"),
      type: "dynamic",
      rules_json: { combinator: "AND", conditions: [{ field: "created_at", operator: ">", value: "soon" }] },
    })
    expect(badDate.status).toBe(422)
  })

  it("OR rules stay inside the workspace and type is immutable on update", async () => {
    const res = await a.client.post<SegmentRow>("/api/app/segments", {
      name: uniq("or"),
      type: "dynamic",
      rules_json: {
        combinator: "OR",
        conditions: [
          { field: "phone_e164", operator: "=", value: P(1) },
          { field: "phone_e164", operator: "=", value: P(20) },
        ],
      },
    })
    expect(res.status).toBe(201)
    expect(res.body.contact_count).toBe(2)
    // Same phones exist nowhere in tenant b — and b's contacts must not leak in.
    await b.client.post("/api/app/contacts", { phone_e164: P(1) })
    const re = await a.client.put<SegmentRow>(`/api/app/segments/${res.body.id}`, { type: "static", name: "renamed" })
    expect(re.status).toBe(200)
    expect(re.body.type).toBe("dynamic")
    expect(re.body.contact_count).toBe(2)
  })

  it("lists newest first", async () => {
    const list = await a.client.get<SegmentRow[]>("/api/app/segments")
    expect(list.status).toBe(200)
    const ids = list.body.map((s) => s.id)
    expect(ids).toEqual([...ids].sort((x, y) => y - x))
  })
})

describe("avatar", () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52])
  let uuid: string

  beforeAll(async () => {
    uuid = (await contactByPhone(P(1)))!.uuid
  })

  async function send(bytes: Uint8Array | string, name: string, type: string) {
    const form = new FormData()
    form.append("avatar", new Blob([bytes as BlobPart], { type }), name)
    return a.client.raw(`/api/app/contacts/${uuid}/avatar`, { method: "POST", body: form })
  }

  it("stores a real image, rejects markup claiming to be one, and removes", async () => {
    const ok = await send(PNG, "face.png", "image/png")
    expect(ok.status).toBe(200)
    const body = (await ok.json()) as { avatar: string; avatar_url: string }
    expect(body.avatar).toMatch(/contact-avatars\/.+\.png$/)
    expect(body.avatar_url).toContain(body.avatar)
    expect((await contactByPhone(P(1)))?.avatar).toBe(body.avatar)

    const evil = await send("<html><script>1</script></html>", "face.png", "image/png")
    expect(evil.status).toBe(422)

    const del = await a.client.raw(`/api/app/contacts/${uuid}/avatar`, { method: "DELETE" })
    expect(del.status).toBe(204)
    expect((await contactByPhone(P(1)))?.avatar).toBeNull()
  })

  it("is invisible to another tenant", async () => {
    const res = await b.client.raw(`/api/app/contacts/${uuid}/avatar`, { method: "DELETE" })
    expect(res.status).toBe(404)
  })
})

describe("media library", () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d])
  let id: number

  it("uploads by content, reports usage / quota and resolves URLs", async () => {
    const form = new FormData()
    form.append("file", new Blob([PNG], { type: "image/png" }), "pic.png")
    form.append("collection", "brand")
    const up = await a.client.raw("/api/app/media", { method: "POST", body: form })
    expect(up.status).toBe(201)
    const created = (await up.json()) as { id: number; url: string; collection: string; mime_type: string }
    expect(created.mime_type).toBe("image/png")
    expect(created.collection).toBe("brand")
    id = created.id

    const list = await a.client.get<{ data: { id: number; url: string }[]; used_bytes: number; quota_bytes: number }>("/api/app/media")
    expect(list.status).toBe(200)
    expect(list.body.data.some((f) => f.id === id)).toBe(true)
    expect(list.body.used_bytes).toBeGreaterThanOrEqual(PNG.byteLength)
    expect(list.body.quota_bytes).toBeGreaterThan(0)
  })

  it("rejects an html file disguised as an image", async () => {
    const form = new FormData()
    form.append("file", new Blob(["<!doctype html><script>1</script>"], { type: "image/png" }), "x.png")
    const res = await a.client.raw("/api/app/media", { method: "POST", body: form })
    expect(res.status).toBe(422)
  })

  it("accepts browser audio spellings (audio/x-wav)", async () => {
    const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20])
    const form = new FormData()
    form.append("file", new Blob([wav], { type: "audio/x-wav" }), "voice.wav")
    const res = await a.client.raw("/api/app/media", { method: "POST", body: form })
    expect(res.status).toBe(201)
    const body = (await res.json()) as { id: number; mime_type: string }
    expect(body.mime_type).toBe("audio/wav")
    expect((await a.client.raw(`/api/app/media/${body.id}`, { method: "DELETE" })).status).toBe(204)
  })

  it("other tenants cannot delete it; the owner can", async () => {
    expect((await b.client.raw(`/api/app/media/${id}`, { method: "DELETE" })).status).toBe(404)
    expect((await a.client.raw(`/api/app/media/${id}`, { method: "DELETE" })).status).toBe(204)
    expect(await db.media.findUnique({ where: { id } })).toBeNull()
  })
})
