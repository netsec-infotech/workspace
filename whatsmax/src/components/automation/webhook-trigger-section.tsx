"use client"

import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Check, Copy, Eye, Inbox, KeyRound, Loader2, RefreshCw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { WebhookDeliveriesDialog } from "./webhook-deliveries-dialog"

/**
 * Webhook-trigger configuration inside the builder's trigger panel.
 *
 * The public URL alone already works for anything that can POST JSON. This
 * panel is what makes Shopify and WooCommerce work *well*: pick the platform
 * and the endpoint knows how to verify its signature, read its topic header
 * and find the customer inside its payload — and the deliveries inspector
 * shows what actually arrived, so the field mapping can be fixed without
 * guessing.
 *
 * The signing secret is write-only: the server sends back `has_secret`, never
 * the value. A blank secret field therefore means "leave it as it is", which
 * is why clearing it needs the explicit remove button.
 */

export interface WebhookTriggerConfig {
  platform: string
  has_secret: boolean
  /** Write-only: set to a string to replace the stored secret, null to clear it. */
  secret?: string | null
  require_signature: boolean
  signature_header: string | null
  signature_encoding: "hex" | "base64" | null
  event_header: string | null
  event_path: string | null
  events: string[]
  mapping: { email?: string | null; phone?: string | null; first_name?: string | null; last_name?: string | null }
  create_contact: boolean
}

export const EMPTY_WEBHOOK_CONFIG: WebhookTriggerConfig = {
  platform: "custom",
  has_secret: false,
  require_signature: false,
  signature_header: null,
  signature_encoding: null,
  event_header: null,
  event_path: null,
  events: [],
  mapping: {},
  create_contact: false,
}

/** Mirrors src/modules/automation/webhook-platforms.ts — labels and hints only. */
const PLATFORMS: {
  id: string
  label: string
  secretLabelKey: string
  sampleEvents: string[]
  placeholders: { email: string; phone: string; first_name: string; last_name: string }
}[] = [
  {
    id: "shopify",
    label: "Shopify",
    secretLabelKey: "automation.webhook_secret_shopify",
    sampleEvents: ["orders/create", "orders/paid", "orders/fulfilled", "customers/create"],
    placeholders: { email: "email", phone: "phone", first_name: "customer.first_name", last_name: "customer.last_name" },
  },
  {
    id: "woocommerce",
    label: "WooCommerce",
    secretLabelKey: "automation.webhook_secret_woo",
    sampleEvents: ["order.created", "order.updated", "customer.created"],
    placeholders: { email: "billing.email", phone: "billing.phone", first_name: "billing.first_name", last_name: "billing.last_name" },
  },
  {
    id: "custom",
    label: "Custom / any platform",
    secretLabelKey: "automation.webhook_secret_custom",
    sampleEvents: [],
    placeholders: { email: "email", phone: "phone", first_name: "first_name", last_name: "last_name" },
  },
]

function platformMeta(id: string) {
  return PLATFORMS.find((p) => p.id === id) ?? PLATFORMS[PLATFORMS.length - 1]!
}

/** Per-platform setup steps. Short on purpose — the URL is the only hard part. */
function SetupSteps({ platform, url }: { platform: string; url: string | null }) {
  const { t } = useTranslation()
  const steps: string[] =
    platform === "shopify"
      ? [
          t("automation.webhook_help_shopify_1"),
          t("automation.webhook_help_shopify_2"),
          t("automation.webhook_help_shopify_3"),
        ]
      : platform === "woocommerce"
        ? [
            t("automation.webhook_help_woo_1"),
            t("automation.webhook_help_woo_2"),
            t("automation.webhook_help_woo_3"),
          ]
        : [t("automation.webhook_help_custom_1"), t("automation.webhook_help_custom_2")]

  return (
    <div className="bg-muted space-y-1.5 rounded-lg border p-2.5">
      <p className="text-[11px] font-bold">{t("automation.webhook_setup_heading")}</p>
      <ol className="text-muted-foreground list-decimal space-y-1 pl-4 text-[11px]">
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {!url && <p className="text-[11px] text-amber-700 dark:text-amber-400">{t("automation.webhook_generate_first")}</p>}
    </div>
  )
}

export function WebhookTriggerSection({
  automationUuid,
  webhookUrl,
  hasToken,
  generatingToken,
  onGenerateToken,
  config,
  onChange,
}: {
  automationUuid: string
  webhookUrl: string | null
  hasToken: boolean
  generatingToken: boolean
  onGenerateToken: () => void
  config: WebhookTriggerConfig
  onChange: (patch: Partial<WebhookTriggerConfig>) => void
}) {
  const { t } = useTranslation()
  const meta = platformMeta(config.platform)

  const [copied, setCopied] = useState(false)
  const [secretDraft, setSecretDraft] = useState("")
  const [generatedSecret, setGeneratedSecret] = useState<string | null>(null)
  const [generatingSecret, setGeneratingSecret] = useState(false)
  const [deliveriesOpen, setDeliveriesOpen] = useState(false)

  function copy(value: string, message?: string) {
    void navigator.clipboard.writeText(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
    if (message) toast.success(message)
  }

  /** Mint a secret server-side for platforms where WE choose it (custom, Woo). */
  async function generateSecret() {
    setGeneratingSecret(true)
    try {
      const res = await fetch(`/api/app/automations/${automationUuid}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generate_webhook_secret: true }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(body?.message || t("automation.webhook_secret_failed"))
        return
      }
      setGeneratedSecret(body.generated_webhook_secret ?? null)
      setSecretDraft("")
      // Already persisted by the request above — reflect that locally so a
      // later Save doesn't look like it is clearing the secret.
      onChange({ has_secret: true, secret: undefined })
      toast.success(t("automation.webhook_secret_generated"))
    } finally {
      setGeneratingSecret(false)
    }
  }

  const eventsValue = config.events.join(", ")

  return (
    <div className="space-y-3">
      {/* Platform */}
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold">{t("automation.webhook_platform")}</Label>
        <Select
          value={config.platform}
          onValueChange={(v) =>
            // Switching platform resets the per-platform overrides: a Shopify
            // signature header on a Woo endpoint would just reject everything.
            onChange({ platform: v, signature_header: null, signature_encoding: null, event_header: null })
          }
        >
          <SelectTrigger className="text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PLATFORMS.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.id === "custom" ? t("automation.webhook_platform_custom") : p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* URL */}
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold">{t("automation.webhook_url")}</Label>
        {webhookUrl ? (
          <div className="flex items-center gap-2">
            <Input readOnly value={webhookUrl} className="font-mono text-[11px]" />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => copy(webhookUrl, t("automation.webhook_url_copied"))}
            >
              {copied ? <Check className="h-4 w-4 text-green-700 dark:text-green-400" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">{t("automation.no_token_yet")}</p>
        )}
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" className="text-xs" onClick={onGenerateToken} disabled={generatingToken}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${generatingToken ? "animate-spin" : ""}`} />
            {hasToken ? t("automation.regenerate_token") : t("automation.generate_token")}
          </Button>
          <Button type="button" variant="ghost" size="sm" className="text-xs" onClick={() => setDeliveriesOpen(true)}>
            <Inbox className="mr-1.5 h-3.5 w-3.5" />
            {t("automation.webhook_deliveries")}
          </Button>
        </div>
      </div>

      <SetupSteps platform={config.platform} url={webhookUrl} />

      {/* Signing secret */}
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold">{t(meta.secretLabelKey)}</Label>
        <div className="flex items-center gap-2">
          <Input
            type="password"
            autoComplete="new-password"
            value={secretDraft}
            placeholder={config.has_secret ? t("automation.webhook_secret_set") : t("automation.webhook_secret_placeholder")}
            onChange={(e) => {
              setSecretDraft(e.target.value)
              // "" means "unchanged", so an emptied field must not send null.
              onChange({ secret: e.target.value === "" ? undefined : e.target.value })
            }}
            className="text-xs"
          />
          {config.has_secret && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              title={t("automation.webhook_secret_remove")}
              onClick={() => {
                setSecretDraft("")
                setGeneratedSecret(null)
                onChange({ secret: null, has_secret: false, require_signature: false })
              }}
            >
              <Trash2 className="h-4 w-4 text-red-700 dark:text-red-400" />
            </Button>
          )}
        </div>
        {config.platform !== "shopify" && (
          <Button type="button" variant="ghost" size="sm" className="text-xs" onClick={generateSecret} disabled={generatingSecret}>
            {generatingSecret ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <KeyRound className="mr-1.5 h-3.5 w-3.5" />}
            {t("automation.webhook_secret_generate")}
          </Button>
        )}
        {generatedSecret && (
          <div className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-2 dark:border-amber-900 dark:bg-amber-950/30">
            <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-300">
              {t("automation.webhook_secret_copy_now")}
            </p>
            <div className="flex items-center gap-2">
              <Input readOnly value={generatedSecret} className="font-mono text-[11px]" />
              <Button type="button" variant="outline" size="icon" onClick={() => copy(generatedSecret)}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-muted-foreground text-[11px]">{t("automation.webhook_require_signature")}</span>
          <Switch
            checked={config.require_signature}
            disabled={!config.has_secret}
            onCheckedChange={(v) => onChange({ require_signature: v })}
          />
        </div>
        <p className="text-muted-foreground text-[11px]">{t("automation.webhook_signature_hint")}</p>
      </div>

      {/* Custom platform: where the signature and the event name live */}
      {config.platform === "custom" && (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-[11px] font-semibold">{t("automation.webhook_signature_header")}</Label>
            <Input
              value={config.signature_header ?? ""}
              placeholder="X-Signature"
              onChange={(e) => onChange({ signature_header: e.target.value || null })}
              className="font-mono text-[11px]"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] font-semibold">{t("automation.webhook_event_header")}</Label>
            <Input
              value={config.event_header ?? ""}
              placeholder="X-Event-Type"
              onChange={(e) => onChange({ event_header: e.target.value || null })}
              className="font-mono text-[11px]"
            />
          </div>
        </div>
      )}

      {/* Event filter */}
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold">{t("automation.webhook_events")}</Label>
        <Input
          value={eventsValue}
          placeholder={meta.sampleEvents[0] ?? t("automation.webhook_events_placeholder")}
          onChange={(e) =>
            onChange({
              events: e.target.value
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
          className="font-mono text-[11px]"
        />
        <p className="text-muted-foreground text-[11px]">{t("automation.webhook_events_hint")}</p>
        {meta.sampleEvents.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {meta.sampleEvents.map((ev) => {
              const active = config.events.includes(ev)
              return (
                <Badge
                  key={ev}
                  variant={active ? "default" : "outline"}
                  className="cursor-pointer text-[9.5px]"
                  onClick={() =>
                    onChange({
                      events: active ? config.events.filter((e) => e !== ev) : [...config.events, ev],
                    })
                  }
                >
                  {ev}
                </Badge>
              )
            })}
          </div>
        )}
      </div>

      {/* Field mapping */}
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold">{t("automation.webhook_mapping")}</Label>
        <p className="text-muted-foreground text-[11px]">{t("automation.webhook_mapping_hint")}</p>
        <div className="grid grid-cols-2 gap-2">
          {(["email", "phone", "first_name", "last_name"] as const).map((field) => (
            <div key={field} className="space-y-1">
              <Label className="text-[11px]">{t(`automation.webhook_field_${field}`)}</Label>
              <Input
                value={config.mapping[field] ?? ""}
                placeholder={meta.placeholders[field]}
                onChange={(e) => onChange({ mapping: { ...config.mapping, [field]: e.target.value || null } })}
                className="font-mono text-[11px]"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-[11px]">{t("automation.webhook_create_contact")}</span>
        <Switch checked={config.create_contact} onCheckedChange={(v) => onChange({ create_contact: v })} />
      </div>

      <div className="bg-muted space-y-1.5 rounded-lg border p-2.5">
        <p className="text-[11px] font-bold">{t("automation.webhook_tokens_heading")}</p>
        <p className="text-muted-foreground text-[11px]">{t("automation.webhook_tokens_hint")}</p>
        <div className="flex flex-wrap gap-1">
          {["{{context.payload.email}}", "{{context.webhook_event}}", "{{context.payload.order_number}}"].map((tok) => (
            <code
              key={tok}
              className="bg-background cursor-pointer rounded border px-1.5 py-0.5 text-[9.5px]"
              onClick={() => copy(tok, t("automation.webhook_token_copied"))}
            >
              {tok}
            </code>
          ))}
        </div>
        <Button type="button" variant="ghost" size="sm" className="text-xs" onClick={() => setDeliveriesOpen(true)}>
          <Eye className="mr-1.5 h-3.5 w-3.5" />
          {t("automation.webhook_tokens_from_delivery")}
        </Button>
      </div>

      <WebhookDeliveriesDialog
        open={deliveriesOpen}
        onOpenChange={setDeliveriesOpen}
        automationUuid={automationUuid}
      />
    </div>
  )
}
