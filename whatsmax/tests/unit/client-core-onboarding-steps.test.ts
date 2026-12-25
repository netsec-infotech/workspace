import { describe, it, expect } from "vitest"
import { ONBOARDING_STEPS, ONBOARDING_STEP_KEYS } from "@/components/onboarding/steps"

/** OnboardingService::STEPS parity — seven steps, same keys, same order, wizard links. */
describe("onboarding steps", () => {
  it("has the seven Laravel steps in order", () => {
    expect([...ONBOARDING_STEP_KEYS]).toEqual([
      "verify_email",
      "choose_plan",
      "connect_first_channel",
      "import_first_contacts",
      "send_first_message",
      "train_first_chatbot",
      "connect_first_social_account",
    ])
    expect(ONBOARDING_STEPS.map((s) => s.key)).toEqual([...ONBOARDING_STEP_KEYS])
  })

  it("links every step except verify_email to a client page (Wizard.jsx STEP_LINKS)", () => {
    const byKey = Object.fromEntries(ONBOARDING_STEPS.map((s) => [s.key, s.href]))
    expect(byKey.verify_email).toBeNull()
    expect(byKey.choose_plan).toBe("/app/pricing")
    expect(byKey.send_first_message).toBe("/app/campaigns/create")
    expect(byKey.train_first_chatbot).toBe("/app/ai/chatbots")
    expect(byKey.connect_first_social_account).toBe("/app/social/accounts")
    for (const step of ONBOARDING_STEPS) {
      if (step.href) expect(step.href.startsWith("/app")).toBe(true)
    }
  })
})
