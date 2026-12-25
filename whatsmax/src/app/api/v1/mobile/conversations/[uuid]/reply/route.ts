import { randomUUID } from "crypto"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { put } from "@/lib/storage-manager"
import { getConversation, isWhatsappWindowOpen, sendReply } from "@/modules/inbox/services/inbox-service"
import { channelCap } from "@/modules/inbox/services/channel-registry"
import { CloudApi } from "@/modules/whatsapp/services/cloud-api"
import { formatMessage } from "../../../../_lib/mobile"
import { mobileReplySchema } from "../../../../_lib/schemas"
import { mobileHandler, readInput, apiError, validationError } from "../../../../_lib/http"
import {
  MAX_ATTACHMENT_BYTES,
  attachmentMessageType,
  extensionFor,
  resolveAttachmentMime,
} from "../../../../_lib/attachments"

type Ctx = { params: Promise<{ uuid: string }> }

/**
 * POST /api/v1/mobile/conversations/{uuid}/reply — send a text, template or
 * media message. Port of MobileConversationController@reply: JSON for
 * text/template, multipart with `attachment` (≤ 20 MB, mime allow-list) for
 * media — uploaded to the WhatsApp Cloud API (media_id) and stored on the
 * active storage backend for the preview URL.
 */
export const POST = mobileHandler(async (req, ctx: Ctx) => {
  const { workspaceId, user } = await requireBearer(req)
  guardDemo()
  const { uuid } = await ctx.params
  const conversation = await getConversation(workspaceId, uuid)

  const input = await readInput(req)
  const { attachment, ...fields } = input
  const data = mobileReplySchema.parse(fields)

  let msgType: string = data.type ?? "text"
  let body: string | null = data.body ?? null
  let payload: Record<string, unknown> | null = data.payload ?? null

  if (attachment !== undefined && attachment !== null && attachment !== "") {
    if (!(attachment instanceof File)) {
      throw validationError({ attachment: ["The attachment field must be a file."] })
    }
    if (attachment.size > MAX_ATTACHMENT_BYTES) {
      throw validationError({
        attachment: ["The attachment field must not be greater than 20480 kilobytes."],
      })
    }
    const buffer = Buffer.from(await attachment.arrayBuffer())
    const mime = resolveAttachmentMime(buffer, attachment.name)
    if (!mime) {
      throw validationError({
        attachment: [
          "The attachment field must be a file of type: jpg, jpeg, png, webp, mp4, 3gp, mov, mp3, aac, m4a, amr, ogg, pdf, doc, docx, xls, xlsx, ppt, pptx, txt.",
        ],
      })
    }

    if (msgType === "text") msgType = attachmentMessageType(mime)

    const channel = conversation.channelAccount?.channel ?? "whatsapp"
    let mediaId: string | null = null
    if (channelCap(channel)?.mediaNeedsProviderUpload) {
      const client =
        (conversation.channelAccount
          ? await CloudApi.forChannelAccount(conversation.channelAccount)
          : null) ?? (await CloudApi.forWorkspace(conversation.workspace_id))
      if (!client) throw apiError(422, "No active WhatsApp account.")
      try {
        mediaId = await client.uploadMedia(buffer, mime, attachment.name)
      } catch (e) {
        throw apiError(422, (e as Error).message)
      }
    }

    // `message-media/{hashName}` on the active storage backend.
    const stored = await put(
      `message-media/${randomUUID()}.${extensionFor(attachment.name, mime)}`,
      buffer,
      mime
    )
    payload = {
      ...(payload ?? {}),
      ...(mediaId ? { media_id: mediaId } : {}),
      preview_url: stored.url,
      caption: data.body ?? null,
      filename: attachment.name,
      mime_type: mime,
    }
    body = body ?? attachment.name
  }

  if (msgType === "text" && !(body ?? "").trim()) {
    throw apiError(422, "Message body is required.")
  }

  // Closed 24h window → `window_closed: true` so the app can offer a template.
  if (
    channelCap(conversation.channelAccount?.channel)?.requiresSessionWindow &&
    msgType !== "template" &&
    !(await isWhatsappWindowOpen(conversation))
  ) {
    throw apiError(422, "WhatsApp 24-hour session is closed. Use an approved template.", {
      window_closed: true,
    })
  }

  const { message, error } = await sendReply(workspaceId, uuid, user.id, {
    body,
    type: msgType,
    payload,
  })

  return ok({ message: formatMessage(message), error })
})
