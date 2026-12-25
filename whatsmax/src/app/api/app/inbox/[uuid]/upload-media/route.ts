import { randomUUID } from "crypto"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, ok, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { enforceLimit } from "@/lib/usage"
// Admin-configured backend (Laravel uses StorageManager everywhere).
import { put } from "@/lib/storage-manager"
import { assertAllowedUpload } from "@/lib/upload-safety"
import { broadcast, CHANNELS, EVENTS } from "@/lib/pusher"
import { getConversation, isWhatsappWindowOpen } from "@/modules/inbox/services/inbox-service"
import { getDriver } from "@/modules/inbox/services/channel-driver"
import { channelCap, resolveRecipientAddress } from "@/modules/inbox/services/channel-registry"
import { CloudApi } from "@/modules/whatsapp/services/cloud-api"

type Ctx = { params: Promise<{ uuid: string }> }

/** Allow-listed messaging media types (no HTML/SVG/executables). */
const ALLOWED_PREFIXES = ["image/", "video/", "audio/"]
const ALLOWED_DOC_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
])
const MAX_BYTES = 20 * 1024 * 1024 // 20 MB

function messageTypeForMime(mime: string): "image" | "video" | "audio" | "document" {
  if (mime.startsWith("image/")) return "image"
  if (mime.startsWith("video/")) return "video"
  if (mime.startsWith("audio/")) return "audio"
  return "document"
}

export const POST = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const conversation = await getConversation(workspaceId, uuid)

  const form = await req.formData()
  const file = (form.get("file") ?? form.get("attachment")) as File | null
  if (!(file instanceof File)) throw new HttpError(422, "No file uploaded.")

  if (file.size > MAX_BYTES) throw new HttpError(422, "File is too large (max 20 MB).")

  // The browser's `file.type` and filename are attacker-controlled, so the real
  // type comes from the bytes. Everything downstream (storage key, stored
  // mime_type, the WhatsApp upload) uses the sniffed verdict.
  const buffer = Buffer.from(await file.arrayBuffer())
  let sniffed
  try {
    sniffed = assertAllowedUpload(buffer, {
      prefixes: ALLOWED_PREFIXES,
      mimes: ALLOWED_DOC_TYPES,
      allowText: ALLOWED_DOC_TYPES.has("text/plain"),
    })
  } catch (e) {
    throw new HttpError(422, (e as Error).message)
  }
  const mime = sniffed.mime

  const msgType = messageTypeForMime(mime)
  // Presence of a `body` field marks the composer "send attachment" flow;
  // without it this is an upload-only call (template header media picker),
  // mirroring Laravel's separate reply()/uploadMedia() endpoints.
  const sendAsMessage = form.has("body")
  // The send branch is Laravel's reply() — same plan limit
  // (limit:whatsapp_messages_per_month,whatsapp_messages). Checked before any
  // upload so an exhausted plan does not burn storage / Graph calls.
  if (sendAsMessage) {
    await enforceLimit(workspaceId, "whatsapp_messages_per_month", "whatsapp_messages")
  }
  const caption = (form.get("body") as string | null)?.trim() || null

  // Store under uploads/inbox/... (local copy for the UI preview — WhatsApp
  // media IDs are not URLs).
  const key = `uploads/inbox/${conversation.id}/${randomUUID()}${sniffed.ext}`
  const stored = await put(key, buffer, mime)

  const channel = conversation.channelAccount?.channel ?? "whatsapp"
  const cap = channelCap(channel)

  // Channels whose provider needs media uploaded ahead of the send (Meta Cloud
  // API) get a media_id here, so the driver sends by id rather than by a
  // possibly-local link — port of CloudApiClient::uploadMedia.
  let waMediaId: string | null = null
  if (cap?.mediaNeedsProviderUpload) {
    const client =
      (conversation.channelAccount
        ? await CloudApi.forChannelAccount(conversation.channelAccount)
        : null) ?? (await CloudApi.forWorkspace(workspaceId))
    if (!client) throw new HttpError(422, "No active WhatsApp account.")
    try {
      waMediaId = await client.uploadMedia(buffer, mime, file.name)
    } catch (e) {
      throw new HttpError(422, (e as Error).message)
    }
  }

  // Upload-only mode: return the WhatsApp media_id + preview URL, no message
  // (mirrors InboxController@uploadMedia).
  if (!sendAsMessage) {
    return ok({ media_id: waMediaId, mime_type: mime, preview_url: stored.url })
  }

  // Free-form media replies need an open 24h session on WhatsApp (templates
  // never go through this route).
  if (cap?.requiresSessionWindow && !(await isWhatsappWindowOpen(conversation))) {
    throw new HttpError(
      422,
      "WhatsApp 24-hour session is closed. Use an approved template to re-engage this contact."
    )
  }

  // Create the outbound media message.
  const payload = {
    ...(waMediaId ? { media_id: waMediaId } : {}),
    url: stored.url,
    preview_url: stored.url,
    filename: file.name,
    mime_type: mime,
    caption,
  }
  const message = await prisma.message.create({
    data: {
      conversation_id: conversation.id,
      direction: "out",
      channel,
      type: msgType,
      body: caption ?? file.name,
      payload: payload as never,
      status: "queued",
      sent_by: "human",
      user_id: user.id,
      sent_at: new Date(),
    },
  })

  // Attempt to send via the channel driver (graceful fail).
  let status: "sent" | "failed" = "sent"
  let providerId: string | null = null
  let error: string | null = null
  try {
    if (!conversation.channelAccount) throw new Error("This conversation has no channel.")
    const to = resolveRecipientAddress(channel, conversation, conversation.contact)
    providerId = await getDriver(channel).send({
      channelAccount: conversation.channelAccount,
      to,
      type: msgType,
      body: caption ?? "",
      payload,
    })
  } catch (e) {
    status = "failed"
    error = (e as Error).message
  }

  const updated = await prisma.message.update({
    where: { id: message.id },
    data: {
      status,
      provider_message_id: providerId,
      error_json: error ? ({ message: error } as never) : undefined,
    },
  })

  const convoData: Prisma.ConversationUpdateInput = { last_message_at: new Date() }
  if (!conversation.first_response_at && conversation.last_inbound_at) {
    convoData.first_response_at = new Date()
  }
  await prisma.conversation.update({ where: { id: conversation.id }, data: convoData })

  const serialized = {
    id: updated.id,
    conversation_id: conversation.id,
    conversation_uuid: conversation.uuid,
    direction: updated.direction,
    channel: updated.channel,
    type: updated.type,
    body: updated.body,
    status: updated.status,
    sent_at: updated.sent_at?.toISOString() ?? null,
    created_at: updated.created_at.toISOString(),
    payload,
  }

  await broadcast(CHANNELS.conversation(conversation.uuid), EVENTS.messageSent, serialized)
  await broadcast(CHANNELS.workspace(workspaceId), EVENTS.conversationUpdated, {
    conversation_uuid: conversation.uuid,
  })

  return ok({
    media_id: waMediaId ?? updated.id,
    preview_url: stored.url,
    mime_type: mime,
    message: serialized,
    error,
  })
})
