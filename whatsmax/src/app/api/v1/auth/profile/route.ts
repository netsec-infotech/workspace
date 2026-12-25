import { createHash } from "crypto"
import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { put, remove } from "@/lib/storage-manager"
import { sniffFileKind } from "@/modules/shared/services/media-service"
import { userPayload } from "../../_lib/mobile"
import { mobileHandler, readInput, inputBoolean, validationError } from "../../_lib/http"

/** Laravel: `image|mimes:jpg,jpeg,png,webp|max:5120` (KB). */
const MAX_AVATAR_BYTES = 5120 * 1024
const AVATAR_TYPES: Record<string, { mime: string; ext: string }> = {
  jpeg: { mime: "image/jpeg", ext: "jpg" },
  png: { mime: "image/png", ext: "png" },
  webp: { mime: "image/webp", ext: "webp" },
}

/**
 * POST /api/v1/auth/profile — update the agent's display name and/or avatar.
 * Mirrors MobileAuthController@updateProfile: multipart `name` (sometimes|
 * required|string|max:255), `avatar` (image file, ≤ 5 MB), `remove_avatar`
 * (boolean). The Flutter app always posts multipart; JSON is accepted too.
 */
export const POST = mobileHandler(async (req) => {
  const { user } = await requireBearer(req)
  guardDemo()
  const input = await readInput(req)

  const errors: Record<string, string[]> = {}

  // name: sometimes|required|string|max:255
  let name: string | null = null
  if ("name" in input) {
    const raw = input.name
    if (typeof raw !== "string" || raw.trim() === "") errors.name = ["The name field is required."]
    else if (raw.trim().length > 255) {
      errors.name = ["The name field must not be greater than 255 characters."]
    } else name = raw.trim()
  }

  // remove_avatar: nullable|boolean
  const rawRemove = input.remove_avatar
  if (
    rawRemove !== undefined &&
    rawRemove !== null &&
    rawRemove !== "" &&
    ![true, false, 0, 1, "0", "1", "true", "false"].includes(rawRemove as never)
  ) {
    errors.remove_avatar = ["The remove avatar field must be true or false."]
  }

  // avatar: nullable|file|image|mimes:jpg,jpeg,png,webp|max:5120
  let avatar: { buffer: Buffer; mime: string; ext: string } | null = null
  const rawAvatar = input.avatar
  if (rawAvatar instanceof File && rawAvatar.size > 0) {
    if (rawAvatar.size > MAX_AVATAR_BYTES) {
      errors.avatar = ["The avatar field must not be greater than 5120 kilobytes."]
    } else {
      const buffer = Buffer.from(await rawAvatar.arrayBuffer())
      // Sniff the bytes — the declared type is client-supplied.
      const kind = sniffFileKind(buffer)
      const type = kind ? AVATAR_TYPES[kind] : undefined
      if (!type) {
        errors.avatar = [
          "The avatar field must be an image.",
          "The avatar field must be a file of type: jpg, jpeg, png, webp.",
        ]
      } else avatar = { buffer, ...type }
    }
  } else if (rawAvatar !== undefined && rawAvatar !== null && rawAvatar !== "" && !(rawAvatar instanceof File)) {
    errors.avatar = ["The avatar field must be a file."]
  }

  if (Object.keys(errors).length) throw validationError(errors)

  const data: { name?: string; avatar?: string | null } = {}
  if (name !== null) data.name = name

  if (avatar) {
    // `avatars/{hashName}` on the active storage backend (prefix applied by put()).
    const hash = createHash("sha256").update(avatar.buffer).update(String(Date.now())).digest("hex")
    const stored = await put(`avatars/${hash.slice(0, 40)}.${avatar.ext}`, avatar.buffer, avatar.mime)
    data.avatar = stored.path
  } else if (inputBoolean(rawRemove)) {
    data.avatar = null
  }

  const previousAvatar = user.avatar
  const updated = Object.keys(data).length
    ? await prisma.user.update({ where: { id: user.id }, data })
    : user

  // Housekeeping Laravel skips: drop the replaced/removed stored file (never an external URL).
  if (
    "avatar" in data &&
    previousAvatar &&
    previousAvatar !== data.avatar &&
    !/^https?:\/\//.test(previousAvatar)
  ) {
    await remove(previousAvatar).catch(() => {})
  }

  const workspace = updated.workspace_id
    ? await prisma.workspace.findUnique({
        where: { id: updated.workspace_id },
        select: { id: true, name: true },
      })
    : null
  return ok(await userPayload(updated, workspace))
})
