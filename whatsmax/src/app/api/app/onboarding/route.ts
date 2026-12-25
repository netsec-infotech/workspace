import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { ONBOARDING_STEP_KEYS } from "@/components/onboarding/steps"
import {
  getOnboardingProgress,
  markOnboardingStep,
} from "@/modules/shared/services/onboarding"

/** GET /api/app/onboarding — progress (mirrors OnboardingController@show props). */
export const GET = handler(async () => {
  const user = await requireUser()
  const workspaceId = await getWorkspaceId()
  return ok({ progress: await getOnboardingProgress(user, workspaceId) })
})

const completeSchema = z.object({
  step: z.enum(ONBOARDING_STEP_KEYS),
  // Accepted for backward compatibility; Laravel only ever completes a step.
  completed: z.boolean().optional(),
})

/** POST /api/app/onboarding — mark a step done (mirrors OnboardingController@complete, verify=false). */
export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const body = await parseBody(req, completeSchema)
  if (body.completed === false) return ok({ ok: false })

  const workspaceId = await getWorkspaceId()
  const done = await markOnboardingStep(user, workspaceId, body.step, false)
  return ok({ ok: done })
})
