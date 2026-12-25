import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import {
  PREFERENCE_CHANNELS,
  PREFERENCE_EVENTS,
  preferenceAvailable,
} from "@/lib/notification-types"

/**
 * Notification preferences — port of NotificationController@updatePreferences
 * (POST /app/notification-preferences) and SettingsController@notifications.
 *
 * Shape: `{ [event]: { [channel]: boolean } }`. No stored row = enabled, which
 * is how `src/lib/notifications.ts` reads them.
 */

type PreferenceMap = Record<string, Record<string, boolean>>

async function loadPreferences(userId: number): Promise<PreferenceMap> {
  const rows = await prisma.notificationPreference.findMany({
    where: { user_id: userId },
    select: { event: true, channel: true, enabled: true },
  })
  const map: PreferenceMap = {}
  for (const row of rows) {
    ;(map[row.event] ??= {})[row.channel] = row.enabled
  }
  return map
}

export const GET = handler(async () => {
  const user = await requireUser()
  return ok({
    preferences: await loadPreferences(user.id),
    events: PREFERENCE_EVENTS,
    channels: PREFERENCE_CHANNELS,
  })
})

const schema = z.object({
  preferences: z
    .array(
      z.object({
        event: z.string().trim().min(1).max(100),
        // Laravel: 'in:mail,web_push'
        channel: z.enum(PREFERENCE_CHANNELS),
        enabled: z.boolean(),
      })
    )
    .min(1)
    .max(50),
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const { preferences } = await parseBody(req, schema)

  for (const pref of preferences) {
    // new_message/mail is intentionally not offered — never persist it.
    if (!preferenceAvailable(pref.event, pref.channel)) continue
    await prisma.notificationPreference.upsert({
      where: {
        user_id_channel_event: { user_id: user.id, channel: pref.channel, event: pref.event },
      },
      create: {
        user_id: user.id,
        channel: pref.channel,
        event: pref.event,
        enabled: pref.enabled,
      },
      update: { enabled: pref.enabled },
    })
  }

  return ok({
    message: "Notification preferences updated.",
    preferences: await loadPreferences(user.id),
  })
})

export const PUT = POST
