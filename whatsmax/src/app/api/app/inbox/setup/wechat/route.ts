import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { connectWechat } from "@/modules/wechat/services/wechat-connect"

/**
 * POST /api/app/inbox/setup/wechat
 *
 * Connect a WeChat Official Account with an AppID + AppSecret from the console.
 * WeChat has no OAuth and no shared platform app, so this is the only connect
 * path — the equivalent of the "manual setup" tab on Instagram / Messenger.
 *
 * The response carries the callback URL and Token the admin must paste back into
 * the Official Account console; the account only goes `active` once WeChat
 * verifies that URL.
 */
const schema = z.object({
  app_id: z
    .string()
    .trim()
    .min(1, "AppID is required.")
    .max(64)
    // WeChat AppIDs are `wx` + 16 hex characters; rejecting anything else up
    // front also keeps the value safe to interpolate into API URLs.
    .regex(/^[A-Za-z0-9_-]+$/, "That does not look like a WeChat AppID."),
  app_secret: z.string().trim().min(1, "AppSecret is required.").max(256),
  /** Only set when the Official Account runs in safe mode (安全模式). */
  encoding_aes_key: z
    .string()
    .trim()
    .length(43, "The EncodingAESKey is exactly 43 characters.")
    .regex(/^[A-Za-z0-9]+$/, "The EncodingAESKey contains only letters and digits.")
    .optional()
    .or(z.literal("")),
  display_name: z.string().trim().max(128).optional(),
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, schema)
  return ok(
    await connectWechat(workspaceId, {
      appId: data.app_id,
      appSecret: data.app_secret,
      encodingAesKey: data.encoding_aes_key || null,
      displayName: data.display_name || null,
    })
  )
})
