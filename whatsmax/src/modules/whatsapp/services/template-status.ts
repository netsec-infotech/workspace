import { prisma } from "@/lib/db"
import { CloudApi } from "@/modules/whatsapp/services/cloud-api"

/**
 * Webhook change appliers for non-message WhatsApp events — port of
 * WhatsappDriver::processTemplateStatusUpdate / processPhoneNumberUpdate — plus
 * the pull-based template sync (port of TemplateSyncJob).
 *
 * Called from the webhook routes when a change carries
 * `message_template_status_update` or `phone_number_{name,quality}_update` /
 * `account_update`. Message + status changes stay in inbound.ts.
 */

type Json = Record<string, unknown>

const VALID_CATEGORIES = new Set(["MARKETING", "UTILITY", "AUTHENTICATION"])

/** Map a Meta template status to our enum (PENDING | APPROVED | REJECTED | PAUSED). */
function mapTemplateStatus(raw: string): "PENDING" | "APPROVED" | "REJECTED" | "PAUSED" {
  switch (raw.toUpperCase()) {
    case "APPROVED":
      return "APPROVED"
    case "REJECTED":
      return "REJECTED"
    case "PAUSED":
    case "DISABLED":
      return "PAUSED"
    default:
      return "PENDING"
  }
}

/**
 * Pull all templates for a WABA from Meta and upsert them locally — port of
 * TemplateSyncJob::handle. Keyed on (workspace, waba, name, language).
 */
export async function syncTemplatesForWaba(wabaDbId: number): Promise<number> {
  const waba = await prisma.whatsappBusinessAccount.findUnique({ where: { id: wabaDbId } })
  if (!waba) return 0

  const client = await CloudApi.forWorkspace(waba.workspace_id)
  if (!client) {
    console.warn(`[wa-template-sync] no CloudApi for workspace ${waba.workspace_id}`)
    return 0
  }

  const templates = await client.fetchTemplates(waba.waba_id)
  let count = 0

  for (const tpl of templates as Json[]) {
    const name = typeof tpl.name === "string" ? tpl.name : null
    if (!name) continue
    const language = typeof tpl.language === "string" ? tpl.language : "en"
    const rawCategory = String(tpl.category ?? "MARKETING").toUpperCase()
    const category = (VALID_CATEGORIES.has(rawCategory) ? rawCategory : "MARKETING") as
      | "MARKETING"
      | "UTILITY"
      | "AUTHENTICATION"
    const status = mapTemplateStatus(String(tpl.status ?? "PENDING"))
    const components = Array.isArray(tpl.components) ? tpl.components : []
    const rejectionReason = typeof tpl.rejection_reason === "string" ? tpl.rejection_reason : null
    const metaTemplateId = tpl.id != null ? String(tpl.id) : null

    const existing = await prisma.whatsappTemplate.findFirst({
      where: { workspace_id: waba.workspace_id, waba_id: waba.waba_id, name, language },
    })

    if (existing) {
      await prisma.whatsappTemplate.update({
        where: { id: existing.id },
        data: {
          category,
          status,
          components: components as never,
          rejection_reason: rejectionReason,
          meta_template_id: metaTemplateId,
        },
      })
    } else {
      await prisma.whatsappTemplate.create({
        data: {
          workspace_id: waba.workspace_id,
          waba_id: waba.waba_id,
          name,
          language,
          category,
          status,
          components: components as never,
          rejection_reason: rejectionReason,
          meta_template_id: metaTemplateId,
        },
      })
    }
    count++
  }

  return count
}

const TEMPLATE_STATUS_MAP: Record<string, "APPROVED" | "REJECTED" | "PENDING" | "PAUSED"> = {
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  PENDING: "PENDING",
  PAUSED: "PAUSED",
  DISABLED: "PAUSED",
}

/**
 * Apply a `message_template_status_update` webhook: sync the template's
 * approval/rejection status (and rejection reason / meta id) into the local row.
 */
export async function applyTemplateStatusUpdate(wabaId: string, value: Json): Promise<void> {
  const event = String(value.event ?? "").toUpperCase()
  const name = typeof value.message_template_name === "string" ? value.message_template_name : null
  const language =
    typeof value.message_template_language === "string" ? value.message_template_language : "en"

  if (!wabaId || !name || !event) return

  const status = TEMPLATE_STATUS_MAP[event]
  if (!status) return

  const rawReason = value.reason ?? value.rejection_reason ?? null
  const rejectionReason =
    status === "REJECTED"
      ? typeof rawReason === "string"
        ? rawReason
        : rawReason != null
          ? JSON.stringify(rawReason)
          : null
      : null

  const data: Json = { status }
  if (rejectionReason !== null) data.rejection_reason = rejectionReason
  if (value.message_template_id != null) data.meta_template_id = String(value.message_template_id)

  await prisma.whatsappTemplate.updateMany({
    where: { waba_id: wabaId, name, language },
    data: data as never,
  })
}

/**
 * Apply a `phone_number_name_update` / `phone_number_quality_update` /
 * `account_update` webhook: patch quality rating, messaging limit tier, display
 * phone, verified name and name-review status onto the local phone-number row.
 */
export async function applyPhoneNumberUpdate(value: Json): Promise<void> {
  const phoneNumberId = value.phone_number_id
  if (!phoneNumberId) return

  const decision = String(value.decision ?? "").toUpperCase()
  const nameStatus =
    decision === "APPROVED" ? "APPROVED" : decision === "REJECTED" ? "DECLINED" : null

  const patch: Record<string, string> = {}
  const set = (key: string, v: unknown) => {
    if (typeof v === "string" && v !== "") patch[key] = v
    else if (typeof v === "number") patch[key] = String(v)
  }

  set("quality_rating", value.current_quality_rating ?? value.quality_rating)
  set("messaging_limit_tier", value.current_limit ?? value.messaging_limit_tier)
  set("display_phone", value.display_phone_number)
  set(
    "verified_name",
    nameStatus === "APPROVED"
      ? (value.requested_verified_name ?? value.verified_name)
      : value.verified_name
  )
  if (nameStatus) patch.name_status = nameStatus

  if (Object.keys(patch).length === 0) return

  await prisma.whatsappPhoneNumber.updateMany({
    where: { phone_number_id: String(phoneNumberId) },
    data: patch as never,
  })
}
