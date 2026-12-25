"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ExternalLink, Globe, Loader2, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import {
  LANDING_DEFAULTS,
  LANDING_ENABLED_KEY,
  type LandingSettings,
} from "@/modules/marketing/landing-settings"
import { LandingIcon } from "@/components/marketing/landing/icons"
import {
  CHANNEL_OPTIONS,
  GROUPS,
  ICON_OPTIONS,
  SECTIONS,
  type FieldSpec,
  type RepeatSpec,
  type SectionSpec,
} from "./landing-page/sections"

/**
 * Site-content editor — the port of Pages/Admin/LandingPage/Index.jsx. One
 * state map keyed by the Laravel `landing.*` keys; every tab edits the same
 * map and "Save all changes" PUTs the whole thing, exactly as Laravel does.
 */
export function LandingPageForm({ initial }: { initial: LandingSettings }) {
  const router = useRouter()
  const [data, setData] = useState<LandingSettings>(initial)
  const [active, setActive] = useState("hero")
  const [saving, setSaving] = useState(false)

  const get = (name: string) => data[`landing.${name}`] ?? ""
  const set = (name: string, value: string) =>
    setData((d) => ({ ...d, [`landing.${name}`]: value }))

  async function save(e?: React.FormEvent) {
    e?.preventDefault()
    setSaving(true)
    const res = await fetch("/api/admin/landing-page", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: data }),
    })
    setSaving(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not save site content.")
      return
    }
    toast.success("Site content saved.")
    router.refresh()
  }

  const section = SECTIONS.find((s) => s.key === active) ?? SECTIONS[0]
  const pageEnabled = (data[LANDING_ENABLED_KEY] ?? "1") === "1"

  const saveButton = (
    <Button type="button" onClick={() => void save()} disabled={saving}>
      {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
      Save all changes
    </Button>
  )

  return (
    <form onSubmit={save} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          Changes apply to the public site as soon as they are saved.{" "}
          <Link href="/" target="_blank" className="text-brand hover:underline">
            Preview →
          </Link>
        </p>
        {saveButton}
      </div>

      <div className="border-brand/30 bg-brand/5 text-foreground rounded-lg border px-4 py-2 text-sm">
        Use <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">:brand</code> anywhere
        in the copy — it is replaced with your app name when the page is rendered, so a rename never
        leaves stale content behind.
      </div>

      {/* Master switch (LandingController::landingDisabledRedirect) */}
      <Card>
        <CardContent className="flex items-center justify-between gap-4 py-4">
          <div className="flex items-start gap-3">
            <span
              className={cn(
                "mt-0.5 rounded-md p-2",
                pageEnabled ? "bg-brand/10 text-brand" : "bg-muted text-muted-foreground"
              )}
            >
              <Globe className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold">Marketing site visibility</p>
              <p className="text-muted-foreground mt-0.5 text-xs">
                {pageEnabled
                  ? "The landing page and marketing pages are publicly visible."
                  : "Disabled — visitors to the landing and marketing pages are redirected to the login page."}
              </p>
            </div>
          </div>
          <Switch
            checked={pageEnabled}
            onCheckedChange={(v) => setData((d) => ({ ...d, [LANDING_ENABLED_KEY]: v ? "1" : "0" }))}
            aria-label="Marketing site visibility"
          />
        </CardContent>
      </Card>

      {/* Grouped, wrapping tab bar */}
      <div className="bg-card space-y-3 rounded-xl border p-4">
        {GROUPS.map((g) => (
          <div key={g.key} className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground w-24 shrink-0 text-xs font-semibold tracking-wide uppercase">
              {g.label}
            </span>
            {SECTIONS.filter((s) => s.group === g.key).map((s) => {
              const hidden = s.toggle ? get(s.toggle) !== "1" : false
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setActive(s.key)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
                    active === s.key
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-muted text-muted-foreground hover:text-foreground",
                    hidden && active !== s.key && "line-through opacity-60"
                  )}
                >
                  {s.label}
                </button>
              )
            })}
          </div>
        ))}
      </div>

      <SectionCard section={section} get={get} set={set} />

      <div className="flex justify-end">{saveButton}</div>
    </form>
  )
}

/* ─── Section renderer ─────────────────────────────────────────────────── */

function SectionCard({
  section,
  get,
  set,
}: {
  section: SectionSpec
  get: (name: string) => string
  set: (name: string, value: string) => void
}) {
  const enabled = section.toggle ? get(section.toggle) === "1" : null

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 border-b">
        <div>
          <CardTitle className="text-base">{section.title}</CardTitle>
          {enabled !== null && (
            <p className="text-muted-foreground mt-0.5 text-xs">
              {enabled ? "Visible on landing page" : "Hidden from landing page"}
            </p>
          )}
          {section.note && <p className="text-muted-foreground mt-1 text-xs">{section.note}</p>}
        </div>
        <div className="flex items-center gap-3">
          {section.preview && (
            <Link
              href={section.preview}
              target="_blank"
              className="text-brand flex items-center gap-1 text-xs hover:underline"
            >
              Preview <ExternalLink className="h-3 w-3" />
            </Link>
          )}
          {section.toggle && (
            <div className="flex items-center gap-2">
              <Badge variant={enabled ? "default" : "secondary"}>
                {enabled ? "Enabled" : "Disabled"}
              </Badge>
              <Switch
                checked={Boolean(enabled)}
                onCheckedChange={(v) => set(section.toggle as string, v ? "1" : "0")}
                aria-label={`${section.title} visibility`}
              />
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-6 pt-6">
        {section.key === "navbar" && <NavbarFields get={get} set={set} />}

        {section.fields && (
          <div className="grid gap-4 sm:grid-cols-2">
            {section.fields.map((f) => (
              <Field key={f.name} spec={f} value={get(f.name)} onChange={(v) => set(f.name, v)} />
            ))}
          </div>
        )}

        {section.repeats?.map((r) => (
          <RepeatBlock key={r.prefix} spec={r} get={get} set={set} />
        ))}
      </CardContent>
    </Card>
  )
}

function RepeatBlock({
  spec,
  get,
  set,
}: {
  spec: RepeatSpec
  get: (name: string) => string
  set: (name: string, value: string) => void
}) {
  const keyFor = (i: number, field: string | null) =>
    field === null ? `${spec.prefix}_${i}` : `${spec.prefix}_${i}_${field}`
  const single = spec.fields.length === 1
  const cols = spec.columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
        {spec.title}
      </p>
      <div className={cn("grid gap-3", single && cols)}>
        {Array.from({ length: spec.count }, (_, idx) => idx + 1).map((i) =>
          single ? (
            <Field
              key={i}
              spec={{ ...spec.fields[0], name: keyFor(i, spec.fields[0].name), label: `${spec.fields[0].label} ${i}` }}
              value={get(keyFor(i, spec.fields[0].name))}
              onChange={(v) => set(keyFor(i, spec.fields[0].name), v)}
            />
          ) : (
            <div key={i} className="space-y-3 rounded-lg border p-4">
              <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                {spec.title.replace(/s$/, "")} {i}
              </p>
              <div className={cn("grid gap-3", cols)}>
                {spec.fields.map((f) => (
                  <Field
                    key={f.name ?? "value"}
                    spec={{ ...f, name: keyFor(i, f.name) }}
                    value={get(keyFor(i, f.name))}
                    onChange={(v) => set(keyFor(i, f.name), v)}
                  />
                ))}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  )
}

/* ─── Fields ───────────────────────────────────────────────────────────── */

function Field({
  spec,
  value,
  onChange,
}: {
  spec: FieldSpec
  value: string
  onChange: (value: string) => void
}) {
  const id = `landing-${spec.name}`
  const placeholder = spec.placeholder ?? LANDING_DEFAULTS[`landing.${spec.name}`] ?? ""
  const kind = spec.kind ?? "text"

  let control: React.ReactNode
  if (kind === "textarea") {
    control = (
      <Textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={spec.rows ?? 3}
        maxLength={5000}
      />
    )
  } else if (kind === "icon") {
    control = (
      <Select value={value || "star"} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <span className="flex items-center gap-2">
            <LandingIcon slug={value} className="text-muted-foreground h-4 w-4" />
            <SelectValue />
          </span>
        </SelectTrigger>
        <SelectContent>
          {ICON_OPTIONS.map((slug) => (
            <SelectItem key={slug} value={slug}>
              <span className="flex items-center gap-2">
                <LandingIcon slug={slug} className="h-4 w-4" /> {slug}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  } else if (kind === "channel") {
    control = (
      <Select value={value || "whatsapp"} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CHANNEL_OPTIONS.map((c) => (
            <SelectItem key={c} value={c} className="capitalize">
              {c}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  } else {
    control = (
      <Input
        id={id}
        type={kind === "url" ? "url" : "text"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={5000}
      />
    )
  }

  return (
    <div className={cn("space-y-1.5", spec.wide && "sm:col-span-2 lg:col-span-3")}>
      <Label htmlFor={id}>{spec.label}</Label>
      {spec.hint && <p className="text-muted-foreground text-xs">{spec.hint}</p>}
      {control}
    </div>
  )
}

/** Navbar link targets — Index.jsx LinkTypeField: dynamic (app route) or static (custom URL). */
function NavbarFields({
  get,
  set,
}: {
  get: (name: string) => string
  set: (name: string, value: string) => void
}) {
  const links = [
    { label: "Sign in link", which: "signin", route: "login" },
    { label: "Get started link", which: "getstarted", route: "register" },
  ]
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {links.map(({ label, which, route }) => {
        const type = get(`${which}_link_type`) || "dynamic"
        return (
          <div key={which} className="space-y-3 rounded-lg border p-4">
            <p className="text-sm font-medium">{label}</p>
            <RadioGroup
              value={type}
              onValueChange={(v) => set(`${which}_link_type`, v)}
              className="flex flex-wrap gap-4"
            >
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <RadioGroupItem value="dynamic" />
                Dynamic{" "}
                <span className="text-muted-foreground text-xs">(uses the app /{route} route)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <RadioGroupItem value="static" />
                Static <span className="text-muted-foreground text-xs">(custom URL)</span>
              </label>
            </RadioGroup>
            {type === "static" && (
              <Input
                type="url"
                value={get(`${which}_link_url`)}
                onChange={(e) => set(`${which}_link_url`, e.target.value)}
                placeholder={`https://example.com/${route}`}
                aria-label={`${label} URL`}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
