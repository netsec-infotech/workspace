import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { MASK } from "@/components/admin/config/gateways"
import { PusherClient } from "@/components/admin/config/pusher-client"

export const metadata = { title: "Realtime (Pusher)" }

const KEYS = ["pusher_app_id", "pusher_app_key", "pusher_app_secret", "pusher_app_cluster"]

export default async function PusherPage() {
  await requirePermissionPage("manage_settings")

  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: [...KEYS, "pusher_enabled"] } },
  })
  const map = new Map(rows.map((r) => [r.key, r]))

  const settings: Record<string, string> = {}
  for (const key of KEYS) {
    const row = map.get(key)
    settings[key] = key === "pusher_app_secret" ? (row?.value ? MASK : "") : (row?.value ?? "")
  }

  const enabled = map.get("pusher_enabled")?.value === "true"
  const configured =
    !!map.get("pusher_app_key")?.value &&
    !!map.get("pusher_app_secret")?.value &&
    !!map.get("pusher_app_id")?.value

  return <PusherClient settings={settings} enabled={enabled} configured={configured} />
}
