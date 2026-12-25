import { randomUUID } from "crypto"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, ok, created, fail, parseQuery } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { put, publicUrlOnDisk, diskName } from "@/lib/storage-manager"
import {
  MEDIA_MEDIABLE_TYPE,
  MEDIA_COLLECTION,
  MAX_MEDIA_BYTES,
} from "@/modules/developer/constants"
import {
  mediaScopeWhere,
  mediaUsedBytes,
  mediaQuotaBytes,
  resolveMediaMime,
  extForMediaMime,
} from "@/modules/shared/services/media-service"

/**
 * Workspace media library. Ports Client/MediaController: paginated listing
 * with storage usage, and quota-enforced uploads (plan limit `storage_gb`,
 * default 1 GB — mirrors MediaService::quotaBytes()).
 */

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(24),
})

export const GET = handler(async (req) => {
  const user = await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { page, perPage } = parseQuery(req, listSchema)

  // All collections, like MediaController::index (it never filters on collection).
  const where = mediaScopeWhere(workspaceId, Number(user.id))

  const [total, files, used, quota] = await Promise.all([
    prisma.media.count({ where }),
    prisma.media.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    mediaUsedBytes(workspaceId, Number(user.id)),
    mediaQuotaBytes(workspaceId),
  ])

  const data = await Promise.all(
    files.map(async (m) => ({
      id: m.id,
      filename: m.filename,
      mime_type: m.mime_type,
      size_bytes: m.size_bytes,
      // Resolve against the record's OWN disk (Media::url()), not the active one.
      url: await publicUrlOnDisk(m.disk, m.path),
      collection: m.collection,
      created_at: m.created_at.toISOString(),
    }))
  )

  return ok({
    data,
    total,
    page,
    perPage,
    lastPage: Math.max(1, Math.ceil(total / perPage)),
    used_bytes: used,
    quota_bytes: quota,
  })
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()

  const form = await req.formData()
  const file = form.get("file")
  if (!(file instanceof File)) {
    return fail("No file provided.", 422)
  }
  if (file.size === 0) {
    return fail("The uploaded file is empty.", 422)
  }
  if (file.size > MAX_MEDIA_BYTES) {
    return fail("The file may not be larger than 50 MB.", 422)
  }
  // Laravel: 'collection' => ['nullable', 'string', 'max:64'] (default library).
  const rawCollection = form.get("collection")
  const collection =
    typeof rawCollection === "string" && rawCollection.trim() !== ""
      ? rawCollection.trim()
      : MEDIA_COLLECTION
  if (collection.length > 64) {
    return fail("The collection may not be greater than 64 characters.", 422)
  }

  // Validate by CONTENT (magic bytes) — the browser-supplied file.type is
  // attacker-controlled. Mirrors the Laravel `mimes:` rule.
  const buffer = Buffer.from(await file.arrayBuffer())
  const mimeType = resolveMediaMime(buffer, file.type, file.name)
  if (!mimeType) {
    return fail("This file type is not allowed.", 422)
  }

  // Plan storage quota (mirrors MediaController::store → 422 on exceed).
  const [used, quota] = await Promise.all([
    mediaUsedBytes(workspaceId, Number(user.id)),
    mediaQuotaBytes(workspaceId),
  ])
  if (used + file.size > quota) {
    return fail("Storage quota exceeded.", 422, {
      used_bytes: used,
      quota_bytes: quota,
    })
  }

  // Extension from the sniffed type, never from the submitted filename.
  const ext = extForMediaMime(mimeType)
  const key = `uploads/media/${workspaceId}/${randomUUID()}${ext}`
  const stored = await put(key, buffer, mimeType)

  const media = await prisma.media.create({
    data: {
      mediable_type: MEDIA_MEDIABLE_TYPE,
      mediable_id: workspaceId,
      disk: await diskName(),
      path: stored.path,
      filename: file.name,
      mime_type: mimeType,
      size_bytes: file.size,
      collection,
    },
  })

  return created({
    id: media.id,
    filename: media.filename,
    mime_type: media.mime_type,
    size_bytes: media.size_bytes,
    url: stored.url,
    collection: media.collection,
    created_at: media.created_at.toISOString(),
  })
})
