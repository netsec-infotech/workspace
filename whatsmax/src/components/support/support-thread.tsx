"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { ArrowLeft, Send, Lock, Shield, Clock, MessageSquare } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Card, CardContent } from "@/components/ui/card"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { STATUS_STYLE, STATUS_LABEL_KEY, PRIORITY_STYLE } from "./support-client"

interface Reply {
  id: number
  author_name: string
  is_staff: boolean
  message: string
  created_at: string
}

export interface TicketDetail {
  id: number
  name: string
  subject: string
  message: string
  status: string
  priority: string
  created_at: string
  replies: Reply[]
}

function initials(name: string) {
  return (
    name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?"
  )
}

function Bubble({
  authorName,
  isStaff,
  message,
  createdAt,
  badge,
}: {
  authorName: string
  isStaff: boolean
  message: string
  createdAt: string
  badge?: string
}) {
  return (
    <div className={cn("flex gap-3", isStaff && "flex-row-reverse")}>
      <Avatar className="h-8 w-8 shrink-0">
        <AvatarFallback className={cn("text-xs", isStaff && "bg-primary text-primary-foreground")}>
          {isStaff ? <Shield className="h-3.5 w-3.5" /> : initials(authorName)}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <Card
          className={cn(
            "shadow-none",
            isStaff && "bg-primary/5 border-primary/20"
          )}
        >
          <CardContent className="p-4">
            <div
              className={cn(
                "mb-2 flex items-center justify-between gap-2",
                isStaff && "flex-row-reverse"
              )}
            >
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-semibold">{authorName}</span>
                {badge && (
                  <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 text-xs">
                    {badge}
                  </span>
                )}
              </div>
              <div className="text-muted-foreground flex shrink-0 items-center gap-1 text-xs">
                <Clock className="h-3 w-3" />
                {format(new Date(createdAt), "MMM d, yyyy HH:mm")}
              </div>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{message}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export function SupportThread({ ticket }: { ticket: TicketDetail }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [message, setMessage] = useState("")
  const [sending, setSending] = useState(false)
  const [closing, setClosing] = useState(false)

  const isClosed = ticket.status === "closed"

  async function sendReply(e: React.FormEvent) {
    e.preventDefault()
    if (!message.trim()) return
    setSending(true)
    const res = await fetch(`/api/app/support/${ticket.id}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    })
    setSending(false)
    if (res.ok) {
      setMessage("")
      toast.success(t("support_tickets.reply_sent"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("support_tickets.reply_failed"))
    }
  }

  async function closeTicket() {
    setClosing(true)
    const res = await fetch(`/api/app/support/${ticket.id}/close`, { method: "POST" })
    setClosing(false)
    if (res.ok) {
      toast.success(t("support_tickets.closed_toast"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("support_tickets.close_failed"))
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/app/support">
          <ArrowLeft className="mr-2 h-4 w-4" /> {t("support_tickets.back_to_tickets")}
        </Link>
      </Button>

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold leading-tight tracking-tight">{ticket.subject}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className={cn(STATUS_STYLE[ticket.status] ?? STATUS_STYLE.open)}>
              {STATUS_LABEL_KEY[ticket.status] ? t(STATUS_LABEL_KEY[ticket.status]) : ticket.status}
            </Badge>
            <span className={cn("text-xs capitalize", PRIORITY_STYLE[ticket.priority] ?? PRIORITY_STYLE.normal)}>
              {t(`support_tickets.priority_${ticket.priority}`, { defaultValue: ticket.priority })}{" "}
              {t("support_tickets.priority_suffix")}
            </span>
            <span className="text-muted-foreground text-xs">#{ticket.id}</span>
          </div>
        </div>
        {!isClosed && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm" disabled={closing}>
                <Lock className="mr-2 h-4 w-4" /> {t("common.close")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("support_tickets.close_confirm_title")}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t("support_tickets.close_confirm_desc")}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                <AlertDialogAction onClick={closeTicket}>{t("support_tickets.close_ticket")}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>

      <div className="space-y-4">
        <Bubble
          authorName={ticket.name}
          isStaff={false}
          message={ticket.message}
          createdAt={ticket.created_at}
          badge={t("support_tickets.you_label")}
        />
        {ticket.replies.map((r) => (
          <Bubble
            key={r.id}
            authorName={r.author_name}
            isStaff={r.is_staff}
            message={r.message}
            createdAt={r.created_at}
            badge={r.is_staff ? t("support_tickets.support_label") : undefined}
          />
        ))}
      </div>

      {isClosed ? (
        <div className="bg-muted/50 flex items-center gap-3 rounded-xl border p-4">
          <Lock className="text-muted-foreground h-4 w-4 shrink-0" />
          <div>
            <p className="text-sm font-medium">{t("support_tickets.ticket_closed")}</p>
            <p className="text-muted-foreground text-xs">
              {t("support_tickets.need_more_help")}{" "}
              <Link href="/app/support/create" className="text-brand hover:underline">
                {t("support_tickets.open_new_ticket")}
              </Link>
              .
            </p>
          </div>
        </div>
      ) : (
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="text-muted-foreground flex items-center gap-2 text-sm font-medium">
              <MessageSquare className="h-4 w-4" /> {t("support_tickets.add_reply")}
            </div>
            <form onSubmit={sendReply} className="space-y-3">
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
                placeholder={t("support_tickets.reply_placeholder")}
                className="resize-y"
                required
              />
              <div className="flex justify-end">
                <Button type="submit" disabled={sending || !message.trim()}>
                  <Send className="mr-2 h-4 w-4" />
                  {sending ? t("support_tickets.sending") : t("support_tickets.send_reply")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
