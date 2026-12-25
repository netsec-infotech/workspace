import { randomUUID } from "crypto"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { getPlanLimits } from "@/lib/usage"

/**
 * Contact enrichment + capacity gating for the ecommerce sync — TS port of
 * Services/ContactEnricher.php and Services/ContactCapacity.php, plus a "quiet"
 * contact upsert used by bulk sync/backfill so importing a large store does NOT
 * fire contact.created for every historical customer (mirrors Laravel's
 * ContactService::upsert(..., dispatchCreatedEvent: false)).
 */

export interface StoreLike {
  id: number
  workspace_id: number
  platform: string
}

const PLATFORM_LABELS: Record<string, string> = {
  shopify: "Shopify",
  bigcommerce: "BigCommerce",
  woocommerce: "WooCommerce",
}

function platformLabel(platform: string): string {
  return PLATFORM_LABELS[platform] ?? "WooCommerce"
}

// ── ContactEnricher ──────────────────────────────────────────────────────────

/**
 * Recompute commerce metrics into a contact's custom_fields and apply lifecycle
 * tags ("Shopify Customer", "Repeat Buyer"). Aggregates per currency so mixed
 * currencies are never summed into one meaningless scalar.
 */
export async function enrichContact(contactId: number, store: StoreLike): Promise<void> {
  const rows = await prisma.ecommerceOrder.groupBy({
    by: ["currency"],
    where: { workspace_id: store.workspace_id, contact_id: contactId },
    _count: true,
    _sum: { total: true },
  })

  let orderCount = 0
  const byCurrency: Record<string, number> = {}
  let primary: { currency: string | null; total: number } | null = null
  for (const r of rows) {
    orderCount += r._count
    const total = Number(r._sum.total ?? 0)
    byCurrency[r.currency || "UNKNOWN"] = total
    if (!primary || total > primary.total) {
      primary = { currency: r.currency, total }
    }
  }

  const lastOrder = await prisma.ecommerceOrder.aggregate({
    where: { workspace_id: store.workspace_id, contact_id: contactId },
    _max: { placed_at: true },
  })
  const lastOrderAt = lastOrder._max.placed_at

  const contact = await prisma.contact.findUnique({
    where: { id: contactId },
    select: { custom_fields: true },
  })
  const custom = (contact?.custom_fields as Record<string, unknown> | null) ?? {}

  await prisma.contact.update({
    where: { id: contactId },
    data: {
      custom_fields: {
        ...custom,
        ecommerce_platform: store.platform,
        order_count: orderCount,
        lifetime_value: primary?.total ?? 0,
        lifetime_currency: primary?.currency ?? null,
        lifetime_value_by_currency: byCurrency,
        last_order_at: lastOrderAt ? lastOrderAt.toISOString() : null,
      } as Prisma.InputJsonValue,
    },
  })

  await tagContact(contactId, store.workspace_id, `${platformLabel(store.platform)} Customer`)
  if (orderCount > 1) {
    await tagContact(contactId, store.workspace_id, "Repeat Buyer")
  }
}

/** Lightweight tagging used during bulk customer sync (no order metrics yet). */
export async function markAsCustomer(
  contactId: number,
  store: StoreLike,
  externalId?: string | null
): Promise<void> {
  if (externalId) {
    const key =
      store.platform === "shopify"
        ? "shopify_customer_id"
        : store.platform === "bigcommerce"
          ? "bigcommerce_customer_id"
          : "woo_customer_id"
    const contact = await prisma.contact.findUnique({
      where: { id: contactId },
      select: { custom_fields: true },
    })
    const custom = (contact?.custom_fields as Record<string, unknown> | null) ?? {}
    await prisma.contact.update({
      where: { id: contactId },
      data: {
        custom_fields: {
          ...custom,
          [key]: externalId,
          ecommerce_platform: store.platform,
        } as Prisma.InputJsonValue,
      },
    })
  }

  await tagContact(contactId, store.workspace_id, `${platformLabel(store.platform)} Customer`)
}

async function tagContact(contactId: number, workspaceId: number, name: string): Promise<void> {
  const tag = await prisma.contactTag.upsert({
    where: { workspace_id_name: { workspace_id: workspaceId, name } },
    create: { workspace_id: workspaceId, name, color: "#16a34a" },
    update: {},
  })
  await prisma.contactTagPivot.upsert({
    where: { contact_id_tag_id: { contact_id: contactId, tag_id: tag.id } },
    create: { contact_id: contactId, tag_id: tag.id },
    update: {},
  })
}

// ── ContactCapacity ──────────────────────────────────────────────────────────

/**
 * How many more contacts a workspace may create, based on the plan's optional
 * `max_contacts` limit. null = unlimited (limit unset), preserving existing
 * behavior for plans that don't define the limit.
 */
export async function remainingContactCapacity(workspaceId: number): Promise<number | null> {
  const limits = await getPlanLimits(workspaceId)
  const limit = limits["max_contacts"]
  if (limit === null || limit === undefined) return null
  const numeric = Number(limit)
  if (!Number.isFinite(numeric) || numeric < 0) return null

  const current = await prisma.contact.count({ where: { workspace_id: workspaceId } })
  return Math.max(0, numeric - current)
}

// ── Quiet contact upsert (bulk sync / backfill — no contact.created event) ────

export interface QuietContactInput {
  phone_e164?: string | null
  email?: string | null
  first_name?: string | null
  last_name?: string | null
  source?: string | null
}

/**
 * Upsert a contact by phone (E.164) within a workspace; falls back to email.
 * Does NOT emit contact.created — for bulk imports where firing an automation
 * per historical customer would be wrong. Mirrors upsertContact's dedup logic.
 */
export async function upsertContactQuiet(workspaceId: number, data: QuietContactInput) {
  const phone = data.phone_e164?.trim() || null
  const email = data.email?.trim().toLowerCase() || null
  if (!phone && !email) return null

  let existing = null
  if (phone) {
    existing = await prisma.contact.findFirst({ where: { workspace_id: workspaceId, phone_e164: phone } })
  } else if (email) {
    existing = await prisma.contact.findFirst({ where: { workspace_id: workspaceId, email } })
  }

  // Only write identifiers this payload actually carries — a phone-matched
  // contact keeps its email (and vice versa) when the platform omits it.
  const payload: Record<string, unknown> = {}
  if (phone) payload.phone_e164 = phone
  if (email) payload.email = email
  if (data.first_name) payload.first_name = data.first_name
  if (data.last_name) payload.last_name = data.last_name
  if (data.source) payload.source = data.source

  if (existing) {
    return prisma.contact.update({
      where: { id: existing.id },
      data: { ...payload, deleted_at: null },
    })
  }

  return prisma.contact.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      opt_in_email: true,
      ...payload,
    } as Prisma.ContactUncheckedCreateInput,
  })
}
