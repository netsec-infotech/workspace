"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { BookOpen, CheckCircle, ChevronDown, ChevronUp, Eye, EyeOff, Loader2, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { BrandLogo } from "@/components/ui/brand-logo"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent } from "@/components/ui/card"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import type { SmsProviderView } from "@/modules/broadcasting/services/sms-provider-service"
import { isMaskedValue } from "@/modules/broadcasting/services/sms-fields"

/**
 * SMS gateways — port of Pages/Broadcasting/SmsProviders/Index.jsx: one card
 * per supported provider with its exact credential fields, configured /
 * default badges, masked stored values (blank or masked = keep), sender id,
 * default toggle, remove, and a per-provider setup guide.
 */

const SETUP_GUIDES: Record<string, { steps: string[]; link?: string; linkLabel?: string }> = {
  twilio: {
    steps: [
      "Sign up at twilio.com and verify your account.",
      "From the Console Dashboard, copy your Account SID and Auth Token.",
      "Go to Phone Numbers → Buy a Number, choose one with SMS capability.",
      "Enter the Account SID, Auth Token, and the Twilio phone number below.",
    ],
    link: "https://console.twilio.com",
    linkLabel: "Open Twilio Console",
  },
  nexmo: {
    steps: [
      "Sign up at vonage.com (formerly Nexmo).",
      "From the API Dashboard, copy your API Key and API Secret.",
      "Purchase a virtual number under Numbers → Buy Numbers.",
      "Enter your API Key and API Secret below.",
    ],
    link: "https://dashboard.nexmo.com",
    linkLabel: "Open Vonage Dashboard",
  },
  messagebird: {
    steps: [
      "Sign up at messagebird.com.",
      "Go to Developers → API access keys → Add access key.",
      "Copy the live API key.",
      "Optionally, buy a virtual number under Numbers.",
      "Paste the API key below.",
    ],
    link: "https://dashboard.messagebird.com/en/developers/access",
    linkLabel: "Open MessageBird Dashboard",
  },
  plivo: {
    steps: [
      "Sign up at plivo.com and verify your account.",
      "From the Console, open Account → Keys & Credentials to copy your Auth ID and Auth Token.",
      "Buy an SMS-enabled number under Phone Numbers → Buy Numbers (or use a registered Sender ID).",
      "Enter the Auth ID, Auth Token, and From number/Sender ID below.",
    ],
    link: "https://console.plivo.com",
    linkLabel: "Open Plivo Console",
  },
  telnyx: {
    steps: [
      "Sign up at telnyx.com and complete verification.",
      "Create a Messaging Profile under Messaging → Programmable Messaging.",
      "Go to API Keys and create a V2 API Key.",
      "Buy a number and assign it to the messaging profile.",
      "Enter the API Key, From number, and (optionally) Messaging Profile ID below.",
    ],
    link: "https://portal.telnyx.com",
    linkLabel: "Open Telnyx Portal",
  },
  infobip: {
    steps: [
      "Sign up at infobip.com.",
      "From the homepage/API settings, copy your API Key and your account Base URL (e.g. xyz.api.infobip.com).",
      "Register a Sender ID / alphanumeric sender for your destination countries.",
      "Enter the API Key, Base URL, and Sender below.",
    ],
    link: "https://portal.infobip.com",
    linkLabel: "Open Infobip Portal",
  },
  clicksend: {
    steps: [
      "Sign up at clicksend.com and add credit.",
      "Open Account → API Credentials to copy your Username and API Key.",
      "Optionally register a dedicated number or alphanumeric Sender ID.",
      "Enter the Username, API Key, and From below.",
    ],
    link: "https://dashboard.clicksend.com/account/subaccounts",
    linkLabel: "Open ClickSend Dashboard",
  },
  smsbd: {
    steps: [
      "Register at smsbd.com.bd.",
      "After approval, log in and go to your profile to find your API credentials.",
      "Copy the API Token / User credential.",
      "Enter the credentials below.",
    ],
  },
  reve: {
    steps: [
      "Register at revesms.com or contact their sales team.",
      "Log in and navigate to your account settings to get API credentials.",
      "Copy the API key or username/password pair.",
      "Enter the credentials below.",
    ],
  },
  bulksmsbd: {
    steps: [
      "Register at bulksmsbd.com.",
      "After account activation, go to My Account → API credentials.",
      "Copy the API key.",
      "Enter the API key and your sender ID below.",
    ],
  },
  sms_dot_bd: {
    steps: [
      "Register at sms.com.bd.",
      "After account activation, find your API credentials in the account settings.",
      "Copy the API key or access token.",
      "Enter the credentials below.",
    ],
  },
  mimsms: {
    steps: [
      "Register at mimsms.com.",
      "After approval, log in and go to API Settings.",
      "Copy your API key.",
      "Enter the API key and sender ID below.",
    ],
  },
  fast2sms: {
    steps: [
      "Register at fast2sms.com (Indian mobile numbers only).",
      "After KYC approval, go to Dev API → Authorization to copy your API key.",
      'Choose route: "q" for Quick/Transactional or "dlt" for DLT promotional messages.',
      "For DLT route, register your sender ID and templates on the DLT portal first.",
      "Enter the API key, sender ID, and route below.",
    ],
    link: "https://www.fast2sms.com/dashboard/api",
    linkLabel: "Open Fast2SMS Dashboard",
  },
  msg91: {
    steps: [
      "Register at msg91.com and complete KYC verification.",
      "Go to Settings → API Keys (Authkey) and copy your Auth Key.",
      "Create and get a 6-character Sender ID approved under Settings → Sender ID.",
      "Choose route: 4 for Transactional or 1 for Promotional.",
      "For Indian traffic, register your content template on the DLT portal and enter the DLT Template ID.",
      "Enter the Auth Key, Sender ID, and Route below.",
    ],
    link: "https://control.msg91.com/app/",
    linkLabel: "Open MSG91 Dashboard",
  },
  amazon_sns: {
    steps: [
      "Log in to the AWS Console and navigate to IAM → Users → Add user.",
      'Attach the "AmazonSNSFullAccess" policy (or a scoped SNS SMS policy).',
      "Under Security Credentials, create an Access Key and copy the Access Key ID and Secret.",
      "Choose the AWS Region closest to your recipients (e.g. ap-south-1 for India, us-east-1 for global).",
      "Optionally set a Sender ID (alphanumeric, supported in select countries).",
      "For production, request an SNS SMS spending limit increase in AWS Support.",
      "Enter the Access Key, Secret, and Region below.",
    ],
    link: "https://console.aws.amazon.com/sns/v3/home#/mobile/text-messaging",
    linkLabel: "Open AWS SNS Console",
  },
}

export function SmsProvidersClient({ providers }: { providers: SmsProviderView[] }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="SMS gateways"
        description="Connect the SMS provider you want campaigns to send through. Stored credentials stay encrypted; leave a field blank to keep its current value."
      />
      <PageOverview feature="sms-gateways" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {providers.map((p) => (
          <ProviderCard key={p.provider} provider={p} />
        ))}
      </div>
    </div>
  )
}

function ProviderCard({ provider }: { provider: SmsProviderView }) {
  const router = useRouter()
  const [creds, setCreds] = useState<Record<string, string>>(() =>
    Object.fromEntries(provider.fields.map((f) => [f.key, provider.masked?.[f.key] ?? ""]))
  )
  const [senderId, setSenderId] = useState(provider.sender_id ?? "")
  const [isDefault, setIsDefault] = useState(provider.default)
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({})
  const [saving, setSaving] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)

  async function save() {
    for (const f of provider.fields) {
      if (f.required && !(creds[f.key] ?? "").trim()) {
        toast.error(`${f.label} is required.`)
        return
      }
    }
    setSaving(true)
    try {
      const res = await fetch(`/api/app/sms-providers/${provider.provider}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          credentials: creds,
          sender_id: senderId || null,
          default: isDefault,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(body?.message || "Could not save the gateway.")
        return
      }
      toast.success(body.message || `${provider.label} configuration saved.`)
      if (body.masked) setCreds((c) => ({ ...c, ...body.masked }))
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    setConfirmRemove(false)
    const res = await fetch(`/api/app/sms-providers/${provider.provider}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(`${provider.label} configuration removed.`)
      setCreds(Object.fromEntries(provider.fields.map((f) => [f.key, ""])))
      setSenderId("")
      setIsDefault(false)
      router.refresh()
    } else {
      toast.error("Could not remove the gateway.")
    }
  }

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <BrandLogo brand={provider.provider} label={provider.label} />
            <h3 className="text-sm leading-tight font-semibold">{provider.label}</h3>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {provider.configured && (
              <span className="flex items-center gap-1 text-xs text-green-700 dark:text-green-400">
                <CheckCircle className="h-3.5 w-3.5" /> Configured
              </span>
            )}
            {provider.default && <Badge>Default</Badge>}
          </div>
        </div>

        <div className="space-y-3">
          {provider.fields.map((field) => {
            const value = creds[field.key] ?? ""
            const secret = field.type === "password" && !showSecrets[field.key]
            return (
              <div key={field.key} className="space-y-1">
                <Label className="text-xs">
                  {field.label}
                  {field.required && " *"}
                </Label>
                <div className="relative">
                  <Input
                    type={secret || isMaskedValue(value) ? "password" : "text"}
                    value={value}
                    onFocus={() => {
                      // Clear the mask on focus so typing replaces (blank = keep stored).
                      if (isMaskedValue(value)) setCreds((c) => ({ ...c, [field.key]: "" }))
                    }}
                    onChange={(e) => setCreds((c) => ({ ...c, [field.key]: e.target.value }))}
                    placeholder={provider.configured ? "Stored (encrypted) — leave blank to keep" : ""}
                    className={field.type === "password" ? "pr-10" : ""}
                    autoComplete="off"
                  />
                  {field.type === "password" && (
                    <button
                      type="button"
                      onClick={() => setShowSecrets((s) => ({ ...s, [field.key]: !s[field.key] }))}
                      className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2"
                      tabIndex={-1}
                    >
                      {showSecrets[field.key] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  )}
                </div>
              </div>
            )
          })}

          <div className="space-y-1">
            <Label className="text-xs">Sender ID</Label>
            <Input value={senderId} onChange={(e) => setSenderId(e.target.value)} placeholder="Optional default sender" />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox checked={isDefault} onCheckedChange={(v) => setIsDefault(v === true)} />
            Use as the default gateway
          </label>

          <div className="flex gap-2 pt-1">
            <Button className="flex-1" onClick={save} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {saving ? "Saving…" : "Save"}
            </Button>
            {provider.configured && (
              <Button variant="outline" size="icon" title="Remove" onClick={() => setConfirmRemove(true)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        <SetupGuide providerKey={provider.provider} />
      </CardContent>

      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {provider.label}?</AlertDialogTitle>
            <AlertDialogDescription>
              The stored credentials will be deleted. Campaigns will use another configured gateway or the platform default.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}

function SetupGuide({ providerKey }: { providerKey: string }) {
  const [open, setOpen] = useState(false)
  const guide = SETUP_GUIDES[providerKey]
  if (!guide) return null
  return (
    <div className="border-t pt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="text-primary flex w-full items-center gap-1.5 text-left text-xs font-medium"
      >
        <BookOpen className="h-3.5 w-3.5 shrink-0" />
        Setup guide
        {open ? <ChevronUp className="ml-auto h-3 w-3" /> : <ChevronDown className="ml-auto h-3 w-3" />}
      </button>
      {open && (
        <div className="mt-2 space-y-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2.5 dark:border-blue-900/40 dark:bg-blue-900/20">
          <ol className="space-y-1">
            {guide.steps.map((step, i) => (
              <li key={i} className="flex gap-2 text-xs text-blue-700 dark:text-blue-400">
                <span className="shrink-0 font-medium text-blue-500">{i + 1}.</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          {guide.link && (
            <a
              href={guide.link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              {guide.linkLabel} →
            </a>
          )}
        </div>
      )}
    </div>
  )
}
