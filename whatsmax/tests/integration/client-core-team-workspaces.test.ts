import { describe, it, expect, beforeAll, afterAll } from "vitest"
import bcrypt from "bcryptjs"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client } from "../helpers/http"
import { db, uniq } from "../helpers/db"

/**
 * Team member editing (TeamController@update), invitation listing by client,
 * workspace create/switch semantics (WorkspaceController@store/@switch),
 * onboarding progress and the audit-log administrator gate.
 */

let owner: TestTenant
let clientId: number
const createdUserIds: number[] = []
const createdWorkspaceIds: number[] = []

beforeAll(async () => {
  owner = await createTenant("core-owner")
  const client = await db.client.create({
    data: { name: "Core Org", status: "active", base_currency: "USD" },
  })
  clientId = client.id
  await db.user.update({
    where: { id: owner.userId },
    data: { client_id: clientId, locale: "fr", display_currency: "USD" },
  })
  await db.workspace.update({ where: { id: owner.workspaceId }, data: { client_id: clientId } })
}, 60_000)

afterAll(async () => {
  await db.invitation.deleteMany({ where: { client_id: clientId } })
  await db.onboardingStep.deleteMany({ where: { user_id: { in: [owner.userId, ...createdUserIds] } } })
  await db.auditLog.deleteMany({ where: { client_id: clientId } })
  if (createdUserIds.length) {
    await db.workspaceUser.deleteMany({ where: { user_id: { in: createdUserIds } } })
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } })
  }
  if (createdWorkspaceIds.length) {
    await db.workspaceUser.deleteMany({ where: { workspace_id: { in: createdWorkspaceIds } } })
    await db.workspace.deleteMany({ where: { id: { in: createdWorkspaceIds } } })
  }
  await owner?.destroy()
  await db.client.deleteMany({ where: { id: clientId } })
})

describe("team member edit", () => {
  let membershipId: number
  let memberId: number
  const memberEmail = `${uniq("edit-member")}@whatsmax.test`

  it("adds a member with a confirmed password and a status", async () => {
    const res = await owner.client.post<{ id: number; user_id: number; status: string; client_role: string }>(
      "/api/app/team/members",
      {
        name: "Edit Me",
        email: memberEmail,
        password: "Str0ng-Passw0rd",
        password_confirmation: "Str0ng-Passw0rd",
        role: "staff",
        status: "active",
      }
    )
    expect(res.status, res.text).toBe(201)
    membershipId = res.body.id
    memberId = res.body.user_id
    createdUserIds.push(memberId)
    expect(res.body.status).toBe("active")
    expect(res.body.client_role).toBe("staff")
  })

  it("rejects a mismatched password confirmation", async () => {
    const res = await owner.client.post("/api/app/team/members", {
      name: "Mismatch",
      email: `${uniq("mismatch")}@whatsmax.test`,
      password: "Str0ng-Passw0rd",
      password_confirmation: "different",
    })
    expect(res.status).toBe(422)
  })

  it("updates name, email, role, status and password in one call", async () => {
    const newEmail = `${uniq("edited")}@whatsmax.test`
    const res = await owner.client.put<{ role: string; status: string; email: string; client_role: string }>(
      `/api/app/team/members/${membershipId}`,
      {
        name: "Edited Name",
        email: newEmail,
        role: "administrator",
        status: "inactive",
        password: "N3w-Passw0rd!",
        password_confirmation: "N3w-Passw0rd!",
      }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.role).toBe("administrator")
    expect(res.body.status).toBe("inactive")
    expect(res.body.email).toBe(newEmail)
    expect(res.body.client_role).toBe("administrator")

    const row = await db.user.findUnique({ where: { id: memberId } })
    expect(row?.name).toBe("Edited Name")
    expect(row?.status).toBe("inactive")
    expect(row?.client_role, "users.client_role stays in sync with the membership role").toBe("administrator")
    expect(await bcrypt.compare("N3w-Passw0rd!", row!.password)).toBe(true)
  })

  it("keeps the role-only contract working", async () => {
    const res = await owner.client.put<{ role: string }>(`/api/app/team/members/${membershipId}`, {
      role: "staff",
    })
    expect(res.status, res.text).toBe(200)
    expect(res.body.role).toBe("staff")
    const row = await db.user.findUnique({ where: { id: memberId } })
    expect(row?.client_role).toBe("staff")
  })

  it("rejects an email already used by another account", async () => {
    const res = await owner.client.put<{ errors: Record<string, string[]> }>(
      `/api/app/team/members/${membershipId}`,
      { role: "staff", email: owner.email }
    )
    expect(res.status).toBe(422)
    expect(res.body.errors).toHaveProperty("email")
  })

  it("lists members with status and pending invitations of the whole client", async () => {
    const inviteEmail = `${uniq("client-invite")}@whatsmax.test`
    const invite = await owner.client.post("/api/app/team/invite", { email: inviteEmail, role: "staff" })
    expect(invite.status, invite.text).toBe(201)

    const res = await owner.client.get<{
      members: Array<{ user_id: number; status: string }>
      invitations: Array<{ email: string }>
    }>("/api/app/team")
    expect(res.status).toBe(200)
    expect(res.body.members.find((m) => m.user_id === memberId)?.status).toBe("inactive")
    expect(res.body.invitations.some((i) => i.email === inviteEmail)).toBe(true)

    const row = await db.invitation.findFirst({ where: { email: inviteEmail } })
    expect(row?.client_id).toBe(clientId)
  })
})

describe("workspaces", () => {
  let newWorkspaceId: number

  it("creates a workspace inheriting locale/currency and auto-switches to it", async () => {
    const res = await owner.client.post<{ id: number; is_active: boolean }>("/api/app/workspaces", {
      name: "Second WS",
    })
    expect(res.status, res.text).toBe(201)
    newWorkspaceId = res.body.id
    createdWorkspaceIds.push(newWorkspaceId)
    expect(res.body.is_active).toBe(true)

    const ws = await db.workspace.findUnique({ where: { id: newWorkspaceId } })
    expect(ws?.default_locale).toBe("fr")
    expect(ws?.currency_code).toBe("USD")
    expect(ws?.owner_id).toBe(owner.userId)
    const user = await db.user.findUnique({ where: { id: owner.userId } })
    expect(user?.workspace_id, "WorkspaceController@store sets users.workspace_id").toBe(newWorkspaceId)
  })

  it("lists owned workspaces even without a membership row", async () => {
    await db.workspaceUser.deleteMany({ where: { workspace_id: newWorkspaceId, user_id: owner.userId } })
    const res = await owner.client.get<{ workspaces: Array<{ id: number; is_owner: boolean; role: string }> }>(
      "/api/app/workspaces"
    )
    expect(res.status).toBe(200)
    const row = res.body.workspaces.find((w) => w.id === newWorkspaceId)
    expect(row?.is_owner).toBe(true)
    expect(row?.role).toBe("owner")
  })

  it("switches back to the original workspace", async () => {
    const res = await owner.client.post<{ workspaceId: number }>("/api/app/workspaces/switch", {
      workspace_id: owner.workspaceId,
    })
    expect(res.status, res.text).toBe(200)
    expect(res.body.workspaceId).toBe(owner.workspaceId)
  })

  it("refuses to switch into a workspace the user cannot access", async () => {
    const other = await createTenant("core-other")
    try {
      const res = await owner.client.post("/api/app/workspaces/switch", { workspace_id: other.workspaceId })
      expect(res.status).toBe(403)
    } finally {
      await other.destroy()
    }
  })
})

describe("onboarding", () => {
  it("reports all seven steps with auto-detected completion", async () => {
    const res = await owner.client.get<{
      progress: { steps: Array<{ key: string; completed: boolean }>; total: number; done: number; percent: number }
    }>("/api/app/onboarding")
    expect(res.status, res.text).toBe(200)
    expect(res.body.progress.total).toBe(7)
    expect(res.body.progress.steps.map((s) => s.key)).toContain("train_first_chatbot")
    // The test tenant is verified, so verify_email is detected and persisted.
    expect(res.body.progress.steps.find((s) => s.key === "verify_email")?.completed).toBe(true)
    const persisted = await db.onboardingStep.findUnique({
      where: { user_id_step: { user_id: owner.userId, step: "verify_email" } },
    })
    expect(persisted?.completed, "auto-detected completions are persisted").toBe(true)
  })

  it("marks a step complete manually and refuses unknown steps", async () => {
    const ok = await owner.client.post<{ ok: boolean }>("/api/app/onboarding", { step: "train_first_chatbot" })
    expect(ok.status, ok.text).toBe(200)
    expect(ok.body.ok).toBe(true)
    const bad = await owner.client.post("/api/app/onboarding", { step: "become_rich" })
    expect(bad.status).toBe(422)
  })
})

describe("audit log authorisation", () => {
  let staffClient: Client
  let staffId: number

  beforeAll(async () => {
    const email = `${uniq("audit-staff")}@whatsmax.test`
    const row = await db.user.create({
      data: {
        name: "Audit Staff",
        email,
        password: await bcrypt.hash("Str0ng-Passw0rd", 10),
        role: "client",
        client_role: "staff",
        status: "active",
        client_id: clientId,
        workspace_id: owner.workspaceId,
        email_verified_at: new Date(),
      },
    })
    staffId = row.id
    createdUserIds.push(staffId)
    await db.workspaceUser.create({ data: { workspace_id: owner.workspaceId, user_id: staffId, role: "member" } })
    staffClient = new Client()
    await staffClient.login("web", email, "Str0ng-Passw0rd")
  })

  it("lets an administrator export the audit log as CSV", async () => {
    const res = await owner.client.get("/api/app/reports/exports/audit-log")
    expect(res.status, res.text).toBe(200)
    expect(res.headers.get("content-type")).toMatch(/csv/)
  })

  it("forbids staff from exporting the audit log", async () => {
    const res = await staffClient.get("/api/app/reports/exports/audit-log")
    expect(res.status).toBe(403)
  })

  it("shows the audit-log page to administrators and a gate to staff", async () => {
    const adminPage = await owner.client.raw("/app/audit-log")
    expect(adminPage.status).toBe(200)
    // The client i18n provider inlines the whole message bundle, so every
    // string exists in the HTML — assert the rendered gate markup instead.
    const html = await adminPage.text()
    expect(html).toMatch(/data-slot="table"|<table/)

    const staffPage = await staffClient.raw("/app/audit-log")
    expect(staffPage.status).toBe(200)
    // Staff get the empty-state gate, so no results table is rendered.
    expect(await staffPage.text()).not.toMatch(/data-slot="table"|<table/)
  })
})
