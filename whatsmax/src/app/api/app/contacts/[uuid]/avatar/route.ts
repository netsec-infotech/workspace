import { randomUUID } from "crypto"
import { prisma } from "@/lib/db"
import { handler, ok, fail, noContent, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { put, remove } from "@/lib/storage-manager"
import { avatarUrl } from "@/modules/shared/services/contact-service"
import { resolveAvatarImage } from "@/modules/shared/services/media-service"

/**
 * Contact avatar upload/removal. Ports ContactController::uploadAvatar() and
 * ::deleteAvatar() (ContactController.php:163-193): jpg/png/webp/gif up to
 * 2 MB, stored under contact-avatars/ on the active storage backend; the old
 * stored (non-http) avatar is deleted first. External profile-pic URLs pass
 * through untouched.
 */

type Ctx = { params: Promise<{ uuid: string }> }

const MAX_AVATAR_BYTES = 2 * 1024 * 1024 // Laravel: max:2048 (KB)

async function findContact(workspaceId: number, uuid: string) {
  const contact = await prisma.contact.findFirst({
    where: { uuid, workspace_id: workspaceId, deleted_at: null },
  })
  if (!contact) throw notFound("Contact not found.")
  return contact
}

export const POST = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const contact = await findContact(workspaceId, uuid)

  const form = await req.formData()
  const file = form.get("avatar")
  if (!(file instanceof File) || file.size === 0) {
    return fail("An avatar image is required.", 422, {
      errors: { avatar: ["An avatar image is required."] },
    })
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return fail("The avatar may not be larger than 2 MB.", 422, {
      errors: { avatar: ["The avatar may not be larger than 2 MB."] },
    })
  }
  // Sniff the bytes — file.type is browser-supplied (Laravel `image|mimes:` sniffs too).
  const buffer = Buffer.from(await file.arrayBuffer())
  const image = resolveAvatarImage(buffer)
  if (!image) {
    return fail("The avatar must be a jpg, png, webp or gif image.", 422, {
      errors: { avatar: ["The avatar must be a jpg, png, webp or gif image."] },
    })
  }

  // Delete the old stored avatar if it's not an external URL.
  if (contact.avatar && !contact.avatar.startsWith("http")) {
    await remove(contact.avatar)
  }

  const stored = await put(`contact-avatars/${randomUUID()}.${image.ext}`, buffer, image.mime)

  await prisma.contact.update({
    where: { id: contact.id },
    data: { avatar: stored.path },
  })

  return ok({ avatar: stored.path, avatar_url: await avatarUrl(stored.path) })
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const contact = await findContact(workspaceId, uuid)

  if (contact.avatar && !contact.avatar.startsWith("http")) {
    await remove(contact.avatar)
  }

  await prisma.contact.update({ where: { id: contact.id }, data: { avatar: null } })
  return noContent()
})
