import { prisma } from "@/lib/db"
import { handler, ok, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { CloudApi, wabaAccessToken } from "@/modules/whatsapp/services/cloud-api"
import { resolveSystemMetaCredentials } from "@/modules/whatsapp/services/webhook-security"

/**
 * POST /api/app/whatsapp/templates/upload-media — upload a template header
 * asset through Meta's Resumable Upload API and return its `header_handle`.
 * Port of WhatsappTemplateController@uploadMedia.
 *
 * Templates with an IMAGE/VIDEO/DOCUMENT header cannot be submitted without one
 * of these handles, so this is required to create media templates at all.
 */

/** Meta's own per-type limits still apply on top of this ceiling. */
const MAX_BYTES = 100 * 1024 * 1024

const ALLOWED = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "video/mp4",
  "application/pdf",
])

function formatFor(mime: string): "IMAGE" | "VIDEO" | "DOCUMENT" {
  if (mime.startsWith("image/")) return "IMAGE"
  if (mime.startsWith("video/")) return "VIDEO"
  if (mime === "application/pdf") return "DOCUMENT"
  return "IMAGE"
}

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()

  let file: File | null = null
  let phoneNumberId = ""
  try {
    const form = await req.formData()
    const value = form.get("file")
    if (value instanceof File) file = value
    const pn = form.get("phone_number_id")
    if (typeof pn === "string") phoneNumberId = pn
  } catch {
    file = null
  }
  if (!file) return fail("No file was uploaded.", 422)

  // The WABA of the number selected in the editor, else the workspace's first.
  const waba =
    (phoneNumberId
      ? (
          await prisma.whatsappPhoneNumber.findFirst({
            where: { phone_number_id: phoneNumberId, waba: { workspace_id: workspaceId } },
            include: { waba: true },
          })
        )?.waba
      : null) ??
    (await prisma.whatsappBusinessAccount.findFirst({
      where: { workspace_id: workspaceId },
      orderBy: { id: "asc" },
    }))
  if (!waba) return fail("Connect a WhatsApp Business Account first.", 422)

  const mime = file.type || "application/octet-stream"
  if (!ALLOWED.has(mime)) {
    return fail("Unsupported file type. Use JPEG, PNG, MP4 or PDF.", 422)
  }
  if (file.size > MAX_BYTES) return fail("The file may not be larger than 100MB.", 422)

  const meta = await resolveSystemMetaCredentials()
  const token = wabaAccessToken(waba) ?? meta?.systemUserToken ?? ""
  const appId = meta?.appId ?? ""
  if (!token || !appId) {
    return fail("Missing Meta credentials (system user token or app ID).", 422)
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer())
    const handle = await CloudApi.resumableUpload(appId, token, buffer, mime)
    return ok({ handle, format: formatFor(mime) })
  } catch (e) {
    console.warn("[whatsapp] header media upload failed", {
      workspaceId,
      error: (e as Error).message,
    })
    return fail((e as Error).message, 422)
  }
})
