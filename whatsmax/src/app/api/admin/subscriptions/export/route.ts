import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseQuery } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"

/**
 * GET /api/admin/subscriptions/export — CSV download of subscriptions, honouring
 * the same status/gateway filters as the list. Port of SubscriptionController::export.
 */
const querySchema = z.object({
  status: z.string().optional(),
  gateway: z.string().optional(),
})

function cell(v: string): string {
  return `"${v.replace(/"/g, '""')}"`
}

function csvDate(d: Date | null): string {
  return d ? d.toISOString().slice(0, 10) : ""
}

export const GET = handler(async (req) => {
  await requirePermission("view_subscriptions")

  const q = parseQuery(req, querySchema)
  const where: Prisma.SubscriptionWhereInput = {}
  if (q.status) where.status = q.status
  if (q.gateway) where.gateway = q.gateway

  const headers = [
    "ID",
    "User",
    "Email",
    "Plan",
    "Status",
    "Gateway",
    "Starts At",
    "Ends At",
    "Created At",
  ]
  const lines = [headers.map(cell).join(",")]

  // Chunk to avoid loading every row at once (mirrors the Laravel chunk(200)).
  const PAGE = 200
  let cursor: number | undefined
  for (;;) {
    const rows = await prisma.subscription.findMany({
      where,
      include: {
        user: { select: { name: true, email: true } },
        plan: { select: { name: true } },
      },
      orderBy: { id: "desc" },
      take: PAGE,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    })
    if (rows.length === 0) break
    for (const s of rows) {
      lines.push(
        [
          String(s.id),
          s.user?.name ?? "",
          s.user?.email ?? "",
          s.plan?.name ?? "",
          s.status,
          s.gateway,
          csvDate(s.starts_at),
          csvDate(s.ends_at),
          csvDate(s.created_at),
        ]
          .map(cell)
          .join(",")
      )
    }
    if (rows.length < PAGE) break
    cursor = rows[rows.length - 1].id
  }

  const stamp = new Date()
    .toISOString()
    .replace(/[-:T]/g, "")
    .slice(0, 15)
  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="subscriptions_${stamp}.csv"`,
    },
  })
})
