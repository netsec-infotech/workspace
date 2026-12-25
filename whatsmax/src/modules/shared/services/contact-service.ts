import { randomUUID } from "crypto"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { emitDomainEvent } from "@/lib/bus"
import { HttpError } from "@/lib/api"
import {
  put as storagePut,
  remove as storageRemove,
  publicUrl as storagePublicUrl,
} from "@/lib/storage-manager"
import { segmentContactWhere } from "@/modules/shared/services/segment-service"
import {
  normalizeImportRow,
  normalizeImportPhone,
  csvToRecords,
} from "@/modules/shared/import-normalizer"

export interface ContactInput {
  phone_e164?: string | null
  email?: string | null
  first_name?: string | null
  last_name?: string | null
  country?: string | null
  language?: string | null
  opt_in_whatsapp?: boolean
  opt_in_sms?: boolean
  opt_in_email?: boolean
  custom_fields?: Prisma.InputJsonValue | null
  source?: string
}

function clean(data: ContactInput) {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) out[k] = v
  }
  return out
}

/**
 * Fire the contact.created domain event for a freshly created contact.
 * Payload mirrors app/Events/ContactCreated.php broadcastWith(), plus
 * workspace_id so the bus can scope outbound webhook endpoints.
 * emitDomainEvent never throws, so this cannot break the caller.
 */
async function emitContactCreated(contact: {
  id: number
  workspace_id: number
  first_name: string | null
  last_name: string | null
  phone_e164: string | null
  email: string | null
  created_at: Date
}): Promise<void> {
  await emitDomainEvent("contact.created", {
    workspace_id: contact.workspace_id,
    id: contact.id,
    name:
      [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim() || null,
    phone: contact.phone_e164,
    email: contact.email,
    created_at: contact.created_at.toISOString(),
  })
}

export interface UpsertContactOptions {
  /**
   * Set false for bulk imports/syncs to avoid firing contact.created
   * automations + outbound webhooks for thousands of historical records
   * (ContactService::upsert $dispatchCreatedEvent, ContactService.php:21-25).
   * Defaults to true.
   */
  dispatchCreatedEvent?: boolean
}

/** Drop undefined / null / blank-string values — "no value supplied". */
function withoutEmpty(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === null) continue
    if (typeof v === "string" && v.trim() === "") continue
    out[k] = v
  }
  return out
}

/**
 * Upsert a contact by phone (E.164) within a workspace; falls back to email.
 * Restores a soft-deleted match so it reappears in normal queries.
 *
 * An EXISTING contact is never overwritten with null/empty input: a webhook
 * that knows only the phone number must not wipe the name, email or country a
 * user typed in. (Laravel's callers strip empty values before calling
 * ContactService::upsert; here the guarantee lives in the service so every
 * caller — ecommerce webhooks, order actions, lead push, imports — gets it.)
 */
export async function upsertContact(
  workspaceId: number,
  data: ContactInput,
  options: UpsertContactOptions = {}
) {
  const dispatchCreatedEvent = options.dispatchCreatedEvent ?? true
  const phone = data.phone_e164?.trim() || null
  const email = data.email?.trim().toLowerCase() || null

  const findExisting = () =>
    phone
      ? prisma.contact.findFirst({ where: { workspace_id: workspaceId, phone_e164: phone } })
      : email
        ? prisma.contact.findFirst({ where: { workspace_id: workspaceId, email } })
        : Promise.resolve(null)

  const payload = { ...clean(data), phone_e164: phone, email }

  const update = (id: number) =>
    prisma.contact.update({
      where: { id },
      data: { ...withoutEmpty(payload), deleted_at: null } as Prisma.ContactUncheckedUpdateInput,
    })

  const existing = await findExisting()
  if (existing) return update(existing.id)

  let contact
  try {
    contact = await prisma.contact.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        opt_in_email: true,
        ...payload,
      } as Prisma.ContactUncheckedCreateInput,
    })
  } catch (err) {
    // Two concurrent upserts for the same phone: the loser hits the
    // (workspace_id, phone_e164) unique index — treat it as the update it is.
    if ((err as { code?: string })?.code === "P2002") {
      const raced = await findExisting()
      if (raced) return update(raced.id)
    }
    throw err
  }

  // NEW contacts only — the update/restore branch above returns without firing
  // (mirrors ContactService::upsert dispatching ContactCreated when !$exists).
  if (dispatchCreatedEvent) await emitContactCreated(contact)

  return contact
}

// ── Avatars (ContactService.php:170-215) ─────────────────────────────────────

/** Resolve a stored avatar value to a displayable URL (external URLs pass through). */
export async function avatarUrl(avatar: string | null | undefined): Promise<string | null> {
  if (!avatar) return null
  if (avatar.startsWith("http")) return avatar
  return storagePublicUrl(avatar)
}

/**
 * Sync a contact's avatar from an external URL (WhatsApp, Instagram, Messenger
 * profile pics). Only updates if the contact has no manually-uploaded avatar
 * (non-http stored path), or if force=true.
 */
export async function syncAvatarFromUrl(
  contact: { id: number; avatar: string | null },
  url: string,
  force = false
): Promise<void> {
  if (!force && contact.avatar && !contact.avatar.startsWith("http")) {
    // Contact has a manually uploaded avatar — don't overwrite.
    return
  }
  if (contact.avatar === url) return
  try {
    await prisma.contact.update({ where: { id: contact.id }, data: { avatar: url } })
  } catch (err) {
    // Avatar sync is cosmetic. It runs inside the inbound-message pipeline, so a
    // failure here (e.g. an oversized CDN URL on an un-migrated column) must
    // never abort the event and drop the customer's message.
    console.warn(`[contacts] avatar sync failed for contact ${contact.id}:`, err)
  }
}

/**
 * Download an external avatar URL and store a permanent copy on the active
 * storage backend (e.g. WhatsApp CDN URLs expire). Non-critical — fails silently.
 */
export async function downloadAndStoreAvatar(
  contact: { id: number; avatar: string | null },
  url: string
): Promise<void> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
    if (!res.ok) return

    const contentType = res.headers.get("content-type") ?? "image/jpeg"
    const ext = contentType.includes("png")
      ? "png"
      : contentType.includes("webp")
        ? "webp"
        : contentType.includes("gif")
          ? "gif"
          : "jpg"
    const body = Buffer.from(await res.arrayBuffer())

    // Delete the old stored avatar (external URLs have nothing to delete).
    if (contact.avatar && !contact.avatar.startsWith("http")) {
      await storageRemove(contact.avatar)
    }

    const stored = await storagePut(
      `contact-avatars/${contact.id}_${Date.now()}.${ext}`,
      body,
      contentType
    )
    await prisma.contact.update({
      where: { id: contact.id },
      data: { avatar: stored.path },
    })
  } catch {
    // Avatar sync is non-critical; silently fail (mirrors the Laravel catch).
  }
}

export interface ListParams {
  search?: string
  tag?: string
  /** Segment id — members via the pivot (static) or live rules (dynamic). */
  segment?: number
  page?: number
  perPage?: number
}

export async function listContacts(workspaceId: number, params: ListParams) {
  const page = Math.max(1, params.page ?? 1)
  const perPage = Math.min(100, Math.max(1, params.perPage ?? 50))

  const where: Prisma.ContactWhereInput = {
    workspace_id: workspaceId,
    deleted_at: null,
  }
  if (params.search) {
    where.OR = [
      { first_name: { contains: params.search } },
      { last_name: { contains: params.search } },
      { phone_e164: { contains: params.search } },
      { email: { contains: params.search } },
    ]
  }
  if (params.tag) {
    where.tagPivots = { some: { tag: { name: params.tag } } }
  }
  if (params.segment) {
    // Segments.jsx "view contacts" links to contacts?segment=id (Laravel's
    // index never applied it — the port does).
    const segment = await prisma.segment.findFirst({
      where: { id: params.segment, workspace_id: workspaceId },
    })
    if (!segment) return { data: [], total: 0, page, perPage, lastPage: 1 }
    where.AND = [segmentContactWhere(segment)]
  }

  const [total, rows] = await Promise.all([
    prisma.contact.count({ where }),
    prisma.contact.findMany({
      where,
      include: {
        tagPivots: { include: { tag: true } },
        segmentPivots: { include: { segment: { select: { id: true, name: true, type: true } } } },
      },
      // ContactController::index → latest()
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  // Displayable avatar per row (stored key → storage URL, external URL as-is).
  const data = await Promise.all(
    rows.map(async (c) => ({ ...c, avatar_url: await avatarUrl(c.avatar).catch(() => null) }))
  )

  return { data, total, page, perPage, lastPage: Math.max(1, Math.ceil(total / perPage)) }
}

/** Recompute the cached contact_count for a set of static segments. */
export async function recountSegments(segmentIds: number[]) {
  for (const id of new Set(segmentIds)) {
    const count = await prisma.segmentContact.count({ where: { segment_id: id } })
    await prisma.segment.update({ where: { id }, data: { contact_count: count } }).catch(() => {})
  }
}

/** Sync a contact's static-segment membership (replace set). */
export async function syncContactSegments(
  workspaceId: number,
  contactId: number,
  segmentIds: number[]
) {
  const valid = await prisma.segment.findMany({
    where: { workspace_id: workspaceId, type: "static", id: { in: segmentIds } },
    select: { id: true },
  })
  const validIds = valid.map((s) => s.id)

  const current = await prisma.segmentContact.findMany({
    where: { contact_id: contactId },
    select: { segment_id: true },
  })
  const currentIds = current.map((c) => c.segment_id)

  await prisma.segmentContact.deleteMany({ where: { contact_id: contactId } })
  if (validIds.length) {
    await prisma.segmentContact.createMany({
      data: validIds.map((sid) => ({ segment_id: sid, contact_id: contactId })),
      skipDuplicates: true,
    })
  }
  await recountSegments([...new Set([...currentIds, ...validIds])])
}

/**
 * 422 unless every id is a STATIC segment of this workspace — the port of
 * Rule::exists('segments','id')->where(workspace_id)->where(type, static).
 */
export async function assertStaticSegments(
  workspaceId: number,
  segmentIds: number[],
  field = "segment_ids"
): Promise<number[]> {
  const ids = [...new Set(segmentIds)]
  if (ids.length === 0) return []
  const found = await prisma.segment.count({
    where: { workspace_id: workspaceId, type: "static", id: { in: ids } },
  })
  if (found !== ids.length) {
    const message = "The selected segment is invalid."
    throw new HttpError(422, message, { errors: { [field]: [message] } })
  }
  return ids
}

/** Add a contact to static segments without touching its other memberships. */
export async function attachContactSegments(
  workspaceId: number,
  contactId: number,
  segmentIds: number[]
) {
  const valid = await prisma.segment.findMany({
    where: { workspace_id: workspaceId, type: "static", id: { in: segmentIds } },
    select: { id: true },
  })
  if (valid.length === 0) return
  await prisma.segmentContact.createMany({
    data: valid.map((s) => ({ segment_id: s.id, contact_id: contactId })),
    skipDuplicates: true,
  })
  await recountSegments(valid.map((s) => s.id))
}

function cleanTagNames(names: string[]): string[] {
  return [
    ...new Set(names.map((n) => Array.from(String(n).trim()).slice(0, 64).join("")).filter(Boolean)),
  ]
}

/** Set a contact's tags to exactly `names` (tags are created on the fly). */
export async function syncContactTags(workspaceId: number, contactId: number, names: string[]) {
  const tagIds: number[] = []
  for (const name of cleanTagNames(names)) tagIds.push(await firstOrCreateTag(workspaceId, name))
  await prisma.$transaction([
    prisma.contactTagPivot.deleteMany({
      where: { contact_id: contactId, ...(tagIds.length ? { tag_id: { notIn: tagIds } } : {}) },
    }),
    prisma.contactTagPivot.createMany({
      data: tagIds.map((tag_id) => ({ contact_id: contactId, tag_id })),
      skipDuplicates: true,
    }),
  ])
}

/** Add tags to a contact, keeping the ones it already has. */
export async function attachContactTags(workspaceId: number, contactId: number, names: string[]) {
  const tagIds: number[] = []
  for (const name of cleanTagNames(names)) tagIds.push(await firstOrCreateTag(workspaceId, name))
  if (tagIds.length === 0) return
  await prisma.contactTagPivot.createMany({
    data: tagIds.map((tag_id) => ({ contact_id: contactId, tag_id })),
    skipDuplicates: true,
  })
}

async function contactIdsForUuids(workspaceId: number, uuids: string[]): Promise<number[]> {
  const rows = await prisma.contact.findMany({
    where: { workspace_id: workspaceId, deleted_at: null, uuid: { in: uuids } },
    select: { id: true },
  })
  return rows.map((r) => r.id)
}

/**
 * Add / remove tags on a set of contacts (ContactController::bulkTags).
 * "add" creates missing tags; "remove" only touches tags that already exist.
 * Returns the number of workspace contacts the uuids resolved to.
 */
export async function bulkTagContacts(
  workspaceId: number,
  uuids: string[],
  action: "add" | "remove",
  tagNames: string[]
): Promise<number> {
  const contactIds = await contactIdsForUuids(workspaceId, uuids)
  const names = cleanTagNames(tagNames)
  if (contactIds.length === 0 || names.length === 0) return contactIds.length

  if (action === "add") {
    const tagIds: number[] = []
    for (const name of names) tagIds.push(await firstOrCreateTag(workspaceId, name))
    await prisma.contactTagPivot.createMany({
      data: contactIds.flatMap((contact_id) => tagIds.map((tag_id) => ({ contact_id, tag_id }))),
      skipDuplicates: true,
    })
  } else {
    const tags = await prisma.contactTag.findMany({
      where: { workspace_id: workspaceId, name: { in: names } },
      select: { id: true },
    })
    await prisma.contactTagPivot.deleteMany({
      where: { contact_id: { in: contactIds }, tag_id: { in: tags.map((t) => t.id) } },
    })
  }
  return contactIds.length
}

/**
 * Add / remove a set of contacts to / from static segments
 * (ContactController::bulkSegments). segmentIds must already be validated
 * with assertStaticSegments().
 */
export async function bulkSegmentContacts(
  workspaceId: number,
  uuids: string[],
  action: "add" | "remove",
  segmentIds: number[]
): Promise<number> {
  const contactIds = await contactIdsForUuids(workspaceId, uuids)
  const ids = [...new Set(segmentIds)]
  if (contactIds.length && ids.length) {
    if (action === "add") {
      await prisma.segmentContact.createMany({
        data: contactIds.flatMap((contact_id) =>
          ids.map((segment_id) => ({ segment_id, contact_id }))
        ),
        skipDuplicates: true,
      })
    } else {
      await prisma.segmentContact.deleteMany({
        where: { contact_id: { in: contactIds }, segment_id: { in: ids } },
      })
    }
  }
  await recountSegments(ids)
  return contactIds.length
}

export interface ImportRow {
  name?: string | null
  phone_e164?: string | null
  email?: string | null
  tag_id?: number | null
  segment_id?: number | null
}

export interface ImportError {
  row: number
  message: string
}

export interface ImportStats {
  created: number
  updated: number
  skipped: number
}

export interface BulkImportStats extends ImportStats {
  errors: ImportError[]
}

export interface BulkImportOptions {
  source?: string
  /** Tag names applied to EVERY imported contact (created on the fly). */
  tagNames?: string[]
  /** Static segment ids applied to every imported contact. */
  segmentIds?: number[]
}

/** Keep at most 25 row-level errors so huge broken files don't bloat the response. */
export const MAX_IMPORT_ERRORS = 25

async function firstOrCreateTag(workspaceId: number, name: string): Promise<number> {
  const tag = await prisma.contactTag.upsert({
    where: { workspace_id_name: { workspace_id: workspaceId, name } },
    create: { workspace_id: workspaceId, name },
    update: {},
    select: { id: true },
  })
  return tag.id
}

/**
 * Bulk import from an array of rows — the CSV paths (server-side file upload
 * and the wizard's chunked JSON). Row keys may be canonical field names or raw
 * CSV headers ("First Name", "Phone"); both are normalised. tagNames /
 * segmentIds are applied to every imported contact on top of any per-row
 * "tags" column. Ports ContactService::bulkImport (ContactService.php:90-163):
 *
 *  - new contacts default to opt_in_whatsapp/sms = has phone, opt_in_email =
 *    has email, unless the file carries opt-in columns;
 *  - dedupe on phone OR email;
 *  - contact.created is NOT dispatched (no automation / webhook storm).
 */
export async function bulkImport(
  workspaceId: number,
  rows: Record<string, unknown>[],
  options: BulkImportOptions = {}
): Promise<BulkImportStats> {
  const source = options.source ?? "import"
  const stats: BulkImportStats = { created: 0, updated: 0, skipped: 0, errors: [] }
  const pushError = (index: number, message: string) => {
    if (stats.errors.length < MAX_IMPORT_ERRORS) stats.errors.push({ row: index + 1, message })
  }

  const globalTagNames = [
    ...new Set(
      (options.tagNames ?? [])
        .map((n) => Array.from(String(n).trim()).slice(0, 64).join(""))
        .filter(Boolean)
    ),
  ]
  const globalTagIds: number[] = []
  for (const name of globalTagNames) globalTagIds.push(await firstOrCreateTag(workspaceId, name))

  // Only static segments belonging to this workspace can be assigned.
  const globalSegmentIds = options.segmentIds?.length
    ? (
        await prisma.segment.findMany({
          where: { workspace_id: workspaceId, type: "static", id: { in: options.segmentIds } },
          select: { id: true },
        })
      ).map((s) => s.id)
    : []

  const tagIdCache = new Map<string, number>()

  for (const [index, row] of rows.entries()) {
    try {
      const { tags: rowTagNames, ...data } = normalizeImportRow(row)
      const phone = data.phone_e164 ?? null
      const email = data.email ?? null

      if (!phone && !email) {
        stats.skipped++
        pushError(index, "Row has no valid phone number or email address.")
        continue
      }

      // Dedupe on phone OR email — the phone match wins when both hit different
      // contacts. Soft-deleted rows are included: they are restored, and the
      // (workspace_id, phone_e164) unique index spans them either way.
      const match =
        (phone
          ? await prisma.contact.findFirst({
              where: { workspace_id: workspaceId, phone_e164: phone },
            })
          : null) ??
        (email
          ? await prisma.contact.findFirst({
              where: { workspace_id: workspaceId, email },
              orderBy: { id: "asc" },
            })
          : null)
      const existing = match !== null && match.deleted_at === null

      let contact
      if (match) {
        // Update the matched contact in place. Only supplied values are written
        // (a CSV without a name column must not null the names), and a phone is
        // only filled in when the contact has none and nobody else owns it.
        const { phone_e164: _phone, ...rest } = data
        void _phone
        const phoneFree =
          phone !== null &&
          !match.phone_e164 &&
          (await prisma.contact.count({
            where: { workspace_id: workspaceId, phone_e164: phone, id: { not: match.id } },
          })) === 0
        contact = await prisma.contact.update({
          where: { id: match.id },
          data: {
            ...withoutEmpty({ ...rest, source }),
            ...(phoneFree ? { phone_e164: phone } : {}),
            deleted_at: null,
          } as Prisma.ContactUncheckedUpdateInput,
        })
      } else {
        contact = await upsertContact(
          workspaceId,
          {
            ...data,
            source,
            // Sensible opt-in defaults for new contacts when the CSV has no opt-in columns.
            opt_in_whatsapp: data.opt_in_whatsapp ?? Boolean(phone),
            opt_in_sms: data.opt_in_sms ?? Boolean(phone),
            opt_in_email: data.opt_in_email ?? Boolean(email),
          },
          { dispatchCreatedEvent: false }
        )
      }

      const tagIds = new Set(globalTagIds)
      for (const name of rowTagNames) {
        let id = tagIdCache.get(name)
        if (id === undefined) {
          id = await firstOrCreateTag(workspaceId, name)
          tagIdCache.set(name, id)
        }
        tagIds.add(id)
      }
      if (tagIds.size) {
        await prisma.contactTagPivot.createMany({
          data: [...tagIds].map((tag_id) => ({ contact_id: contact.id, tag_id })),
          skipDuplicates: true,
        })
      }
      if (globalSegmentIds.length) {
        await prisma.segmentContact.createMany({
          data: globalSegmentIds.map((segment_id) => ({ segment_id, contact_id: contact.id })),
          skipDuplicates: true,
        })
      }

      if (existing) stats.updated++
      else stats.created++
    } catch {
      stats.skipped++
      pushError(index, "Could not save this row.")
    }
  }

  await recountSegments(globalSegmentIds)
  return stats
}

/**
 * Import contacts from spreadsheet-style rows — the bulk-import GRID
 * (ContactService::importGridRows, ContactService.php:269-338). A phone in
 * international format is required per row; each row may carry one tag and one
 * static segment. Unlike the CSV paths this DOES dispatch contact.created
 * (the grid is capped at 500 hand-entered rows).
 */
export async function importGridRows(
  workspaceId: number,
  rows: ImportRow[],
  source = "import"
): Promise<ImportStats> {
  const stats: ImportStats = { created: 0, updated: 0, skipped: 0 }
  const touchedSegments = new Set<number>()

  for (const row of rows) {
    const phone = normalizeImportPhone(row.phone_e164 ?? "")
    if (!phone) {
      stats.skipped++
      continue
    }

    try {
      const existing = await prisma.contact.findFirst({
        where: { workspace_id: workspaceId, phone_e164: phone, deleted_at: null },
        select: { id: true },
      })

      const name = (row.name ?? "").trim()
      const match = name.match(/^(\S+)(?:\s+([\s\S]*))?$/u)

      // No name typed → first/last stay undefined, so an existing contact's
      // name is left alone (upsertContact also strips empties).
      const contact = await upsertContact(workspaceId, {
        phone_e164: phone,
        first_name: match?.[1]?.slice(0, 128),
        last_name: match?.[2]?.slice(0, 128),
        source,
      })

      if (existing) stats.updated++
      else stats.created++

      if (row.tag_id) {
        const tag = await prisma.contactTag.findFirst({
          where: { id: row.tag_id, workspace_id: workspaceId },
          select: { id: true },
        })
        if (tag) {
          await prisma.contactTagPivot.createMany({
            data: [{ contact_id: contact.id, tag_id: tag.id }],
            skipDuplicates: true,
          })
        }
      }

      if (row.segment_id) {
        const seg = await prisma.segment.findFirst({
          where: { id: row.segment_id, workspace_id: workspaceId, type: "static" },
          select: { id: true },
        })
        if (seg) {
          await prisma.segmentContact.createMany({
            data: [{ segment_id: seg.id, contact_id: contact.id }],
            skipDuplicates: true,
          })
          touchedSegments.add(seg.id)
        }
      }
    } catch {
      stats.skipped++
    }
  }

  await recountSegments([...touchedSegments])
  return stats
}

/** @deprecated alias kept for callers of the pre-parity name. */
export const importRows = importGridRows

/**
 * Parse a CSV string into header-keyed rows with LOWER-CASED headers.
 * Delimiter is auto-detected (, ; tab |), a UTF-8 BOM is stripped and quoted
 * fields may contain newlines. Used by the campaign CSV audience too.
 */
export function parseCsv(text: string, limit = Infinity): Record<string, string>[] {
  return csvToRecords(text, limit).map((record) => {
    const row: Record<string, string> = {}
    for (const [k, v] of Object.entries(record)) {
      const key = k.toLowerCase()
      if (row[key] === undefined) row[key] = v
    }
    return row
  })
}
