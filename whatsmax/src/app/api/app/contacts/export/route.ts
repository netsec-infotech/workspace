import { prisma } from "@/lib/db"
import { handler } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { maskName, maskPhone, maskEmail, isDemo } from "@/lib/demo"
import type { Prisma } from "@prisma/client"
import { segmentContactWhere } from "@/modules/shared/services/segment-service"

/** Carbon::toDateTimeString() — "Y-m-d H:i:s" (UTC, the app timezone). */
function dateTimeString(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ")
}

function csvCell(v: string) {
  return `"${v.replace(/"/g, '""')}"`
}

export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const url = new URL(req.url)
  const search = url.searchParams.get("search") || undefined
  const tag = url.searchParams.get("tag") || undefined
  const uuids = url.searchParams.get("uuids")?.split(",").filter(Boolean)
  const segmentId = Number(url.searchParams.get("segment")) || undefined

  const where: Prisma.ContactWhereInput = { workspace_id: workspaceId, deleted_at: null }
  if (uuids?.length) where.uuid = { in: uuids }
  if (search) {
    where.OR = [
      { first_name: { contains: search } },
      { last_name: { contains: search } },
      { phone_e164: { contains: search } },
      { email: { contains: search } },
    ]
  }
  if (tag) where.tagPivots = { some: { tag: { name: tag } } }
  if (segmentId) {
    const segment = await prisma.segment.findFirst({
      where: { id: segmentId, workspace_id: workspaceId },
    })
    where.AND = segment ? [segmentContactWhere(segment)] : [{ id: -1 }]
  }

  const contacts = await prisma.contact.findMany({
    where,
    include: { tagPivots: { include: { tag: true } } },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
  })

  const demo = isDemo()
  const headers = [
    "First Name",
    "Last Name",
    "Phone",
    "Email",
    "Tags",
    "Opt-in WhatsApp",
    "Opt-in SMS",
    "Opt-in Email",
    "Created At",
  ]
  const lines = [headers.map(csvCell).join(",")]
  for (const c of contacts) {
    lines.push(
      [
        demo ? maskName(c.first_name) : c.first_name ?? "",
        demo ? maskName(c.last_name) : c.last_name ?? "",
        demo ? maskPhone(c.phone_e164) : c.phone_e164 ?? "",
        demo ? maskEmail(c.email) : c.email ?? "",
        c.tagPivots.map((p) => p.tag.name).join(", "),
        c.opt_in_whatsapp ? "yes" : "no",
        c.opt_in_sms ? "yes" : "no",
        c.opt_in_email ? "yes" : "no",
        dateTimeString(c.created_at),
      ]
        .map((v) => csvCell(String(v)))
        .join(",")
    )
  }

  const csv = lines.join("\n")
  const date = new Date().toISOString().slice(0, 10)
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="contacts-${date}.csv"`,
    },
  })
})
