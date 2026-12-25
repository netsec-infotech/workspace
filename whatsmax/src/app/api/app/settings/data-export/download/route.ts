import { NextResponse } from "next/server"
import { handler, HttpError } from "@/lib/api"
import {
  resolveExportDownload,
  verifyExportToken,
} from "@/modules/shared/services/workspace-export"

/**
 * Download a workspace export ZIP via its HMAC-signed token (valid 72h) —
 * the equivalent of Laravel's Storage::temporaryUrl(). Token-authenticated
 * (no session) so the emailed link works directly, exactly like a signed URL.
 */
export const GET = handler(async (req) => {
  const token = new URL(req.url).searchParams.get("token") ?? ""
  const storageKey = verifyExportToken(token)
  if (!storageKey) {
    throw new HttpError(403, "This download link is invalid or has expired.")
  }

  const download = await resolveExportDownload(storageKey)
  if (!download) {
    throw new HttpError(404, "This export is no longer available.")
  }

  if (download.kind === "redirect") {
    return NextResponse.redirect(download.url)
  }

  return new NextResponse(new Uint8Array(download.data), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(download.data.byteLength),
      "Content-Disposition": `attachment; filename="${download.filename}"`,
    },
  })
})
