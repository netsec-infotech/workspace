"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { ArrowLeft, Send, LifeBuoy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Card, CardContent } from "@/components/ui/card"

const MAX_MSG = 10000

// Support/Create.jsx: label `support_tickets.priority_${value}`.
const PRIORITIES = ["low", "normal", "high", "urgent"]

export function SupportCreateForm() {
  const { t } = useTranslation()
  const router = useRouter()
  const [subject, setSubject] = useState("")
  const [message, setMessage] = useState("")
  const [priority, setPriority] = useState("normal")
  const [submitting, setSubmitting] = useState(false)

  const remaining = MAX_MSG - message.length

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!subject.trim() || !message.trim()) return
    setSubmitting(true)
    const res = await fetch("/api/app/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, message, priority }),
    })
    setSubmitting(false)
    if (res.ok) {
      toast.success(t("support_tickets.submitted"))
      router.push("/app/support")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("support_tickets.submit_failed"))
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/app/support">
          <ArrowLeft className="mr-2 h-4 w-4" /> {t("support_tickets.back_to_tickets")}
        </Link>
      </Button>

      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("support_tickets.new_ticket_title")}</h1>
        <p className="text-muted-foreground text-sm">
          {t("support_tickets.create_subtitle")}
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="space-y-1.5">
              <Label htmlFor="subject">
                {t("support_tickets.subject_label")} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={t("support_tickets.subject_placeholder")}
                maxLength={255}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t("support_tickets.priority_label")}</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {t(`support_tickets.priority_${p}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-1.5 p-5">
            <div className="flex items-center justify-between">
              <Label htmlFor="message">
                {t("support_tickets.message_label")} <span className="text-destructive">*</span>
              </Label>
              <span
                className={
                  remaining < 200
                    ? "text-xs tabular-nums text-orange-700 dark:text-orange-400"
                    : "text-muted-foreground text-xs tabular-nums"
                }
              >
                {t("support_tickets.chars_left", { count: remaining })}
              </span>
            </div>
            <Textarea
              id="message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={8}
              maxLength={MAX_MSG}
              placeholder={t("support_tickets.message_placeholder")}
              className="resize-y"
              required
            />
          </CardContent>
        </Card>

        <div className="bg-muted/50 flex items-start gap-2 rounded-lg border p-4">
          <LifeBuoy className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0" />
          <p className="text-muted-foreground text-xs">
            {t("support_tickets.create_hint")}
          </p>
        </div>

        <div className="flex items-center justify-between pt-1">
          <Button variant="ghost" asChild>
            <Link href="/app/support">{t("common.cancel")}</Link>
          </Button>
          <Button type="submit" disabled={submitting || !subject.trim() || !message.trim()}>
            <Send className="mr-2 h-4 w-4" />
            {submitting ? t("support_tickets.submitting") : t("support_tickets.submit_ticket")}
          </Button>
        </div>
      </form>
    </div>
  )
}
