import { prisma } from "@/lib/db"
import { handler, ok, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"

/**
 * Web Push VAPID key pair — port of the `webpush:vapid` console command.
 *
 * Laravel prints the pair for an operator to paste into .env; here the keys are
 * stored as SystemSetting rows so an admin can enable web push without shell
 * access. The private key is marked secret and never returned.
 *
 *   GET  → whether a pair exists, plus the public key
 *   POST → generate and store a new pair
 */

const PUBLIC_KEY = "webpush.vapid_public_key"
const PRIVATE_KEY = "webpush.vapid_private_key"

export const GET = handler(async () => {
  await requirePermission("view_settings")
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: [PUBLIC_KEY, PRIVATE_KEY] } },
  })
  const map = new Map(rows.map((r) => [r.key, r.value ?? ""]))
  const publicKey = map.get(PUBLIC_KEY) || process.env.VAPID_PUBLIC_KEY || ""
  const configured = Boolean(publicKey && (map.get(PRIVATE_KEY) || process.env.VAPID_PRIVATE_KEY))
  return ok({ publicKey, configured })
})

export const POST = handler(async () => {
  await requirePermission("manage_settings")
  guardDemo()

  let keys: { publicKey: string; privateKey: string }
  try {
    // Loaded the same guarded way as src/lib/notifications.ts, so the app still
    // runs when the optional `web-push` package is absent.
    const specifier = "web-push"
    const mod = await import(specifier)
    const webpush = (mod as { default?: unknown }).default ?? mod
    keys = (webpush as { generateVAPIDKeys(): { publicKey: string; privateKey: string } })
      .generateVAPIDKeys()
  } catch (e) {
    return fail(
      `Could not generate VAPID keys: ${(e as Error).message}. Is the "web-push" package installed?`,
      500
    )
  }

  await prisma.systemSetting.upsert({
    where: { key: PUBLIC_KEY },
    create: { key: PUBLIC_KEY, value: keys.publicKey, is_secret: false, group: "webpush" },
    update: { value: keys.publicKey, is_secret: false, group: "webpush" },
  })
  await prisma.systemSetting.upsert({
    where: { key: PRIVATE_KEY },
    create: { key: PRIVATE_KEY, value: keys.privateKey, is_secret: true, group: "webpush" },
    update: { value: keys.privateKey, is_secret: true, group: "webpush" },
  })

  return ok({
    publicKey: keys.publicKey,
    message:
      "New VAPID keys generated. Existing browser subscriptions are now invalid — users must re-enable notifications.",
  })
})
