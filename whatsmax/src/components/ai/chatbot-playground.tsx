"use client"

import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Bot, MessageSquare, Send } from "lucide-react"
import { MarkdownLite } from "./markdown-lite"

interface PlaygroundMessage {
  role: "user" | "assistant"
  content: string
}

/**
 * Chatbot "Test" panel — port of PlaygroundPanel in
 * resources/js/Pages/AI/Chatbots/Index.jsx. Talks to
 * POST /api/app/ai/chatbots/[uuid]/playground; nothing is persisted.
 */
export function ChatbotPlayground({
  chatbot,
}: {
  chatbot: { uuid: string; name: string; enabled: boolean }
}) {
  const { t } = useTranslation()
  const [messages, setMessages] = useState<PlaygroundMessage[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [messages, loading])

  async function send() {
    const content = input.trim()
    if (!content || loading) return
    const history = messages
    setMessages((prev) => [...prev, { role: "user", content }])
    setInput("")
    setLoading(true)
    try {
      const res = await fetch(`/api/app/ai/chatbots/${chatbot.uuid}/playground`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: content.slice(0, 1000),
          // The route caps history at 40 turns.
          history: history.slice(-40),
        }),
      })
      const data = await res.json().catch(() => ({}))
      const reply =
        (res.ok ? data?.reply : null) ??
        (data?.upgrade_required ? t("ai.playground_token_limit_reached") : null) ??
        data?.error ??
        data?.message ??
        t("ai.playground_failed")
      setMessages((prev) => [...prev, { role: "assistant", content: String(reply) }])
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: t("ai.playground_failed") },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-muted/40 flex h-[28rem] flex-col overflow-hidden rounded-xl border">
      <div className="bg-card flex items-center gap-2 border-b px-4 py-2.5">
        <div
          className={`h-2 w-2 rounded-full ${chatbot.enabled ? "bg-green-500" : "bg-amber-500"}`}
        />
        <span className="text-muted-foreground text-xs font-medium">
          {chatbot.name} — {t("ai.playground")}
          {!chatbot.enabled && ` ${t("ai.playground_disabled_hint")}`}
        </span>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            className="text-muted-foreground hover:text-foreground ml-auto text-xs transition"
          >
            {t("ai.clear")}
          </button>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {messages.length === 0 && !loading && (
          <div className="flex h-full flex-col items-center justify-center space-y-2 text-center">
            <MessageSquare className="text-muted-foreground/40 h-8 w-8" />
            <p className="text-muted-foreground text-sm">
              {t("ai.playground_empty")}
            </p>
          </div>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex gap-2 ${m.role === "user" ? "flex-row-reverse" : "flex-row"}`}
          >
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                m.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {m.role === "user" ? "U" : <Bot className="h-3.5 w-3.5" />}
            </div>
            <div
              className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                m.role === "user"
                  ? "bg-primary text-primary-foreground max-w-[75%] whitespace-pre-wrap break-words rounded-tr-sm"
                  : "bg-card max-w-[85%] rounded-tl-sm shadow-sm"
              }`}
            >
              {m.role === "user" ? m.content : <MarkdownLite content={m.content} />}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex gap-2">
            <div className="bg-muted flex h-7 w-7 shrink-0 items-center justify-center rounded-full">
              <Bot className="text-muted-foreground h-3.5 w-3.5" />
            </div>
            <div className="bg-card flex items-center gap-1 rounded-2xl rounded-tl-sm px-4 py-2.5 shadow-sm">
              <span className="bg-muted-foreground/60 h-1.5 w-1.5 animate-bounce rounded-full [animation-delay:0ms]" />
              <span className="bg-muted-foreground/60 h-1.5 w-1.5 animate-bounce rounded-full [animation-delay:150ms]" />
              <span className="bg-muted-foreground/60 h-1.5 w-1.5 animate-bounce rounded-full [animation-delay:300ms]" />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="bg-card border-t p-3">
        <div className="bg-muted/40 flex items-center gap-2 rounded-xl border px-3 py-1.5">
          <input
            type="text"
            value={input}
            maxLength={1000}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
            placeholder={t("ai.type_a_message")}
            aria-label={t("ai.message_label")}
            className="placeholder:text-muted-foreground flex-1 bg-transparent text-sm outline-none"
          />
          <button
            type="button"
            onClick={() => void send()}
            disabled={loading || !input.trim()}
            aria-label={t("ai.send")}
            className="bg-primary text-primary-foreground flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
