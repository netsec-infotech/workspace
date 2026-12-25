import { promises as fs } from "fs"
import path from "path"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { handler, notFound, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { put as storagePut } from "@/lib/storage-manager"
import { getConversation } from "@/modules/inbox/services/inbox-service"
import { CloudApi } from "@/modules/whatsapp/services/cloud-api"

/**
 * Proxy / lazy-download inbound WhatsApp media — port of InboxController@serveMedia.
 *
 * Checks payload.preview_url first (cache hit → redirect / stream the local
 * copy), otherwise resolves the media ID from the raw webhook payload,
 * downloads it from the WhatsApp Graph API, caches it via the storage manager,
 * stamps preview_url + mime_type on the message, and streams the bytes.
 */

type Ctx = { params: Promise<{ uuid: string; messageId: string }> }

type P = Record<string, unknown>

function asObject(value: unknown): P {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as P) : {}
}

function extForMime(mime: string): string {
  const sub = (mime.split("/")[1] ?? "bin").split(";")[0].trim()
  return (sub || "bin").replace("jpeg", "jpg")
}

function streamBytes(bytes: Buffer, mime: string): NextResponse {
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": mime || "application/octet-stream",
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  })
}

export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid, messageId } = await ctx.params

  const conversation = await getConversation(workspaceId, uuid)
  const message = await prisma.message.findFirst({
    where: { id: Number(messageId) || 0, conversation_id: conversation.id },
  })
  if (!message) throw notFound("Message not found.")

  let payload = asObject(message.payload)

  // Already cached — verify the local file still exists before serving.
  const previewUrl = typeof payload.preview_url === "string" ? payload.preview_url : ""
  if (previewUrl) {
    if (/^https?:\/\//i.test(previewUrl)) {
      // Remote (S3-style) URL — redirect like Laravel does.
      return NextResponse.redirect(previewUrl, 302)
    }
    // Local public/ file — stream it with the cached content type.
    const localPath = path.join(process.cwd(), "public", previewUrl.replace(/^\/+/, ""))
    try {
      const bytes = await fs.readFile(localPath)
      const mime =
        typeof payload.mime_type === "string" && payload.mime_type
          ? payload.mime_type
          : "application/octet-stream"
      return streamBytes(bytes, mime)
    } catch {
      // File missing — clear the stale preview_url and fall through to re-download.
      payload = { ...payload, preview_url: null }
      await prisma.message.update({
        where: { id: message.id },
        data: { payload: payload as never },
      })
    }
  }

  // Resolve the media ID from the raw WhatsApp webhook payload.
  const type = String(message.type ?? "image")
  const typeBlock = asObject(payload[type])
  const mediaId =
    (typeof typeBlock.id === "string" || typeof typeBlock.id === "number"
      ? String(typeBlock.id)
      : "") ||
    (typeof payload.media_id === "string" ? payload.media_id : "")

  if (!mediaId) throw notFound("No media available.")

  const client = await CloudApi.forWorkspace(workspaceId)
  if (!client) throw new HttpError(503, "WhatsApp account not configured.")

  try {
    const { url: downloadUrl, mime_type: mimeType } = await client.getMediaUrl(mediaId)
    const bytes = await client.downloadMedia(downloadUrl)

    const filename = `message-media/${message.id}.${extForMime(mimeType)}`
    const stored = await storagePut(filename, bytes, mimeType || "application/octet-stream")

    // Cache for the next request.
    await prisma.message.update({
      where: { id: message.id },
      data: {
        payload: { ...payload, preview_url: stored.url, mime_type: mimeType } as never,
      },
    })

    return streamBytes(bytes, mimeType)
  } catch (e) {
    if (e instanceof HttpError) throw e
    throw new HttpError(502, `Could not fetch media: ${(e as Error).message}`)
  }
})
