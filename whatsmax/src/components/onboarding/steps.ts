/**
 * Onboarding checklist — the seven steps of Laravel's OnboardingService::STEPS,
 * in the same order, with the wizard's STEP_LINKS targets
 * (Pages/client/Onboarding/Wizard.jsx). Client-safe: no server imports.
 */
export const ONBOARDING_STEP_KEYS = [
  "verify_email",
  "choose_plan",
  "connect_first_channel",
  "import_first_contacts",
  "send_first_message",
  "train_first_chatbot",
  "connect_first_social_account",
] as const

export type OnboardingStepKey = (typeof ONBOARDING_STEP_KEYS)[number]

export interface OnboardingStepDef {
  key: OnboardingStepKey
  label: string
  description: string
  /** i18n keys (`onboarding.step_<key>` / `_desc`) — resolve with t() at render. */
  labelKey: string
  descriptionKey: string
  href: string | null
}

function stepKeys(key: OnboardingStepKey) {
  return { labelKey: `onboarding.step_${key}`, descriptionKey: `onboarding.step_${key}_desc` }
}

export const ONBOARDING_STEPS: OnboardingStepDef[] = [
  {
    key: "verify_email",
    ...stepKeys("verify_email"),
    label: "Verify your email address",
    description: "Confirm the address you signed up with so we can reach you.",
    href: null,
  },
  {
    key: "choose_plan",
    ...stepKeys("choose_plan"),
    label: "Choose a plan",
    description: "Pick the plan that fits your team to unlock your limits.",
    href: "/app/pricing",
  },
  {
    key: "connect_first_channel",
    ...stepKeys("connect_first_channel"),
    label: "Connect your first messaging channel",
    description: "Link WhatsApp, SMS or another channel so you can start messaging.",
    href: "/app/whatsapp/setup",
  },
  {
    key: "import_first_contacts",
    ...stepKeys("import_first_contacts"),
    label: "Import or add your first contacts",
    description: "Upload a CSV or add contacts manually to build your audience.",
    href: "/app/contacts",
  },
  {
    key: "send_first_message",
    ...stepKeys("send_first_message"),
    label: "Send your first message",
    description: "Reach your contacts with a broadcast campaign or an inbox reply.",
    href: "/app/campaigns/create",
  },
  {
    key: "train_first_chatbot",
    ...stepKeys("train_first_chatbot"),
    label: "Train an AI chatbot",
    description: "Create and enable a chatbot to answer customers automatically.",
    href: "/app/ai/chatbots",
  },
  {
    key: "connect_first_social_account",
    ...stepKeys("connect_first_social_account"),
    label: "Connect a social media account",
    description: "Link a social profile to schedule and publish posts.",
    href: "/app/social/accounts",
  },
]

export interface OnboardingStepState extends OnboardingStepDef {
  completed: boolean
}

export interface OnboardingSummary {
  done: number
  total: number
  percent: number
  is_complete: boolean
}

export interface OnboardingProgress extends OnboardingSummary {
  steps: OnboardingStepState[]
  next_step: OnboardingStepState | null
}
