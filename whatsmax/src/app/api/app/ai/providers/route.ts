import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { encryptJson } from "@/lib/crypto"
import { AI_PROVIDERS, providerUpdateSchema } from "@/modules/ai/schemas"

const createSchema = providerUpdateSchema.extend({
  provider: z.enum(AI_PROVIDERS),
})

export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const configs = await prisma.aiProviderConfig.findMany({
    where: { workspace_id: workspaceId },
  })
  const byProvider = new Map(configs.map((c) => [c.provider, c]))

  // Surface all three providers; never leak the stored credentials.
  const providers = AI_PROVIDERS.map((p) => {
    const c = byProvider.get(p)
    return {
      provider: p,
      enabled: c?.enabled ?? false,
      configured: Boolean(c?.credentials),
      default_model_chat: c?.default_model_chat ?? "",
      default_model_embed: c?.default_model_embed ?? "",
    }
  })
  return ok({ data: providers })
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const body = await parseBody(req, createSchema)
  const { provider, api_key, default_model_chat, default_model_embed, enabled } = body

  const existing = await prisma.aiProviderConfig.findFirst({
    where: { workspace_id: workspaceId, provider },
  })

  // Keep the stored key unless a fresh, non-masked key is supplied.
  let credentials = existing?.credentials ?? null
  if (api_key && !/^•+/.test(api_key)) {
    credentials = encryptJson({ api_key })
  }

  if (existing) {
    const updated = await prisma.aiProviderConfig.update({
      where: { id: existing.id },
      data: {
        credentials,
        default_model_chat: default_model_chat ?? existing.default_model_chat,
        default_model_embed: default_model_embed ?? existing.default_model_embed,
        enabled: enabled ?? existing.enabled,
      },
    })
    return ok({
      provider: updated.provider,
      enabled: updated.enabled,
      configured: Boolean(updated.credentials),
      default_model_chat: updated.default_model_chat ?? "",
    })
  }

  // AiProviderController@update uses firstOrNew: model/enabled can be saved
  // before a key exists (the manager skips key-less configs and falls back to
  // the system default credentials).
  const created_ = await prisma.aiProviderConfig.create({
    data: {
      workspace_id: workspaceId,
      provider,
      credentials,
      default_model_chat: default_model_chat ?? null,
      default_model_embed: default_model_embed ?? null,
      enabled: enabled ?? true,
    },
  })
  return created({
    provider: created_.provider,
    enabled: created_.enabled,
    configured: Boolean(created_.credentials),
    default_model_chat: created_.default_model_chat ?? "",
  })
})
