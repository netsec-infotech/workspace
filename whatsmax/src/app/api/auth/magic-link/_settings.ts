import { prisma } from "@/lib/db"

/** `SystemSetting::get('magic_link_enabled', false)` — accepts "true"/"1". */
export async function magicLinkEnabled(): Promise<boolean> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: "magic_link_enabled" } })
    const v = row?.value?.trim().toLowerCase()
    return v === "true" || v === "1"
  } catch {
    return false
  }
}
