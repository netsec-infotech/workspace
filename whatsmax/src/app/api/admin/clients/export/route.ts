import { prisma } from "@/lib/db"
import { handler } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"

function cell(v: string) {
  return `"${v.replace(/"/g, '""')}"`
}

/** Mirrors ClientController@export: honours `search`, leads with the ID column. */
export const GET = handler(async (req) => {
  await requirePermission("view_clients")

  const search = new URL(req.url).searchParams.get("search")?.trim()
  const clients = await prisma.client.findMany({
    where: search ? { OR: [{ name: { contains: search } }, { email: { contains: search } }] } : {},
    include: {
      subscriptions: {
        where: { status: "active" },
        include: { plan: { select: { name: true } } },
        orderBy: { id: "desc" },
        take: 1,
      },
    },
    orderBy: { name: "asc" },
  })

  const headers = ["ID", "Name", "Email", "Phone", "Status", "Plan", "Created At"]
  const lines = [headers.map(cell).join(",")]
  for (const c of clients) {
    lines.push(
      [
        c.id,
        c.name,
        c.email ?? "",
        c.phone ?? "",
        c.status,
        c.subscriptions[0]?.plan?.name ?? "",
        c.created_at.toISOString(),
      ]
        .map((v) => cell(String(v)))
        .join(",")
    )
  }
  const date = new Date().toISOString().slice(0, 10)
  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="clients-${date}.csv"`,
    },
  })
})
