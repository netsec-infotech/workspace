"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"
import { ArrowLeft, Send, Loader2, Headset, User } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export interface ReplyRow {
  id: number
  author_name: string
  is_staff: boolean
  message: string
  created_at: string
}

export interface TicketDetail {
  id: number
  name: string
  email: string
  subject: string
  message: string
  status: string
  priority: string
  user_name: string | null
  created_at: string
  replies: ReplyRow[]
}

const STATUS_STYLE: Record<string, string> = {
  open: "bg-green-500/15 text-green-700 dark:text-green-400",
  in_progress: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  closed: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
}

export function SupportTicketDetail({ ticket }: { ticket: TicketDetail }) {
  const router = useRouter()
  const [replies, setReplies] = useState<ReplyRow[]>(ticket.replies)
  const [status, setStatus] = useState(ticket.status)
  const [message, setMessage] = useState("")
  const [sending, setSending] = useState(false)
  const [changingStatus, setChangingStatus] = useState(false)

  async function sendReply() {
    const body = message.trim()
    if (!body) return
    setSending(true)
    const res = await fetch(`/api/admin/support/${ticket.id}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: body }),
    })
    setSending(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not send reply.")
      return
    }
    const reply = (await res.json()) as ReplyRow
    setReplies((r) => [...r, reply])
    setMessage("")
    toast.success("Reply sent.")
    router.refresh()
  }

  async function changeStatus(value: string) {
    setChangingStatus(true)
    const res = await fetch(`/api/admin/support/${ticket.id}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: value }),
    })
    setChangingStatus(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not update status.")
      return
    }
    setStatus(value)
    toast.success("Status updated.")
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/admin/support">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{ticket.subject}</h1>
            <p className="text-muted-foreground text-sm">
              #{ticket.id} · {ticket.user_name ?? ticket.name} · {ticket.email}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className={cn("capitalize", STATUS_STYLE[status])}>
            {status.replace(/_/g, " ")}
          </Badge>
          <Select value={status} onValueChange={changeStatus} disabled={changingStatus}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="in_progress">In progress</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Conversation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Original message */}
          <Bubble
            staff={false}
            author={ticket.user_name ?? ticket.name}
            at={ticket.created_at}
            message={ticket.message}
          />
          {replies.map((r) => (
            <Bubble
              key={r.id}
              staff={r.is_staff}
              author={r.author_name}
              at={r.created_at}
              message={r.message}
            />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Reply as staff</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write a reply to the customer…"
            rows={4}
          />
          <div className="flex justify-end">
            <Button onClick={sendReply} disabled={sending || !message.trim()}>
              {sending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              Send reply
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function Bubble({
  staff,
  author,
  at,
  message,
}: {
  staff: boolean
  author: string
  at: string
  message: string
}) {
  return (
    <div className={cn("flex gap-3", staff && "flex-row-reverse text-right")}>
      <div
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
          staff ? "bg-primary text-primary-foreground" : "bg-muted"
        )}
      >
        {staff ? <Headset className="h-4 w-4" /> : <User className="h-4 w-4" />}
      </div>
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "flex items-center gap-2 text-xs",
            staff ? "justify-end" : "justify-start",
            "text-muted-foreground"
          )}
        >
          <span className="font-medium text-foreground">{author}</span>
          {staff && <Badge variant="outline">Staff</Badge>}
          <span>{format(new Date(at), "MMM d, yyyy HH:mm")}</span>
        </div>
        <div
          className={cn(
            "mt-1 inline-block max-w-full whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm",
            staff ? "bg-brand-gradient-soft" : "bg-muted"
          )}
        >
          {message}
        </div>
      </div>
    </div>
  )
}
