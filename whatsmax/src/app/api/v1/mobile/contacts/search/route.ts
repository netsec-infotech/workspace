import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { isDemo, maskName, maskPhone, maskEmail } from "@/lib/demo"
import { avatarUrl } from "@/modules/shared/services/contact-service"
import { mobileHandler } from "../../../_lib/http"

/** GET /api/v1/mobile/contacts/search?q= — quick contact lookup (max 20). */
export const GET = mobileHandler(async (req) => {
  const { workspaceId } = await requireBearer(req)
  const q = new URL(req.url).searchParams.get("q") ?? ""
  const demo = isDemo()

  const contacts = await prisma.contact.findMany({
    where: {
      workspace_id: workspaceId,
      deleted_at: null,
      OR: [
        { first_name: { contains: q } },
        { last_name: { contains: q } },
        { phone_e164: { contains: q } },
        { email: { contains: q } },
      ],
    },
    orderBy: { first_name: "asc" },
    take: 20,
  })

  return ok({
    data: await Promise.all(
      contacts.map(async (c) => {
        const fullName = [c.first_name, c.last_name].filter(Boolean).join(" ").trim() || null
        return {
          id: c.id,
          name: demo ? maskName(fullName) : fullName,
          phone: demo ? maskPhone(c.phone_e164) : c.phone_e164,
          email: demo ? maskEmail(c.email) : c.email,
          avatar: demo ? null : await avatarUrl(c.avatar),
        }
      })
    ),
  })
})
