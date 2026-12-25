import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { listAccessibleWorkspaces } from "@/modules/shared/services/workspaces"

/**
 * The current user's workspaces: those owned plus those joined via
 * workspace_user membership (User::accessibleWorkspaces). Mirrors
 * Client/WorkspaceController.
 */

export const GET = handler(async () => {
  const user = await requireUser()
  const activeId = await getWorkspaceId()

  const rows = await listAccessibleWorkspaces(user.id)
  const workspaces = rows.map((w) => ({
    id: w.id,
    name: w.name,
    role: w.role,
    is_owner: w.is_owner,
    is_active: w.id === activeId,
    created_at: w.created_at.toISOString(),
  }))

  return ok({ workspaces, activeId })
})

const createSchema = z.object({
  name: z.string().trim().min(1).max(255),
})

/**
 * WorkspaceController@store: the new workspace inherits the creator's locale
 * and display currency, the creator becomes owner + member, and it becomes the
 * active workspace (users.workspace_id; the client then updates the session
 * JWT and lands on the dashboard).
 */
export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const body = await parseBody(req, createSchema)

  const workspace = await prisma.workspace.create({
    data: {
      name: body.name,
      owner_id: user.id,
      client_id: user.client_id ?? null,
      default_locale: user.locale ?? "en",
      currency_code: user.display_currency ?? null,
      members: {
        create: { user_id: user.id, role: "owner" },
      },
    },
    select: { id: true, name: true, owner_id: true, created_at: true },
  })

  await prisma.user.update({ where: { id: user.id }, data: { workspace_id: workspace.id } })

  return created({
    id: workspace.id,
    name: workspace.name,
    role: "owner",
    is_owner: true,
    is_active: true,
    created_at: workspace.created_at.toISOString(),
  })
})
