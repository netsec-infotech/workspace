import { prisma } from "@/lib/db"
import { handler, noContent, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { removeFromDisk } from "@/lib/storage-manager"
import { mediaScopeWhere } from "@/modules/shared/services/media-service"

type Ctx = { params: Promise<{ id: string }> }

export const DELETE = handler(async (_req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params

  const media = await prisma.media.findFirst({
    where: { id: numericParam(id, "Media"), ...mediaScopeWhere(workspaceId, Number(user.id)) },
  })
  if (!media) throw notFound("File not found.")

  // Delete from the disk the file was written to (Media::delete()).
  await removeFromDisk(media.disk, media.path)
  await prisma.media.delete({ where: { id: media.id } })
  return noContent()
})
