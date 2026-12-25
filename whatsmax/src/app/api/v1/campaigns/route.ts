import { randomUUID } from "crypto"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { ok, created } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { serializeCampaign } from "../_lib/resources"
import { pageParam, requestPath, resourceCollection } from "../_lib/pagination"
import { campaignCreateSchema } from "../_lib/schemas"
import { v1Handler, parseInput } from "../_lib/http"

/** GET /api/v1/campaigns — filterable by channel / status. */
export const GET = v1Handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "campaigns:read")
  const sp = new URL(req.url).searchParams
  const perPage = 25
  const page = pageParam(req)

  const where: Prisma.CampaignWhereInput = { workspace_id: workspaceId }
  const channel = sp.get("channel")
  if (channel) where.channel = channel as never
  const status = sp.get("status")
  if (status) where.status = status as never

  const [total, rows] = await Promise.all([
    prisma.campaign.count({ where }),
    prisma.campaign.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  return ok(resourceCollection(rows.map(serializeCampaign), { page, perPage, total, path: requestPath(req) }))
})

/** POST /api/v1/campaigns — create a draft. */
export const POST = v1Handler(async (req) => {
  const { workspaceId, user } = await requireBearer(req, "campaigns:write")
  guardDemo()
  const data = await parseInput(req, campaignCreateSchema)

  const campaign = await prisma.campaign.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      name: data.name,
      channel: data.channel as never,
      audience_type: (data.audience_type ?? "segment") as never,
      audience_ref: data.audience_ref ?? null,
      template_ref: (data.template_ref ?? undefined) as Prisma.InputJsonValue,
      payload_json: (data.payload_json ?? undefined) as Prisma.InputJsonValue,
      schedule_at: data.schedule_at ? new Date(data.schedule_at) : null,
      timezone: data.timezone ?? null,
      status: "draft",
      created_by: user.id,
    },
  })

  return created({ data: serializeCampaign(campaign) })
})
