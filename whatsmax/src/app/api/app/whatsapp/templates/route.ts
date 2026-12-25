import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import {
  templateCreateSchema,
  assertComponentMultiplicity,
  buildMetaTemplatePayload,
} from "@/modules/whatsapp/schemas"
import { CloudApi } from "@/modules/whatsapp/services/cloud-api"
import { listTemplatePhoneNumbers, listTemplates } from "@/modules/whatsapp/services/templates"

/** GET /api/app/whatsapp/templates — same filters as the index page (status / search / phone_number_id). */
export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const url = new URL(req.url)
  const phoneNumbers = await listTemplatePhoneNumbers(workspaceId)
  const templates = await listTemplates(
    workspaceId,
    {
      status: url.searchParams.get("status"),
      search: url.searchParams.get("search"),
      phone_number_id: url.searchParams.get("phone_number_id"),
    },
    phoneNumbers
  )
  return ok(templates)
})

/**
 * POST /api/app/whatsapp/templates
 * Port of WhatsappTemplateController::store — persist the template locally and
 * submit it to Meta for approval, tracking the returned template id / status.
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, templateCreateSchema)

  assertComponentMultiplicity(data.components)

  // Resolve the WABA: from the selected phone number, else the first workspace WABA.
  let waba = null
  if (data.phone_number_id) {
    const phone = await prisma.whatsappPhoneNumber.findFirst({
      where: { phone_number_id: data.phone_number_id, waba: { workspace_id: workspaceId } },
      include: { waba: true },
    })
    waba = phone?.waba ?? null
  }
  if (!waba) {
    waba = await prisma.whatsappBusinessAccount.findFirst({
      where: { workspace_id: workspaceId },
      orderBy: { id: "asc" },
    })
  }
  if (!waba) return fail("Connect a WhatsApp Business Account before creating templates.", 422)

  const metaPayload = buildMetaTemplatePayload({
    name: data.name,
    language: data.language,
    category: data.category,
    components: data.components,
  })

  const template = await prisma.whatsappTemplate.create({
    data: {
      workspace_id: workspaceId,
      waba_id: waba.waba_id,
      name: data.name,
      language: data.language,
      category: data.category,
      status: "PENDING",
      components: data.components as never,
    },
  })

  // Prefer the selected number's own WABA token so a multi-WABA workspace
  // submits to the right account; else the workspace default (Laravel).
  const client =
    (data.phone_number_id ? await CloudApi.forPhoneNumber(data.phone_number_id, workspaceId) : null) ??
    (await CloudApi.forWorkspace(workspaceId))
  if (client) {
    const resp = await client.submitTemplate(waba.waba_id, metaPayload)
    if (resp.ok) {
      const metaId = resp.json.id != null ? String(resp.json.id) : null
      const updated = await prisma.whatsappTemplate.update({
        where: { id: template.id },
        data: { meta_template_id: metaId },
      })
      return created(updated)
    }

    const err = resp.json.error as { error_user_msg?: string; message?: string } | undefined
    const metaError = err?.error_user_msg ?? err?.message ?? `Meta rejected the template (HTTP ${resp.status})`
    console.warn("[wa-templates] submission failed", { workspaceId, templateId: template.id, metaError })
    const rejected = await prisma.whatsappTemplate.update({
      where: { id: template.id },
      data: { status: "REJECTED", rejection_reason: metaError },
    })
    return ok({ ...rejected, warning: `Template saved but Meta rejected it: ${metaError}` }, { status: 201 })
  }

  return created(template)
})
