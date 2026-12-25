"use client"

import { useState } from "react"
import { z } from "zod"
import { CheckCircle2, Loader2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"

/* Issue messages are translation keys; the component resolves them on render. */
const schema = z.object({
  name: z.string().trim().min(1, "contact_page.err_name_required").max(255),
  email: z.string().trim().email("contact_page.err_email_invalid").max(255),
  subject: z.string().trim().max(255).optional(),
  message: z.string().trim().min(1, "contact_page.err_message_required").max(5000),
})

type Errors = Partial<Record<keyof z.infer<typeof schema>, string>>

export function ContactForm() {
  const { t } = useTranslation()
  const [values, setValues] = useState({ name: "", email: "", subject: "", message: "" })
  const [errors, setErrors] = useState<Errors>({})
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  function update(field: keyof typeof values, value: string) {
    setValues((v) => ({ ...v, [field]: value }))
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError(null)
    const parsed = schema.safeParse(values)
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Errors
        if (key && !next[key]) next[key] = issue.message
      }
      setErrors(next)
      return
    }
    setErrors({})
    setSubmitting(true)
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      })
      if (!res.ok) throw new Error("request failed")
      setSuccess(true)
      setValues({ name: "", email: "", subject: "", message: "" })
    } catch {
      setServerError(t("contact_page.err_server"))
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <div className="bg-card rounded-3xl border p-10 text-center shadow-sm">
        <div className="text-brand mx-auto flex h-12 w-12 items-center justify-center">
          <CheckCircle2 className="h-10 w-10" />
        </div>
        <h3 className="mt-4 text-lg font-bold">{t("contact_page.sent_title")}</h3>
        <p className="text-muted-foreground mt-2 text-sm">{t("contact_page.sent_body")}</p>
        <Button
          variant="outline"
          className="mt-6 rounded-full px-6"
          onClick={() => setSuccess(false)}
        >
          {t("contact_page.send_another")}
        </Button>
      </div>
    )
  }

  return (
    <form
      onSubmit={onSubmit}
      className="bg-card space-y-5 rounded-3xl border p-7 shadow-sm sm:p-8"
      noValidate
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="name">{t("contact_page.name")}</Label>
          <Input
            id="name"
            value={values.name}
            onChange={(e) => update("name", e.target.value)}
            aria-invalid={!!errors.name}
            placeholder={t("contact_page.name_placeholder")}
          />
          {errors.name && <p className="text-destructive text-xs">{t(errors.name)}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">{t("contact_page.email")}</Label>
          <Input
            id="email"
            type="email"
            value={values.email}
            onChange={(e) => update("email", e.target.value)}
            aria-invalid={!!errors.email}
            placeholder={t("contact_page.email_placeholder")}
          />
          {errors.email && <p className="text-destructive text-xs">{t(errors.email)}</p>}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="subject">{t("contact_page.subject")}</Label>
        <Input
          id="subject"
          value={values.subject}
          onChange={(e) => update("subject", e.target.value)}
          aria-invalid={!!errors.subject}
          placeholder={t("contact_page.subject_placeholder")}
        />
        {errors.subject && <p className="text-destructive text-xs">{t(errors.subject)}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="message">{t("contact_page.message")}</Label>
        <Textarea
          id="message"
          rows={5}
          value={values.message}
          onChange={(e) => update("message", e.target.value)}
          aria-invalid={!!errors.message}
          placeholder={t("contact_page.message_placeholder")}
        />
        {errors.message && <p className="text-destructive text-xs">{t(errors.message)}</p>}
      </div>

      {serverError && <p className="text-destructive text-sm">{serverError}</p>}

      <Button
        type="submit"
        size="lg"
        disabled={submitting}
        className="w-full rounded-full px-7 sm:w-auto"
      >
        {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {submitting ? t("contact_page.sending") : t("contact_page.send_message")}
      </Button>
    </form>
  )
}
