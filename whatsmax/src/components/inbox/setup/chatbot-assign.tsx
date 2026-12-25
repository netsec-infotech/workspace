"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Bot, Loader2 } from "lucide-react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { ChatbotOption } from "./types"

const NONE_VALUE = "__none__"

/**
 * Per-account AI chatbot assignment. Mirrors the source's ChatbotSelector:
 * a dropdown of the workspace's chatbots (+ "No chatbot") that PATCHes
 * /api/app/channel-accounts/{id}/chatbot to merge ai_chatbot_id into meta_json.
 */
export function ChatbotAssign({
  channelAccountId,
  currentChatbotId,
  chatbots,
}: {
  channelAccountId: number
  currentChatbotId: number | null
  chatbots: ChatbotOption[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [value, setValue] = useState<string>(
    currentChatbotId != null ? String(currentChatbotId) : NONE_VALUE,
  )

  async function onChange(next: string) {
    const prev = value
    setValue(next)
    setSaving(true)
    const chatbotId = next === NONE_VALUE ? null : Number(next)
    const res = await fetch(`/api/app/channel-accounts/${channelAccountId}/chatbot`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatbot_id: chatbotId }),
    })
    setSaving(false)
    if (!res.ok) {
      setValue(prev)
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("inbox.could_not_update_chatbot"))
      return
    }
    toast.success(chatbotId ? t("inbox.chatbot_assigned") : t("inbox.chatbot_removed"))
    router.refresh()
  }

  return (
    <div className="mt-2.5 flex items-center gap-2 border-t pt-2.5">
      <Bot className="text-brand h-3.5 w-3.5 shrink-0" />
      <Select value={value} onValueChange={onChange} disabled={saving}>
        <SelectTrigger size="sm" className="h-8 flex-1 text-xs">
          <SelectValue placeholder={t("inbox.no_chatbot")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE_VALUE}>{t("inbox.no_chatbot")}</SelectItem>
          {chatbots.map((bot) => (
            <SelectItem key={bot.id} value={String(bot.id)}>
              {bot.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {saving && <Loader2 className="text-muted-foreground h-3.5 w-3.5 shrink-0 animate-spin" />}
    </div>
  )
}
