"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { useTranslation } from "react-i18next"
import { Volume2, VolumeX } from "lucide-react"
import { cn } from "@/lib/utils"
import { ChannelBrandIcon } from "./channel-icon"
import {
  SOUND_CHANNELS,
  playInboundSound,
  setChannelSoundEnabled,
  soundPrefsSnapshot,
  subscribeSoundPrefs,
} from "./notification-sound"

/** Per-channel inbound sound toggles — port of Show.jsx `SoundPrefsMenu`. */
export function SoundPrefsMenu() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // localStorage is client-only; the server snapshot ("{}" = everything on)
  // keeps hydration stable and the store re-renders on every toggle.
  const raw = useSyncExternalStore(subscribeSoundPrefs, soundPrefsSnapshot, () => "{}")
  const prefs = useMemo(() => {
    let stored: Record<string, boolean> = {}
    try {
      stored = JSON.parse(raw) || {}
    } catch {
      stored = {}
    }
    const out: Record<string, boolean> = {}
    for (const c of SOUND_CHANNELS) out[c.key] = stored[c.key] !== false
    return out
  }, [raw])

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDoc)
    return () => document.removeEventListener("mousedown", onDoc)
  }, [open])

  const anyOn = Object.values(prefs).some(Boolean)

  const toggle = (key: string) => {
    const next = !prefs[key]
    setChannelSoundEnabled(key, next)
    if (next) playInboundSound(key) // preview the sound when enabling
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={t("inbox.notification_sounds")}
        className="text-muted-foreground hover:bg-muted hover:text-foreground rounded p-1 transition"
      >
        {anyOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <div className="bg-card border-border absolute right-0 z-30 mt-1 w-48 rounded-lg border p-1.5 shadow-lg">
          <div className="text-muted-foreground px-2 py-1 text-[11px] font-semibold tracking-wide uppercase">
            {t("inbox.notification_sounds")}
          </div>
          {SOUND_CHANNELS.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => toggle(c.key)}
              className="text-foreground hover:bg-muted flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs"
            >
              <span className="flex items-center gap-1.5">
                <ChannelBrandIcon channel={c.key} className="h-3.5 w-3.5" />
                {c.label}
              </span>
              <span
                className={cn(
                  "relative inline-block h-4 w-7 shrink-0 rounded-full transition",
                  prefs[c.key] ? "bg-emerald-600" : "bg-muted-foreground/40"
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all",
                    prefs[c.key] ? "left-3.5" : "left-0.5"
                  )}
                />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
