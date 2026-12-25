"use client"

/**
 * Browser-side Web Push helpers — port of resources/js/push.js.
 *
 * The VAPID public key is fetched at runtime from /api/app/push/vapid-key
 * rather than baked in at build time, so rotating the key in admin takes effect
 * without a rebuild.
 *
 * Our worker is registered under a dedicated scope (`/push/`) instead of the
 * root: a root registration would fight OneSignal's own root-scope worker (one
 * registration per scope, last writer wins), silently breaking whichever push
 * channel registered first. Push events reach a worker regardless of whether
 * its scope controls any page, so narrowing costs nothing.
 */

const SW_URL = "/sw.js"
const SW_SCOPE = "/push/"

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/")
  const raw = window.atob(base64)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i)
  return output
}

/**
 * Byte-compare an existing subscription's applicationServerKey against the key
 * we intend to use. A missing key counts as a mismatch, so we resubscribe.
 */
function keysMatch(existing: ArrayBuffer | null | undefined, desired: Uint8Array): boolean {
  if (!existing) return false
  const a = new Uint8Array(existing)
  if (a.length !== desired.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== desired[i]) return false
  return true
}

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window
}

export async function pushPermission(): Promise<NotificationPermission | null> {
  if (!pushSupported() || typeof Notification === "undefined") return null
  return Notification.permission
}

function scriptUrlOf(registration: ServiceWorkerRegistration): string {
  return (
    registration.active?.scriptURL ??
    registration.waiting?.scriptURL ??
    registration.installing?.scriptURL ??
    ""
  )
}

/**
 * Every registration running *our* worker — normally the one at `/push/`, plus
 * any left at the root by an older build of this file. Matching on the script
 * URL rather than asking `getRegistration()` for a path matters: that call falls
 * back to any registration whose scope merely *covers* the path, which on a
 * workspace with OneSignal enabled is OneSignal's worker.
 */
async function ownRegistrations(): Promise<ServiceWorkerRegistration[]> {
  const all = await navigator.serviceWorker.getRegistrations()
  return all.filter((reg) => new URL(scriptUrlOf(reg) || "http://x/none", location.href).pathname === SW_URL)
}

/** Tell the server to forget an endpoint. Never throws — best effort. */
async function reportUnsubscribe(endpoint: string): Promise<void> {
  await fetch("/api/app/push/unsubscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint }),
  }).catch(() => undefined)
}

/**
 * Retire root-scope registrations of our worker left by an older build. Without
 * this the browser keeps pushing to their endpoint and the user gets every
 * notification twice after re-enabling.
 */
async function dropStaleRegistrations(keep: ServiceWorkerRegistration): Promise<void> {
  for (const reg of await ownRegistrations()) {
    if (reg === keep || reg.scope === keep.scope) continue
    const sub = await reg.pushManager.getSubscription().catch(() => null)
    if (sub) {
      await reportUnsubscribe(sub.endpoint)
      await sub.unsubscribe().catch(() => false)
    }
    await reg.unregister().catch(() => false)
  }
}

/** True when this browser already has an active subscription. */
export async function isSubscribed(): Promise<boolean> {
  if (!pushSupported()) return false
  for (const reg of await ownRegistrations()) {
    if (await reg.pushManager.getSubscription().catch(() => null)) return true
  }
  return false
}

export interface SubscribeResult {
  ok: boolean
  reason?: "unsupported" | "unconfigured" | "denied" | "error"
  message?: string
}

export async function subscribeToPush(): Promise<SubscribeResult> {
  if (!pushSupported()) {
    return { ok: false, reason: "unsupported", message: "This browser does not support web push." }
  }

  const res = await fetch("/api/app/push/vapid-key")
  const { publicKey } = (await res.json().catch(() => ({}))) as { publicKey?: string }
  if (!publicKey) {
    return {
      ok: false,
      reason: "unconfigured",
      message: "Web push is not configured yet — ask your administrator to generate VAPID keys.",
    }
  }

  const permission = await Notification.requestPermission()
  if (permission !== "granted") {
    return { ok: false, reason: "denied", message: "Notification permission was not granted." }
  }

  try {
    const registration = await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE })
    await navigator.serviceWorker.ready
    await dropStaleRegistrations(registration)

    const applicationServerKey = urlBase64ToUint8Array(publicKey)

    // The Push API allows one subscription per service worker and refuses to
    // change its key in place. A stale subscription from a rotated VAPID key
    // must be dropped before resubscribing.
    let subscription = await registration.pushManager.getSubscription()
    if (
      subscription &&
      !keysMatch(subscription.options?.applicationServerKey, applicationServerKey)
    ) {
      await reportUnsubscribe(subscription.endpoint)
      await subscription.unsubscribe()
      subscription = null
    }

    subscription ??= await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey as BufferSource,
    })

    const json = subscription.toJSON()
    const saved = await fetch("/api/app/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: json.endpoint,
        p256dh: json.keys?.p256dh,
        auth: json.keys?.auth,
        ua: navigator.userAgent,
      }),
    })
    if (!saved.ok) {
      const b = await saved.json().catch(() => ({}))
      return { ok: false, reason: "error", message: b?.message || "Could not save the subscription." }
    }

    return { ok: true }
  } catch (e) {
    return { ok: false, reason: "error", message: (e as Error).message }
  }
}

export async function unsubscribeFromPush(): Promise<void> {
  if (!pushSupported()) return

  for (const registration of await ownRegistrations()) {
    const subscription = await registration.pushManager.getSubscription().catch(() => null)
    if (!subscription) continue
    await reportUnsubscribe(subscription.endpoint)
    await subscription.unsubscribe().catch(() => false)
  }
}
