import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"

/**
 * Firebase tab of Admin → Settings — mirrors SystemSettingsController@index
 * (firebase part) and @updateFirebase. `firebase_enabled` is the literal string
 * "true" / "false", which is what /api/auth/firebase checks.
 */

const firebaseSchema = z.object({
  firebase_enabled: z.enum(["true", "false"]),
  firebase_api_key: z.string().max(255).nullable().optional(),
  firebase_auth_domain: z.string().max(255).nullable().optional(),
  firebase_project_id: z.string().max(128).nullable().optional(),
  firebase_app_id: z.string().max(255).nullable().optional(),
})

const KEYS = [
  "firebase_enabled",
  "firebase_api_key",
  "firebase_auth_domain",
  "firebase_project_id",
  "firebase_app_id",
] as const

export const GET = handler(async () => {
  await requirePermission("view_settings")
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: [...KEYS] } },
    select: { key: true, value: true },
  })
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value ?? ""]))
  return ok({
    enabled: (map.firebase_enabled ?? "false") === "true",
    apiKey: map.firebase_api_key ?? "",
    authDomain: map.firebase_auth_domain ?? "",
    projectId: map.firebase_project_id ?? "",
    appId: map.firebase_app_id ?? "",
  })
})

export const PUT = handler(async (req) => {
  await requirePermission("manage_settings")
  guardDemo()
  const data = await parseBody(req, firebaseSchema)

  await prisma.$transaction(
    KEYS.filter((key) => key in data).map((key) => {
      const value = data[key] ?? ""
      return prisma.systemSetting.upsert({
        where: { key },
        create: { key, value, is_secret: false, group: "firebase" },
        update: { value, is_secret: false, group: "firebase" },
      })
    })
  )

  return ok({ message: "Firebase settings saved." })
})
