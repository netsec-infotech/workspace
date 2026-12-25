"use client"

import { useState, type ReactElement } from "react"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Eye, EyeOff, CheckCircle2, Loader2, BookOpen, ChevronDown, ChevronUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { AI_PROVIDER_KEYS, type ProviderKey } from "./provider-keys"

export { AI_PROVIDER_KEYS }
export type { ProviderKey }

export interface ProviderRow {
  provider: ProviderKey
  enabled: boolean
  configured: boolean
  default_model_chat: string
}

// Inline brand marks (same paths as resources/js/Pages/AI/Providers/Index.jsx).
function OpenAiLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.896zm16.597 3.855l-5.843-3.372L15.115 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.403-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08-4.778 2.758a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z"
        fill="currentColor"
      />
    </svg>
  )
}

function AnthropicLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M13.827 3.52h3.603L24 20h-3.603l-6.57-16.48zm-3.654 0H6.57L0 20h3.603l1.357-3.415h6.85l1.356 3.415h3.604L10.173 3.52zm-4.17 10.222 2.444-6.317 2.444 6.317H5.997z"
        fill="currentColor"
      />
    </svg>
  )
}

function GeminiLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 24A14.304 14.304 0 0 0 0 12 14.304 14.304 0 0 0 12 0a14.304 14.304 0 0 0 12 12 14.304 14.304 0 0 0-12 12z"
        fill="url(#gemini-gradient)"
      />
      <defs>
        <linearGradient id="gemini-gradient" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="50%" stopColor="#9B72CB" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
    </svg>
  )
}

// Setup-guide copy uses the same `ai.guide_*` keys as SETUP_GUIDES in
// resources/js/Pages/AI/Providers/Index.jsx; labels are brand names.
const PROVIDER_INFO: Record<
  ProviderKey,
  {
    label: string
    Logo: () => ReactElement
    models: string[]
    keyHint: string
    link: string
    linkLabelKey: string
    stepKeys: string[]
  }
> = {
  openai: {
    label: "OpenAI",
    Logo: OpenAiLogo,
    models: ["gpt-4o", "gpt-4o-mini", "gpt-3.5-turbo"],
    keyHint: "sk-…",
    link: "https://platform.openai.com/api-keys",
    linkLabelKey: "ai.guide_openai_link",
    stepKeys: [
      "ai.guide_openai_step1",
      "ai.guide_openai_step2",
      "ai.guide_openai_step3",
      "ai.guide_openai_step4",
      "ai.guide_openai_step5",
    ],
  },
  anthropic: {
    label: "Anthropic",
    Logo: AnthropicLogo,
    // Same list (and order — index 1 is the default) as the Laravel screen.
    models: [
      "claude-3-opus-20240229",
      "claude-3-sonnet-20240229",
      "claude-3-haiku-20240307",
    ],
    keyHint: "sk-ant-…",
    link: "https://console.anthropic.com/keys",
    linkLabelKey: "ai.guide_anthropic_link",
    stepKeys: [
      "ai.guide_anthropic_step1",
      "ai.guide_anthropic_step2",
      "ai.guide_anthropic_step3",
      "ai.guide_anthropic_step4",
      "ai.guide_anthropic_step5",
    ],
  },
  gemini: {
    label: "Gemini",
    Logo: GeminiLogo,
    models: ["gemini-1.5-pro", "gemini-1.5-flash", "gemini-1.0-pro"],
    keyHint: "AIza…",
    link: "https://aistudio.google.com/app/apikey",
    linkLabelKey: "ai.guide_gemini_link",
    stepKeys: [
      "ai.guide_gemini_step1",
      "ai.guide_gemini_step2",
      "ai.guide_gemini_step3",
      "ai.guide_gemini_step4",
    ],
  },
}

function SetupGuide({ provider }: { provider: ProviderKey }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const info = PROVIDER_INFO[provider]
  return (
    <div className="border-t pt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="text-brand flex w-full items-center gap-1.5 text-left text-xs font-medium"
      >
        <BookOpen className="h-3.5 w-3.5 shrink-0" />
        {t("ai.setup_guide")}
        {open ? (
          <ChevronUp className="ml-auto h-3 w-3" />
        ) : (
          <ChevronDown className="ml-auto h-3 w-3" />
        )}
      </button>
      {open && (
        <div className="mt-2 space-y-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2.5 dark:border-blue-900/40 dark:bg-blue-900/20">
          <ol className="space-y-1">
            {info.stepKeys.map((stepKey, i) => (
              <li key={stepKey} className="flex gap-2 text-xs text-blue-700 dark:text-blue-400">
                <span className="shrink-0 font-medium text-blue-500">{i + 1}.</span>
                <span>{t(stepKey)}</span>
              </li>
            ))}
          </ol>
          <a
            href={info.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            {t(info.linkLabelKey)} →
          </a>
        </div>
      )}
    </div>
  )
}

function ProviderCard({ provider }: { provider: ProviderRow }) {
  const { t } = useTranslation()
  const router = useRouter()
  const info = PROVIDER_INFO[provider.provider]
  const [showKey, setShowKey] = useState(false)
  const [saving, setSaving] = useState(false)
  const [apiKey, setApiKey] = useState("")
  const [model, setModel] = useState(
    provider.default_model_chat || info.models[1] || info.models[0]
  )
  const [enabled, setEnabled] = useState(provider.enabled)
  // Keep a previously saved model selectable even if it is not in the list.
  const models = info.models.includes(model) ? info.models : [model, ...info.models]

  async function save() {
    setSaving(true)
    const res = await fetch("/api/app/ai/providers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: provider.provider,
        api_key: apiKey || undefined,
        default_model_chat: model,
        enabled,
      }),
    })
    setSaving(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || t("ai.provider_save_failed"))
      return
    }
    setApiKey("")
    toast.success(t("ai.provider_saved", { provider: info.label }))
    router.refresh()
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <div className="flex items-center gap-2">
          <div className="bg-brand-gradient-soft flex h-8 w-8 items-center justify-center rounded-lg">
            <info.Logo />
          </div>
          <h3 className="font-semibold">{info.label}</h3>
        </div>
        {provider.configured && (
          <span className="flex items-center gap-1 text-xs text-green-700 dark:text-green-400">
            <CheckCircle2 className="h-3.5 w-3.5" /> {t("ai.configured")}
          </span>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <Label className="text-muted-foreground text-xs">{t("ai.api_key")}</Label>
          <div className="relative">
            <Input
              type={showKey ? "text" : "password"}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                provider.configured
                  ? t("ai.api_key_encrypted_placeholder")
                  : info.keyHint
              }
              className="pr-9"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? t("ai.hide_api_key") : t("ai.show_api_key")}
              className="text-muted-foreground hover:text-foreground absolute right-2 top-1/2 -translate-y-1/2"
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-muted-foreground text-xs">
            {t("ai.default_chat_model")}
          </Label>
          <Select value={model} onValueChange={setModel}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {models.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between">
          <Label className="font-normal">{t("common.enabled")}</Label>
          <Switch checked={enabled} onCheckedChange={setEnabled} />
        </div>
        <Button onClick={save} disabled={saving} className="w-full">
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {saving ? t("ai.saving") : t("common.save")}
        </Button>
        <SetupGuide provider={provider.provider} />
      </CardContent>
    </Card>
  )
}

export function ProvidersClient({ providers }: { providers: ProviderRow[] }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-6">
      <PageHeader
        title={t("ai.provider_settings")}
        description={t("ai.provider_settings_subtitle")}
      />

      <PageOverview feature="ai-providers" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {providers.map((p) => (
          <ProviderCard key={p.provider} provider={p} />
        ))}
      </div>
    </div>
  )
}
