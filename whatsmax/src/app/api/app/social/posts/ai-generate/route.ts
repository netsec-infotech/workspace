import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { aiGenerateSchema } from "@/modules/social/schemas"
import { aiGenerateCopy, toAiHttpError } from "@/modules/social/services/ai"

/** AI composer — generate post body copy from a prompt (SocialPostController@aiGenerate). */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, aiGenerateSchema)
  try {
    const body = await aiGenerateCopy(workspaceId, data.prompt, data.network)
    return ok({ body })
  } catch (err) {
    throw toAiHttpError(err)
  }
})
