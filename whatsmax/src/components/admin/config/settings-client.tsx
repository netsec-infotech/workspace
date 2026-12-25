"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Code2,
  Flame,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Palette,
  Plus,
  Save,
  Settings2,
  Trash2,
  Upload,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"

export interface SettingRow {
  key: string
  value: string
  is_secret: boolean
  group: string
}

export interface GeneralSettings {
  app_name: string
  app_tagline: string
  support_email: string
  primary_color: string
  secondary_color: string
  font_family: string
}

export interface FirebaseSettings {
  firebase_enabled: boolean
  firebase_api_key: string
  firebase_auth_domain: string
  firebase_project_id: string
  firebase_app_id: string
}

export interface BrandingAssets {
  logoUrl: string | null
  faviconUrl: string | null
}

const HEX = /^#[0-9A-Fa-f]{6}$/

type FieldErrors = Record<string, string[] | undefined>

/** Pull `{ errors: { field: [msg] } }` out of a 422 body; tolerate any shape. */
async function readFailure(res: Response): Promise<{ message: string; errors: FieldErrors }> {
  const body = await res.json().catch(() => ({}))
  return {
    message: body?.message || "Could not save settings.",
    errors: (body?.errors as FieldErrors) ?? {},
  }
}

/**
 * Admin → Settings: General, Firebase and Advanced tabs — the port of
 * Pages/Admin/Settings/Index.jsx. Each tab saves through its own endpoint, as
 * in Laravel, so a typo on one never blocks another.
 */
export function SettingsClient({
  general,
  fonts,
  firebase,
  advanced,
  branding,
  appNameFallback,
}: {
  general: GeneralSettings
  fonts: Record<string, string>
  firebase: FirebaseSettings
  advanced: SettingRow[]
  branding: BrandingAssets
  appNameFallback: string
}) {
  return (
    <div className="space-y-6">
      <PageHeader title="System settings" description="Global application configuration." />

      <PageOverview feature="admin-settings" />

      <Tabs defaultValue="general" className="space-y-4">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="firebase">Firebase</TabsTrigger>
          <TabsTrigger value="advanced">Advanced</TabsTrigger>
        </TabsList>
        <TabsContent value="general" className="space-y-6">
          <GeneralTab
            general={general}
            fonts={fonts}
            branding={branding}
            appNameFallback={appNameFallback}
          />
        </TabsContent>
        <TabsContent value="firebase" className="space-y-6">
          <FirebaseTab firebase={firebase} />
        </TabsContent>
        <TabsContent value="advanced" className="space-y-6">
          <VapidCard />
          <AdvancedTab settings={advanced} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

/* ─── General ──────────────────────────────────────────────────────────── */

function ColorField({
  id,
  label,
  hint,
  value,
  onChange,
  error,
  placeholder,
}: {
  id: string
  label: string
  hint: string
  value: string
  onChange: (value: string) => void
  error?: string
  placeholder: string
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-3">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={HEX.test(value) ? value : placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="border-input bg-card h-10 w-16 shrink-0 cursor-pointer rounded-md border p-1"
        />
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          maxLength={7}
          className="w-32 font-mono"
          aria-invalid={error ? true : undefined}
        />
      </div>
      <p className="text-muted-foreground text-xs">{hint}</p>
      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  )
}

/**
 * Shows the picked colours and font before they are saved. The swatches render
 * the exact chosen hex; the tints, link colour and ring the UI also uses are
 * derived from it server-side (src/lib/brand-palette.ts), so this previews the
 * anchors rather than every role.
 */
function ThemePreview({
  primary,
  secondary,
  fontSlug,
  fontName,
}: {
  primary: string
  secondary: string
  fontSlug: string
  fontName?: string
}) {
  // The chosen font is only in the document if it happens to be the saved one,
  // so pull it from the CDN on demand to make the preview truthful.
  useEffect(() => {
    if (!fontSlug) return
    const link = document.createElement("link")
    link.rel = "stylesheet"
    link.href = `https://fonts.bunny.net/css?family=${encodeURIComponent(fontSlug)}:400,500,600,700&display=swap`
    document.head.appendChild(link)
    return () => link.remove()
  }, [fontSlug])

  const from = HEX.test(primary) ? primary : "#6decb9"
  const to = HEX.test(secondary) ? secondary : "#11999e"

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Preview</p>
      <div
        className="flex flex-wrap items-center gap-3"
        style={fontName ? { fontFamily: `'${fontName}', sans-serif` } : undefined}
      >
        <span
          className="rounded-md px-4 py-2 text-sm font-medium text-[#1e1e1e]"
          style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
        >
          Primary button
        </span>
        <span
          className="rounded-md px-4 py-2 text-sm font-medium text-white"
          style={{ backgroundColor: to }}
        >
          Secondary accent
        </span>
        <span className="text-sm">The quick brown fox jumps over the lazy dog.</span>
      </div>
    </div>
  )
}

function GeneralTab({
  general,
  fonts,
  branding,
  appNameFallback,
}: {
  general: GeneralSettings
  fonts: Record<string, string>
  branding: BrandingAssets
  appNameFallback: string
}) {
  const router = useRouter()
  const [data, setData] = useState<GeneralSettings>(general)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saving, setSaving] = useState(false)

  const set = <K extends keyof GeneralSettings>(key: K, value: GeneralSettings[K]) =>
    setData((d) => ({ ...d, [key]: value }))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    const res = await fetch("/api/admin/settings/general", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })
    setSaving(false)
    if (!res.ok) {
      const failure = await readFailure(res)
      setErrors(failure.errors)
      toast.error(failure.message)
      return
    }
    toast.success("General settings saved.")
    router.refresh()
  }

  const fontEntries = useMemo(() => Object.entries(fonts), [fonts])

  return (
    <>
      <form onSubmit={save} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Globe className="text-muted-foreground h-4 w-4" />
              Site information
            </CardTitle>
            <CardDescription>Used across the application and in emails.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="app_name">App name</Label>
              <Input
                id="app_name"
                value={data.app_name}
                onChange={(e) => set("app_name", e.target.value)}
                placeholder={appNameFallback}
                maxLength={128}
              />
              <p className="text-muted-foreground text-xs">
                Shown in the browser title, the sidebar, the public site and outgoing mail. Leave
                blank to use APP_NAME from the environment.
              </p>
              {errors.app_name && <p className="text-destructive text-xs">{errors.app_name[0]}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="support_email">Support email</Label>
              <Input
                id="support_email"
                type="email"
                value={data.support_email}
                onChange={(e) => set("support_email", e.target.value)}
                placeholder="support@example.com"
                maxLength={255}
              />
              {errors.support_email && (
                <p className="text-destructive text-xs">{errors.support_email[0]}</p>
              )}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="app_tagline">Tagline</Label>
              <Input
                id="app_tagline"
                value={data.app_tagline}
                onChange={(e) => set("app_tagline", e.target.value)}
                placeholder="The best SaaS platform"
                maxLength={255}
              />
              {errors.app_tagline && (
                <p className="text-destructive text-xs">{errors.app_tagline[0]}</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Palette className="text-muted-foreground h-4 w-4" />
              Appearance
            </CardTitle>
            <CardDescription>Brand colors and typeface applied across the UI.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <ColorField
                id="primary_color"
                label="Primary brand color"
                hint="Buttons, active states and the start of the brand gradient."
                value={data.primary_color}
                onChange={(v) => set("primary_color", v)}
                error={errors.primary_color?.[0]}
                placeholder="#6decb9"
              />
              <ColorField
                id="secondary_color"
                label="Secondary brand color"
                hint="Links, focus rings, badges and the end of the brand gradient."
                value={data.secondary_color}
                onChange={(v) => set("secondary_color", v)}
                error={errors.secondary_color?.[0]}
                placeholder="#11999e"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="font_family">Font family</Label>
              <Select
                value={data.font_family || "default"}
                onValueChange={(v) => set("font_family", v === "default" ? "" : v)}
              >
                <SelectTrigger id="font_family" className="w-full sm:w-72">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Default (Geist)</SelectItem>
                  {fontEntries.map(([slug, name]) => (
                    <SelectItem key={slug} value={slug}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-muted-foreground text-xs">
                The interface and body typeface. Marketing headlines keep their display face.
              </p>
              {errors.font_family && (
                <p className="text-destructive text-xs">{errors.font_family[0]}</p>
              )}
            </div>
            <ThemePreview
              primary={data.primary_color}
              secondary={data.secondary_color}
              fontSlug={data.font_family}
              fontName={fonts[data.font_family]}
            />
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save general settings
          </Button>
        </div>
      </form>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ImageIcon className="text-muted-foreground h-4 w-4" />
            Logo &amp; favicon
          </CardTitle>
          <CardDescription>
            Displayed in the navigation bar, emails, and browser tab.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-6 sm:grid-cols-2">
            <BrandingAsset
              kind="logo"
              label="App logo"
              hint="PNG, JPG, GIF, SVG or WebP · up to 2MB · at least 200×60 px"
              url={branding.logoUrl}
            />
            <BrandingAsset
              kind="favicon"
              label="Favicon"
              hint="ICO, PNG, SVG or WebP · up to 512KB · 32×32 or 64×64 px"
              url={branding.faviconUrl}
            />
          </div>
          <p className="text-muted-foreground text-xs">
            <strong className="text-foreground">Where these appear:</strong> the logo is displayed
            in the admin and client sidebars, the sign-in pages, the marketing header and footer,
            and email headers. The favicon is shown in browser tabs and bookmarks. Changes take
            effect on the next page load.
          </p>
        </CardContent>
      </Card>
    </>
  )
}

/* ─── Firebase ─────────────────────────────────────────────────────────── */

function FirebaseTab({ firebase }: { firebase: FirebaseSettings }) {
  const router = useRouter()
  const [data, setData] = useState<FirebaseSettings>(firebase)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saving, setSaving] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    const res = await fetch("/api/admin/settings/firebase", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, firebase_enabled: data.firebase_enabled ? "true" : "false" }),
    })
    setSaving(false)
    if (!res.ok) {
      const failure = await readFailure(res)
      setErrors(failure.errors)
      toast.error(failure.message)
      return
    }
    toast.success("Firebase settings saved.")
    router.refresh()
  }

  const field = (
    label: string,
    key: Exclude<keyof FirebaseSettings, "firebase_enabled">,
    description: string,
    placeholder: string,
    maxLength: number
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={key}>{label}</Label>
      <Input
        id={key}
        value={data[key]}
        onChange={(e) => setData((d) => ({ ...d, [key]: e.target.value }))}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete="off"
      />
      <p className="text-muted-foreground text-xs">{description}</p>
      {errors[key] && <p className="text-destructive text-xs">{errors[key]?.[0]}</p>}
    </div>
  )

  return (
    <form onSubmit={save} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Flame className="text-muted-foreground h-4 w-4" />
            Firebase Authentication
          </CardTitle>
          <CardDescription>
            Enable Google Sign-In via Firebase. Get these values from your Firebase project console
            under Project Settings → General → Your apps.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
            <div>
              <p className="text-sm font-medium">Enable Firebase Google Login</p>
              <p className="text-muted-foreground mt-0.5 text-xs">
                Shows the &quot;Continue with Google&quot; button on the login page.
              </p>
            </div>
            <Switch
              checked={data.firebase_enabled}
              onCheckedChange={(checked) => setData((d) => ({ ...d, firebase_enabled: checked }))}
              aria-label="Enable Firebase Google Login"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {field("API key", "firebase_api_key", "Web API Key from Firebase project settings.", "AIzaSy...", 255)}
            {field("Auth domain", "firebase_auth_domain", "Firebase Authentication domain.", "your-project.firebaseapp.com", 255)}
            {field("Project ID", "firebase_project_id", "Firebase project identifier.", "your-project-id", 128)}
            {field("App ID", "firebase_app_id", "Firebase Web App ID.", "1:123456:web:abc...", 255)}
          </div>

          <div className="bg-muted/50 space-y-1.5 rounded-lg p-4 text-sm">
            <p className="font-semibold">Setup checklist</p>
            <ol className="text-muted-foreground list-decimal space-y-1 pl-5 text-xs">
              <li>In Firebase console, enable Google under Authentication → Sign-in methods.</li>
              <li>Add your domain to Authorized domains in Firebase Authentication settings.</li>
              <li>Fill in the fields above and enable the toggle.</li>
            </ol>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          {saving ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          Save Firebase settings
        </Button>
      </div>
    </form>
  )
}

/* ─── Advanced ─────────────────────────────────────────────────────────── */

type AdvancedRow = SettingRow & { isNew?: boolean }

function AdvancedTab({ settings }: { settings: SettingRow[] }) {
  const router = useRouter()
  const [rows, setRows] = useState<AdvancedRow[]>(settings)
  const [saving, setSaving] = useState(false)

  const update = (index: number, patch: Partial<AdvancedRow>) =>
    setRows((list) => list.map((row, i) => (i === index ? { ...row, ...patch } : row)))

  const grouped = useMemo(() => {
    const map = new Map<string, { row: AdvancedRow; index: number }[]>()
    rows.forEach((row, index) => {
      if (row.isNew) return
      const group = row.group || "Ungrouped"
      map.set(group, [...(map.get(group) ?? []), { row, index }])
    })
    return [...map.entries()]
  }, [rows])
  const drafts = rows.map((row, index) => ({ row, index })).filter(({ row }) => row.isNew)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const payload = rows
      .filter((row) => row.key.trim() !== "")
      .map((row) => ({
        key: row.key.trim(),
        value: row.value,
        is_secret: row.is_secret,
        group: row.group.trim() || null,
      }))
    if (payload.length === 0) return

    setSaving(true)
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: payload }),
    })
    setSaving(false)
    if (!res.ok) {
      toast.error((await readFailure(res)).message)
      return
    }
    toast.success("Settings saved.")
    setRows((list) => list.filter((row) => row.key.trim() !== "").map((row) => ({ ...row, isNew: false })))
    router.refresh()
  }

  return (
    <form onSubmit={save} className="space-y-6">
      {grouped.length === 0 && drafts.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center">
            <Code2 className="text-muted-foreground/50 mx-auto mb-3 h-10 w-10" />
            <p className="text-muted-foreground text-sm">No advanced settings yet.</p>
            <p className="text-muted-foreground mt-1 text-xs">
              Add a key-value pair below; modules read these by key.
            </p>
          </CardContent>
        </Card>
      )}

      {grouped.map(([group, items]) => (
        <Card key={group}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm capitalize">
              <Settings2 className="text-muted-foreground h-4 w-4" />
              {group}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {items.map(({ row, index }) => (
              <div
                key={row.key}
                className="flex flex-wrap items-center gap-2 border-b pb-3 last:border-0 last:pb-0"
              >
                <span
                  className="text-muted-foreground w-52 truncate font-mono text-xs"
                  title={row.key}
                >
                  {row.key}
                </span>
                <Input
                  type={row.is_secret ? "password" : "text"}
                  value={row.value}
                  onChange={(e) => update(index, { value: e.target.value })}
                  placeholder={row.is_secret ? "Secret value" : "Value"}
                  className="min-w-44 flex-1"
                  autoComplete="off"
                  aria-label={`${row.key} value`}
                />
                <Label className="text-muted-foreground flex items-center gap-1.5 text-xs font-normal">
                  <Checkbox
                    checked={row.is_secret}
                    onCheckedChange={(checked) => update(index, { is_secret: checked === true })}
                  />
                  Secret
                </Label>
                <Input
                  value={row.group}
                  onChange={(e) => update(index, { group: e.target.value })}
                  placeholder="Group"
                  maxLength={64}
                  className="w-32"
                  aria-label={`${row.key} group`}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      ))}

      {drafts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">New settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {drafts.map(({ row, index }) => (
              <div key={index} className="flex flex-wrap items-center gap-2">
                <Input
                  value={row.key}
                  onChange={(e) => update(index, { key: e.target.value })}
                  placeholder="setting_key"
                  maxLength={128}
                  className="w-52 font-mono text-xs"
                  aria-label="New setting key"
                />
                <Input
                  type={row.is_secret ? "password" : "text"}
                  value={row.value}
                  onChange={(e) => update(index, { value: e.target.value })}
                  placeholder={row.is_secret ? "Secret value" : "Value"}
                  className="min-w-44 flex-1"
                  autoComplete="off"
                  aria-label="New setting value"
                />
                <Label className="text-muted-foreground flex items-center gap-1.5 text-xs font-normal">
                  <Checkbox
                    checked={row.is_secret}
                    onCheckedChange={(checked) => update(index, { is_secret: checked === true })}
                  />
                  Secret
                </Label>
                <Input
                  value={row.group}
                  onChange={(e) => update(index, { group: e.target.value })}
                  placeholder="Group"
                  maxLength={64}
                  className="w-32"
                  aria-label="New setting group"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setRows((list) => list.filter((_, i) => i !== index))}
                >
                  <Trash2 className="text-destructive h-4 w-4" />
                  <span className="sr-only">Discard new setting</span>
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            setRows((list) => [...list, { key: "", value: "", is_secret: false, group: "", isNew: true }])
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Add setting
        </Button>
        <div className="flex items-center gap-3">
          <p className="text-muted-foreground text-xs">
            Secret values are encrypted at rest. An empty or masked value keeps what is stored.
          </p>
          <Button type="submit" disabled={saving}>
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save advanced settings
          </Button>
        </div>
      </div>
    </form>
  )
}

/**
 * Web Push VAPID keys — the in-app replacement for Laravel's `webpush:vapid`
 * console command. Without a pair, browser notifications can never be enabled.
 */
function VapidCard() {
  const router = useRouter()
  const [state, setState] = useState<{ publicKey: string; configured: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const res = await fetch("/api/admin/settings/vapid")
      if (!res.ok || cancelled) return
      const body = await res.json().catch(() => null)
      if (body && !cancelled) setState(body)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function generate() {
    setBusy(true)
    const res = await fetch("/api/admin/settings/vapid", { method: "POST" })
    setBusy(false)
    const b = await res.json().catch(() => ({}))
    if (res.ok) {
      toast.success(b?.message || "VAPID keys generated.")
      setState({ publicKey: b.publicKey, configured: true })
      router.refresh()
    } else {
      toast.error(b?.message || "Could not generate VAPID keys.")
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Web Push (VAPID)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={state?.configured ? "default" : "secondary"}>
            {state?.configured ? "Configured" : "Not configured"}
          </Badge>
          <Button variant="outline" size="sm" onClick={generate} disabled={busy}>
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="mr-2 h-4 w-4" />
            )}
            {state?.configured ? "Regenerate keys" : "Generate keys"}
          </Button>
        </div>
        {state?.publicKey && (
          <p className="text-muted-foreground font-mono text-xs break-all">
            Public key: {state.publicKey}
          </p>
        )}
        <p className="text-muted-foreground text-xs">
          Regenerating invalidates every existing browser subscription — users must re-enable
          notifications. The private key is stored encrypted and never shown.
        </p>
      </CardContent>
    </Card>
  )
}

/**
 * One uploadable branding asset. Uploads go straight to
 * /api/admin/settings/branding?kind=… as multipart — the file never round-trips
 * through the key/value settings payload.
 */
function BrandingAsset({
  kind,
  label,
  hint,
  url,
}: {
  kind: "logo" | "favicon"
  label: string
  hint: string
  url: string | null
}) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function upload(file: File) {
    setBusy(true)
    const body = new FormData()
    body.append(kind, file)
    const res = await fetch(`/api/admin/settings/branding?kind=${kind}`, { method: "POST", body })
    setBusy(false)
    const b = await res.json().catch(() => ({}))
    if (res.ok) {
      toast.success(`${label} uploaded.`)
      router.refresh()
    } else {
      toast.error(b?.message || `Could not upload the ${kind}.`)
    }
    if (inputRef.current) inputRef.current.value = ""
  }

  async function clear() {
    setBusy(true)
    const res = await fetch(`/api/admin/settings/branding?kind=${kind}`, { method: "DELETE" })
    setBusy(false)
    if (res.ok) {
      toast.success(`${label} removed.`)
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || `Could not remove the ${kind}.`)
    }
  }

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex items-center gap-3">
        <div className="bg-muted flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border">
          {url ? (
            // Storage backends vary (local, S3, Spaces), so next/image's loader
            // config cannot cover them — a plain <img> always renders.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={label} className="h-full w-full object-contain" />
          ) : (
            <ImageIcon className="text-muted-foreground h-5 w-5" />
          )}
        </div>
        <div className="space-y-1">
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              {url ? "Replace" : "Upload"}
            </Button>
            {url && (
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={clear}>
                <Trash2 className="text-destructive h-4 w-4" />
                <span className="sr-only">Remove {label}</span>
              </Button>
            )}
          </div>
          <p className="text-muted-foreground text-xs">{hint}</p>
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void upload(file)
        }}
      />
    </div>
  )
}
