import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, created, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { requireManager } from "../_shared"
import { attachUserToClientWorkspaces } from "@/modules/shared/services/workspaces"

/**
 * Direct team-member creation (no invitation flow). Ports
 * Client/TeamController::store(): owner/administrator callers create a User
 * with a password and attach them to the active workspace; duplicate emails
 * are rejected with a 422.
 */

const createSchema = z
  .object({
    name: z.string().trim().min(1).max(255),
    email: z.string().email().max(255),
    password: z.string().min(8).max(255),
    // Laravel: 'confirmed'. Optional so existing API callers keep working.
    password_confirmation: z.string().optional(),
    role: z.enum(["administrator", "staff", "member"]).default("staff"),
    status: z.enum(["active", "inactive"]).default("active"),
  })
  .refine((v) => v.password_confirmation === undefined || v.password_confirmation === v.password, {
    message: "The password confirmation does not match.",
    path: ["password_confirmation"],
  })

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  await requireManager(user.id, workspaceId)

  const body = await parseBody(req, createSchema)
  const email = body.email.toLowerCase().trim()

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return fail("This email is already registered.", 422, {
      errors: { email: ["This email is already registered."] },
    })
  }

  const hash = await bcrypt.hash(body.password, 10)

  const membership = await prisma.$transaction(async (tx) => {
    const member = await tx.user.create({
      data: {
        name: body.name,
        email,
        password: hash,
        role: "client",
        client_id: user.client_id,
        client_role: body.role === "administrator" ? "administrator" : "staff",
        status: body.status,
        workspace_id: workspaceId,
      },
    })
    return tx.workspaceUser.create({
      data: { workspace_id: workspaceId, user_id: member.id, role: body.role },
      include: { user: { select: { id: true, name: true, email: true } } },
    })
  })

  // User::saved → ClientWorkspaceService: a client user joins every workspace
  // of the client, not only the active one.
  await attachUserToClientWorkspaces(membership.user.id, user.client_id ?? null)

  return created({
    id: membership.id,
    user_id: membership.user.id,
    name: membership.user.name,
    email: membership.user.email,
    role: membership.role,
    client_role: body.role === "administrator" ? "administrator" : "staff",
    status: body.status,
    is_owner: false,
    created_at: membership.created_at.toISOString(),
  })
})
