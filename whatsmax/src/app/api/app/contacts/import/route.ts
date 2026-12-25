import { handler, parseBody, ok, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { legacyImportSchema } from "@/modules/shared/schemas"
import { assertStaticSegments, bulkImport } from "@/modules/shared/services/contact-service"
import { csvToRecords } from "@/modules/shared/import-normalizer"

/**
 * POST /api/app/contacts/import — server-side CSV import.
 * Ports ContactController::import (ContactController.php:198-236):
 * `mimes:csv,txt` + 10 MB cap, delimiter detection, BOM strip, ragged rows
 * padded, first 10,000 data rows. contact.created is NOT dispatched.
 *
 * A JSON body ({ rows, tag_names?, segment_ids? }) is still accepted for
 * API callers of the pre-wizard endpoint; the UI uses /import-rows chunks.
 */

const MAX_CSV_BYTES = 10 * 1024 * 1024 // Laravel: max:10240 (KB)
const MAX_CSV_ROWS = 10_000
const CSV_MIMES = new Set([
  "",
  "text/csv",
  "text/plain",
  "text/tab-separated-values",
  "application/csv",
  "application/vnd.ms-excel", // what Windows browsers report for .csv
  "application/octet-stream",
])

function fileError(message: string) {
  return new HttpError(422, message, { errors: { file: [message] } })
}

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()

  const contentType = req.headers.get("content-type") || ""

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData()
    const file = form.get("file")
    if (!(file instanceof File)) throw fileError("No CSV file uploaded.")
    if (file.size > MAX_CSV_BYTES) throw fileError("The file may not be larger than 10 MB.")
    const mime = file.type.toLowerCase().split(";")[0].trim()
    if (!/\.(csv|txt|tsv)$/i.test(file.name) || !CSV_MIMES.has(mime)) {
      throw fileError("The file must be a CSV or TXT file.")
    }

    const bytes = Buffer.from(await file.arrayBuffer())
    // Content check, not just the extension: a binary upload has NUL bytes.
    if (bytes.subarray(0, 8192).includes(0)) {
      throw fileError("The file must be a CSV or TXT file.")
    }

    const rows = csvToRecords(bytes.toString("utf8"), MAX_CSV_ROWS)
    if (rows.length === 0) {
      throw fileError("The CSV file appears to be empty or has no valid rows.")
    }
    return ok(await bulkImport(workspaceId, rows))
  }

  const body = await parseBody(req, legacyImportSchema)
  const segmentIds = await assertStaticSegments(workspaceId, body.segment_ids ?? [])
  const stats = await bulkImport(workspaceId, body.rows, {
    source: body.source || "import",
    tagNames: body.tag_names ?? [],
    segmentIds,
  })
  return ok(stats)
})
