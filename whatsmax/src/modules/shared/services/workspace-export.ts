import crypto from "crypto"
import path from "path"
import { createWriteStream, promises as fs } from "fs"
import { Readable } from "stream"
import type { Archiver } from "archiver"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { timingSafeEqual } from "@/lib/crypto"
import { notifyUsers } from "@/lib/notifications"

/**
 * GDPR workspace data export — port of App\Services\WorkspaceExportService +
 * App\Jobs\GenerateWorkspaceExportJob. Builds a ZIP of CSV dumps (contacts,
 * conversations, messages, ai_runs, campaigns + recipients, automations +
 * runs, audit_log, social_posts) plus a manifest.json, stores it PRIVATELY
 * (never under `public/`: the local driver writes to `storage/app/private/
 * exports/{workspaceId}/…`, S3 keeps the object private and serves a presigned
 * URL) and notifies the requesting user with an HMAC-signed download link
 * valid for 72 hours — the equivalent of Laravel's default (private) disk +
 * Storage::temporaryUrl() in WorkspaceExportService::generate.
 *
 * Tables are streamed into the archive page by page (lazyById parity) instead
 * of being loaded whole into memory.
 *
 * Runs as the `workspace-export` job on the mail queue (src/workers/handlers/core.ts).
 */

export const NOTIFICATION_TYPE = "workspace_export_ready"

/** Private root for the local driver — outside the web root (Laravel: storage/app/private). */
export const PRIVATE_STORAGE_DIR = path.join(process.cwd(), "storage", "app", "private")

function privatePath(storageKey: string): string {
  const full = path.resolve(PRIVATE_STORAGE_DIR, storageKey)
  if (!full.startsWith(PRIVATE_STORAGE_DIR + path.sep)) {
    throw new Error("Refusing to resolve a storage key outside the private root.")
  }
  return full
}

function usingS3(): boolean {
  return env.storage.driver === "s3" && Boolean(env.storage.awsBucket)
}

const PAGE_SIZE = 500
const TOKEN_TTL_MS = 72 * 3600 * 1000 // 72 hours

// ── Signed download tokens ───────────────────────────────────────────────────

function tokenKey(): Buffer {
  const secret = env.encryptionKey || env.authSecret || "whatsmax-export"
  return crypto.createHash("sha256").update(`export-url:${secret}`).digest()
}

function tokenSignature(payload: string): string {
  return crypto.createHmac("sha256", tokenKey()).update(payload).digest("base64url")
}

/** `base64url({p: storageKey, e: expiresAtMs}).hmac` — verifiable without DB state. */
export function signExportToken(
  storageKey: string,
  expiresAt = Date.now() + TOKEN_TTL_MS
): string {
  const payload = Buffer.from(JSON.stringify({ p: storageKey, e: expiresAt })).toString(
    "base64url"
  )
  return `${payload}.${tokenSignature(payload)}`
}

/** Returns the storage key when the token is authentic and unexpired, else null. */
export function verifyExportToken(token: string): string | null {
  const [payload, signature] = token.split(".")
  if (!payload || !signature) return null
  if (!timingSafeEqual(signature, tokenSignature(payload))) return null

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      p?: unknown
      e?: unknown
    }
    const key = typeof parsed.p === "string" ? parsed.p : null
    const expiresAt = typeof parsed.e === "number" ? parsed.e : 0
    if (!key || expiresAt < Date.now()) return null
    // Only ever sign export archive keys; refuse anything else defensively.
    if (!key.startsWith("exports/") || key.includes("..")) return null
    return key
  } catch {
    return null
  }
}

// ── CSV helpers ──────────────────────────────────────────────────────────────

function csvValue(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (value instanceof Date) return value.toISOString()
  const s = typeof value === "object" ? JSON.stringify(value) : String(value)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * Stream a table as CSV, one id-ordered page at a time (Laravel lazyById).
 * The header row comes from the first record; an empty table yields "(empty)".
 * Returns the number of rows written through `counter`.
 */
async function* csvLines<T extends { id: number }>(
  page: (afterId: number) => Promise<T[]>,
  counter: { count: number }
): AsyncGenerator<string> {
  let after = 0
  let headers: string[] | null = null
  for (;;) {
    const rows = await page(after)
    if (rows.length === 0) break
    for (const row of rows) {
      const record = row as unknown as Record<string, unknown>
      if (!headers) {
        headers = Object.keys(record)
        yield `${headers.map(csvValue).join(",")}\n`
      }
      yield `${headers.map((h) => csvValue(record[h])).join(",")}\n`
      counter.count++
    }
    after = rows[rows.length - 1].id
    if (rows.length < PAGE_SIZE) break
  }
  if (!headers) yield "(empty)\n"
}

interface ExportSection<T extends { id: number }> {
  name: string
  key: keyof ExportCounts
  page: (afterId: number) => Promise<T[]>
}

type ExportCounts = {
  contacts: number
  conversations: number
  messages: number
  ai_runs: number
  campaigns: number
  campaign_recipients: number
  automations: number
  automation_runs: number
  audit_log: number
  social_posts: number
}

// ── ZIP (archiver, streamed) ─────────────────────────────────────────────────

/**
 * Write the sections into a ZIP at `filePath`, streaming every CSV so no table
 * is ever fully materialised. The manifest is appended last because the record
 * counts are only known once the streams have drained.
 */
async function zipToFile(
  filePath: string,
  sections: Array<ExportSection<{ id: number }>>,
  manifest: (counts: ExportCounts) => string
): Promise<ExportCounts> {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  const counts: ExportCounts = {
    contacts: 0,
    conversations: 0,
    messages: 0,
    ai_runs: 0,
    campaigns: 0,
    campaign_recipients: 0,
    automations: 0,
    automation_runs: 0,
    audit_log: 0,
    social_posts: 0,
  }

  // @types/archiver ships no ESM default export — resolve it at runtime.
  type ArchiverFactory = (format: "zip", options?: { zlib?: { level: number } }) => Archiver
  const archiverMod = (await import("archiver")) as unknown as
    | ArchiverFactory
    | { default: ArchiverFactory }
  const archiver: ArchiverFactory =
    typeof archiverMod === "function" ? archiverMod : archiverMod.default

  const output = createWriteStream(filePath)
  const archive = archiver("zip", { zlib: { level: 9 } })
  const done = new Promise<void>((resolve, reject) => {
    output.on("close", resolve)
    output.on("error", reject)
    archive.on("error", reject)
    archive.on("warning", (err: Error) => console.warn("[export] zip warning:", err.message))
  })
  archive.pipe(output)

  // Sections are appended sequentially: archiver serialises entries anyway,
  // and this keeps at most one page of one table in memory.
  for (const section of sections) {
    const counter = { count: 0 }
    const stream = Readable.from(csvLines(section.page, counter))
    const finished = new Promise<void>((resolve, reject) => {
      archive.once("entry", (entry: { name: string }) => {
        if (entry.name === section.name) resolve()
      })
      stream.once("error", reject)
    })
    archive.append(stream, { name: section.name })
    await finished
    counts[section.key] = counter.count
  }

  archive.append(manifest(counts), { name: "manifest.json" })
  await archive.finalize()
  await done
  return counts
}

// ── Export runner ────────────────────────────────────────────────────────────

/**
 * Generate the export ZIP, store it and notify the requesting user with the
 * signed download link (database + mail + web push, mirroring
 * WorkspaceExportReadyNotification's channels).
 */
export async function runWorkspaceExport(workspaceId: number, userId: number): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true },
  })
  if (!user) throw new Error(`Workspace export: user ${userId} not found`)

  // Scoping lookups that the streamed sections need up front.
  const conversationIds = (
    await prisma.conversation.findMany({
      where: { workspace_id: workspaceId },
      select: { id: true },
    })
  ).map((c) => c.id)

  // AI runs have no workspace_id column — scoped via the workspace's chatbots
  // and conversations.
  const chatbotIds = (
    await prisma.aiChatbot.findMany({
      where: { workspace_id: workspaceId },
      select: { id: true },
    })
  ).map((c) => c.id)

  // Audit log has no workspace_id column — scoped to the workspace's users.
  const memberIds = new Set<number>()
  for (const row of await prisma.user.findMany({
    where: { workspace_id: workspaceId },
    select: { id: true },
  })) {
    memberIds.add(row.id)
  }
  for (const row of await prisma.workspaceUser.findMany({
    where: { workspace_id: workspaceId },
    select: { user_id: true },
  })) {
    memberIds.add(row.user_id)
  }

  const sections: Array<ExportSection<{ id: number }>> = [
    {
      name: "contacts.csv",
      key: "contacts",
      page: (after) =>
        prisma.contact.findMany({
          where: { workspace_id: workspaceId, id: { gt: after } },
          orderBy: { id: "asc" },
          take: PAGE_SIZE,
        }),
    },
    {
      name: "conversations.csv",
      key: "conversations",
      page: (after) =>
        prisma.conversation.findMany({
          where: { workspace_id: workspaceId, id: { gt: after } },
          orderBy: { id: "asc" },
          take: PAGE_SIZE,
        }),
    },
    {
      name: "messages.csv",
      key: "messages",
      page: (after) =>
        prisma.message.findMany({
          where: { conversation: { workspace_id: workspaceId }, id: { gt: after } },
          orderBy: { id: "asc" },
          take: PAGE_SIZE,
        }),
    },
    {
      name: "ai_runs.csv",
      key: "ai_runs",
      page: (after) =>
        prisma.aiRun.findMany({
          where: {
            id: { gt: after },
            OR: [
              { chatbot_id: { in: chatbotIds } },
              { conversation_id: { in: conversationIds } },
            ],
          },
          orderBy: { id: "asc" },
          take: PAGE_SIZE,
        }),
    },
    {
      name: "campaigns.csv",
      key: "campaigns",
      page: (after) =>
        prisma.campaign.findMany({
          where: { workspace_id: workspaceId, id: { gt: after } },
          orderBy: { id: "asc" },
          take: PAGE_SIZE,
        }),
    },
    {
      name: "campaign_recipients.csv",
      key: "campaign_recipients",
      page: (after) =>
        prisma.campaignRecipient.findMany({
          where: { campaign: { workspace_id: workspaceId }, id: { gt: after } },
          orderBy: { id: "asc" },
          take: PAGE_SIZE,
        }),
    },
    {
      name: "automations.csv",
      key: "automations",
      page: (after) =>
        prisma.automation.findMany({
          where: { workspace_id: workspaceId, id: { gt: after } },
          orderBy: { id: "asc" },
          take: PAGE_SIZE,
        }),
    },
    {
      name: "automation_runs.csv",
      key: "automation_runs",
      page: (after) =>
        prisma.automationRun.findMany({
          where: { automation: { workspace_id: workspaceId }, id: { gt: after } },
          orderBy: { id: "asc" },
          take: PAGE_SIZE,
        }),
    },
    {
      name: "audit_log.csv",
      key: "audit_log",
      page: (after) =>
        prisma.auditLog.findMany({
          where: { user_id: { in: [...memberIds] }, id: { gt: after } },
          orderBy: { id: "asc" },
          take: PAGE_SIZE,
        }),
    },
    {
      name: "social_posts.csv",
      key: "social_posts",
      page: (after) =>
        prisma.socialMediaPost.findMany({
          where: { workspace_id: workspaceId, id: { gt: after } },
          orderBy: { id: "asc" },
          take: PAGE_SIZE,
        }),
    },
  ]

  // exports/{workspaceId}/export_YYYYMMDD_HHMMSS.zip, like the Laravel service.
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace("T", "_")
    .slice(0, 15)
  const storageKey = `exports/${workspaceId}/export_${stamp}.zip`
  const localPath = privatePath(storageKey)

  await zipToFile(localPath, sections, (counts) =>
    JSON.stringify(
      {
        generated_at: new Date().toISOString(),
        workspace_id: workspaceId,
        exported_by: user.email,
        record_counts: counts,
      },
      null,
      2
    )
  )

  if (usingS3()) {
    // Private object (no public ACL); downloads go through a presigned URL.
    const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3")
    const s3 = s3Client(S3Client)
    await s3.send(
      new PutObjectCommand({
        Bucket: env.storage.awsBucket,
        Key: storageKey,
        Body: await fs.readFile(localPath),
        ContentType: "application/zip",
      })
    )
    await fs.unlink(localPath).catch(() => {})
  }

  const expiresAt = Date.now() + TOKEN_TTL_MS
  const token = signExportToken(storageKey, expiresAt)
  const downloadUrl = `${env.appUrl.replace(/\/$/, "")}/api/app/settings/data-export/download?token=${encodeURIComponent(token)}`

  // WorkspaceExportReadyNotification: mail + database + OneSignal (+ web push).
  await notifyUsers(
    [user.id],
    NOTIFICATION_TYPE,
    {
      title: "Export ready",
      message: "Your workspace data export is ready to download.",
      download_url: downloadUrl,
      url: downloadUrl,
      expires_at: new Date(expiresAt).toISOString(),
    },
    {
      mail: {
        subject: "Your data export is ready",
        html: exportReadyHtml(user.name, downloadUrl),
      },
      push: true,
    }
  )
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function s3Client(S3Client: any) {
  return new S3Client({
    region: env.storage.awsRegion,
    endpoint: env.storage.awsEndpoint || undefined,
    forcePathStyle: Boolean(env.storage.awsEndpoint),
    credentials: {
      accessKeyId: env.storage.awsAccessKeyId,
      secretAccessKey: env.storage.awsSecretAccessKey,
    },
  })
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** resources/views/mail/workspace/export-ready.blade.php inside the branded mail layout. */
function exportReadyHtml(name: string | null, downloadUrl: string): string {
  const esc = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
  const appName = esc(env.appName)
  const safeName = esc(name || "there")
  const url = esc(downloadUrl)
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
  const p = (text: string) =>
    `<p style="font-size:16px;line-height:1.5em;margin:0 0 16px;color:#718096;">${text}</p>`

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>${appName}</title></head>
<body style="margin:0;padding:0;width:100%;background-color:#edf2f7;font-family:${font};color:#718096;">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#edf2f7;margin:0;padding:0;width:100%;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation">
<tr><td style="padding:25px 0;text-align:center;">
<a href="${esc(env.appUrl)}" style="color:#3d4852;font-size:19px;font-weight:bold;text-decoration:none;display:inline-block;">${appName}</a>
</td></tr>
<tr><td width="100%" cellpadding="0" cellspacing="0" style="background-color:#edf2f7;">
<table align="center" width="570" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#ffffff;border:1px solid #e8e5ef;border-radius:2px;margin:0 auto;width:570px;max-width:100%;">
<tr><td style="max-width:100vw;padding:32px;">
<h1 style="color:#3d4852;font-size:18px;font-weight:bold;margin-top:0;text-align:left;">Your Data Export is Ready</h1>
${p(`Hi ${safeName},`)}
${p("Your workspace data export has been generated and is ready for download.")}
<table align="center" width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:30px auto;padding:0;text-align:center;width:100%;">
<tr><td align="center">
<a href="${url}" style="border-radius:4px;color:#fff;display:inline-block;font-weight:bold;text-decoration:none;background-color:#2d3748;border:8px solid #2d3748;padding:8px 18px;">Download Export (ZIP)</a>
</td></tr>
</table>
${p("<strong>This link will expire in 72 hours.</strong> If you need a new export after it expires, you can request one from your Settings page.")}
${p("If you did not request this export, please contact our support team immediately.")}
${p(`Thanks,<br />The ${appName} Team`)}
</td></tr>
</table>
</td></tr>
<tr><td><table align="center" width="570" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 auto;padding:0;text-align:center;width:570px;">
<tr><td align="center" style="padding:32px;"><p style="line-height:1.5em;margin-top:0;color:#b0adc5;font-size:12px;text-align:center;">© ${new Date().getFullYear()} ${appName}. All rights reserved.</p></td></tr>
</table></td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}

// ── Download resolution ──────────────────────────────────────────────────────

export type ExportDownload =
  | { kind: "file"; data: Buffer; filename: string }
  | { kind: "redirect"; url: string }

/**
 * Resolve a verified storage key to downloadable content: the local file for
 * the local driver, or a short-lived presigned URL for S3. Returns null when
 * the archive no longer exists.
 */
export async function resolveExportDownload(storageKey: string): Promise<ExportDownload | null> {
  const filename = path.basename(storageKey)

  if (usingS3()) {
    const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3")
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner")
    const s3 = s3Client(S3Client)
    // Presigning is local (no existence check); S3 responds 404 if the
    // archive has been pruned since.
    const url = await getSignedUrl(
      s3,
      new GetObjectCommand({ Bucket: env.storage.awsBucket, Key: storageKey }),
      { expiresIn: 3600 }
    )
    return { kind: "redirect", url }
  }

  try {
    const data = await fs.readFile(privatePath(storageKey))
    return { kind: "file", data, filename }
  } catch {
    return null
  }
}
