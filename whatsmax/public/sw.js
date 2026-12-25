/**
 * Web Push service worker — port of the Laravel app's public/sw.js.
 *
 * Shows the notification pushed by src/lib/notifications.ts (title/body/url) and
 * focuses an already-open tab on click rather than opening a duplicate.
 */

self.addEventListener("push", function (event) {
  if (!event.data) return

  let data = {}
  try {
    data = event.data.json()
  } catch {
    data = { title: "Notification", body: event.data.text() }
  }

  const options = {
    body: data.body || "",
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    data: { url: data.url || "/" },
  }

  event.waitUntil(self.registration.showNotification(data.title || "Notification", options))
})

self.addEventListener("notificationclick", function (event) {
  event.notification.close()
  const url = event.notification.data?.url || "/"

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (const client of clientList) {
        if (client.url === url && "focus" in client) {
          return client.focus()
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(url)
      }
    })
  )
})

/**
 * The browser can drop and reissue a push subscription on its own (Chrome does
 * this when a push service key rotates or storage is evicted). Without this
 * handler the endpoint stored server-side goes dead silently and the user simply
 * stops receiving notifications until they visit settings and re-enable.
 *
 * `event.newSubscription` is spec'd but not populated by every browser, so we
 * resubscribe ourselves with the server's current VAPID key. All fetches carry
 * the session cookie (same-origin default); a logged-out browser gets 401 and we
 * give up quietly.
 */
self.addEventListener("pushsubscriptionchange", function (event) {
  event.waitUntil(resubscribe(event))
})

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/")
  const raw = self.atob(base64)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i)
  return output
}

async function resubscribe(event) {
  const oldEndpoint = event.oldSubscription?.endpoint

  try {
    let subscription = event.newSubscription || (await self.registration.pushManager.getSubscription())

    if (!subscription) {
      const res = await fetch("/api/app/push/vapid-key")
      if (!res.ok) return
      const body = await res.json().catch(() => ({}))
      const publicKey = body?.publicKey
      if (!publicKey) return

      subscription = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      })
    }

    const json = subscription.toJSON()
    await fetch("/api/app/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: json.endpoint,
        p256dh: json.keys?.p256dh,
        auth: json.keys?.auth,
        ua: self.navigator?.userAgent,
      }),
    })

    // Drop the dead row only once its replacement is stored, so a failure here
    // never leaves the user with no subscription at all.
    if (oldEndpoint && oldEndpoint !== json.endpoint) {
      await fetch("/api/app/push/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: oldEndpoint }),
      })
    }
  } catch (e) {
    // Nothing to recover to — the settings toggle re-subscribes on next visit.
    console.warn("[sw] push resubscribe failed:", e && e.message)
  }
}
