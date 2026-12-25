"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Image from "next/image"
import { signOut } from "next-auth/react"
import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"
import { toast } from "sonner"
import {
  Loader2,
  ShieldCheck,
  ShieldOff,
  Monitor,
  Globe,
  Smartphone,
  LogOut,
  Trash2,
  AlertTriangle,
  Upload,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PasswordConfirmDialog } from "@/components/account/password-confirm-dialog"
import { PageOverview } from "@/components/page-overview"
import { TimezonePicker } from "@/components/ui/timezone-picker"

interface ProfileUser {
  name: string
  email: string
  locale: string | null
  timezone: string | null
  avatar_url: string | null
  theme: "light" | "dark"
  two_factor_enabled: boolean
  created_at: string
}

const NO_LOCALE = "__none__"

/** Two-letter stand-in while no photo is set — matches the topbar avatar. */
function photoInitials(name: string) {
  return (
    name
      .split(/\s+/)
      .map((w) => w[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  )
}

export function ProfileClient({
  user,
  locales,
}: {
  user: ProfileUser
  locales: { code: string; name: string }[]
}) {
  // Deep links from the search palette: /app/profile?tab=security|sessions.
  const { t } = useTranslation()
  const searchParams = useSearchParams()
  const tab = searchParams.get("tab")
  const initialTab = ["profile", "password", "security", "sessions", "danger"].includes(tab ?? "")
    ? (tab as string)
    : "profile"

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title={t("profile.edit")} description={t("profile.subtitle")} />

      <PageOverview feature="profile" />

      <Tabs defaultValue={initialTab}>
        <TabsList>
          <TabsTrigger value="profile">{t("profile.edit")}</TabsTrigger>
          <TabsTrigger value="password">{t("profile.password")}</TabsTrigger>
          <TabsTrigger value="security">{t("profile.tab_security")}</TabsTrigger>
          <TabsTrigger value="sessions">{t("profile.tab_sessions")}</TabsTrigger>
          <TabsTrigger value="danger">{t("profile.tab_account")}</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <ProfileTab user={user} locales={locales} />
        </TabsContent>
        <TabsContent value="password">
          <PasswordTab />
        </TabsContent>
        <TabsContent value="security">
          <SecurityTab enabled={user.two_factor_enabled} />
        </TabsContent>
        <TabsContent value="sessions">
          <SessionsTab />
        </TabsContent>
        <TabsContent value="danger">
          <DeleteAccountTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function ProfileTab({
  user,
  locales,
}: {
  user: ProfileUser
  locales: { code: string; name: string }[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email)
  const [locale, setLocale] = useState(user.locale ?? NO_LOCALE)
  const [timezone, setTimezone] = useState(user.timezone ?? "UTC")
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url)
  const [photoBusy, setPhotoBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function onPhotoPicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    // Reset the input so re-picking the same file fires change again.
    e.target.value = ""
    if (!file) return
    setPhotoBusy(true)
    const body = new FormData()
    body.append("avatar", file)
    const res = await fetch("/api/app/profile/avatar", { method: "POST", body })
    setPhotoBusy(false)
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      const firstErr =
        err?.errors && Object.values(err.errors)[0]
          ? (Object.values(err.errors)[0] as string[])[0]
          : null
      toast.error(firstErr || err?.message || t("profile.photo_failed"))
      return
    }
    const data = await res.json().catch(() => ({}))
    setAvatarUrl(data?.avatar_url ?? null)
    toast.success(t("profile.photo_updated"))
    router.refresh()
  }

  async function onPhotoRemove() {
    setPhotoBusy(true)
    const res = await fetch("/api/app/profile/avatar", { method: "DELETE" })
    setPhotoBusy(false)
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      toast.error(err?.message || t("profile.photo_failed"))
      return
    }
    setAvatarUrl(null)
    toast.success(t("profile.photo_removed"))
    router.refresh()
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const res = await fetch("/api/app/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        locale: locale === NO_LOCALE ? null : locale,
        timezone,
      }),
    })
    setSaving(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      const firstErr =
        body?.errors && Object.values(body.errors)[0]
          ? (Object.values(body.errors)[0] as string[])[0]
          : null
      toast.error(firstErr || body?.message || t("profile.save_failed"))
      return
    }
    toast.success(t("profile.updated"))
    router.refresh()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("profile.profile_information")}</CardTitle>
        <CardDescription>{t("profile.profile_information_intro")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-sm font-medium">{t("profile.photo")}</label>
            <div className="flex items-center gap-4">
              <Avatar size="lg" className="size-16">
                {avatarUrl && <AvatarImage src={avatarUrl} alt={name} />}
                <AvatarFallback className="text-base">{photoInitials(name)}</AvatarFallback>
              </Avatar>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={onPhotoPicked}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={photoBusy}
                    onClick={() => fileRef.current?.click()}
                  >
                    {photoBusy ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="mr-2 h-4 w-4" />
                    )}
                    {avatarUrl ? t("profile.photo_change") : t("profile.photo_upload")}
                  </Button>
                  {avatarUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={photoBusy}
                      onClick={onPhotoRemove}
                    >
                      <Trash2 className="mr-2 h-4 w-4" /> {t("common.remove")}
                    </Button>
                  )}
                </div>
                <p className="text-muted-foreground text-xs">{t("profile.photo_hint")}</p>
              </div>
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium">{t("common.name")}</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium">{t("profile.email_address")}</label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-sm font-medium">{t("client.language")}</label>
              <Select value={locale} onValueChange={setLocale}>
                <SelectTrigger>
                  <SelectValue placeholder={t("profile.language_default")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_LOCALE}>{t("profile.system_default")}</SelectItem>
                  {locales.map((l) => (
                    <SelectItem key={l.code} value={l.code}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">{t("settings.timezone")}</label>
              {/* Full IANA list (Laravel TimezonePicker); the theme is set from the topbar toggle. */}
              <TimezonePicker value={timezone} onChange={setTimezone} />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("profile.save_changes")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

function PasswordTab() {
  const { t } = useTranslation()
  const [saving, setSaving] = useState(false)
  const [current, setCurrent] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const res = await fetch("/api/app/profile/password", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        current_password: current,
        password,
        password_confirmation: confirm,
      }),
    })
    setSaving(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      const firstErr =
        body?.errors && Object.values(body.errors)[0]
          ? (Object.values(body.errors)[0] as string[])[0]
          : null
      toast.error(firstErr || body?.message || t("profile.password_update_failed"))
      return
    }
    toast.success(t("profile.password_updated"))
    setCurrent("")
    setPassword("")
    setConfirm("")
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("profile.update_password")}</CardTitle>
        <CardDescription>{t("profile.update_password_intro")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-sm font-medium">{t("profile.current_password")}</label>
            <Input
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium">{t("profile.new_password")}</label>
            <Input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium">{t("profile.confirm_new_password")}</label>
            <Input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("profile.update_password")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

function SecurityTab({ enabled: initialEnabled }: { enabled: boolean }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [enabled, setEnabled] = useState(initialEnabled)
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null)
  const [code, setCode] = useState("")
  const [loading, setLoading] = useState(false)
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [showCodes, setShowCodes] = useState(false)
  const [confirmAction, setConfirmAction] = useState<"disable" | "regenerate" | null>(null)

  // TwoFactorController::show re-renders the recovery codes while 2FA is on.
  async function viewCodes() {
    if (showCodes) {
      setShowCodes(false)
      return
    }
    setLoading(true)
    const res = await fetch("/api/app/profile/2fa")
    setLoading(false)
    if (!res.ok) {
      toast.error(t("profile.two_factor_codes_load_failed"))
      return
    }
    const data = await res.json().catch(() => ({}))
    setRecoveryCodes(data.recovery_codes ?? [])
    setShowCodes(true)
  }

  async function startSetup() {
    setLoading(true)
    const res = await fetch("/api/app/profile/2fa", { method: "POST" })
    setLoading(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || t("profile.two_factor_setup_failed"))
      return
    }
    const data = await res.json()
    setSetup({ secret: data.secret, qr: data.qr })
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    const res = await fetch("/api/app/profile/2fa/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code.trim() }),
    })
    setLoading(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || t("profile.two_factor_invalid_code"))
      return
    }
    const data = await res.json()
    setRecoveryCodes(data.recovery_codes ?? [])
    setShowCodes(true)
    setEnabled(true)
    setSetup(null)
    setCode("")
    toast.success(t("profile.two_factor_enabled_toast"))
    router.refresh()
  }

  // Both actions are password-confirmed (TwoFactorController::disable / ::regenerateCodes).
  async function disable(password: string): Promise<string | null> {
    const res = await fetch("/api/app/profile/2fa", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      return body?.errors?.password?.[0] || body?.message || t("profile.two_factor_disable_failed")
    }
    setEnabled(false)
    setRecoveryCodes([])
    setShowCodes(false)
    toast.success(t("profile.two_factor_disabled_toast"))
    router.refresh()
    return null
  }

  async function regenerate(password: string): Promise<string | null> {
    const res = await fetch("/api/app/profile/2fa/recovery-codes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      return body?.errors?.password?.[0] || body?.message || t("profile.two_factor_regenerate_failed")
    }
    setRecoveryCodes(body.recovery_codes ?? [])
    setShowCodes(true)
    toast.success(t("profile.two_factor_regenerated_toast"))
    return null
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="bg-muted text-muted-foreground flex h-10 w-10 items-center justify-center rounded-lg">
            {enabled ? <ShieldCheck className="h-5 w-5" /> : <ShieldOff className="h-5 w-5" />}
          </div>
          <div>
            <CardTitle>{t("profile.two_factor")}</CardTitle>
            <CardDescription>
              {enabled
                ? t("profile.two_factor_enabled_desc")
                : t("profile.two_factor_disabled_desc")}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {!enabled && !setup && (
          <Button onClick={startSetup} disabled={loading}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("profile.two_factor_enable")}
          </Button>
        )}

        {!enabled && setup && (
          <div className="space-y-4">
            <p className="text-muted-foreground text-sm">
              {t("profile.two_factor_scan_instructions")}
            </p>
            <div className="flex flex-col items-start gap-4 sm:flex-row">
              <div className="rounded-lg border bg-white p-2">
                <Image
                  src={setup.qr}
                  alt={t("profile.two_factor_qr_alt")}
                  width={160}
                  height={160}
                  unoptimized
                  className="h-40 w-40"
                />
              </div>
              <div>
                <p className="text-muted-foreground mb-1 text-xs">{t("profile.two_factor_enter_manually")}</p>
                <code className="bg-muted rounded px-2 py-1 font-mono text-sm">
                  {setup.secret}
                </code>
              </div>
            </div>
            <form onSubmit={confirm} className="flex items-end gap-3">
              <div className="space-y-1">
                <label className="text-sm font-medium">{t("profile.two_factor_verification_code")}</label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="000000"
                  maxLength={6}
                  className="w-40"
                  inputMode="numeric"
                />
              </div>
              <Button type="submit" disabled={loading || code.trim().length < 6}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t("auth.confirm")}
              </Button>
            </form>
          </div>
        )}

        {enabled && (
          <div className="space-y-4">
            {showCodes && (
              <div className="space-y-2">
                <p className="text-sm font-medium">{t("profile.two_factor_recovery_codes")}</p>
                <p className="text-muted-foreground text-xs">
                  {t("profile.two_factor_recovery_codes_hint")}
                </p>
                <div className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-3">
                  {recoveryCodes.map((c) => (
                    <code key={c} className="font-mono text-xs">
                      {c}
                    </code>
                  ))}
                  {recoveryCodes.length === 0 && (
                    <p className="text-muted-foreground col-span-2 text-xs">
                      {t("profile.two_factor_no_codes_left")}
                    </p>
                  )}
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={viewCodes} disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {showCodes ? t("profile.two_factor_hide_codes") : t("profile.two_factor_show_codes")}
              </Button>
              <Button
                variant="outline"
                onClick={() => setConfirmAction("regenerate")}
                disabled={loading}
              >
                {t("profile.two_factor_regenerate_codes")}
              </Button>
              <Button
                variant="destructive"
                onClick={() => setConfirmAction("disable")}
                disabled={loading}
              >
                {t("profile.two_factor_disable")}
              </Button>
            </div>
          </div>
        )}

        <PasswordConfirmDialog
          open={confirmAction !== null}
          onOpenChange={(open) => !open && setConfirmAction(null)}
          title={
            confirmAction === "regenerate"
              ? t("profile.two_factor_regenerate_codes")
              : t("profile.two_factor_disable_title")
          }
          description={
            confirmAction === "regenerate"
              ? t("profile.two_factor_regenerate_confirm_desc")
              : t("profile.two_factor_disable_confirm_desc")
          }
          confirmLabel={confirmAction === "regenerate" ? t("profile.two_factor_regenerate") : t("profile.two_factor_disable")}
          destructive={confirmAction !== "regenerate"}
          onConfirm={(password) =>
            confirmAction === "regenerate" ? regenerate(password) : disable(password)
          }
        />
      </CardContent>
    </Card>
  )
}

interface SessionRow {
  id: string
  ip_address: string | null
  user_agent: string
  last_active_at: string
  is_current: boolean
}

function describeDevice(ua: string, t: TFunction): { label: string; mobile: boolean } {
  const u = ua.toLowerCase()
  const mobile = /mobile|iphone|android|ipad/.test(u)
  let browser = t("profile.browser")
  if (u.includes("edg")) browser = "Edge"
  else if (u.includes("chrome")) browser = "Chrome"
  else if (u.includes("firefox")) browser = "Firefox"
  else if (u.includes("safari")) browser = "Safari"
  let os = ""
  if (u.includes("windows")) os = "Windows"
  else if (u.includes("mac os") || u.includes("macintosh")) os = "macOS"
  else if (u.includes("android")) os = "Android"
  else if (u.includes("iphone") || u.includes("ipad") || u.includes("ios")) os = "iOS"
  else if (u.includes("linux")) os = "Linux"
  return { label: os ? t("profile.device_on", { browser, os }) : browser, mobile }
}

function timeAgo(iso: string, t: TFunction): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return t("profile.time_recently")
  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000))
  if (secs < 60) return t("profile.time_just_now")
  const mins = Math.floor(secs / 60)
  if (mins < 60) return t("profile.time_min_ago", { count: mins })
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return t("profile.time_hr_ago", { count: hrs })
  const days = Math.floor(hrs / 24)
  return days === 1 ? t("profile.time_day_ago", { count: days }) : t("profile.time_days_ago", { count: days })
}

function SessionsTab() {
  const { t } = useTranslation()
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [revoking, setRevoking] = useState(false)
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null)

  // `loading` starts true and is only flipped back on here: raising it again up
  // front would be a synchronous setState inside the mount effect below.
  const load = useCallback(async () => {
    const res = await fetch("/api/app/profile/sessions")
    setLoading(false)
    if (!res.ok) return
    const data = await res.json().catch(() => ({ sessions: [] }))
    setSessions(data.sessions ?? [])
  }, [])

  useEffect(() => {
    // The fetch inside only calls setState after awaiting, so this is not the
    // cascading-render case the rule is after; it cannot see past the async call.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  // SessionController::destroy validates `current_password` before revoking.
  // `target` is a session id, or "others" for every session but this one.
  async function revoke(target: string, password: string): Promise<string | null> {
    setRevoking(true)
    const res = await fetch("/api/app/profile/sessions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(target === "others" ? { password } : { id: target, password }),
    })
    setRevoking(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      return body?.errors?.password?.[0] || body?.message || t("profile.session_revoke_failed")
    }
    toast.success(target === "others" ? t("profile.other_sessions_revoked") : t("profile.session_revoked"))
    setLoading(true)
    void load()
    return null
  }

  const hasOthers = sessions.some((s) => !s.is_current)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("profile.active_sessions")}</CardTitle>
        <CardDescription>{t("profile.active_sessions_intro")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="text-muted-foreground flex items-center gap-2 py-4 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("profile.loading_sessions")}
          </div>
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => {
              const { label, mobile } = describeDevice(s.user_agent, t)
              const Icon = mobile ? Smartphone : Monitor
              return (
                <div
                  key={s.id}
                  className="flex items-start gap-3 rounded-lg border bg-muted/40 px-4 py-3"
                >
                  <Icon className="text-muted-foreground mt-0.5 h-5 w-5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{label}</p>
                    <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1">
                        <Globe className="h-3 w-3" />
                        {s.ip_address || t("profile.unknown_ip")}
                      </span>
                      <span>· {timeAgo(s.last_active_at, t)}</span>
                    </div>
                  </div>
                  {s.is_current ? (
                    <Badge variant="secondary">{t("profile.current_session")}</Badge>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setRevokeTarget(s.id)}
                      disabled={revoking}
                    >
                      {t("profile.revoke")}
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {hasOthers && (
          <Button variant="outline" onClick={() => setRevokeTarget("others")} disabled={revoking}>
            {revoking ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="mr-2 h-4 w-4" />
            )}
            {t("profile.sign_out_other_sessions")}
          </Button>
        )}
        <PasswordConfirmDialog
          open={revokeTarget !== null}
          onOpenChange={(open) => !open && setRevokeTarget(null)}
          title={revokeTarget === "others" ? t("profile.sign_out_other_sessions") : t("profile.revoke_session")}
          description={t("profile.revoke_confirm_desc")}
          confirmLabel={t("profile.revoke")}
          destructive
          onConfirm={(password) => revoke(revokeTarget ?? "others", password)}
        />
      </CardContent>
    </Card>
  )
}

function DeleteAccountTab() {
  const { t } = useTranslation()
  const [password, setPassword] = useState("")
  const [confirming, setConfirming] = useState(false)
  const [loading, setLoading] = useState(false)

  async function onDelete(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    const res = await fetch("/api/app/profile", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    })
    if (!res.ok) {
      setLoading(false)
      const body = await res.json().catch(() => ({}))
      const firstErr =
        body?.errors && Object.values(body.errors)[0]
          ? (Object.values(body.errors)[0] as string[])[0]
          : null
      toast.error(firstErr || body?.message || t("profile.delete_account_failed"))
      return
    }
    toast.success(t("profile.account_deleted"))
    await signOut({ redirect: false })
    // Full reload, not router.push: the account is gone and signOut() has cleared
    // the cookie, so every cached RSC payload for it must be dropped.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/"
  }

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="bg-destructive/10 text-destructive flex h-10 w-10 items-center justify-center rounded-lg">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <CardTitle>{t("profile.delete_account")}</CardTitle>
            <CardDescription>
              {t("profile.delete_account_intro")}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {!confirming ? (
          <Button variant="destructive" onClick={() => setConfirming(true)}>
            <Trash2 className="mr-2 h-4 w-4" />
            {t("profile.delete_my_account")}
          </Button>
        ) : (
          <form onSubmit={onDelete} className="space-y-4">
            <div className="space-y-1">
              <label className="text-sm font-medium">{t("profile.confirm_your_password")}</label>
              <Input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant="destructive" disabled={loading || !password}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t("profile.permanently_delete")}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setConfirming(false)
                  setPassword("")
                }}
              >
                {t("common.cancel")}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  )
}
