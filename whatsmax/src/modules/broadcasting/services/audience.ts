/**
 * Audience resolution for campaigns — port of
 * LaunchCampaignJob::resolveAudience + CampaignController::resolveAudienceForPreview.
 *
 * Resolves a campaign's audience (segment / tag / contact_list / csv) to a list
 * of eligible contact ids, applying the per-channel opt-in + deliverability
 * filter. CSV audiences upsert contacts from a stored file first.
 */

import { promises as fs } from "fs"
import path from "path"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { segmentContactWhere } from "@/modules/shared/services/segment-service"
import { upsertContact, parseCsv } from "@/modules/shared/services/contact-service"
import { channelCap } from "@/modules/inbox/services/channel-registry"

export type CampaignChannel = "whatsapp" | "sms" | "email"
export type AudienceType = "segment" | "tag" | "contact_list" | "csv"

interface CampaignLike {
  id: number
  workspace_id: number
  channel: string
  audience_type: string
  audience_ref: string | null
}

/**
 * Opt-in + deliverability filter for a channel, as a Prisma where fragment.
 * Both halves come from the channel registry: `optInField` is the consent
 * column, `addressField` the column that must be present and non-blank.
 */
function deliverabilityFilter(channel: CampaignChannel): Prisma.ContactWhereInput {
  const cap = channelCap(channel)
  if (!cap?.optInField) return {}

  // Laravel: whereNotNull(col)->where(col, '!=', '') — blank strings are not deliverable.
  const addressCol = cap.addressField === "email" ? "email" : "phone_e164"
  return {
    [cap.optInField]: true,
    AND: [{ [addressCol]: { not: null } }, { [addressCol]: { not: "" } }],
  } as Prisma.ContactWhereInput
}

/** Resolve to the raw matched contact ids (before opt-in/deliverability filter). */
export async function resolveMatchedContactIds(
  workspaceId: number,
  audienceType: string,
  audienceRef: string | null,
  campaignId?: number
): Promise<number[]> {
  switch (audienceType) {
    case "segment":
      return resolveSegment(workspaceId, audienceRef)
    case "tag":
      return resolveTag(workspaceId, audienceRef)
    case "contact_list":
      return (
        await prisma.contact.findMany({
          where: { workspace_id: workspaceId, deleted_at: null },
          select: { id: true },
        })
      ).map((c) => c.id)
    case "csv":
      return campaignId !== undefined
        ? resolveCsv(workspaceId, audienceRef, campaignId)
        : []
    default:
      return []
  }
}

async function resolveSegment(workspaceId: number, ref: string | null): Promise<number[]> {
  if (!ref) return []
  const segment = await prisma.segment.findFirst({
    where: { id: Number(ref), workspace_id: workspaceId },
  })
  if (!segment) return []
  const rows = await prisma.contact.findMany({
    where: segmentContactWhere(segment),
    select: { id: true },
  })
  return rows.map((r) => r.id)
}

async function resolveTag(workspaceId: number, ref: string | null): Promise<number[]> {
  if (!ref) return []
  // Match by tag id (the wizard sends the tag id, not the name).
  const rows = await prisma.contact.findMany({
    where: {
      workspace_id: workspaceId,
      deleted_at: null,
      tagPivots: { some: { tag_id: Number(ref) } },
    },
    select: { id: true },
  })
  return rows.map((r) => r.id)
}

/** Private (non web-served) root for CSV audience files, relative to the app dir. */
export const CSV_AUDIENCE_ROOT = path.join("storage", "app")

async function readStoredText(key: string): Promise<string | null> {
  const normalized = key.replace(/^\/+/, "")
  if (env.storage.driver === "s3" && env.storage.awsBucket) {
    try {
      const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3")
      const s3 = new S3Client({
        region: env.storage.awsRegion,
        endpoint: env.storage.awsEndpoint || undefined,
        forcePathStyle: Boolean(env.storage.awsEndpoint),
        credentials: {
          accessKeyId: env.storage.awsAccessKeyId,
          secretAccessKey: env.storage.awsSecretAccessKey,
        },
      })
      const res = await s3.send(
        new GetObjectCommand({ Bucket: env.storage.awsBucket, Key: normalized })
      )
      return (await res.Body?.transformToString()) ?? null
    } catch {
      return null
    }
  }
  // Laravel reads audience CSVs from the PRIVATE default disk (storage/app).
  // They hold contact PII, so they are never looked up under the web-served
  // `public/` directory — drop the file in storage/app/<ref> instead.
  const root = path.join(process.cwd(), CSV_AUDIENCE_ROOT)
  const full = path.join(root, normalized)
  if (!full.startsWith(root + path.sep)) return null
  try {
    return await fs.readFile(full, "utf8")
  } catch {
    return null
  }
}

function coerceBool(v: unknown, fallback = true): boolean {
  if (v === undefined || v === null || v === "") return fallback
  if (typeof v === "boolean") return v
  const s = String(v).toLowerCase()
  return ["1", "true", "yes", "y", "on"].includes(s)
}

/** Read a stored CSV and upsert contacts, returning their ids. */
async function resolveCsv(
  workspaceId: number,
  ref: string | null,
  campaignId: number
): Promise<number[]> {
  // Reject path traversal / absolute paths.
  if (!ref || ref.includes("..") || ref.startsWith("/") || ref.startsWith("\\")) {
    console.warn("[campaign.csv] invalid or missing path", { campaignId, path: ref })
    return []
  }
  const text = await readStoredText(ref)
  if (!text) {
    console.warn("[campaign.csv] file not found", { campaignId, path: ref })
    return []
  }

  const rows = parseCsv(text)
  const ids: number[] = []
  for (const row of rows) {
    try {
      const contact = await upsertContact(workspaceId, {
        phone_e164: row.phone_e164 || row.phone || null,
        email: row.email || null,
        first_name: row.first_name || null,
        last_name: row.last_name || null,
        country: row.country || null,
        language: row.language || null,
        opt_in_whatsapp: coerceBool(row.opt_in_whatsapp ?? row.opt_in_wa),
        opt_in_sms: coerceBool(row.opt_in_sms),
        opt_in_email: coerceBool(row.opt_in_email),
        source: "campaign_csv",
      })
      ids.push(contact.id)
    } catch (e) {
      console.info("[campaign.csv] row failed", { campaignId, error: (e as Error).message })
    }
  }
  return Array.from(new Set(ids))
}

/**
 * Resolve the eligible (opted-in + deliverable) contact ids for a campaign.
 * This is what LaunchCampaignJob enqueues.
 */
export async function resolveEligibleContactIds(campaign: CampaignLike): Promise<number[]> {
  const matched = await resolveMatchedContactIds(
    campaign.workspace_id,
    campaign.audience_type,
    campaign.audience_ref,
    campaign.id
  )
  if (matched.length === 0) return []

  const channel = campaign.channel as CampaignChannel

  const rows = await prisma.contact.findMany({
    where: {
      workspace_id: campaign.workspace_id,
      id: { in: matched },
      ...deliverabilityFilter(channel),
    },
    select: { id: true },
  })
  return rows.map((r) => r.id)
}

/**
 * Audience preview counts for the wizard — matched, deliverable, and a small
 * sample. Mirrors CampaignController::audiencePreview.
 */
export async function audiencePreview(
  workspaceId: number,
  channel: CampaignChannel,
  audienceType: string,
  audienceRef: string | null
): Promise<{
  matched: number
  deliverable: number
  sample: { id: number; first_name: string | null; last_name: string | null; phone_e164: string | null; email: string | null }[]
}> {
  const matched = await resolveMatchedContactIds(workspaceId, audienceType, audienceRef)
  if (matched.length === 0) return { matched: 0, deliverable: 0, sample: [] }

  const where: Prisma.ContactWhereInput = {
    workspace_id: workspaceId,
    id: { in: matched },
    ...deliverabilityFilter(channel),
  }

  const [deliverable, sample] = await Promise.all([
    prisma.contact.count({ where }),
    prisma.contact.findMany({
      where,
      take: 5,
      select: { id: true, first_name: true, last_name: true, phone_e164: true, email: true },
    }),
  ])

  return { matched: matched.length, deliverable, sample }
}
