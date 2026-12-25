import bcrypt from "bcryptjs"
import { db, uniq } from "./db"
import { Client } from "./http"

/**
 * Provisions a throwaway tenant (user + workspace + membership) so tests can
 * prove cross-workspace isolation against a *real* second tenant instead of
 * asserting on the seeded one.
 */

export interface TestTenant {
  userId: number
  workspaceId: number
  email: string
  password: string
  /** Signed-in HTTP client for this tenant. */
  client: Client
  destroy(): Promise<void>
}

const PASSWORD = "Test-Passw0rd!"

export async function createTenant(label = "tenant"): Promise<TestTenant> {
  const email = `${uniq(label)}@whatsmax.test`
  const password = await bcrypt.hash(PASSWORD, 10)

  const user = await db.user.create({
    data: {
      name: `Test ${label}`,
      email,
      password,
      role: "client",
      client_role: "administrator",
      status: "active",
      // The client area sits behind the `verified` gate (src/lib/session.ts).
      email_verified_at: new Date(),
    },
  })

  const workspace = await db.workspace.create({
    data: { name: `WS ${label}`, owner_id: user.id, default_locale: "en", currency_code: "USD" },
  })

  await db.workspaceUser.create({
    data: { workspace_id: workspace.id, user_id: user.id, role: "owner" },
  })
  await db.user.update({ where: { id: user.id }, data: { workspace_id: workspace.id } })

  const client = new Client()
  await client.login("web", email, PASSWORD)

  return {
    userId: user.id,
    workspaceId: workspace.id,
    email,
    password: PASSWORD,
    client,
    async destroy() {
      // Child rows first — most workspace-owned tables have no cascade to users.
      await db.$transaction([
        db.contactTagPivot.deleteMany({ where: { tag: { workspace_id: workspace.id } } }),
        db.segmentContact.deleteMany({ where: { segment: { workspace_id: workspace.id } } }),
        db.contactTag.deleteMany({ where: { workspace_id: workspace.id } }),
        db.segment.deleteMany({ where: { workspace_id: workspace.id } }),
        db.inboxLabel.deleteMany({ where: { workspace_id: workspace.id } }),
        db.contact.deleteMany({ where: { workspace_id: workspace.id } }),
        db.workspaceUser.deleteMany({ where: { workspace_id: workspace.id } }),
      ])
      await db.workspace.deleteMany({ where: { id: workspace.id } })
      await db.personalAccessToken.deleteMany({ where: { tokenable_id: user.id } })
      await db.user.deleteMany({ where: { id: user.id } })
    },
  }
}
