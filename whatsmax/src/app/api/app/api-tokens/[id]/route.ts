import { prisma } from "@/lib/db"
import { handler, noContent, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { TOKENABLE_TYPE } from "@/modules/developer/constants"

type Ctx = { params: Promise<{ id: string }> }

export const DELETE = handler(async (_req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const { id } = await ctx.params

  const token = await prisma.personalAccessToken.findFirst({
    where: {
      id: numericParam(id, "API token"),
      tokenable_type: TOKENABLE_TYPE,
      tokenable_id: user.id,
    },
  })
  if (!token) throw notFound("Token not found.")

  await prisma.personalAccessToken.delete({ where: { id: token.id } })
  return noContent()
})
