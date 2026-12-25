import Pusher from "pusher"
import { handler, ok, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { resolvePusherCredentials } from "@/lib/pusher"

/**
 * POST /api/admin/pusher/test — verify the saved realtime credentials by
 * triggering a throwaway event. Port of PusherSettingsController@test.
 */
export const POST = handler(async () => {
  await requirePermission("manage_settings")

  const creds = await resolvePusherCredentials()
  if (!creds?.appId || !creds.key || !creds.secret) {
    return fail("Pusher credentials not configured.", 422)
  }

  try {
    const pusher = new Pusher({ ...creds, useTLS: true })
    await pusher.trigger("test-channel", "test-event", { message: "Connection test" })
  } catch (e) {
    return fail(`Connection failed: ${(e as Error).message}`, 422)
  }

  return ok({ success: true, message: "Pusher connection successful." })
})
