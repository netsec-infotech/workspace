import { prisma } from "@/lib/db"
import { handler, ok, fail, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import * as storage from "@/lib/storage-manager"
import { randomUUID } from "crypto"

/**
 * GET/POST /api/admin/clients/[id]/branding — per-client white-label branding
 * (logo, primary color, tagline, custom domain, support email).
 * Port of ClientBrandingController::update.
 *
 * POST accepts multipart/form-data (for the logo upload) or JSON. Only fields
 * that are present and non-null are applied, mirroring the Laravel array_filter.
 */
type Ctx = { params: Promise<{ id: string }> }

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const IMAGE_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
}
const MAX_LOGO_BYTES = 2 * 1024 * 1024 // 2 MB, matches image|max:2048

async function loadClient(ctx: Ctx) {
  const id = numericParam((await ctx.params).id, "Client")
  const client = await prisma.client.findUnique({ where: { id } })
  if (!client) throw notFound("Client not found.")
  return client
}

export const GET = handler(async (_req, ctx: Ctx) => {
  await requirePermission("view_clients")
  const client = await loadClient(ctx)

  const logo_url = client.logo_path ? await storage.publicUrl(client.logo_path) : null
  return ok({
    branding: {
      id: client.id,
      logo_path: client.logo_path,
      logo_url,
      primary_color: client.primary_color,
      tagline: client.tagline,
      custom_domain: client.custom_domain,
      support_email: client.support_email,
    },
  })
})

export const POST = handler(async (req, ctx: Ctx) => {
  await requirePermission("update_clients")
  guardDemo()
  const client = await loadClient(ctx)

  const contentType = req.headers.get("content-type") ?? ""
  const update: Record<string, unknown> = {}

  const setStr = (key: string, raw: FormDataEntryValue | string | null | undefined) => {
    if (raw === null || raw === undefined) return
    const v = String(raw).trim()
    if (v !== "") update[key] = v
  }

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData()

    // Field validation (mirrors the Laravel rules).
    const primary = form.get("primary_color")
    if (primary && !HEX_COLOR.test(String(primary))) {
      return fail("Primary color must be a hex value like #4f46e5.", 422)
    }
    const supportEmail = form.get("support_email")
    if (supportEmail && !EMAIL.test(String(supportEmail))) {
      return fail("Support email must be a valid email address.", 422)
    }

    setStr("primary_color", primary as string | null)
    setStr("tagline", form.get("tagline"))
    setStr("custom_domain", form.get("custom_domain"))
    setStr("support_email", supportEmail as string | null)

    const logo = form.get("logo")
    if (logo && typeof logo === "object" && "arrayBuffer" in logo) {
      const file = logo as File
      const ext = IMAGE_EXT[file.type]
      if (!ext) return fail("Logo must be an image (png, jpg, webp, gif or svg).", 422)
      if (file.size > MAX_LOGO_BYTES) return fail("Logo must be 2 MB or smaller.", 422)

      const buffer = Buffer.from(await file.arrayBuffer())
      const stored = await storage.put(
        `client-logos/${randomUUID()}.${ext}`,
        buffer,
        file.type
      )
      // Remove the previous logo, if any.
      if (client.logo_path) {
        await storage.remove(client.logo_path).catch(() => {})
      }
      update.logo_path = stored.path
      update.logo_disk = await storage.diskName()
    }
  } else {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    if (body.primary_color != null) {
      if (!HEX_COLOR.test(String(body.primary_color)))
        return fail("Primary color must be a hex value like #4f46e5.", 422)
      setStr("primary_color", String(body.primary_color))
    }
    if (body.support_email != null) {
      if (!EMAIL.test(String(body.support_email)))
        return fail("Support email must be a valid email address.", 422)
      setStr("support_email", String(body.support_email))
    }
    setStr("tagline", body.tagline as string | undefined)
    setStr("custom_domain", body.custom_domain as string | undefined)
  }

  if (Object.keys(update).length === 0) {
    return ok({ message: "Nothing to update." })
  }

  const updated = await prisma.client.update({ where: { id: client.id }, data: update })
  const logo_url = updated.logo_path ? await storage.publicUrl(updated.logo_path) : null

  return ok({
    message: "Branding updated.",
    branding: {
      id: updated.id,
      logo_path: updated.logo_path,
      logo_url,
      primary_color: updated.primary_color,
      tagline: updated.tagline,
      custom_domain: updated.custom_domain,
      support_email: updated.support_email,
    },
  })
})
