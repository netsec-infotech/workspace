/**
 * Upload validation that does not trust the browser.
 *
 * `File.type` and `File.name` both come from the client, so a file announced as
 * `image/png` called `logo.png` can hold `<script>` and be stored as HTML. Local
 * uploads are served by the static file server straight out of `public/uploads`,
 * which means anything executable stored there runs on the application's own
 * origin — a stored XSS against every user of the platform.
 *
 * So: the type is decided by the file's own magic bytes, and the stored
 * extension is derived from that verdict, never from the submitted name.
 * Formats that can carry script (SVG, HTML, XML) are not accepted at all.
 */

export interface SniffedType {
  /** The media type the bytes actually are. */
  mime: string
  /** Canonical extension for that type, with a leading dot. */
  ext: string
}

const ASCII = (buf: Buffer, start: number, length: number) =>
  buf.subarray(start, start + length).toString("latin1")

/**
 * Signature table, longest/most specific first. Only formats the product
 * genuinely accepts are listed — an unknown signature is rejected.
 */
const SIGNATURES: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  // ── Images ───────────────────────────────────────────────────────────────
  { mime: "image/png", ext: ".png", test: (b) => b.length > 8 && ASCII(b, 0, 8) === "\x89PNG\r\n\x1a\n" },
  { mime: "image/jpeg", ext: ".jpg", test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/gif", ext: ".gif", test: (b) => b.length > 6 && (ASCII(b, 0, 6) === "GIF87a" || ASCII(b, 0, 6) === "GIF89a") },
  {
    mime: "image/webp",
    ext: ".webp",
    test: (b) => b.length > 12 && ASCII(b, 0, 4) === "RIFF" && ASCII(b, 8, 4) === "WEBP",
  },
  {
    mime: "image/x-icon",
    ext: ".ico",
    test: (b) => b.length > 4 && b[0] === 0x00 && b[1] === 0x00 && (b[2] === 0x01 || b[2] === 0x02) && b[3] === 0x00,
  },

  // ── Documents ────────────────────────────────────────────────────────────
  { mime: "application/pdf", ext: ".pdf", test: (b) => ASCII(b, 0, 5) === "%PDF-" },

  // ── Audio / video ────────────────────────────────────────────────────────
  { mime: "audio/mpeg", ext: ".mp3", test: (b) => ASCII(b, 0, 3) === "ID3" || (b.length > 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
  { mime: "audio/ogg", ext: ".ogg", test: (b) => ASCII(b, 0, 4) === "OggS" },
  { mime: "audio/wav", ext: ".wav", test: (b) => b.length > 12 && ASCII(b, 0, 4) === "RIFF" && ASCII(b, 8, 4) === "WAVE" },
  {
    mime: "video/mp4",
    ext: ".mp4",
    test: (b) => b.length > 12 && ASCII(b, 4, 4) === "ftyp",
  },
  { mime: "video/webm", ext: ".webm", test: (b) => b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 },
]

/**
 * ZIP-container Office formats share the PK signature, so they are separated by
 * the first entry name rather than by the container magic alone.
 */
const ZIP_CONTAINERS: { mime: string; ext: string; marker: string }[] = [
  { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ext: ".docx", marker: "word/" },
  { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ext: ".xlsx", marker: "xl/" },
  { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", ext: ".pptx", marker: "ppt/" },
]

function sniffZip(buf: Buffer): SniffedType | null {
  const isZip = buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07)
  if (!isZip) return null
  // The local file header of the first entry carries its name; the Office
  // formats put a recognisable directory there.
  const head = buf.subarray(0, 4096).toString("latin1")
  for (const c of ZIP_CONTAINERS) {
    if (head.includes(c.marker)) return { mime: c.mime, ext: c.ext }
  }
  return { mime: "application/zip", ext: ".zip" }
}

/** Plain text / CSV carry no signature, so they are only accepted deliberately. */
function looksLikeText(buf: Buffer): boolean {
  const sample = buf.subarray(0, 2048)
  for (const byte of sample) {
    // Control characters other than tab/LF/CR mean "not text".
    if (byte === 9 || byte === 10 || byte === 13) continue
    if (byte < 32 || byte === 0x7f) return false
  }
  return true
}

/** Content that must never be stored: it executes when served from our origin. */
function isScriptable(buf: Buffer): boolean {
  const head = buf.subarray(0, 1024).toString("latin1").toLowerCase().trimStart()
  return (
    head.startsWith("<?xml") ||
    head.startsWith("<svg") ||
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    head.includes("<script")
  )
}

/**
 * The type the bytes really are, or null when unrecognised.
 * `allowText` opts into plain-text formats (CSV import, .txt knowledge-base docs).
 */
export function sniffType(buf: Buffer, opts: { allowText?: boolean } = {}): SniffedType | null {
  if (buf.length === 0) return null
  if (isScriptable(buf)) return null

  for (const sig of SIGNATURES) {
    if (sig.test(buf)) return { mime: sig.mime, ext: sig.ext }
  }
  const zip = sniffZip(buf)
  if (zip) return zip
  if (opts.allowText && looksLikeText(buf)) return { mime: "text/plain", ext: ".txt" }
  return null
}

/**
 * Validate an upload against an allowlist of media types.
 *
 * Returns the *sniffed* type, which the caller must use for both the stored
 * extension and the recorded `mime_type` — the values the browser sent are
 * discarded.
 */
export function assertAllowedUpload(
  buf: Buffer,
  allowed: { mimes?: Iterable<string>; prefixes?: string[]; allowText?: boolean }
): SniffedType {
  const sniffed = sniffType(buf, { allowText: allowed.allowText })
  if (!sniffed) {
    throw new UnsupportedUploadError(
      "This file type is not allowed. Scripts, SVG and HTML are rejected, and the file must match a supported format."
    )
  }
  const mimes = new Set(allowed.mimes ?? [])
  const byPrefix = (allowed.prefixes ?? []).some((p) => sniffed.mime.startsWith(p))
  if (!mimes.has(sniffed.mime) && !byPrefix) {
    throw new UnsupportedUploadError("This file type is not allowed.")
  }
  return sniffed
}

export class UnsupportedUploadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "UnsupportedUploadError"
  }
}

/**
 * A display filename safe to store: no directory traversal, no control
 * characters, and the extension forced to match the sniffed type.
 */
export function safeFilename(original: string, sniffed: SniffedType): string {
  const base = (original.split(/[\\/]/).pop() ?? "file")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 120)
  const stem = base.replace(/\.[^.]*$/, "") || "file"
  return `${stem}${sniffed.ext}`
}
