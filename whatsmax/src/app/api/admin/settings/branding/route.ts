import { randomUUID } from "node:crypto"
import { prisma } from "@/lib/db"
import { handler, ok, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { put, remove, diskName, publicUrl } from "@/lib/storage-manager"
import { assertAllowedUpload } from "@/lib/upload-safety"
import { resetBrandingCache } from "@/lib/branding"

/**
 * Branding assets (logo + favicon) — port of SystemSettingsController's
 * uploadLogo/deleteLogo/uploadFavicon/deleteFavicon.
 *
 * The stored path and the disk it lives on are two SystemSetting rows, matching
 * the Laravel keys (`app_logo_path` / `app_logo_disk`), so an install can move
 * between local and S3 without stranding the old file.
 *
 *   POST   ?kind=logo|favicon   multipart body, field name matches `kind`
 *   DELETE ?kind=logo|favicon
 */

type Kind = "logo" | "favicon"

const KINDS: Record<Kind, { pathKey: string; diskKey: string; maxKb: number; mimes: string[] }> = {
  logo: {
    pathKey: "app_logo_path",
    diskKey: "app_logo_disk",
    maxKb: 2048,
    // No SVG: branding assets are served from the application's own origin, and
    // an SVG can carry script. Raster formats only.
    mimes: ["image/png", "image/jpeg", "image/gif", "image/webp"],
  },
  favicon: {
    pathKey: "app_favicon_path",
    diskKey: "app_favicon_disk",
    maxKb: 512,
    mimes: [
      "image/png",
      "image/jpeg",
      "image/gif",
      "image/webp",
      "image/x-icon",
      "image/vnd.microsoft.icon",
    ],
  },
}

function parseKind(req: Request): Kind | null {
  const kind = new URL(req.url).searchParams.get("kind")
  return kind === "logo" || kind === "favicon" ? kind : null
}

async function setSetting(key: string, value: string): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key },
    create: { key, value, is_secret: false, group: "general" },
    update: { value },
  })
}

/** Delete the currently stored asset, if any, so uploads never leak files. */
async function deleteStored(kind: Kind): Promise<void> {
  const { pathKey, diskKey } = KINDS[kind]
  const row = await prisma.systemSetting.findUnique({ where: { key: pathKey } })
  if (row?.value) {
    await remove(row.value).catch(() => {
      /* best-effort: a missing object must not block the replacement */
    })
  }
  await prisma.systemSetting.deleteMany({ where: { key: { in: [pathKey, diskKey] } } })
}

export const POST = handler(async (req) => {
  await requirePermission("manage_settings")
  guardDemo()

  const kind = parseKind(req)
  if (!kind) return fail("Unknown branding asset.", 422)
  const spec = KINDS[kind]

  let file: File | null = null
  try {
    const form = await req.formData()
    const value = form.get(kind) ?? form.get("file")
    if (value instanceof File) file = value
  } catch {
    file = null
  }
  if (!file) return fail(`No ${kind} file was uploaded.`, 422)

  if (file.size > spec.maxKb * 1024) {
    return fail(`The ${kind} may not be larger than ${spec.maxKb}KB.`, 422)
  }

  // Decide the type from the bytes, not from `file.type`/`file.name`: both are
  // set by the browser, and this asset is served from our own origin.
  const buffer = Buffer.from(await file.arrayBuffer())
  let sniffed
  try {
    sniffed = assertAllowedUpload(buffer, { mimes: spec.mimes })
  } catch {
    return fail(`Unsupported ${kind} file type. Upload a PNG, JPEG, GIF or WebP image.`, 422)
  }

  await deleteStored(kind)

  const stored = await put(`branding/${kind}-${randomUUID()}${sniffed.ext}`, buffer, sniffed.mime)

  await setSetting(spec.pathKey, stored.path)
  await setSetting(spec.diskKey, await diskName())
  // The shells, the favicon link and the mail header read these through the
  // branding cache — drop it so the new asset shows on the next request.
  resetBrandingCache()

  return ok({ path: stored.path, url: stored.url || (await publicUrl(stored.path)) })
})

export const DELETE = handler(async (req) => {
  await requirePermission("manage_settings")
  guardDemo()

  const kind = parseKind(req)
  if (!kind) return fail("Unknown branding asset.", 422)

  await deleteStored(kind)
  resetBrandingCache()
  return ok({ removed: true })
})
