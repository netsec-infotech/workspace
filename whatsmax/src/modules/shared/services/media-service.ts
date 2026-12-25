import path from "path"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { effectiveSubscription } from "@/modules/billing/service"
import {
  MEDIA_MEDIABLE_TYPE,
  ALLOWED_MEDIA_MIMES,
} from "@/modules/developer/constants"

/**
 * Media library helpers shared by the RSC page and the /api/app/media routes.
 * Ports app/Services/MediaService.php (usedBytes / quotaBytes) plus the content
 * sniffing Laravel gets for free from the `mimes:` / `image` validation rules.
 */

/** Laravel stores library rows against the uploading user (morph class name). */
export const LARAVEL_USER_MEDIABLE_TYPE = "App\\Models\\User"

/**
 * Rows visible in a workspace's library.
 *
 * Deliberate deviation (see developer/constants.ts): the port scopes the
 * library to the workspace, Laravel to the uploading user. So a database
 * migrated from Laravel keeps its files visible, rows stored under Laravel's
 * owner scope for the CURRENT user are listed too — never another user's.
 */
export function mediaScopeWhere(workspaceId: number, userId?: number | null): Prisma.MediaWhereInput {
  const scopes: Prisma.MediaWhereInput[] = [
    { mediable_type: MEDIA_MEDIABLE_TYPE, mediable_id: workspaceId },
  ]
  if (userId) {
    scopes.push({ mediable_type: LARAVEL_USER_MEDIABLE_TYPE, mediable_id: userId })
  }
  return { OR: scopes }
}

/** Total bytes stored (all collections) — mirrors MediaService::usedBytes(). */
export async function mediaUsedBytes(workspaceId: number, userId?: number | null): Promise<number> {
  const agg = await prisma.media.aggregate({
    where: mediaScopeWhere(workspaceId, userId),
    _sum: { size_bytes: true },
  })
  return agg._sum.size_bytes ?? 0
}

/** Storage quota in bytes: workspace → owner → subscription → plan.limits.storage_gb (default 1 GB). */
export async function mediaQuotaBytes(workspaceId: number): Promise<number> {
  let gb = 1
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { owner_id: true },
  })
  if (workspace?.owner_id) {
    const owner = await prisma.user.findUnique({ where: { id: workspace.owner_id } })
    if (owner) {
      const effective = await effectiveSubscription(owner)
      const limits = effective?.plan.limits
      if (limits && typeof limits === "object" && !Array.isArray(limits)) {
        const value = Number((limits as Record<string, unknown>).storage_gb)
        if (Number.isFinite(value) && value > 0) gb = value
      }
    }
  }
  return Math.floor(gb * 1024 * 1024 * 1024)
}

// ── Content sniffing ─────────────────────────────────────────────────────────

export type FileKind =
  | "jpeg"
  | "png"
  | "gif"
  | "webp"
  | "pdf"
  | "ole"
  | "zip"
  | "mp3"
  | "wav"
  | "ogg"
  | "isobmff"
  | "webm"
  | "text"

function ascii(buf: Uint8Array, start: number, end: number): string {
  let out = ""
  for (let i = start; i < end && i < buf.length; i++) out += String.fromCharCode(buf[i])
  return out
}

/** Identify a file by its magic bytes. Returns null for anything unrecognised / binary. */
export function sniffFileKind(buf: Uint8Array): FileKind | null {
  if (buf.length === 0) return null
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg"
  if (buf[0] === 0x89 && ascii(buf, 1, 4) === "PNG") return "png"
  if (ascii(buf, 0, 4) === "GIF8") return "gif"
  if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 12) === "WEBP") return "webp"
  if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 12) === "WAVE") return "wav"
  if (ascii(buf, 0, 4) === "%PDF") return "pdf"
  if (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) return "ole"
  if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)) return "zip"
  if (ascii(buf, 0, 4) === "OggS") return "ogg"
  if (ascii(buf, 4, 8) === "ftyp") return "isobmff"
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "webm"
  if (ascii(buf, 0, 3) === "ID3") return "mp3"
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return "mp3"

  // Plain text (csv/txt): no NUL bytes, and not markup/script — an .html or
  // .svg renamed to .txt must not be served from the app origin (stored XSS).
  const probe = buf.subarray(0, 4096)
  for (const byte of probe) if (byte === 0) return null
  const head = Buffer.from(probe.subarray(0, 512))
    .toString("utf8")
    .replace(/^﻿/, "")
    .trimStart()
    .toLowerCase()
  if (/^(<!doctype|<html|<svg|<\?xml|<script|<head|<body|<iframe)/.test(head)) return null
  return "text"
}

const KIND_MIMES: Record<FileKind, string[]> = {
  jpeg: ["image/jpeg"],
  png: ["image/png"],
  gif: ["image/gif"],
  webp: ["image/webp"],
  pdf: ["application/pdf"],
  ole: ["application/msword", "application/vnd.ms-excel", "application/vnd.ms-powerpoint"],
  zip: [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ],
  mp3: ["audio/mpeg"],
  wav: ["audio/wav"],
  ogg: ["audio/ogg"],
  isobmff: ["audio/mp4", "video/mp4", "video/quicktime"],
  webm: ["video/webm"],
  text: ["text/csv", "text/plain"],
}

/** Browser-reported spellings → the canonical type stored on the media row. */
const MIME_ALIASES: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "audio/mp3": "audio/mpeg",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/vnd.wave": "audio/wav",
  "application/csv": "text/csv",
  "video/x-m4v": "video/mp4",
}

/** Laravel's `mimes:` extension list → canonical type. */
const EXT_MIMES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  csv: "text/csv",
  txt: "text/plain",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
}

/**
 * Validate an upload by CONTENT, not by the browser-supplied `file.type`
 * (mirrors the Laravel `mimes:jpg,…,mov` rule, which sniffs the bytes).
 * Returns the canonical mime type to store, or null when the file is not an
 * allowed media type or its bytes do not match what it claims to be.
 */
/**
 * Canonical file extension for a resolved media type. The submitted filename is
 * never used for the stored key: `evil.html` renamed onto an image upload would
 * otherwise be served as HTML from the app's own origin.
 */
export function extForMediaMime(mime: string): string {
  const match = Object.entries(EXT_MIMES).find(([, value]) => value === mime)
  return match ? `.${match[0]}` : ".bin"
}

export function resolveMediaMime(
  buf: Uint8Array,
  declaredType: string,
  filename: string
): string | null {
  const kind = sniffFileKind(buf)
  if (!kind) return null
  const candidates = KIND_MIMES[kind]

  const declared = (declaredType || "").toLowerCase().split(";")[0].trim()
  const canonical = MIME_ALIASES[declared] ?? declared
  const fromExt = EXT_MIMES[path.extname(filename).slice(1).toLowerCase()]

  let mime: string | null = null
  if (candidates.includes(canonical)) mime = canonical
  // Empty / generic / OS-specific declared type (Windows reports .csv as
  // application/vnd.ms-excel): trust the extension when the bytes agree.
  else if (fromExt && candidates.includes(fromExt)) mime = fromExt
  else if (candidates.length === 1 && (!canonical || canonical === "application/octet-stream")) {
    mime = candidates[0]
  }

  if (!mime || !ALLOWED_MEDIA_MIMES.includes(mime)) return null
  return mime
}

const AVATAR_KINDS: Partial<Record<FileKind, { mime: string; ext: string }>> = {
  jpeg: { mime: "image/jpeg", ext: "jpg" },
  png: { mime: "image/png", ext: "png" },
  webp: { mime: "image/webp", ext: "webp" },
  gif: { mime: "image/gif", ext: "gif" },
}

/** Avatar uploads: jpg/png/webp/gif by content (Laravel `image|mimes:jpg,jpeg,png,webp,gif`). */
export function resolveAvatarImage(buf: Uint8Array): { mime: string; ext: string } | null {
  const kind = sniffFileKind(buf)
  return (kind && AVATAR_KINDS[kind]) || null
}
