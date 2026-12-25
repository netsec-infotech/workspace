import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { encryptJson } from "@/lib/crypto"
import { providerUpdateSchema } from "@/modules/ai/schemas"

type Ctx = { params: Promise<{ id: string }> }

async function find(workspaceId: number, id: number) {
  const config = await prisma.aiProviderConfig.findFirst({
    where: { id, workspace_id: workspaceId },
  })
  if (!config) throw notFound("Provider configuration not found.")
  return config
}

export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Provider")
  const existing = await find(workspaceId, id)
  const body = await parseBody(req, providerUpdateSchema)

  let credentials = existing.credentials
  if (body.api_key && !/^•+/.test(body.api_key)) {
    credentials = encryptJson({ api_key: body.api_key })
  }

  const updated = await prisma.aiProviderConfig.update({
    where: { id },
    data: {
      credentials,
      default_model_chat: body.default_model_chat ?? existing.default_model_chat,
      default_model_embed: body.default_model_embed ?? existing.default_model_embed,
      enabled: body.enabled ?? existing.enabled,
    },
  })
  return ok({
    provider: updated.provider,
    enabled: updated.enabled,
    configured: Boolean(updated.credentials),
    default_model_chat: updated.default_model_chat ?? "",
  })
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Provider")
  await find(workspaceId, id)
  await prisma.aiProviderConfig.delete({ where: { id } })
  return noContent()
})
