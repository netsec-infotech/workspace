import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import {
  templateUpdateSchema,
  assertComponentMultiplicity,
  buildMetaTemplatePayload,
} from "@/modules/whatsapp/schemas"
import { CloudApi } from "@/modules/whatsapp/services/cloud-api"

type Ctx = { params: Promise<{ id: string }> }

/**
 * PUT /api/app/whatsapp/templates/:id
 * Port of WhatsappTemplateController::update — edit category/components locally
 * and push the change to Meta (name + language are immutable), resetting to PENDING.
 */
export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Template")
  const data = await parseBody(req, templateUpdateSchema)

  const template = await prisma.whatsappTemplate.findFirst({
    where: { id, workspace_id: workspaceId },
  })
  if (!template) throw notFound("Template not found.")

  assertComponentMultiplicity(data.components)

  const metaPayload = buildMetaTemplatePayload({
    name: template.name,
    language: template.language,
    category: data.category,
    components: data.components,
  })

  await prisma.whatsappTemplate.update({
    where: { id },
    data: { category: data.category, components: data.components as never },
  })

  const client = await CloudApi.forWorkspace(workspaceId)
  if (client) {
    // Edit an existing Meta template by its id; otherwise (re)submit as new.
    const resp = template.meta_template_id
      ? await client.editTemplate(template.meta_template_id, {
          category: data.category,
          components: (metaPayload.components as unknown[]) ?? [],
        })
      : await client.submitTemplate(template.waba_id, metaPayload)

    if (resp.ok) {
      const updated = await prisma.whatsappTemplate.update({
        where: { id },
        data: {
          status: "PENDING",
          rejection_reason: null,
          meta_template_id: template.meta_template_id ?? (resp.json.id != null ? String(resp.json.id) : null),
        },
      })
      return ok(updated)
    }

    const err = resp.json.error as { error_user_msg?: string; message?: string } | undefined
    const metaError = err?.error_user_msg ?? err?.message ?? `Meta rejected the template (HTTP ${resp.status})`
    console.warn("[wa-templates] edit failed", { workspaceId, templateId: id, metaError })
    const rejected = await prisma.whatsappTemplate.update({
      where: { id },
      data: { status: "REJECTED", rejection_reason: metaError },
    })
    return ok({ ...rejected, warning: `Template saved but Meta rejected the change: ${metaError}` })
  }

  const reloaded = await prisma.whatsappTemplate.findUnique({ where: { id } })
  return ok(reloaded)
})

/**
 * DELETE /api/app/whatsapp/templates/:id
 * Port of WhatsappTemplateController::destroy — delete on Meta (best-effort) then
 * remove the local row.
 */
export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Template")

  const template = await prisma.whatsappTemplate.findFirst({
    where: { id, workspace_id: workspaceId },
  })
  if (!template) throw notFound("Template not found.")

  let metaWarning: string | null = null
  const client = await CloudApi.forWorkspace(workspaceId)
  if (client) {
    try {
      const resp = await client.deleteTemplate(template.waba_id, template.name)
      if (!resp.ok) {
        const err = resp.json.error as { error_user_msg?: string; message?: string } | undefined
        metaWarning = err?.error_user_msg ?? err?.message ?? `Meta returned HTTP ${resp.status}`
        console.warn("[wa-templates] delete failed on Meta", { workspaceId, templateId: id, metaWarning })
      }
    } catch (e) {
      metaWarning = (e as Error).message
      console.warn("[wa-templates] delete threw", { workspaceId, templateId: id, error: metaWarning })
    }
  }

  await prisma.whatsappTemplate.delete({ where: { id } })

  if (metaWarning) {
    return ok({ success: true, warning: `Deleted "${template.name}" locally, but Meta reported: ${metaWarning}` })
  }
  return noContent()
})
