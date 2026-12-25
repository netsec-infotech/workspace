"use client"

import { useEffect, useMemo, useState } from "react"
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
import { ChipPicker, TagPicker, toggleInSet } from "./chip-picker"
import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"

const makeSchema = (t: TFunction) =>
  z.object({
    first_name: z.string().max(128).optional(),
    last_name: z.string().max(128).optional(),
    phone_e164: z.string().max(20).optional(),
    email: z.string().email(t("contacts_page.err_invalid_email")).max(191).optional().or(z.literal("")),
    country: z.string().max(4).optional(),
    language: z.string().max(8).optional(),
    opt_in_whatsapp: z.boolean(),
    opt_in_sms: z.boolean(),
    opt_in_email: z.boolean(),
  })
type Values = z.infer<ReturnType<typeof makeSchema>>

export interface ContactLike {
  uuid: string
  first_name: string | null
  last_name: string | null
  phone_e164: string | null
  email: string | null
  country: string | null
  language: string | null
  opt_in_whatsapp: boolean
  opt_in_sms: boolean
  opt_in_email: boolean
  /** Static segment ids the contact belongs to (edit mode). */
  segment_ids?: number[]
  /** Names of the contact's tags (edit mode). */
  tag_names?: string[]
}

export function ContactFormDialog({
  open,
  onOpenChange,
  contact,
  staticSegments = [],
  tags = [],
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  contact?: ContactLike | null
  /** Static segments of the workspace (Index.jsx:448-462 / Show.jsx:198 chips). */
  staticSegments?: { id: number; name: string }[]
  tags?: { id: number; name: string }[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [segmentIds, setSegmentIds] = useState<Set<number>>(new Set())
  const [tagNames, setTagNames] = useState<Set<string>>(new Set())
  const editing = Boolean(contact)

  // Re-seed the chip sets whenever the dialog opens for a (different) contact —
  // the "adjust state when a prop changes" pattern, no effect needed.
  const seedKey = open ? (contact?.uuid ?? "new") : null
  const [prevSeedKey, setPrevSeedKey] = useState<string | null>(null)
  if (seedKey !== prevSeedKey) {
    setPrevSeedKey(seedKey)
    if (seedKey) {
      setSegmentIds(new Set(contact?.segment_ids ?? []))
      setTagNames(new Set(contact?.tag_names ?? []))
    }
  }

  const schema = useMemo(() => makeSchema(t), [t])
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      first_name: "",
      last_name: "",
      phone_e164: "",
      email: "",
      country: "",
      language: "",
      opt_in_whatsapp: false,
      opt_in_sms: false,
      opt_in_email: true,
    },
  })

  useEffect(() => {
    if (open) {
      form.reset({
        first_name: contact?.first_name ?? "",
        last_name: contact?.last_name ?? "",
        phone_e164: contact?.phone_e164 ?? "",
        email: contact?.email ?? "",
        country: contact?.country ?? "",
        language: contact?.language ?? "",
        opt_in_whatsapp: contact?.opt_in_whatsapp ?? false,
        opt_in_sms: contact?.opt_in_sms ?? false,
        opt_in_email: contact?.opt_in_email ?? true,
      })
    }
  }, [open, contact, form])

  async function onSubmit(values: Values) {
    setLoading(true)
    const url = editing ? `/api/app/contacts/${contact!.uuid}` : "/api/app/contacts"
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...values,
        // Edit: only send the sets the caller loaded, so a list row that does
        // not know the contact's segments can never wipe them.
        ...(!editing || contact?.segment_ids !== undefined
          ? { segment_ids: [...segmentIds] }
          : {}),
        ...(!editing || contact?.tag_names !== undefined ? { tag_names: [...tagNames] } : {}),
      }),
    })
    setLoading(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || t("contacts_page.toast_save_failed"))
      return
    }
    toast.success(editing ? t("contacts_page.toast_updated") : t("contacts_page.toast_created"))
    onOpenChange(false)
    router.refresh()
  }

  const optins: { name: keyof Values; label: string }[] = [
    { name: "opt_in_whatsapp", label: t("contacts_page.channel_wa") },
    { name: "opt_in_sms", label: t("contacts_page.channel_sms") },
    { name: "opt_in_email", label: t("common.email") },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? t("contacts_page.edit_contact") : t("contacts_page.add_contact")}</DialogTitle>
          <DialogDescription>
            {editing ? t("contacts_page.edit_contact_desc") : t("contacts_page.new_contact_desc")}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="first_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("contacts_page.first_name")}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="last_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("contacts_page.last_name")}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="phone_e164"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("contacts_page.phone_e164")}</FormLabel>
                  <FormControl>
                    <Input placeholder="+14155551234" {...field} disabled={editing} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("common.email")}</FormLabel>
                  <FormControl>
                    <Input type="email" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="country"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("contacts_page.country_label")}</FormLabel>
                    <FormControl>
                      <Input placeholder="US" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="language"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("contacts_page.language_label")}</FormLabel>
                    <FormControl>
                      <Input placeholder="en" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="space-y-3 rounded-lg border p-3">
              <p className="text-sm font-medium">{t("contacts_page.marketing_consent")}</p>
              {optins.map((o) => (
                <FormField
                  key={o.name}
                  control={form.control}
                  name={o.name}
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between">
                      <Label className="font-normal">{o.label}</Label>
                      <FormControl>
                        <Switch
                          checked={field.value as boolean}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              ))}
            </div>
            {(!editing || contact?.tag_names !== undefined) && (
              <div className="space-y-2">
                <Label>{t("contacts_page.col_tags")}</Label>
                <TagPicker tags={tags} selected={tagNames} onChange={setTagNames} />
              </div>
            )}
            {staticSegments.length > 0 && (!editing || contact?.segment_ids !== undefined) && (
              <div className="space-y-2">
                <Label>{t("contacts_page.segments")}</Label>
                <ChipPicker
                  options={staticSegments.map((seg) => ({ key: seg.id, label: seg.name }))}
                  selected={segmentIds}
                  onToggle={(id) => setSegmentIds((prev) => toggleInSet(prev, id))}
                />
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? t("contacts_page.save_changes") : t("contacts_page.create_contact")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
