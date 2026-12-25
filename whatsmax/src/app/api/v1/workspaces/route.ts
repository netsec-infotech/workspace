import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { iso } from "../_lib/resources"
import { v1Handler } from "../_lib/http"

/** GET /api/v1/workspaces — the workspaces the token's user can access. */
export const GET = v1Handler(async (req) => {
  const { user } = await requireBearer(req)

  const [owned, memberships] = await Promise.all([
    prisma.workspace.findMany({ where: { owner_id: user.id } }),
    prisma.workspaceUser.findMany({
      where: { user_id: user.id },
      include: { workspace: true },
    }),
  ])

  const map = new Map<number, { id: number; name: string; currency_code: string | null; created_at: string | null }>()
  for (const w of owned) {
    map.set(w.id, { id: w.id, name: w.name, currency_code: w.currency_code, created_at: iso(w.created_at) })
  }
  for (const m of memberships) {
    const w = m.workspace
    if (!map.has(w.id)) {
      map.set(w.id, { id: w.id, name: w.name, currency_code: w.currency_code, created_at: iso(w.created_at) })
    }
  }

  return ok({ data: [...map.values()] })
})
