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
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"

const schema = z.object({
  name: z.string().min(1, "Name is required.").max(255),
  country: z.string().length(2, "Use a 2-letter country code."),
  region: z.string().max(255).optional(),
  percentage: z
    .string()
    .min(1, "Rate is required.")
    .refine((v) => {
      const n = Number(v)
      return !Number.isNaN(n) && n >= 0 && n <= 100
    }, "Enter a rate between 0 and 100."),
  inclusive: z.boolean(),
  enabled: z.boolean(),
})
type Values = z.infer<typeof schema>

export interface TaxRateLike {
  id?: number
  name: string
  country: string
  region: string | null
  percentage: number
  inclusive: boolean
  enabled: boolean
}

export function TaxRateFormDialog({
  open,
  onOpenChange,
  taxRate,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  taxRate?: TaxRateLike | null
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const editing = Boolean(taxRate?.id)

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      country: "",
      region: "",
      percentage: "",
      inclusive: false,
      enabled: true,
    },
  })

  useEffect(() => {
    if (!open) return
    if (taxRate) {
      form.reset({
        name: taxRate.name,
        country: taxRate.country,
        region: taxRate.region ?? "",
        percentage: String(taxRate.percentage),
        inclusive: taxRate.inclusive,
        enabled: taxRate.enabled,
      })
    } else {
      form.reset({
        name: "",
        country: "",
        region: "",
        percentage: "",
        inclusive: false,
        enabled: true,
      })
    }
  }, [open, taxRate, form])

  async function onSubmit(values: Values) {
    setLoading(true)
    const payload = {
      name: values.name,
      country: values.country.toUpperCase(),
      region: values.region || null,
      percentage: Number(values.percentage),
      inclusive: values.inclusive,
      enabled: values.enabled,
    }

    const url = editing ? `/api/admin/tax-rates/${taxRate!.id}` : "/api/admin/tax-rates"
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    setLoading(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || "Could not save tax rate.")
      return
    }
    toast.success(editing ? "Tax rate updated." : "Tax rate created.")
    onOpenChange(false)
    router.refresh()
  }

  const toggles: { name: keyof Values; label: string }[] = [
    { name: "inclusive", label: "Inclusive (tax included in price)" },
    { name: "enabled", label: "Enabled" },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit tax rate" : "New tax rate"}</DialogTitle>
          <DialogDescription>
            {editing ? "Update this tax rate." : "Add a tax rate for a country or region."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="VAT" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-3 gap-3">
              <FormField
                control={form.control}
                name="country"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Country</FormLabel>
                    <FormControl>
                      <Input placeholder="US" maxLength={2} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="region"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Region</FormLabel>
                    <FormControl>
                      <Input placeholder="CA" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="percentage"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Rate (%)</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" min="0" max="100" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="space-y-3 rounded-lg border p-3">
              {toggles.map((tg) => (
                <FormField
                  key={tg.name}
                  control={form.control}
                  name={tg.name}
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between">
                      <Label className="font-normal">{tg.label}</Label>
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
                {editing ? "Save changes" : "Create tax rate"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
