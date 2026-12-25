import { PrismaClient } from "@prisma/client"

/**
 * Shared Prisma client for the integration/smoke suites plus helpers that
 * resolve the seeded demo tenant (prisma/seed.ts) instead of hard-coding ids.
 *
 * These suites need a database seeded WITH sample data, which is not what a
 * production install gets — `npm run db:seed` creates only a super-admin, on a
 * generated password, unless `SEED_DEMO_DATA=true`. Seed the test database with:
 *
 *   SEED_DEMO_DATA=true \
 *   SEED_ADMIN_EMAIL=admin@spagreen.net SEED_ADMIN_PASSWORD=12345678 \
 *   npm run db:seed
 *
 * Override the expected credentials here with the same SEED_ADMIN_* /
 * CLIENT_SEED_* variables if you seeded different ones.
 */
export const db = new PrismaClient()

export const SEED = {
  admin: {
    email: process.env.SEED_ADMIN_EMAIL || "admin@spagreen.net",
    password: process.env.SEED_ADMIN_PASSWORD || "12345678",
  },
  client: {
    email: process.env.CLIENT_SEED_EMAIL || "client@spagreen.net",
    password: process.env.CLIENT_SEED_PASSWORD || "12345678",
  },
} as const

export async function seededUser() {
  const user = await db.user.findUnique({ where: { email: SEED.client.email } })
  if (!user) throw new Error(`Seed user ${SEED.client.email} missing — run \`npm run db:seed\`.`)
  return user
}

export async function seededAdmin() {
  const admin = await db.adminUser.findUnique({ where: { email: SEED.admin.email } })
  if (!admin) throw new Error(`Seed admin ${SEED.admin.email} missing — run \`npm run db:seed\`.`)
  return admin
}

export async function seededWorkspaceId(): Promise<number> {
  const user = await seededUser()
  if (user.workspace_id) return user.workspace_id
  const membership = await db.workspaceUser.findFirst({
    where: { user_id: user.id },
    orderBy: { id: "asc" },
  })
  if (!membership) throw new Error("Seed user has no workspace — run `npm run db:seed`.")
  return membership.workspace_id
}

/** Unique suffix so parallel/repeated runs never collide on unique columns. */
let counter = 0
export function uniq(prefix = "test"): string {
  counter += 1
  return `${prefix}-${process.pid}-${counter}-${Math.floor(performance.now())}`
}
