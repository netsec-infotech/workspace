import { prisma } from "@/lib/db"
import { handler, created, notFound, fail, numericParam } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { dispatch, QUEUES } from "@/lib/queue"
import { createDocument, persistInlineBody } from "@/modules/ai/services/rag"
import { readDocumentRequest, storeUploadedKbFile } from "@/modules/ai/services/kb-upload"
import { iso } from "../../../../_lib/resources"
import { kbDocumentSchema } from "../../../../_lib/schemas"

type Ctx = { params: Promise<{ id: string }> }

/**
 * POST /api/v1/ai/knowledge-bases/{id}/documents — port of
 * AiKnowledgeBaseApiController@addDocument. JSON for url / text / sitemap / faq
 * documents (`source_ref`), or multipart/form-data with a `file` part (pdf, txt,
 * md, csv, docx, doc, xlsx, xls, json — max 20 MB) which is stored under
 * `kb-docs/` on the active disk. Indexing is queued.
 */
export const POST = handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "ai:write")
  guardDemo()
  const { id } = await ctx.params

  const kb = await prisma.aiKnowledgeBase.findFirst({
    where: { id: numericParam(id, "Knowledge base"), workspace_id: workspaceId },
  })
  if (!kb) throw notFound("Knowledge base not found.")

  const { fields, file } = await readDocumentRequest(req)
  const data = kbDocumentSchema.parse(fields)

  let sourceRef = data.source_ref ?? null
  let title = data.title ?? null

  if (file && data.source_type !== "file") {
    return fail("A `file` upload requires source_type file.", 422)
  }
  if (file) {
    const stored = await storeUploadedKbFile(file)
    sourceRef = stored.sourceRef
    title = title ?? stored.originalName
  } else if (data.source_type === "file") {
    // A caller-supplied storage key could point at another tenant's object —
    // file documents must carry the upload itself.
    return fail("A multipart `file` upload is required for source_type file.", 422)
  }

  if (!sourceRef && data.source_type !== "text") {
    return fail(`source_ref is required for source_type ${data.source_type}.`, 422)
  }
  if (!file && sourceRef && (data.source_type === "text" || data.source_type === "faq")) {
    sourceRef = await persistInlineBody(sourceRef, data.source_type === "faq" ? "json" : "txt")
  }

  const doc = await createDocument(kb.id, {
    source_type: data.source_type,
    source_ref: sourceRef,
    title,
  })

  await dispatch(QUEUES.ai, "index-document", { documentId: doc.id })

  return created({
    id: doc.id,
    kb_id: doc.kb_id,
    source_type: doc.source_type,
    source_ref: doc.source_ref,
    title: doc.title,
    status: doc.status,
    error_message: doc.error_message,
    created_at: iso(doc.created_at),
  })
})
