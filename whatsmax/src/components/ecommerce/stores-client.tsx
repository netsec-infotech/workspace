"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import {
  CheckCircle,
  AlertCircle,
  Clock,
  Trash2,
  RefreshCw,
  Copy,
  Check,
  Eye,
  EyeOff,
  ShoppingBag,
  Store,
  PlugZap,
  Loader2,
  ExternalLink,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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

export type CredentialField = {
  key: string
  label: string
  type: "text" | "password"
  required: boolean
}
export interface PlatformOption {
  platform: string
  label: string
  fields: CredentialField[]
}
export interface StoreRow {
  id: string
  platform: string
  name: string | null
  domain: string
  status: string
  last_test_status: string
  last_test_message: string | null
  last_tested_at: string | null
  customers_synced_at: string | null
  orders_synced_at: string | null
  products_synced_at: string | null
  webhook_url: string
}

/** Outcome of an OAuth round-trip, carried back as ?success= / ?error= / ?woo=return. */
export interface StoresFlash {
  success?: string | null
  error?: string | null
}

/** Whether one-click OAuth is available per platform (admin-configured app credentials). */
export type OAuthAvailability = Record<string, boolean>

// domainLabel / guide hold i18n keys (ecommerce.*), resolved with t() at render time.
const PLATFORM_META: Record<
  string,
  { color: string; Icon: typeof Store; domainLabel: string; domainPlaceholder: string; guide: string[] }
> = {
  shopify: {
    color: "#95BF47",
    Icon: ShoppingBag,
    domainLabel: "ecommerce.shopify_domain_label",
    domainPlaceholder: "your-store.myshopify.com",
    guide: [
      "ecommerce.shopify_guide_1",
      "ecommerce.shopify_guide_2",
      "ecommerce.shopify_guide_3",
      "ecommerce.shopify_guide_4",
    ],
  },
  woocommerce: {
    color: "#96588A",
    Icon: Store,
    domainLabel: "ecommerce.woocommerce_domain_label",
    domainPlaceholder: "https://yourstore.com",
    guide: [
      "ecommerce.woocommerce_guide_1",
      "ecommerce.woocommerce_guide_2",
      "ecommerce.woocommerce_guide_3",
      "ecommerce.woocommerce_guide_4",
    ],
  },
  bigcommerce: {
    color: "#34313F",
    Icon: Store,
    domainLabel: "ecommerce.bigcommerce_domain_label",
    domainPlaceholder: "abcde1234",
    guide: [
      "ecommerce.bigcommerce_guide_1",
      "ecommerce.bigcommerce_guide_2",
      "ecommerce.bigcommerce_guide_3",
      "ecommerce.bigcommerce_guide_4",
    ],
  },
}

function fmt(value: string | null): string {
  return value ? new Date(value).toLocaleString() : "—"
}

function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation()
  if (status === "connected") {
    return (
      <span className="flex items-center gap-1 text-xs text-green-700 dark:text-green-400">
        <CheckCircle className="h-3.5 w-3.5" /> {t("ecommerce.connected")}
      </span>
    )
  }
  if (status === "error") {
    return (
      <span className="flex items-center gap-1 text-xs text-red-700 dark:text-red-400">
        <AlertCircle className="h-3.5 w-3.5" /> {t("ecommerce.error")}
      </span>
    )
  }
  return (
    <span className="text-muted-foreground flex items-center gap-1 text-xs">
      <Clock className="h-3.5 w-3.5" /> {t("ecommerce.pending")}
    </span>
  )
}

function CopyField({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="bg-muted flex items-center gap-2 rounded-lg px-3 py-2">
      <code className="text-muted-foreground flex-1 truncate text-[11px]">{value}</code>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(value)
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        }}
        className="text-muted-foreground hover:text-foreground shrink-0"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-green-700 dark:text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  )
}

function ConnectedStoreCard({
  store,
  onDelete,
}: {
  store: StoreRow
  onDelete: (s: StoreRow) => void
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const meta = PLATFORM_META[store.platform] ?? PLATFORM_META.woocommerce
  const Icon = meta.Icon
  const [busy, setBusy] = useState<"test" | "sync" | null>(null)

  async function act(kind: "test" | "sync") {
    setBusy(kind)
    const res = await fetch(`/api/app/ecommerce/stores/${store.id}/${kind}`, { method: "POST" })
    setBusy(null)
    const b = await res.json().catch(() => ({}))
    if (res.ok) {
      toast.success(b?.message || (kind === "test" ? t("ecommerce.test_ok") : t("ecommerce.sync_queued")))
    } else {
      toast.error(b?.message || (kind === "test" ? t("ecommerce.test_failed") : t("ecommerce.action_failed")))
    }
    // A failed test still updates status / last_test_message on the card.
    router.refresh()
  }

  return (
    <div className="space-y-3 rounded-xl border p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: meta.color }}
          >
            <Icon className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">{store.name}</h3>
            <p className="text-muted-foreground truncate text-xs">{store.domain}</p>
          </div>
        </div>
        <StatusBadge status={store.status} />
      </div>

      {store.last_test_message && (
        <p
          className={`text-xs ${store.last_test_status === "ok" ? "text-muted-foreground" : "text-red-700 dark:text-red-400"}`}
        >
          {store.last_test_message}
        </p>
      )}

      <div className="text-muted-foreground space-y-1 text-xs">
        <div>{t("ecommerce.customers_synced")}: {fmt(store.customers_synced_at)}</div>
        <div>{t("ecommerce.orders_synced")}: {fmt(store.orders_synced_at)}</div>
        <div>{t("ecommerce.products_synced")}: {fmt(store.products_synced_at)}</div>
      </div>

      <div>
        <p className="text-muted-foreground mb-1 text-[11px] font-medium">{t("ecommerce.webhook_url")}</p>
        <CopyField value={store.webhook_url} />
      </div>

      <div className="flex gap-2 pt-1">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => act("test")}
          disabled={busy !== null}
        >
          {busy === "test" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t("ecommerce.test")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => act("sync")}
          disabled={busy !== null}
        >
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${busy === "sync" ? "animate-spin" : ""}`} />
          {t("ecommerce.sync")}
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="text-muted-foreground hover:text-red-700 dark:hover:text-red-400"
          onClick={() => onDelete(store)}
          aria-label={t("ecommerce.disconnect")}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

function ConnectForm({ platforms, oauth }: { platforms: PlatformOption[]; oauth: OAuthAvailability }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [platform, setPlatform] = useState(platforms[0]?.platform ?? "shopify")
  const [name, setName] = useState("")
  const [domain, setDomain] = useState("")
  const [credentials, setCredentials] = useState<Record<string, string>>({})
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({})
  const [saving, setSaving] = useState(false)

  const current = platforms.find((p) => p.platform === platform) ?? platforms[0]
  const meta = PLATFORM_META[platform] ?? PLATFORM_META.woocommerce

  function changePlatform(p: string) {
    setPlatform(p)
    setCredentials({})
    setShowSecrets({})
  }

  // OAuth apps let the merchant authorize without pasting API keys. Only offered
  // when the platform's app credentials are configured by the admin (Woo needs
  // none). BigCommerce has no "start" step — it is installed from the merchant's
  // own control panel, so it gets a hint instead of a button.
  const oauthAvailable = oauth[platform] === true
  const canStartOauth = domain.trim().length > 0

  function startOauth() {
    const base = `/api/app/ecommerce/oauth/${platform}/connect`
    const param = platform === "shopify" ? "shop" : "store_url"
    // Full navigation: the connect route answers with a 302 to the provider, which
    // the client router cannot follow.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = `${base}?${param}=${encodeURIComponent(domain.trim())}`
  }

  const requiredFilled =
    domain.trim().length > 0 &&
    (current?.fields ?? []).every((f) => !f.required || (credentials[f.key] ?? "").trim().length > 0)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const res = await fetch("/api/app/ecommerce/stores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform, name: name || null, domain, credentials }),
    })
    setSaving(false)
    const b = await res.json().catch(() => ({}))
    if (res.ok) {
      toast.success(b?.message || t("ecommerce.store_connected", { name: current?.label ?? t("ecommerce.store_name") }))
      setName("")
      setDomain("")
      setCredentials({})
    } else {
      // "Could not connect: <platform message>" — the store row is still saved
      // (status Error) so the credentials can be corrected and retried.
      toast.error(b?.message || t("ecommerce.connect_failed"))
    }
    router.refresh()
  }

  return (
    <div className="space-y-4 rounded-xl border p-5">
      <div className="flex items-center gap-2">
        <PlugZap className="text-brand h-5 w-5" />
        <h3 className="text-sm font-semibold">{t("ecommerce.connect_store")}</h3>
      </div>

      <div className="flex flex-wrap gap-2">
        {platforms.map((p) => {
          const PIcon = (PLATFORM_META[p.platform] ?? PLATFORM_META.woocommerce).Icon
          const active = p.platform === platform
          return (
            <button
              key={p.platform}
              type="button"
              onClick={() => changePlatform(p.platform)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                active ? "border-brand bg-primary/5 text-brand" : "text-muted-foreground"
              }`}
            >
              <PIcon className="h-4 w-4" /> {p.label}
            </button>
          )
        })}
      </div>

      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-2">
          <Label>{t("ecommerce.store_name")}</Label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={current?.label}
          />
        </div>

        <div className="space-y-2">
          <Label>
            {t(meta.domainLabel)} <span className="text-red-700 dark:text-red-400">*</span>
          </Label>
          <Input
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder={meta.domainPlaceholder}
          />
        </div>

        {oauthAvailable && platform === "bigcommerce" && (
          <div className="border-brand/30 bg-primary/5 text-muted-foreground space-y-1 rounded-lg border p-3 text-xs">
            <p className="text-foreground font-medium">{t("ecommerce.oauth_one_click")}</p>
            <p>{t("ecommerce.bc_install_hint")}</p>
          </div>
        )}

        {oauthAvailable && platform !== "bigcommerce" && (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={startOauth}
            disabled={!canStartOauth}
          >
            <ExternalLink className="mr-2 h-4 w-4" />
            {t("ecommerce.connect_with")} {current?.label ?? "OAuth"}
          </Button>
        )}

        {oauthAvailable && (
          <div className="flex items-center gap-2">
            <span className="bg-border h-px flex-1" />
            <span className="text-muted-foreground text-[11px]">{t("ecommerce.or_manual")}</span>
            <span className="bg-border h-px flex-1" />
          </div>
        )}

        {(current?.fields ?? []).map((field) => (
          <div key={field.key} className="space-y-2">
            <Label>
              {field.label}
              {field.required && <span className="text-red-700 dark:text-red-400"> *</span>}
            </Label>
            <div className="relative">
              <Input
                type={field.type === "password" && !showSecrets[field.key] ? "password" : "text"}
                value={credentials[field.key] ?? ""}
                onChange={(e) =>
                  setCredentials((c) => ({ ...c, [field.key]: e.target.value }))
                }
                className="pr-10"
              />
              {field.type === "password" && (
                <button
                  type="button"
                  onClick={() => setShowSecrets((s) => ({ ...s, [field.key]: !s[field.key] }))}
                  className="text-muted-foreground hover:text-foreground absolute right-2 top-1/2 -translate-y-1/2"
                >
                  {showSecrets[field.key] ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>
          </div>
        ))}

        <Button type="submit" className="w-full" disabled={saving || !requiredFilled}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {saving ? t("ecommerce.connecting") : t("ecommerce.connect")}
        </Button>
      </form>

      {meta.guide.length > 0 && (
        <div className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2.5 dark:border-blue-900/40 dark:bg-blue-900/20">
          <ol className="space-y-1">
            {meta.guide.map((step, i) => (
              <li key={i} className="flex gap-2 text-xs text-blue-700 dark:text-blue-400">
                <span className="shrink-0 font-medium text-blue-500">{i + 1}.</span>
                <span>{t(step)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

export function StoresClient({
  stores,
  platforms,
  oauth = { woocommerce: true },
  flash = null,
}: {
  stores: StoreRow[]
  platforms: PlatformOption[]
  oauth?: OAuthAvailability
  flash?: StoresFlash | null
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [deleteTarget, setDeleteTarget] = useState<StoreRow | null>(null)
  const [banner, setBanner] = useState<StoresFlash | null>(flash)
  const flashShown = useRef(false)

  // OAuth exits land here with ?success= / ?error= / ?woo=return (the Laravel
  // flash). Toast once, keep the banner, and drop the params so a reload or a
  // shared link doesn't replay the message.
  useEffect(() => {
    if (flashShown.current || !flash || (!flash.success && !flash.error)) return
    flashShown.current = true
    if (flash.error) toast.error(flash.error)
    else if (flash.success) toast.success(flash.success)
    router.replace("/app/ecommerce/stores", { scroll: false })
  }, [flash, router])

  async function disconnect() {
    if (!deleteTarget) return
    const res = await fetch(`/api/app/ecommerce/stores/${deleteTarget.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("ecommerce.store_disconnected"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("ecommerce.disconnect_failed"))
    }
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("ecommerce.title")}
        description={t("ecommerce.subtitle")}
      />

      <PageOverview feature="stores" />

      {banner?.success && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-lg bg-green-50 px-4 py-2 text-sm text-green-800 dark:bg-green-900/30 dark:text-green-200"
        >
          <span>{banner.success}</span>
          <button type="button" className="text-xs underline" onClick={() => setBanner(null)}>
            {t("common.dismiss")}
          </button>
        </div>
      )}
      {banner?.error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-200"
        >
          <span>{banner.error}</span>
          <button type="button" className="text-xs underline" onClick={() => setBanner(null)}>
            {t("common.dismiss")}
          </button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid content-start gap-4 sm:grid-cols-2 lg:col-span-2">
          {stores.length === 0 && (
            <p className="text-muted-foreground text-sm sm:col-span-2">{t("ecommerce.no_stores")}</p>
          )}
          {stores.map((s) => (
            <ConnectedStoreCard key={s.id} store={s} onDelete={setDeleteTarget} />
          ))}
        </div>
        <div>
          <ConnectForm platforms={platforms} oauth={oauth} />
        </div>
      </div>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("ecommerce.confirm_disconnect")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("ecommerce.confirm_disconnect_body", {
                name: deleteTarget?.name ?? t("ecommerce.this_store"),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={disconnect}>{t("ecommerce.disconnect")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
