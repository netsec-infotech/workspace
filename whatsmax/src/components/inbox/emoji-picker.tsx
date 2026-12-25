"use client"

import { useEffect, useRef } from "react"

const EMOJI_LIST = [
  "😀", "😂", "😊", "😍", "🤔", "😢", "😡", "👍", "👎", "❤️",
  "🎉", "✅", "❌", "🔥", "⭐", "💡", "📌", "🚀", "💬", "📞",
  "✉️", "📎", "🖼️", "📁", "🕐", "💰", "🎯", "👋", "🙏", "💪",
]

export function EmojiPicker({
  onPick,
  onClose,
}: {
  onPick: (e: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [onClose])

  return (
    <div
      ref={ref}
      className="absolute bottom-full mb-2 left-0 z-50 bg-card border border-border rounded-xl shadow-lg p-2 w-64"
    >
      <div className="grid grid-cols-10 gap-0.5">
        {EMOJI_LIST.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => {
              onPick(e)
              onClose()
            }}
            className="h-8 w-8 flex items-center justify-center text-lg rounded hover:bg-muted transition"
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  )
}
