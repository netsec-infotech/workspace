import { prisma } from "@/lib/db"
import { handler, created, notFound, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { QUEUES, dispatch } from "@/lib/queue"
import { documentCreateSchema } from "@/modules/ai/schemas"
import { createDocument, formatFaq, persistInlineBody } from "@/modules/ai/services/rag"
import { readDocumentRequest, storeUploadedKbFile } from "@/modules/ai/services/kb-upload"

type Ctx = { params: Promise<{ uuid: string }> }

/**
 * POST /api/app/ai/knowledge-bases/[uuid]/documents — port of
 * AiKnowledgeBaseController@addDocument. Accepts JSON (url / sitemap / text /
 * faq) or multipart/form-data with a `file` part (pdf, txt, md, csv, docx, doc,
 * xlsx, xls, json — max 20 MB) which is stored under `kb-docs/` on the active
 * disk. Extraction + embedding run in the queued `index-document` job.
 */
export const POST = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params

  const kb = await prisma.aiKnowledgeBase.findFirst({
    where: { uuid, workspace_id: workspaceId },
  })
  if (!kb) throw notFound("Knowledge base not found.")

  const { fields, file } = await readDocumentRequest(req)
  const body = documentCreateSchema.parse(fields)

  let title = body.title?.trim() || null
  let sourceRef: string | null = null

  if (body.source_type === "file") {
    // The file must be uploaded with this request: a caller-supplied storage
    // key could point at another tenant's object.
    if (!file) return fail("Choose a file to upload.", 422, { errors: { file: ["A file is required."] } })
    const stored = await storeUploadedKbFile(file)
    sourceRef = stored.sourceRef
    title = title ?? stored.originalName
  } else if (body.source_type === "faq") {
    // Laravel keeps the FAQ pairs as JSON in source_ref so re-indexing works.
    const pairs = (body.faq ?? parseFaqRef(body.source_ref)).filter(
      (p) => (p.question ?? "").trim() || (p.answer ?? "").trim()
    )
    if (!formatFaq(pairs).trim()) return fail("No content to index for this document.", 422)
    sourceRef = await persistInlineBody(JSON.stringify(pairs), "json")
    title = title ?? "FAQ"
  } else if (body.source_type === "text") {
    const text = (body.text ?? body.source_ref ?? "").trim()
    if (!text) return fail("No content to index for this document.", 422)
    sourceRef = await persistInlineBody(text, "txt")
  } else {
    // url / sitemap: the job fetches the reference.
    sourceRef = (body.source_ref ?? "").trim() || null
    if (!sourceRef) return fail("A source URL is required.", 422)
    if (!/^https?:\/\//i.test(sourceRef)) {
      return fail("The URL must start with http:// or https://.", 422)
    }
    title = title ?? sourceRef.slice(0, 256)
  }

  const document = await createDocument(kb.id, {
    source_type: body.source_type,
    title,
    source_ref: sourceRef,
  })

  await dispatch(QUEUES.ai, "index-document", { documentId: document.id })

  return created({
    ...document,
    created_at: document.created_at.toISOString(),
    updated_at: document.updated_at.toISOString(),
    last_indexed_at: document.last_indexed_at?.toISOString() ?? null,
    chunks: 0,
  })
})

/** Laravel-style FAQ payload: a JSON array of {question, answer} in source_ref. */
function parseFaqRef(raw: string | null | undefined): { question?: string; answer?: string }[] {
  if (!raw) return []
  try {
    const decoded = JSON.parse(raw)
    return Array.isArray(decoded) ? decoded.filter((p) => p && typeof p === "object") : []
  } catch {
    return []
  }
}
