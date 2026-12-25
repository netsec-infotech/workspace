"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PLAN_LIMITS } from "@/config/plan-limits"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"

const schema = z.object({
  name: z.string().min(1, "Name is required.").max(255),
  slug: z.string().max(64).optional(),
  description: z.string().max(1000).optional(),
  currency_code: z.string().min(1, "Currency is required.").max(10),
  monthly_price: z
    .string()
    .min(1, "Monthly price is required.")
    .refine((v) => Number(v) >= 0, "Enter a positive amount."),
  yearly_price: z.string().optional(),
  trial_days: z.string().optional(),
  features_text: z.string().optional(),
  stripe_monthly_id: z.string().max(255).optional(),
  stripe_yearly_id: z.string().max(255).optional(),
  featured: z.boolean(),
  popular: z.boolean(),
  white_label_enabled: z.boolean(),
  enabled: z.boolean(),
})
type Values = z.infer<typeof schema>

export interface PlanLike {
  id?: number
  name: string
  slug: string
  description: string | null
  currency_code: string
  monthly_price_cents: number
  yearly_price_cents: number | null
  trial_days: number
  stripe_monthly_id?: string | null
  stripe_yearly_id?: string | null
  features: string[]
  limits: Record<string, number | null>
  featured: boolean
  popular: boolean
  white_label_enabled: boolean
  enabled: boolean
  sort_order: number
}

const emptyDefaults: Values = {
  name: "",
  slug: "",
  description: "",
  currency_code: "USD",
  monthly_price: "",
  yearly_price: "",
  trial_days: "0",
  features_text: "",
  stripe_monthly_id: "",
  stripe_yearly_id: "",
  featured: false,
  popular: false,
  white_label_enabled: false,
  enabled: true,
}

export function PlanFormDialog({
  open,
  onOpenChange,
  plan,
  currencies = [],
  defaultCurrency = "USD",
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  plan?: PlanLike | null
  /** Enabled currencies (PlanController::currencyOptions). */
  currencies?: { code: string; symbol: string }[]
  defaultCurrency?: string
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  // All 16 limits from Plans/PlanLimits.jsx; blank = unlimited (null).
  const [limits, setLimits] = useState<Record<string, string>>({})
  const editing = Boolean(plan?.id)

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: emptyDefaults,
  })

  useEffect(() => {
    if (!open) return
    if (plan) {
      form.reset({
        name: plan.name,
        slug: plan.slug,
        description: plan.description ?? "",
        currency_code: plan.currency_code,
        monthly_price: String(plan.monthly_price_cents / 100),
        yearly_price: plan.yearly_price_cents != null ? String(plan.yearly_price_cents / 100) : "",
        trial_days: String(plan.trial_days),
        features_text: (plan.features ?? []).join("\n"),
        stripe_monthly_id: plan.stripe_monthly_id ?? "",
        stripe_yearly_id: plan.stripe_yearly_id ?? "",
        featured: plan.featured,
        popular: plan.popular,
        white_label_enabled: plan.white_label_enabled,
        enabled: plan.enabled,
      })
      // Deferred: setState directly in an effect body is flagged by react-hooks.
      const next = Object.fromEntries(
        PLAN_LIMITS.map((l) => [l.key, plan.limits?.[l.key] != null ? String(plan.limits[l.key]) : ""])
      )
      const t = setTimeout(() => setLimits(next), 0)
      return () => clearTimeout(t)
    } else {
      form.reset({ ...emptyDefaults, currency_code: defaultCurrency })
      const t = setTimeout(() => setLimits({}), 0)
      return () => clearTimeout(t)
    }
  }, [open, plan, form, defaultCurrency])

  async function onSubmit(values: Values) {
    setLoading(true)
    const features = (values.features_text ?? "")
      .split("\n")
      .map((f) => f.trim())
      .filter(Boolean)

    const payload = {
      name: values.name,
      slug: values.slug || undefined,
      description: values.description || null,
      currency_code: values.currency_code,
      monthly_price_cents: Math.round(Number(values.monthly_price) * 100),
      yearly_price_cents:
        values.yearly_price ? Math.round(Number(values.yearly_price) * 100) : null,
      trial_days: values.trial_days ? Number(values.trial_days) : 0,
      features,
      stripe_monthly_id: values.stripe_monthly_id?.trim() || null,
      stripe_yearly_id: values.stripe_yearly_id?.trim() || null,
      // Only the keys this form owns; the API merges them onto the stored JSON.
      limits: Object.fromEntries(
        PLAN_LIMITS.map((l) => {
          const raw = (limits[l.key] ?? "").trim()
          return [l.key, raw === "" ? null : Math.max(0, Math.floor(Number(raw)))]
        })
      ),
      featured: values.featured,
      popular: values.popular,
      white_label_enabled: values.white_label_enabled,
      enabled: values.enabled,
    }

    const url = editing ? `/api/admin/plans/${plan!.id}` : "/api/admin/plans"
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    setLoading(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      const errors = (body?.errors ?? {}) as Record<string, string[]>
      for (const [field, messages] of Object.entries(errors)) {
        if (field === "slug" || field === "currency_code" || field === "name") {
          form.setError(field, { message: messages?.[0] })
        }
      }
      toast.error(Object.values(errors)[0]?.[0] || body?.message || "Could not save plan.")
      return
    }
    toast.success(editing ? "Plan updated." : "Plan created.")
    onOpenChange(false)
    router.refresh()
  }

  const flags: { name: keyof Values; label: string }[] = [
    { name: "enabled", label: "Enabled" },
    { name: "featured", label: "Featured" },
    { name: "popular", label: "Popular" },
    { name: "white_label_enabled", label: "White-label enabled" },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit plan" : "New plan"}</DialogTitle>
          <DialogDescription>
            {editing ? "Update this subscription plan." : "Create a new subscription plan."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="slug"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Slug</FormLabel>
                    <FormControl>
                      <Input placeholder="auto from name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea rows={2} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-3 gap-3">
              <FormField
                control={form.control}
                name="currency_code"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Currency</FormLabel>
                    {currencies.length > 0 ? (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {/* Keep a plan's stored code selectable even if that currency was disabled. */}
                          {field.value && !currencies.some((c) => c.code === field.value) && (
                            <SelectItem value={field.value}>{field.value}</SelectItem>
                          )}
                          {currencies.map((c) => (
                            <SelectItem key={c.code} value={c.code}>
                              {c.code} ({c.symbol})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <FormControl>
                        <Input placeholder="USD" {...field} />
                      </FormControl>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="monthly_price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Monthly price</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" min="0" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="yearly_price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Yearly price</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" min="0" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <FormField
                control={form.control}
                name="trial_days"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Trial days</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" max="365" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="stripe_monthly_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Stripe monthly price ID</FormLabel>
                    <FormControl>
                      <Input placeholder="price_…" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="stripe_yearly_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Stripe yearly price ID</FormLabel>
                    <FormControl>
                      <Input placeholder="price_…" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Plan limits</p>
                  <p className="text-muted-foreground text-xs">Leave a field blank for unlimited.</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => setLimits({})}>
                  Unlimited
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {PLAN_LIMITS.map((l) => (
                  <div key={l.key} className="space-y-1.5">
                    <Label htmlFor={`limit-${l.key}`} className="text-xs font-normal">
                      {l.label}
                    </Label>
                    <Input
                      id={`limit-${l.key}`}
                      type="number"
                      min="0"
                      step="1"
                      placeholder="Unlimited"
                      value={limits[l.key] ?? ""}
                      onChange={(e) => setLimits((prev) => ({ ...prev, [l.key]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
            </div>
            <FormField
              control={form.control}
              name="features_text"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Features</FormLabel>
                  <FormControl>
                    <Textarea rows={4} placeholder="One feature per line" {...field} />
                  </FormControl>
                  <FormDescription>One feature per line.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="space-y-3 rounded-lg border p-3">
              {flags.map((f) => (
                <FormField
                  key={f.name}
                  control={form.control}
                  name={f.name}
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between">
                      <Label className="font-normal">{f.label}</Label>
                      <FormControl>
                        <Switch checked={field.value as boolean} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />
              ))}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? "Save changes" : "Create plan"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
