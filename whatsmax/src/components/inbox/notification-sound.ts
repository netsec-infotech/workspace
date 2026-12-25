/**
 * Inbound message notification sounds — port of
 * resources/js/Utils/notificationSound.js.
 *
 * Each channel gets a distinct, short tone signature synthesised with the Web
 * Audio API — no audio files to ship or cache. Sounds only play after the user
 * has interacted with the page (browser autoplay policy); the AudioContext is
 * resumed on demand.
 */

let audioCtx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  if (!audioCtx) {
    try {
      audioCtx = new AC()
    } catch {
      return null
    }
  }
  return audioCtx
}

interface Note {
  /** frequency (Hz) */
  f: number
  /** start offset (s) */
  t: number
  /** duration (s) */
  d: number
}

const CHANNEL_TONES: Record<string, Note[]> = {
  // WhatsApp — bright two-note rise.
  whatsapp: [
    { f: 880, t: 0, d: 0.12 },
    { f: 1175, t: 0.11, d: 0.16 },
  ],
  // Messenger — soft three-note arpeggio.
  messenger: [
    { f: 587, t: 0, d: 0.1 },
    { f: 784, t: 0.1, d: 0.1 },
    { f: 1047, t: 0.2, d: 0.14 },
  ],
  // Instagram — gentle two-note fall.
  instagram: [
    { f: 1047, t: 0, d: 0.1 },
    { f: 698, t: 0.12, d: 0.18 },
  ],
  // SMS / email / fallback — single soft chime.
  default: [{ f: 784, t: 0, d: 0.16 }],
}

const PREFS_KEY = "inbox.sound.channels"

/** Channels that have an independent sound on/off preference. */
export const SOUND_CHANNELS = [
  { key: "whatsapp", label: "WhatsApp" },
  { key: "messenger", label: "Messenger" },
  { key: "instagram", label: "Instagram" },
  { key: "telegram", label: "Telegram" },
  { key: "sms", label: "SMS" },
  { key: "email", label: "Email" },
] as const

function loadPrefs(): Record<string, boolean> {
  if (typeof localStorage === "undefined") return {}
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") || {}
  } catch {
    return {}
  }
}

/** Each channel defaults to ON unless explicitly disabled. */
export function isChannelSoundEnabled(channel: string): boolean {
  return loadPrefs()[channel] !== false
}

/** Returns a map of { channelKey: boolean } for every known channel. */
export function getSoundPrefs(): Record<string, boolean> {
  const prefs = loadPrefs()
  const out: Record<string, boolean> = {}
  for (const c of SOUND_CHANNELS) out[c.key] = prefs[c.key] !== false
  return out
}

const prefListeners = new Set<() => void>()

/** Subscribe to preference changes (for useSyncExternalStore). */
export function subscribeSoundPrefs(listener: () => void): () => void {
  prefListeners.add(listener)
  return () => prefListeners.delete(listener)
}

/** Raw stored preference JSON — a stable string snapshot for React. */
export function soundPrefsSnapshot(): string {
  if (typeof localStorage === "undefined") return "{}"
  try {
    return localStorage.getItem(PREFS_KEY) || "{}"
  } catch {
    return "{}"
  }
}

export function setChannelSoundEnabled(channel: string, enabled: boolean): void {
  if (typeof localStorage === "undefined") return
  const prefs = loadPrefs()
  prefs[channel] = !!enabled
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    /* storage blocked — preference simply does not persist */
  }
  for (const listener of prefListeners) listener()
}

/** Play the notification tone for a channel, if that channel is enabled. */
export function playInboundSound(channel: string | null | undefined): void {
  const key = channel || "default"
  if (!isChannelSoundEnabled(key)) return

  const ctx = getCtx()
  if (!ctx) return
  if (ctx.state === "suspended") ctx.resume().catch(() => {})

  const tones = CHANNEL_TONES[key] || CHANNEL_TONES.default
  const now = ctx.currentTime

  for (const note of tones) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = "sine"
    osc.frequency.value = note.f

    const start = now + note.t
    const end = start + note.d

    // Quick attack, smooth exponential decay — avoids clicks.
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, end)

    osc.connect(gain).connect(ctx.destination)
    osc.start(start)
    osc.stop(end + 0.03)
  }
}
