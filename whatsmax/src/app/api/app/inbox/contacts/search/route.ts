import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, ok, parseQuery } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { isDemo, maskContact } from "@/lib/demo"
import { publicUrl } from "@/lib/storage-manager"

/**
 * Contact search for the new-conversation modal — port of
 * InboxController@contactSearch (name / phone / email match).
 */

const querySchema = z.object({ q: z.string().optional() })

export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { q } = parseQuery(req, querySchema)

  const where: Prisma.ContactWhereInput = { workspace_id: workspaceId, deleted_at: null }
  if (q) {
    where.OR = [
      { first_name: { contains: q } },
      { last_name: { contains: q } },
      { phone_e164: { contains: q } },
      { email: { contains: q } },
    ]
  }

  const contacts = await prisma.contact.findMany({
    where,
    include: { tagPivots: { include: { tag: true } } },
    orderBy: { created_at: "desc" },
    take: 20,
  })

  const results = await Promise.all(
    contacts.map(async (c) => {
      const avatarUrl = c.avatar
        ? /^https?:\/\//i.test(c.avatar)
          ? c.avatar
          : await publicUrl(c.avatar)
        : null
      return {
        ...maskContact({
          id: c.id,
          uuid: c.uuid,
          first_name: c.first_name,
          last_name: c.last_name,
          phone_e164: c.phone_e164,
          email: c.email,
          country: c.country,
          avatar: c.avatar,
        }),
        tags: c.tagPivots.map((p) => p.tag),
        avatar_url: isDemo() ? null : avatarUrl,
      }
    })
  )

  return ok(results)
})
