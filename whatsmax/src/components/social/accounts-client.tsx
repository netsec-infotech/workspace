"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Plus, Trash2, Share2, Loader2, AlertCircle, RefreshCw, KeyRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import {
  SOCIAL_NETWORKS,
  NETWORK_LABELS,
  SocialBrandIcon,
  type SocialNetwork,
} from "@/components/social/networks"

export interface SocialAccountRow {
  id: number
  network: string
  account_id: string
  name: string | null
  picture_url: string | null
  active: boolean
  token_expires_at?: string | null
  /** Server-computed (SocialAccount::needs_reconnect). */
  needs_reconnect: boolean
}

// Resolved with t() at render time (Accounts/Index.jsx `social.network_desc_*` / `social.manual_help_*`).
const NETWORK_DESCRIPTION_KEYS: Record<SocialNetwork, string> = {
  facebook: "social.network_desc_facebook",
  instagram: "social.network_desc_instagram",
  linkedin: "social.network_desc_linkedin",
  twitter: "social.network_desc_twitter",
  youtube: "social.network_desc_youtube",
  tiktok: "social.network_desc_tiktok",
}

const MANUAL_HELP_KEYS: Record<SocialNetwork, string> = {
  facebook: "social.manual_help_facebook",
  instagram: "social.manual_help_instagram",
  linkedin: "social.manual_help_linkedin",
  twitter: "social.manual_help_twitter",
  youtube: "social.manual_help_youtube",
  tiktok: "social.manual_help_tiktok",
}

const META_NETWORKS: string[] = ["facebook", "instagram"]

/** Per-network "Manual setup" modal — mirrors Accounts/Index.jsx ManualConnectModal. */
function ManualConnectDialog({
  network,
  onClose,
  onConnected,
}: {
  network: SocialNetwork
  onClose: () => void
  onConnected: () => void
}) {
  const { t } = useTranslation()
  const isMeta = META_NETWORKS.includes(network)
  const [form, setForm] = useState({ page_id: "", access_token: "", refresh_token: "" })
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [serverError, setServerError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    setServerError(null)
    const res = await fetch(`/api/app/social/accounts/manual/${network}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        access_token: form.access_token,
        refresh_token: isMeta ? null : form.refresh_token || null,
        page_id: isMeta ? form.page_id : null,
      }),
    }).catch(() => null)
    setSaving(false)

    const body = res ? await res.json().catch(() => ({})) : {}
    if (!res || !res.ok) {
      setErrors(body?.errors ?? {})
      setServerError(body?.message || t("social.manual_connect_failed"))
      return
    }
    toast.success(body?.message || t("social.account_connected"))
    onConnected()
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <SocialBrandIcon network={network} className="h-4 w-4" />
              {t("social.manual_title", { network: NETWORK_LABELS[network] })}
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              {t(MANUAL_HELP_KEYS[network])}
            </DialogDescription>
          </DialogHeader>

          {isMeta && (
            <div className="space-y-1.5">
              <Label htmlFor="manual-page-id">{t("social.manual_page_id")}</Label>
              <Input
                id="manual-page-id"
                className="font-mono text-xs"
                value={form.page_id}
                placeholder="1234567890123456"
                onChange={(e) => setForm({ ...form, page_id: e.target.value })}
              />
              {errors.page_id && <p className="text-destructive text-xs">{errors.page_id[0]}</p>}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="manual-access-token">{t("social.manual_access_token")}</Label>
            <Input
              id="manual-access-token"
              type="password"
              autoComplete="off"
              className="font-mono text-xs"
              value={form.access_token}
              placeholder="•••••"
              onChange={(e) => setForm({ ...form, access_token: e.target.value })}
            />
            <p className="text-muted-foreground text-xs">
              {t("social.manual_token_hint", { network: NETWORK_LABELS[network] })}
            </p>
          </div>

          {!isMeta && (
            <div className="space-y-1.5">
              <Label htmlFor="manual-refresh-token">{t("social.manual_refresh_token")}</Label>
              <Input
                id="manual-refresh-token"
                type="password"
                autoComplete="off"
                className="font-mono text-xs"
                value={form.refresh_token}
                placeholder="•••••"
                onChange={(e) => setForm({ ...form, refresh_token: e.target.value })}
              />
              {errors.refresh_token && (
                <p className="text-destructive text-xs">{errors.refresh_token[0]}</p>
              )}
            </div>
          )}

          {serverError && (
            <p className="text-destructive flex items-start gap-1.5 text-xs">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {serverError}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={saving || !form.access_token.trim() || (isMeta && !form.page_id.trim())}
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {saving ? t("social.manual_connecting") : t("social.manual_connect")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function AccountsClient({ accounts }: { accounts: SocialAccountRow[] }) {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useSearchParams()
  const [connecting, setConnecting] = useState<string | null>(null)
  const [manualNet, setManualNet] = useState<SocialNetwork | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SocialAccountRow | null>(null)

  // Surface the ?success / ?error message the OAuth callback redirects back with,
  // then strip the params so a refresh doesn't re-toast. A ref keeps it one-shot.
  const flashHandled = useRef(false)
  useEffect(() => {
    const success = params.get("success")
    const error = params.get("error")
    if (!success && !error) return
    if (flashHandled.current) return
    flashHandled.current = true
    if (success) toast.success(success)
    if (error) toast.error(error, { duration: 12_000 })
    router.replace("/app/social/accounts")
  }, [params, router])

  function connectOauth(network: string) {
    setConnecting(network)
    // The connect route answers with a 302 to the provider, which the client router
    // cannot follow, so this has to be a full-page navigation.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/api/app/social/oauth/${network}/connect`)
  }

  async function disconnect() {
    if (!deleteTarget) return
    const res = await fetch(`/api/app/social/accounts/${deleteTarget.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("social.account_disconnected"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("social.disconnect_failed"))
    }
    setDeleteTarget(null)
  }

  // Group accounts by network — multiple accounts per network are supported.
  const byNetwork = new Map<string, SocialAccountRow[]>()
  for (const a of accounts) byNetwork.set(a.network, [...(byNetwork.get(a.network) ?? []), a])

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("social.accounts_heading")}
        description={t("social.accounts_subtitle")}
      >
        {accounts.length > 0 && (
          <Button asChild>
            <Link href="/app/social/composer">
              <Share2 className="mr-2 h-4 w-4" /> {t("social.new_post")}
            </Link>
          </Button>
        )}
      </PageHeader>

      <PageOverview feature="social-accounts" />

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {SOCIAL_NETWORKS.map((net) => {
          const connected = byNetwork.get(net) ?? []
          // Server-computed: expired tokens with a refresh token renew automatically
          // and must not scare the user into reconnecting.
          const hasExpired = connected.some((a) => a.needs_reconnect)

          return (
            <Card key={net} className="flex flex-col gap-0 py-0">
              <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b p-4">
                <span className="bg-muted flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
                  <SocialBrandIcon network={net} className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <CardTitle className="text-sm">{NETWORK_LABELS[net]}</CardTitle>
                  <p className="text-muted-foreground truncate text-xs">
                    {t(NETWORK_DESCRIPTION_KEYS[net])}
                  </p>
                </div>
                {hasExpired && (
                  <span title={t("social.token_expired")}>
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
                  </span>
                )}
              </CardHeader>

              {connected.length > 0 && (
                <CardContent className="p-0">
                  <ul className="divide-y">
                    {connected.map((a) => (
                      <li key={a.id} className="flex items-center gap-3 px-4 py-2.5">
                        <Avatar className="h-7 w-7">
                          {a.picture_url && <AvatarImage src={a.picture_url} alt={a.name ?? ""} />}
                          <AvatarFallback className="text-xs">
                            {(a.name?.[0] ?? "?").toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium">{a.name ?? a.account_id}</p>
                          {a.needs_reconnect ? (
                            <p className="text-xs text-amber-500">{t("social.token_expired")}</p>
                          ) : (
                            <p className="text-xs text-green-600">{t("common.active")}</p>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive h-7 w-7"
                          title={t("social.disconnect")}
                          onClick={() => setDeleteTarget(a)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              )}

              <CardFooter className="mt-auto flex-col gap-1.5 p-3">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full text-xs"
                  disabled={connecting !== null}
                  onClick={() => connectOauth(net)}
                >
                  {connecting === net ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : connected.length > 0 ? (
                    <RefreshCw className="mr-1.5 h-3 w-3" />
                  ) : (
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  {connected.length > 0
                    ? hasExpired
                      ? t("social.reconnect_add_another")
                      : t("social.add_another_account")
                    : t("social.connect_network", { network: NETWORK_LABELS[net] })}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground w-full text-xs"
                  onClick={() => setManualNet(net)}
                >
                  <KeyRound className="mr-1.5 h-3 w-3" /> {t("social.manual_setup")}
                </Button>
              </CardFooter>
            </Card>
          )
        })}
      </div>

      {accounts.length === 0 && (
        <div className="rounded-xl border-2 border-dashed p-10 text-center">
          <Share2 className="text-muted-foreground/50 mx-auto mb-3 h-8 w-8" />
          <p className="font-medium">{t("social.no_accounts_yet")}</p>
          <p className="text-muted-foreground mt-1 text-sm">
            {t("social.no_accounts_yet_hint")}
          </p>
        </div>
      )}

      {manualNet && (
        <ManualConnectDialog
          key={manualNet}
          network={manualNet}
          onClose={() => setManualNet(null)}
          onConnected={() => {
            setManualNet(null)
            router.refresh()
          }}
        />
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("social.disconnect_confirm", {
                name: deleteTarget?.name ?? t("social.account_fallback"),
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("social.disconnect_description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={disconnect}>{t("social.disconnect")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
