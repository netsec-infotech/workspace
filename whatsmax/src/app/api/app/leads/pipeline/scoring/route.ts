import { z } from "zod"
import { handler, parseBody, ok, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { prisma } from "@/lib/db"
import { dispatchWorkspaceRescore } from "@/modules/leads/services/rescore-dispatch"
import { SCORING_RULES } from "@/modules/leads/services/lead-scorer"

const weight = z.coerce.number().int().min(0).max(100)

const scoringSchema = z.object({
  weights: z.object({
    has_phone: weight,
    rating: weight,
    review_volume: weight,
    has_website: weight,
  }),
  thresholds: z.object({
    hot: z.coerce.number().int().min(1).max(100),
    warm: z.coerce.number().int().min(0).max(100),
  }),
})

/** Port of LeadPipelineController@updateScoring. */
export const PUT = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, scoringSchema)

  if (data.thresholds.warm > data.thresholds.hot) {
    throw new HttpError(422, "Validation failed.", {
      errors: {
        "thresholds.warm": ["The warm threshold cannot be higher than the hot threshold."],
      },
    })
  }

  if (SCORING_RULES.reduce((sum, r) => sum + data.weights[r], 0) === 0) {
    throw new HttpError(422, "Validation failed.", {
      errors: { weights: ["At least one rule must have a weight above zero."] },
    })
  }

  await prisma.leadScoringConfig.upsert({
    where: { workspace_id: workspaceId },
    update: { weights: data.weights, thresholds: data.thresholds },
    create: { workspace_id: workspaceId, weights: data.weights, thresholds: data.thresholds },
  })

  // Weights that no longer match the stored scores would leave the board showing
  // bands from the previous formula.
  await dispatchWorkspaceRescore(workspaceId)

  return ok({ message: "Scoring settings saved. Your leads are being rescored." })
})
