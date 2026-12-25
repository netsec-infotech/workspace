import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, noContent, notFound, forbidden, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { requireManager } from "../../_shared"

/**
 * Manage a single member (workspace_user row) of the active workspace.
 * Ports Client/TeamController::update()/destroy(): only the workspace owner or
 * an administrator may manage members, the owner's row is untouchable, and the
 * last administrator can neither be demoted nor removed.
 */

type Ctx = { params: Promise<{ id: string }> }

/**
 * TeamController@update: name, email (unique, ignoring self), optional
 * password (+ confirmation), role and status. Only `role` is required so the
 * original role-only callers keep working.
 */
const updateSchema = z
  .object({
    name: z.string().trim().min(1).max(255).optional(),
    email: z.string().email().max(255).optional(),
    password: z.string().min(8).max(255).nullable().optional(),
    password_confirmation: z.string().nullable().optional(),
    role: z.enum(["administrator", "staff", "member"]),
    status: z.enum(["active", "inactive"]).optional(),
  })
  .refine(
    (v) => !v.password || v.password_confirmation == null || v.password_confirmation === v.password,
    { message: "The password confirmation does not match.", path: ["password_confirmation"] }
  )

async function findMembership(workspaceId: number, id: string) {
  const membership = await prisma.workspaceUser.findFirst({
    where: { id: numericParam(id, "Team member"), workspace_id: workspaceId },
  })
  if (!membership) throw notFound("Member not found.")
  return membership
}

/**
 * TeamController's guard counts the client's administrators
 * (`users.client_role = 'administrator'`), which includes the owner: with an
 * owner plus one administrator, that administrator may be demoted or removed.
 * Without a client the workspace's owner + administrator memberships stand in.
 */
async function isLastAdministrator(workspaceId: number, clientId: number | null): Promise<boolean> {
  if (clientId) {
    const adminCount = await prisma.user.count({
      where: { client_id: clientId, client_role: "administrator" },
    })
    return adminCount <= 1
  }
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { owner_id: true },
  })
  const adminCount = await prisma.workspaceUser.count({
    where: { workspace_id: workspaceId, role: "administrator", user_id: { not: workspace?.owner_id ?? 0 } },
  })
  return adminCount + (workspace?.owner_id ? 1 : 0) <= 1
}

/** A member is an administrator when either role store says so. */
function isAdministrator(membershipRole: string, clientRole: string | null): boolean {
  return membershipRole === "administrator" || clientRole === "administrator"
}

/** PUT /api/app/team/members/[id] — edit a member (TeamController@update). */
export const PUT = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const workspace = await requireManager(user.id, workspaceId)
  const body = await parseBody(req, updateSchema)

  const membership = await findMembership(workspaceId, id)
  const member = await prisma.user.findUnique({
    where: { id: membership.user_id },
    select: { id: true, email: true, client_role: true },
  })
  if (!member) throw notFound("Member not found.")

  if (membership.user_id === workspace.owner_id && body.role !== membership.role) {
    return fail("The workspace owner's role cannot be changed.", 422)
  }

  // Last-administrator guard (mirrors TeamController's admin-count check).
  if (
    membership.user_id !== workspace.owner_id &&
    isAdministrator(membership.role, member.client_role) &&
    body.role !== "administrator" &&
    (await isLastAdministrator(workspaceId, user.client_id ?? null))
  ) {
    return fail("Cannot demote the last administrator.", 422)
  }

  const email = body.email?.toLowerCase().trim()
  if (email && email !== member.email) {
    const taken = await prisma.user.findFirst({
      where: { email, id: { not: member.id } },
      select: { id: true },
    })
    if (taken) {
      return fail("That email address is already in use.", 422, {
        errors: { email: ["That email address is already in use."] },
      })
    }
  }

  // Keep users.client_role in step with the membership role (both stores are read).
  const userData: Record<string, unknown> = {
    client_role: body.role === "administrator" ? "administrator" : "staff",
  }
  if (body.name !== undefined) userData.name = body.name
  if (email) userData.email = email
  if (body.status !== undefined) userData.status = body.status
  if (body.password) userData.password = await bcrypt.hash(body.password, 10)

  const [updated] = await prisma.$transaction([
    prisma.workspaceUser.update({
      where: { id: membership.id },
      data: { role: membership.user_id === workspace.owner_id ? membership.role : body.role },
      include: { user: { select: { id: true, name: true, email: true } } },
    }),
    prisma.user.update({
      where: { id: member.id },
      data: membership.user_id === workspace.owner_id ? { ...userData, client_role: undefined } : userData,
    }),
  ])
  const fresh = await prisma.user.findUniqueOrThrow({
    where: { id: member.id },
    select: { name: true, email: true, status: true, client_role: true },
  })

  return ok({
    id: updated.id,
    user_id: updated.user.id,
    name: fresh.name,
    email: fresh.email,
    role: updated.role,
    client_role: fresh.client_role ?? "staff",
    status: fresh.status,
    is_owner: updated.user.id === workspace.owner_id,
    created_at: updated.created_at.toISOString(),
  })
})

/** DELETE /api/app/team/members/[id] — remove a member from the workspace. */
export const DELETE = handler(async (_req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const workspace = await requireManager(user.id, workspaceId)

  const membership = await findMembership(workspaceId, id)

  if (membership.user_id === workspace.owner_id) {
    throw forbidden("The workspace owner cannot be removed.")
  }
  if (membership.user_id === user.id) {
    return fail("You cannot remove yourself.", 422)
  }
  const member = await prisma.user.findUnique({
    where: { id: membership.user_id },
    select: { client_role: true },
  })
  if (
    isAdministrator(membership.role, member?.client_role ?? null) &&
    (await isLastAdministrator(workspaceId, user.client_id ?? null))
  ) {
    return fail("Cannot remove the last administrator.", 422)
  }

  // Laravel deletes the user outright; the port keeps the account (it may belong
  // to other workspaces) but also drops the default-workspace pointer so the
  // removed member cannot land back here. Live sessions lose access at once:
  // getWorkspaceId() re-checks membership on every request.
  await prisma.$transaction([
    prisma.workspaceUser.delete({ where: { id: membership.id } }),
    prisma.user.updateMany({
      where: { id: membership.user_id, workspace_id: workspaceId },
      data: { workspace_id: null },
    }),
  ])
  return noContent()
})
