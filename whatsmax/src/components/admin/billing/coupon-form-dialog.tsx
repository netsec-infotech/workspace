"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useForm, useWatch } from "react-hook-form"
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
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
  code: z.string().min(1, "Code is required.").max(64),
  kind: z.enum(["percent", "fixed"]),
  amount: z
    .string()
    .min(1, "Amount is required.")
    .refine((v) => Number(v) >= 0, "Enter a positive amount."),
  duration: z.enum(["once", "forever", "repeating"]),
  duration_in_months: z.string().optional(),
  max_redemptions: z.string().optional(),
  expires_at: z.string().optional(),
  enabled: z.boolean(),
})
type Values = z.infer<typeof schema>

export interface CouponLike {
  id?: number
  code: string
  kind: "percent" | "fixed"
  amount: number
  duration: "once" | "forever" | "repeating"
  duration_in_months: number | null
  max_redemptions: number | null
  enabled: boolean
  expires_at: string | null
  /** Empty = valid for every plan (CouponController applies_to_plan_ids). */
  applies_to_plan_ids?: number[] | null
}

export function CouponFormDialog({
  open,
  onOpenChange,
  coupon,
  plans = [],
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  coupon?: CouponLike | null
  plans?: { id: number; name: string }[]
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [planIds, setPlanIds] = useState<Set<number>>(new Set())
  const editing = Boolean(coupon?.id)

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      code: "",
      kind: "percent",
      amount: "",
      duration: "once",
      duration_in_months: "",
      max_redemptions: "",
      expires_at: "",
      enabled: true,
    },
  })

  // `useWatch` rather than `form.watch()`: the subscription form is memoizable,
  // so these re-render only when the field they track changes.
  const kind = useWatch({ control: form.control, name: "kind" })
  const duration = useWatch({ control: form.control, name: "duration" })

  // Seeds the form from the row being edited each time the dialog opens. This is
  // the "sync with an external store" case — react-hook-form owns the field state —
  // and the reset runs once per open, not on every render.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!open) return
    if (coupon) {
      form.reset({
        code: coupon.code,
        kind: coupon.kind,
        // fixed amounts are stored in cents; show dollars in the form
        amount: String(coupon.kind === "fixed" ? coupon.amount / 100 : coupon.amount),
        duration: coupon.duration,
        duration_in_months: coupon.duration_in_months != null ? String(coupon.duration_in_months) : "",
        max_redemptions: coupon.max_redemptions != null ? String(coupon.max_redemptions) : "",
        expires_at: coupon.expires_at ? coupon.expires_at.slice(0, 10) : "",
        enabled: coupon.enabled,
      })
      setPlanIds(new Set(coupon.applies_to_plan_ids ?? []))
    } else {
      setPlanIds(new Set())
      form.reset({
        code: "",
        kind: "percent",
        amount: "",
        duration: "once",
        duration_in_months: "",
        max_redemptions: "",
        expires_at: "",
        enabled: true,
      })
    }
  }, [open, coupon, form])
  /* eslint-enable react-hooks/set-state-in-effect */

  async function onSubmit(values: Values) {
    setLoading(true)
    const amount =
      values.kind === "fixed" ? Math.round(Number(values.amount) * 100) : Math.round(Number(values.amount))

    const payload = {
      code: values.code,
      kind: values.kind,
      amount,
      duration: values.duration,
      duration_in_months:
        values.duration === "repeating" && values.duration_in_months
          ? Number(values.duration_in_months)
          : null,
      max_redemptions: values.max_redemptions ? Number(values.max_redemptions) : null,
      expires_at: values.expires_at || null,
      enabled: values.enabled,
      applies_to_plan_ids: planIds.size ? [...planIds] : null,
    }

    const url = editing ? `/api/admin/coupons/${coupon!.id}` : "/api/admin/coupons"
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    setLoading(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || "Could not save coupon.")
      return
    }
    toast.success(editing ? "Coupon updated." : "Coupon created.")
    onOpenChange(false)
    router.refresh()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit coupon" : "New coupon"}</DialogTitle>
          <DialogDescription>
            {editing ? "Update this discount coupon." : "Create a discount coupon."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="code"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Code</FormLabel>
                  <FormControl>
                    <Input placeholder="SAVE20" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="kind"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Type</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="percent">Percent</SelectItem>
                        <SelectItem value="fixed">Fixed amount</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{kind === "percent" ? "Percent off" : "Amount off"}</FormLabel>
                    <FormControl>
                      <Input type="number" step={kind === "percent" ? "1" : "0.01"} min="0" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="duration"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Duration</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="once">Once</SelectItem>
                        <SelectItem value="repeating">Repeating</SelectItem>
                        <SelectItem value="forever">Forever</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {duration === "repeating" && (
                <FormField
                  control={form.control}
                  name="duration_in_months"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Months</FormLabel>
                      <FormControl>
                        <Input type="number" min="1" {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="max_redemptions"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Max redemptions</FormLabel>
                    <FormControl>
                      <Input type="number" min="1" placeholder="∞" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="expires_at"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Expires at</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            {plans.length > 0 && (
              <div className="space-y-2 rounded-lg border p-3">
                <div>
                  <Label className="font-normal">Applies to plans</Label>
                  <p className="text-muted-foreground text-xs">Leave every plan unchecked to accept the coupon on any plan.</p>
                </div>
                <div className="grid gap-1 sm:grid-cols-2">
                  {plans.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={planIds.has(p.id)}
                        onCheckedChange={(c) =>
                          setPlanIds((prev) => {
                            const next = new Set(prev)
                            if (c) next.add(p.id)
                            else next.delete(p.id)
                            return next
                          })
                        }
                      />
                      <span>{p.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <FormField
              control={form.control}
              name="enabled"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <Label className="font-normal">Enabled</Label>
                    <FormDescription>Allow this coupon at checkout.</FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value as boolean} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? "Save changes" : "Create coupon"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
