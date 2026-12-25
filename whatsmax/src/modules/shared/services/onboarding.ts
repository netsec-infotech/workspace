import type { User } from "@prisma/client"
import { prisma } from "@/lib/db"
import { effectiveSubscription } from "@/modules/billing/service"
import {
  ONBOARDING_STEPS,
  ONBOARDING_STEP_KEYS,
  type OnboardingProgress,
  type OnboardingStepKey,
  type OnboardingStepState,
} from "@/components/onboarding/steps"

/**
 * Port of App\Services\OnboardingService: seven steps, each either manually
 * completed (onboarding_steps row) or auto-detected from real data. Auto-detected
 * completions are persisted so they survive later checks (e.g. the last contact
 * being deleted), exactly like getProgress() does in Laravel.
 */

export function isOnboardingStep(step: string): step is OnboardingStepKey {
  return (ONBOARDING_STEP_KEYS as readonly string[]).includes(step)
}

/** OnboardingService::isCompleted — the real-world condition for one step. */
async function detect(
  user: User,
  workspaceId: number | null,
  step: OnboardingStepKey
): Promise<boolean> {
  switch (step) {
    case "verify_email":
      return user.email_verified_at !== null
    case "choose_plan":
      return (await effectiveSubscription(user)) !== null
    case "connect_first_channel":
      return (
        workspaceId !== null &&
        (await prisma.channelAccount.findFirst({
          where: { workspace_id: workspaceId },
          select: { id: true },
        })) !== null
      )
    case "import_first_contacts":
      return (
        workspaceId !== null &&
        (await prisma.contact.findFirst({
          where: { workspace_id: workspaceId },
          select: { id: true },
        })) !== null
      )
    case "send_first_message":
      return (
        workspaceId !== null &&
        (await prisma.message.findFirst({
          where: { direction: "out", conversation: { workspace_id: workspaceId } },
          select: { id: true },
        })) !== null
      )
    case "train_first_chatbot":
      return (
        workspaceId !== null &&
        (await prisma.aiChatbot.findFirst({
          where: { workspace_id: workspaceId, enabled: true },
          select: { id: true },
        })) !== null
      )
    case "connect_first_social_account":
      return (
        workspaceId !== null &&
        (await prisma.socialMediaAccount.findFirst({
          where: { workspace_id: workspaceId },
          select: { id: true },
        })) !== null
      )
    default:
      return false
  }
}

async function persist(userId: number, step: OnboardingStepKey): Promise<void> {
  await prisma.onboardingStep.upsert({
    where: { user_id_step: { user_id: userId, step } },
    create: { user_id: userId, step, completed: true, completed_at: new Date() },
    update: { completed: true, completed_at: new Date() },
  })
}

/** OnboardingService::getProgress. */
export async function getOnboardingProgress(
  user: User,
  workspaceId: number | null
): Promise<OnboardingProgress> {
  const rows = await prisma.onboardingStep.findMany({
    where: { user_id: user.id, completed: true },
    select: { step: true },
  })
  const completed = new Set(rows.map((r) => r.step))

  const steps: OnboardingStepState[] = []
  for (const def of ONBOARDING_STEPS) {
    let isCompleted = completed.has(def.key)
    // Once everything is recorded there is nothing left to detect — this keeps
    // the per-request topbar summary at a single query for finished users.
    if (!isCompleted && (await detect(user, workspaceId, def.key))) {
      isCompleted = true
      // Persist auto-detected completions so they survive future checks.
      await persist(user.id, def.key).catch(() => {})
    }
    steps.push({ ...def, completed: isCompleted })
  }

  const done = steps.filter((s) => s.completed).length
  const total = steps.length
  return {
    steps,
    done,
    total,
    percent: total > 0 ? Math.round((done / total) * 100) : 0,
    is_complete: done === total,
    next_step: steps.find((s) => !s.completed) ?? null,
  }
}

/**
 * OnboardingService::markStep. With `verify`, the step is only recorded when
 * the real-world condition holds. Returns false for an unknown step.
 */
export async function markOnboardingStep(
  user: User,
  workspaceId: number | null,
  step: string,
  verify = true
): Promise<boolean> {
  if (!isOnboardingStep(step)) return false
  if (verify && !(await detect(user, workspaceId, step))) return false
  await persist(user.id, step)
  return true
}
