import path from "path"
import { HttpError } from "@/lib/api"
import { KB_FILE_EXTENSIONS, KB_FILE_MAX_BYTES } from "./extraction"
import { storeKbFile } from "./rag"

/**
 * Knowledge-base file uploads — port of the multipart branch in
 * AiKnowledgeBaseController@addDocument / AiKnowledgeBaseApiController@addDocument
 * (`file` ≤ 20 MB, mimes pdf,txt,md,csv,docx,doc,xlsx,xls,json, stored under
 * `kb-docs/` on the active disk). Shared by the web and v1 document routes.
 */

export interface DocumentRequest {
  fields: Record<string, unknown>
  file: File | null
}

/** Read a document-create request that is either JSON or multipart/form-data. */
export async function readDocumentRequest(req: Request): Promise<DocumentRequest> {
  const contentType = req.headers.get("content-type") ?? ""
  if (!/multipart\/form-data/i.test(contentType)) {
    let raw: unknown
    try {
      raw = await req.json()
    } catch {
      raw = {}
    }
    const fields = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
    return { fields, file: null }
  }

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    throw new HttpError(422, "Validation failed.", {
      errors: { file: ["The upload could not be read."] },
    })
  }

  const fields: Record<string, unknown> = {}
  let file: File | null = null
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") {
      if (key === "faq") {
        try {
          fields.faq = JSON.parse(value)
        } catch {
          fields.faq = value
        }
      } else if (value !== "") {
        fields[key] = value
      }
    } else if (key === "file" && value.size > 0) {
      file = value
    }
  }
  return { fields, file }
}

const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  json: "application/json",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
}

/**
 * Does the content match what the extension claims? The browser-supplied type
 * and the file name are attacker-controlled, so sniff the bytes (Laravel's
 * `mimes:` rule guesses from content as well). Pure — unit-tested.
 */
export function kbFileContentMatches(ext: string, bytes: Buffer): boolean {
  const head = bytes.subarray(0, 8)
  switch (ext) {
    case "pdf":
      return bytes.subarray(0, 1024).includes("%PDF-")
    case "docx":
    case "xlsx":
      return head[0] === 0x50 && head[1] === 0x4b
    case "doc":
    case "xls":
      return head.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))
    default:
      // Text formats: no NUL bytes in the first 8 KB.
      return !bytes.subarray(0, 8192).includes(0)
  }
}

function invalidFile(message: string): HttpError {
  return new HttpError(422, "Validation failed.", { errors: { file: [message] } })
}

/** Validate + store an uploaded KB file. Returns the storage key and display name. */
export async function storeUploadedKbFile(
  file: File
): Promise<{ sourceRef: string; originalName: string }> {
  if (file.size > KB_FILE_MAX_BYTES) {
    throw invalidFile("The file may not be greater than 20 MB.")
  }
  const ext = path.extname(file.name).replace(/^\./, "").toLowerCase()
  if (!(KB_FILE_EXTENSIONS as readonly string[]).includes(ext)) {
    throw invalidFile(
      `The file must be a file of type: ${KB_FILE_EXTENSIONS.join(", ")}.`
    )
  }
  const bytes = Buffer.from(await file.arrayBuffer())
  if (bytes.length === 0) throw invalidFile("The uploaded file is empty.")
  if (!kbFileContentMatches(ext, bytes)) {
    throw invalidFile(`The file content does not look like a .${ext} file.`)
  }

  const sourceRef = await storeKbFile(bytes, ext, CONTENT_TYPES[ext])
  if (sourceRef.length > 512) {
    throw invalidFile("The storage path is too long; shorten the storage directory prefix.")
  }
  return { sourceRef, originalName: path.basename(file.name).slice(0, 256) }
}
