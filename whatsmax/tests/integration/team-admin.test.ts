import { describe, it, expect, beforeAll, afterAll } from "vitest"
import bcrypt from "bcryptjs"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client } from "../helpers/http"
import { db, uniq, SEED } from "../helpers/db"

/**
 * Team management, workspace switching, API tokens and the admin RBAC guard.
 *
 * The membership checks matter twice over: they gate who can add users to a
 * workspace, and (via the admin panel) who can reach tenant data at all.
 */

let owner: TestTenant
let other: TestTenant
let admin: Client
const createdUserIds: number[] = []

beforeAll(async () => {
  owner = await createTenant("team-owner")
  other = await createTenant("team-other")
  admin = new Client()
  await admin.login("admin", SEED.admin.email, SEED.admin.password)
}, 60_000)

afterAll(async () => {
  if (createdUserIds.length) {
    await db.workspaceUser.deleteMany({ where: { user_id: { in: createdUserIds } } })
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } })
  }
  for (const t of [owner, other]) {
    if (!t) continue
    await db.invitation.deleteMany({ where: { invited_by: t.userId } })
    await db.personalAccessToken.deleteMany({ where: { tokenable_id: t.userId } })
  }
  await owner?.destroy()
  await other?.destroy()
})

describe("team members", () => {
  let memberEmail: string
  let memberUserId: number

  it("lists the team with the owner in it", async () => {
    const res = await owner.client.get<{ members?: Array<{ user_id: number }> } | Array<{ user_id: number }>>(
      "/api/app/team"
    )
    expect(res.status).toBe(200)
    const list = Array.isArray(res.body) ? res.body : (res.body.members ?? [])
    expect(list.some((m) => m.user_id === owner.userId)).toBe(true)
  })

  it("lets the owner add a member", async () => {
    memberEmail = `${uniq("member")}@whatsmax.test`
    const res = await owner.client.post<{ user_id: number; role: string }>("/api/app/team/members", {
      name: "New Member",
      email: memberEmail,
      password: "Str0ng-Passw0rd",
      role: "staff",
    })
    expect(res.status, res.text).toBe(201)
    expect(res.body.role).toBe("staff")
    memberUserId = res.body.user_id
    createdUserIds.push(memberUserId)

    const membership = await db.workspaceUser.findFirst({
      where: { workspace_id: owner.workspaceId, user_id: memberUserId },
    })
    expect(membership).toBeTruthy()
  })

  it("stores the member's password hashed", async () => {
    const row = await db.user.findUnique({ where: { id: memberUserId } })
    expect(row?.password).not.toBe("Str0ng-Passw0rd")
    expect(await bcrypt.compare("Str0ng-Passw0rd", row!.password)).toBe(true)
  })

  it("rejects a duplicate email with 422 and field errors", async () => {
    const res = await owner.client.post<{ errors: Record<string, string[]> }>(
      "/api/app/team/members",
      { name: "Dupe", email: memberEmail, password: "Str0ng-Passw0rd" }
    )
    expect(res.status).toBe(422)
    expect(res.body.errors).toHaveProperty("email")
  })

  it("rejects a weak password", async () => {
    const res = await owner.client.post("/api/app/team/members", {
      name: "Weak",
      email: `${uniq("weak")}@whatsmax.test`,
      password: "short",
    })
    expect(res.status).toBe(422)
  })

  it("rejects a blank name", async () => {
    const res = await owner.client.post("/api/app/team/members", {
      name: "   ",
      email: `${uniq("blank")}@whatsmax.test`,
      password: "Str0ng-Passw0rd",
    })
    expect(res.status).toBe(422)
  })

  it("rejects an unknown role", async () => {
    const res = await owner.client.post("/api/app/team/members", {
      name: "Role",
      email: `${uniq("role")}@whatsmax.test`,
      password: "Str0ng-Passw0rd",
      role: "superuser",
    })
    expect(res.status).toBe(422)
  })

  it("stops a plain member from adding more members", async () => {
    const memberClient = new Client()
    await memberClient.login("web", memberEmail, "Str0ng-Passw0rd")

    const res = await memberClient.post<{ message: string }>("/api/app/team/members", {
      name: "Escalation",
      email: `${uniq("esc")}@whatsmax.test`,
      password: "Str0ng-Passw0rd",
    })
    expect(res.status).toBe(403)
    expect(res.body.message).toMatch(/owner or an administrator/i)
    expect(await db.user.findFirst({ where: { name: "Escalation" } })).toBeNull()
  })

  it("stops a plain member from inviting anyone, let alone an administrator", async () => {
    const memberClient = new Client()
    await memberClient.login("web", memberEmail, "Str0ng-Passw0rd")

    const email = `${uniq("esc-invite")}@whatsmax.test`
    const res = await memberClient.post("/api/app/team/invite", { email, role: "administrator" })
    expect(res.status, res.text).toBe(403)
    expect(await db.invitation.findFirst({ where: { email } })).toBeNull()
  })

  it("hides the team (and its pending invitations) from a plain member", async () => {
    const memberClient = new Client()
    await memberClient.login("web", memberEmail, "Str0ng-Passw0rd")
    const res = await memberClient.get("/api/app/team")
    expect(res.status).toBe(403)
  })

  it("does not show the member to another workspace", async () => {
    const res = await other.client.get<{ members?: Array<{ user_id: number }> } | Array<{ user_id: number }>>(
      "/api/app/team"
    )
    const list = Array.isArray(res.body) ? res.body : (res.body.members ?? [])
    expect(list.some((m) => m.user_id === memberUserId)).toBe(false)
  })

  it("refuses to remove a member of another workspace", async () => {
    const membership = await db.workspaceUser.findFirst({
      where: { workspace_id: owner.workspaceId, user_id: memberUserId },
    })
    const res = await other.client.delete(`/api/app/team/members/${membership!.id}`)
    expect([403, 404]).toContain(res.status)
    expect(await db.workspaceUser.findUnique({ where: { id: membership!.id } })).toBeTruthy()
  })

  it("cuts off a removed member's live session immediately", async () => {
    // Sign in BEFORE the removal: the JWT keeps carrying the workspace id for
    // 30 days, so access has to be re-checked server-side on every request.
    const memberClient = new Client()
    await memberClient.login("web", memberEmail, "Str0ng-Passw0rd")
    expect((await memberClient.get("/api/app/contacts")).status).toBe(200)

    const membership = await db.workspaceUser.findFirst({
      where: { workspace_id: owner.workspaceId, user_id: memberUserId },
    })
    const removed = await owner.client.delete(`/api/app/team/members/${membership!.id}`)
    expect(removed.status, removed.text).toBe(204)

    expect((await memberClient.get("/api/app/contacts")).status).toBe(403)
    const row = await db.user.findUnique({ where: { id: memberUserId } })
    expect(row?.workspace_id, "default workspace pointer must be cleared").toBeNull()
  })
})

describe("invitations", () => {
  it("creates an invitation", async () => {
    const res = await owner.client.post<{ id?: number }>("/api/app/team/invite", {
      email: `${uniq("invitee")}@whatsmax.test`,
      role: "staff",
    })
    expect(res.status, res.text).toBeLessThan(300)
    // The token authenticates whoever presents it, so it travels by email only.
    expect(res.text).not.toMatch(/token|invite_url/i)
    const invite = await db.invitation.findFirst({ where: { invited_by: owner.userId } })
    expect(invite).toBeTruthy()
    expect(invite!.token.length).toBeGreaterThan(16)
    expect(invite!.expires_at.getTime()).toBeGreaterThan(Date.now())
  })

  it("never exposes pending invitation tokens in the team listing", async () => {
    const invite = await db.invitation.findFirst({ where: { invited_by: owner.userId } })
    const res = await owner.client.get("/api/app/team")
    expect(res.status).toBe(200)
    expect(res.text).not.toContain(invite!.token)
  })

  it("rejects an invalid email", async () => {
    const res = await owner.client.post("/api/app/team/invite", { email: "nope", role: "staff" })
    expect(res.status).toBe(422)
  })

  it("rejects the owner role", async () => {
    const res = await owner.client.post("/api/app/team/invite", {
      email: `${uniq("owner-invite")}@whatsmax.test`,
      role: "owner",
    })
    expect(res.status).toBe(422)
  })

  it("refuses to revoke another workspace's invitation", async () => {
    const invite = await db.invitation.findFirst({ where: { invited_by: owner.userId } })
    const res = await other.client.delete(`/api/app/team/invitations/${invite!.id}`)
    expect([403, 404]).toContain(res.status)
    expect(await db.invitation.findUnique({ where: { id: invite!.id } })).toBeTruthy()
  })
})

describe("workspaces", () => {
  it("lists only the caller's workspaces", async () => {
    const res = await owner.client.get<{ workspaces: Array<{ id: number; is_active: boolean }> }>(
      "/api/app/workspaces"
    )
    expect(res.status).toBe(200)
    const list = res.body.workspaces
    const ids = list.map((w) => w.id)
    expect(list.find((w) => w.id === owner.workspaceId)?.is_active).toBe(true)
    expect(ids).toContain(owner.workspaceId)
    expect(ids).not.toContain(other.workspaceId)
  })

  it("refuses to switch into a workspace the caller does not belong to", async () => {
    const res = await owner.client.post("/api/app/workspaces/switch", {
      workspace_id: other.workspaceId,
    })
    expect([403, 404, 422], `got ${res.status}: ${res.text}`).toContain(res.status)

    const row = await db.user.findUnique({ where: { id: owner.userId } })
    expect(row?.workspace_id, "active workspace must not change").toBe(owner.workspaceId)
  })

  it("ignores a forged workspace id pushed through the session update endpoint", async () => {
    // `useSession().update({ workspaceId })` posts straight to Auth.js, bypassing
    // /workspaces/switch — the JWT must not adopt a workspace the user cannot access.
    const marker = uniq("foreign-contact")
    const foreign = await db.contact.create({
      data: {
        uuid: crypto.randomUUID(),
        workspace_id: other.workspaceId,
        first_name: marker,
        email: `${marker}@whatsmax.test`,
      },
    })
    try {
      const csrf = await owner.client.get<{ csrfToken: string }>("/api/auth/csrf")
      await owner.client.post("/api/auth/session", {
        csrfToken: csrf.body.csrfToken,
        data: { workspaceId: other.workspaceId },
      })

      const session = await owner.client.get<{ user?: { workspaceId?: number } }>("/api/auth/session")
      expect(session.body.user?.workspaceId).toBe(owner.workspaceId)

      const contacts = await owner.client.get(`/api/app/contacts?search=${marker}`)
      expect(contacts.status).toBe(200)
      expect(contacts.text).not.toContain(marker)
    } finally {
      await db.contact.delete({ where: { id: foreign.id } })
    }
  })
})

describe("API tokens", () => {
  let tokenId: number
  let plain: string

  it("mints a token and returns the plaintext exactly once", async () => {
    const res = await owner.client.post<{ id: number; token?: string; plainTextToken?: string }>(
      "/api/app/api-tokens",
      { name: "CI token", abilities: [] }
    )
    expect(res.status, res.text).toBeLessThan(300)
    plain = (res.body.token ?? res.body.plainTextToken) as string
    expect(plain, "the plaintext token must be returned on create").toBeTruthy()
    expect(plain).toMatch(/^\d+\|/)
    tokenId = res.body.id
  })

  it("grants full access when no abilities are selected", async () => {
    const row = await db.personalAccessToken.findUnique({ where: { id: tokenId } })
    expect(JSON.parse(row!.abilities!)).toEqual(["*"])
  })

  it("rejects an ability that is not on the documented list", async () => {
    const res = await owner.client.post("/api/app/api-tokens", {
      name: "Bad scope",
      abilities: ["billing:drain"],
    })
    expect(res.status).toBe(422)
  })

  it("stores only the hash, never the plaintext", async () => {
    const row = await db.personalAccessToken.findUnique({ where: { id: tokenId } })
    expect(row?.token).toMatch(/^[0-9a-f]{64}$/)
    expect(row!.token).not.toContain(plain.split("|")[1])
  })

  it("does not return the plaintext when listing", async () => {
    const res = await owner.client.get("/api/app/api-tokens")
    expect(res.status).toBe(200)
    expect(res.text).not.toContain(plain.split("|")[1])
  })

  it("hides tokens from another tenant and refuses revocation", async () => {
    const list = await other.client.get<Array<{ id: number }>>("/api/app/api-tokens")
    const ids = (Array.isArray(list.body) ? list.body : []).map((t) => t.id)
    expect(ids).not.toContain(tokenId)

    const res = await other.client.delete(`/api/app/api-tokens/${tokenId}`)
    expect([403, 404]).toContain(res.status)
    expect(await db.personalAccessToken.findUnique({ where: { id: tokenId } })).toBeTruthy()
  })

  it("revokes its own token", async () => {
    const res = await owner.client.delete(`/api/app/api-tokens/${tokenId}`)
    expect([200, 204]).toContain(res.status)
    expect(await db.personalAccessToken.findUnique({ where: { id: tokenId } })).toBeNull()
  })
})

describe("admin RBAC", () => {
  it("lets a super-admin reach a permission-gated endpoint", async () => {
    expect((await admin.get("/api/admin/clients")).status).toBe(200)
    expect((await admin.get("/api/admin/roles")).status).toBe(200)
  })

  it("rejects an anonymous caller on every admin endpoint sampled", async () => {
    const anon = new Client()
    for (const path of [
      "/api/admin/clients",
      "/api/admin/roles",
      "/api/admin/plans",
      "/api/admin/settings",
      "/api/admin/license",
    ]) {
      expect((await anon.get(path)).status, path).toBe(401)
    }
  })

  it("rejects a tenant session on every admin endpoint sampled", async () => {
    for (const path of ["/api/admin/clients", "/api/admin/roles", "/api/admin/plans"]) {
      expect((await owner.client.get(path)).status, path).toBe(401)
    }
  })

  // The limited-role permission sweep lives in tests/integration/admin-rbac.test.ts.
})
