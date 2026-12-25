import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { mobileHandler } from "../../_lib/http"

/** POST /api/v1/auth/logout — revoke the presenting token. */
export const POST = mobileHandler(async (req) => {
  const { tokenId } = await requireBearer(req)
  await prisma.personalAccessToken.deleteMany({ where: { id: tokenId } })
  return ok({ ok: true })
})
