import { randomUUID } from "crypto"
import { prisma } from "@/lib/db"
import { handler, ok, fail, noContent } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { put, remove, publicUrl } from "@/lib/storage-manager"
import { resolveAvatarImage } from "@/modules/shared/services/media-service"

/**
 * Profile photo upload/removal for the signed-in user. Same rules as the
 * contact avatar endpoint (jpg/png/webp/gif, max 2 MB, bytes sniffed rather
 * than trusting the browser's Content-Type); stored under user-avatars/ on the
 * active storage backend. Externally-sourced avatars (social login URLs) are
 * left in place on the record until they are replaced.
 */

const MAX_AVATAR_BYTES = 2 * 1024 * 1024

async function avatarUrl(avatar: string | null): Promise<string | null> {
  if (!avatar) return null
  if (avatar.startsWith("http")) return avatar
  return publicUrl(avatar)
}

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()

  const form = await req.formData()
  const file = form.get("avatar")
  if (!(file instanceof File) || file.size === 0) {
    return fail("A profile photo is required.", 422, {
      errors: { avatar: ["A profile photo is required."] },
    })
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return fail("The profile photo may not be larger than 2 MB.", 422, {
      errors: { avatar: ["The profile photo may not be larger than 2 MB."] },
    })
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const image = resolveAvatarImage(buffer)
  if (!image) {
    return fail("The profile photo must be a jpg, png, webp or gif image.", 422, {
      errors: { avatar: ["The profile photo must be a jpg, png, webp or gif image."] },
    })
  }

  // Drop the previous stored file; external URLs have nothing to delete.
  if (user.avatar && !user.avatar.startsWith("http")) {
    await remove(user.avatar).catch(() => {})
  }

  const stored = await put(`user-avatars/${randomUUID()}.${image.ext}`, buffer, image.mime)

  await prisma.user.update({ where: { id: user.id }, data: { avatar: stored.path } })

  return ok({ avatar: stored.path, avatar_url: await avatarUrl(stored.path) })
})

export const DELETE = handler(async () => {
  const user = await requireUser()
  guardDemo()

  if (user.avatar && !user.avatar.startsWith("http")) {
    await remove(user.avatar).catch(() => {})
  }

  await prisma.user.update({ where: { id: user.id }, data: { avatar: null } })
  return noContent()
})
