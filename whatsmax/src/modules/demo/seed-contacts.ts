import type { Prisma, PrismaClient } from "@prisma/client"
import { randomUUID } from "crypto"
import { buildDynamicWhere } from "@/modules/shared/services/segment-service"
import { HISTORY_DAYS, activityAt, dayStart, recentDayOffset, type Rand } from "./support"

/**
 * The audience: 360 contacts, the tags and segments that slice them, and the
 * bulk WhatsApp number-verification run that produced `has_whatsapp`.
 *
 * Phone numbers come only from ranges national regulators reserve for fiction
 * (US 555-01xx, UK 07700 900xxx, DE 030 23125 xxxx, FR 06 39 98 xx xx,
 * AU 0491 570 006-156), so a demo send can never reach a real person. The US
 * block holds 100 numbers per area code, hence the area-code rotation.
 *
 * Counts are kept honest: every static segment's `contact_count` equals its
 * pivot row count, and every dynamic segment is materialised through the same
 * `buildDynamicWhere` the app uses, so its count is what the rules really match.
 */

export interface DemoContact {
  id: number
  uuid: string
  firstName: string
  lastName: string
  phone: string
  email: string
  country: string
  language: string
  optInWhatsapp: boolean
  optInSms: boolean
  optInEmail: boolean
  hasWhatsapp: boolean
  membership: string | null
  createdAt: Date
  lastSeenAt: Date
}

export interface DemoAudience {
  contacts: DemoContact[]
  tagIds: Record<string, number>
  segmentIds: Record<string, number>
}

type CountrySpec = {
  code: string
  language: string
  weight: number
  /** E.164 number for the nth contact of this country. */
  phone: (index: number) => string
  firstNames: string[]
  lastNames: string[]
  emailDomains: string[]
}

const US_AREA_CODES = [415, 628, 510, 650, 212] as const

const COUNTRIES: CountrySpec[] = [
  {
    code: "US",
    language: "en",
    weight: 150,
    // 555-0100…555-0199 is the fictional block, so each area code holds 100.
    phone: (i) => `+1${US_AREA_CODES[Math.floor(i / 100) % US_AREA_CODES.length]}555${String(100 + (i % 100)).padStart(4, "0")}`,
    firstNames: [
      "Olivia", "Liam", "Emma", "Noah", "Ava", "Mason", "Isabella", "Ethan", "Sophia", "Logan",
      "Mia", "Jackson", "Amelia", "Aiden", "Harper", "Caleb", "Evelyn", "Grayson", "Abigail",
      "Julian", "Naomi", "Elijah", "Camila", "Miles", "Zoe", "Andre", "Rosa", "Dashiell",
      "Imani", "Hector",
    ],
    lastNames: [
      "Bennett", "Carter", "Davis", "Evans", "Foster", "Green", "Hughes", "Irwin", "Jenkins",
      "Kowalski", "Lambert", "Mitchell", "Novak", "O'Connell", "Patel", "Quinn", "Reyes",
      "Sullivan", "Thompson", "Vargas", "Whitfield", "Yamamoto", "Brooks", "Delgado",
    ],
    emailDomains: ["gmail.com", "outlook.com", "icloud.com", "hey.com"],
  },
  {
    code: "GB",
    language: "en",
    weight: 70,
    phone: (i) => `+447700900${String(100 + i).padStart(3, "0")}`,
    firstNames: [
      "Freya", "Oliver", "Isla", "Arthur", "Poppy", "Rory", "Maeve", "Theo", "Nadia", "Callum",
      "Saoirse", "Dominic", "Beatrice", "Femi", "Elodie",
    ],
    lastNames: [
      "Ashworth", "Blackwood", "Cartwright", "Doyle", "Ellison", "Fairbanks", "Gallagher",
      "Harrington", "Ikeda", "Jarvis", "Kensington", "Lockhart", "Moreau", "Nightingale",
    ],
    emailDomains: ["gmail.com", "btinternet.com", "outlook.co.uk", "yahoo.co.uk"],
  },
  {
    code: "DE",
    language: "de",
    weight: 45,
    phone: (i) => `+493023125${String(1000 + i).padStart(4, "0")}`,
    firstNames: [
      "Lena", "Jonas", "Hanna", "Felix", "Greta", "Matthias", "Annika", "Tobias", "Marlene",
      "Sebastian", "Johanna", "Kai",
    ],
    lastNames: [
      "Brandt", "Fischer", "Groß", "Hoffmann", "Keller", "Lindner", "Meister", "Neumann",
      "Roth", "Schweiger", "Vogel", "Winkler",
    ],
    emailDomains: ["gmx.de", "web.de", "gmail.com", "posteo.de"],
  },
  {
    code: "FR",
    language: "fr",
    weight: 55,
    phone: (i) => `+3363998${String(1000 + i).padStart(4, "0")}`,
    firstNames: [
      "Camille", "Hugo", "Léa", "Baptiste", "Chloé", "Rémi", "Manon", "Adrien", "Salomé",
      "Yanis", "Inès", "Thibault",
    ],
    lastNames: [
      "Bellamy", "Chevalier", "Dubois", "Fontaine", "Girard", "Laurent", "Marchand", "Perrin",
      "Renard", "Toussaint", "Vidal",
    ],
    emailDomains: ["orange.fr", "gmail.com", "free.fr", "laposte.net"],
  },
  {
    code: "AU",
    language: "en",
    // 0491 570 006-156 is ACMA's fiction block: 151 numbers, so this caps here.
    weight: 40,
    phone: (i) => `+61491570${String(6 + i).padStart(3, "0")}`,
    firstNames: [
      "Matilda", "Archer", "Willow", "Hudson", "Indigo", "Jarrah", "Sienna", "Flynn", "Tahlia",
      "Cooper", "Nalani", "Beau",
    ],
    lastNames: [
      "Abbott", "Beaumont", "Crowther", "Duncan", "Ferguson", "Hargreaves", "Kirby", "Larkin",
      "McKenzie", "Prescott", "Sinclair", "Wallace",
    ],
    emailDomains: ["gmail.com", "bigpond.com", "outlook.com.au", "iinet.net.au"],
  },
]

const SOURCES = [
  ["website_widget", 22],
  ["whatsapp_inbound", 20],
  ["instagram", 12],
  ["messenger", 6],
  ["csv_import", 14],
  ["shopify", 9],
  ["referral", 8],
  ["campaign_reply", 5],
  ["walk_in", 4],
] as const

const TAGS: { name: string; color: string }[] = [
  { name: "VIP", color: "#f59e0b" },
  { name: "New", color: "#10b981" },
  { name: "Platinum member", color: "#6366f1" },
  { name: "Gold member", color: "#eab308" },
  { name: "Silver member", color: "#94a3b8" },
  { name: "Lapsed", color: "#ef4444" },
  { name: "Prenatal-safe", color: "#ec4899" },
  { name: "Bridal", color: "#a855f7" },
  { name: "Corporate", color: "#0ea5e9" },
  { name: "Newsletter", color: "#14b8a6" },
]

const THERAPISTS = ["Priya", "Daniel", "Maya", "Lucas", "No preference"]
const SKIN_TYPES = ["Normal", "Dry", "Combination", "Sensitive", "Oily"]
const TREATMENTS = [
  "Swedish Massage",
  "Deep Tissue Massage",
  "Hot Stone Massage",
  "Signature Glow Facial",
  "Anti-Ageing Collagen Facial",
  "Aromatherapy Ritual",
  "Couples Aromatherapy",
]

/** Membership mix — roughly a third of an established spa's book. */
const MEMBERSHIPS = [
  [null, 62],
  ["Silver", 18],
  ["Gold", 14],
  ["Platinum", 6],
] as const

function emailFor(first: string, last: string, domain: string, index: number): string {
  const base = `${first}.${last}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z.]/g, "")
  return `${base}${index % 7 === 0 ? index : ""}@${domain}`
}

export async function seedContacts(
  prisma: PrismaClient,
  workspaceId: number,
  ownerId: number,
  qrAccountId: number,
  rand: Rand
): Promise<DemoAudience> {
  const tagIds: Record<string, number> = {}
  for (const tag of TAGS) {
    const row = await prisma.contactTag.upsert({
      where: { workspace_id_name: { workspace_id: workspaceId, name: tag.name } },
      create: { workspace_id: workspaceId, name: tag.name, color: tag.color },
      update: { color: tag.color },
      select: { id: true },
    })
    tagIds[tag.name] = row.id
  }

  const existing = await prisma.contact.count({ where: { workspace_id: workspaceId } })
  const contacts: DemoContact[] = []

  if (existing === 0) {
    const perCountry: Record<string, number> = {}
    const countryPool = COUNTRIES.flatMap((c) => Array<CountrySpec>(c.weight).fill(c))
    const order = rand.shuffle(countryPool)

    for (const [index, country] of order.entries()) {
      const seq = (perCountry[country.code] = (perCountry[country.code] ?? 0) + 1) - 1
      const firstName = country.firstNames[seq % country.firstNames.length]
      const lastName = country.lastNames[(seq * 7 + index) % country.lastNames.length]
      const phone = country.phone(seq)
      const email = emailFor(firstName, lastName, rand.pick(country.emailDomains), index)

      // Older contacts skew toward the start of the window; new signups cluster
      // in the last few weeks, which is what makes the growth chart slope.
      const createdOffset = Math.min(
        HISTORY_DAYS,
        rand.int(0, 1) === 0 ? rand.int(0, HISTORY_DAYS) : recentDayOffset(rand, HISTORY_DAYS)
      )
      const createdAt = activityAt(rand, createdOffset)
      const lastSeenAt = activityAt(rand, Math.max(0, Math.floor(createdOffset * rand.next())))

      const membership = rand.weighted(MEMBERSHIPS)
      const optInWhatsapp = rand.bool(0.86)
      const optInSms = rand.bool(0.41)
      const optInEmail = rand.bool(0.78)
      const source = rand.weighted(SOURCES)

      const customFields: Prisma.InputJsonValue = {
        membership: membership ?? "None",
        preferred_therapist: rand.pick(THERAPISTS),
        skin_type: rand.pick(SKIN_TYPES),
        favourite_treatment: rand.pick(TREATMENTS),
        birthday: `${String(rand.int(1, 12)).padStart(2, "0")}-${String(rand.int(1, 28)).padStart(2, "0")}`,
        ...(rand.bool(0.18) ? { allergies: rand.pick(["Nut oils", "Lavender", "Latex"]) } : {}),
      }

      const uuid = randomUUID()
      const contact = await prisma.contact.create({
        data: {
          uuid,
          workspace_id: workspaceId,
          phone_e164: phone,
          email,
          first_name: firstName,
          last_name: lastName,
          country: country.code,
          language: country.language,
          opt_in_whatsapp: optInWhatsapp,
          opt_in_sms: optInSms,
          opt_in_email: optInEmail,
          custom_fields: customFields,
          last_seen_at: lastSeenAt,
          source,
          created_at: createdAt,
        },
        select: { id: true },
      })

      contacts.push({
        id: contact.id,
        uuid,
        firstName,
        lastName,
        phone,
        email,
        country: country.code,
        language: country.language,
        optInWhatsapp,
        optInSms,
        optInEmail,
        // Filled by the verification run below.
        hasWhatsapp: false,
        membership,
        createdAt,
        lastSeenAt,
      })
    }

    // ── Tags ────────────────────────────────────────────────────────────────
    const pivots: { contact_id: number; tag_id: number }[] = []
    const now = Date.now()
    for (const c of contacts) {
      const tags = new Set<string>()
      if (c.membership) tags.add(`${c.membership} member`)
      // Everyone on Platinum plus the top slice of Gold is a VIP.
      if (c.membership === "Platinum" || (c.membership === "Gold" && rand.bool(0.5))) tags.add("VIP")
      if (now - c.createdAt.getTime() < 30 * 24 * 60 * 60 * 1000) tags.add("New")
      if (now - c.lastSeenAt.getTime() > 90 * 24 * 60 * 60 * 1000) tags.add("Lapsed")
      if (c.optInEmail && rand.bool(0.65)) tags.add("Newsletter")
      if (rand.bool(0.07)) tags.add("Prenatal-safe")
      if (rand.bool(0.06)) tags.add("Bridal")
      if (rand.bool(0.05)) tags.add("Corporate")
      for (const tag of tags) pivots.push({ contact_id: c.id, tag_id: tagIds[tag] })
    }
    await prisma.contactTagPivot.createMany({ data: pivots, skipDuplicates: true })
  } else {
    const rows = await prisma.contact.findMany({
      where: { workspace_id: workspaceId, deleted_at: null },
      orderBy: { id: "asc" },
    })
    for (const r of rows) {
      const custom = (r.custom_fields ?? {}) as Record<string, unknown>
      const membership = custom.membership === "None" ? null : ((custom.membership as string) ?? null)
      contacts.push({
        id: r.id,
        uuid: r.uuid,
        firstName: r.first_name ?? "",
        lastName: r.last_name ?? "",
        phone: r.phone_e164 ?? "",
        email: r.email ?? "",
        country: r.country ?? "US",
        language: r.language ?? "en",
        optInWhatsapp: r.opt_in_whatsapp,
        optInSms: r.opt_in_sms,
        optInEmail: r.opt_in_email,
        hasWhatsapp: r.has_whatsapp ?? false,
        membership,
        createdAt: r.created_at,
        lastSeenAt: r.last_seen_at ?? r.created_at,
      })
    }
  }

  await seedNumberVerification(prisma, workspaceId, ownerId, qrAccountId, contacts, rand)
  const segmentIds = await seedSegments(prisma, workspaceId, contacts, tagIds, rand)

  return { contacts, tagIds, segmentIds }
}

/**
 * One completed bulk verification run over the whole contact list. The batch
 * counters are derived from the rows it produced — `processed` equals the
 * number of checks, and valid + invalid + skipped equals `total` — so the
 * progress bar on the batch adds up.
 */
async function seedNumberVerification(
  prisma: PrismaClient,
  workspaceId: number,
  ownerId: number,
  channelAccountId: number,
  contacts: DemoContact[],
  rand: Rand
): Promise<void> {
  const existing = await prisma.whatsappNumberCheckBatch.count({ where: { workspace_id: workspaceId } })
  if (existing > 0) return

  const startedAt = dayStart(31)
  startedAt.setHours(10, 4, 0, 0)

  const withPhone = contacts.filter((c) => c.phone)
  const skipped = contacts.length - withPhone.length
  const batch = await prisma.whatsappNumberCheckBatch.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      channel_account_id: channelAccountId,
      source: "contacts",
      source_ref: "all-contacts",
      status: "completed",
      total: contacts.length,
      processed: 0,
      valid_count: 0,
      invalid_count: 0,
      skipped_count: skipped,
      created_by: ownerId,
      started_at: startedAt,
      created_at: startedAt,
    },
  })

  let valid = 0
  let invalid = 0
  const checks: Prisma.WhatsappNumberCheckCreateManyInput[] = []
  const updates: { id: number; jid: string | null; hasWhatsapp: boolean }[] = []

  for (const [i, contact] of withPhone.entries()) {
    // Contacts who opted in over WhatsApp are near-certain to be on it; the
    // rest are a coin-flip weighted to "yes", which is what a real run returns.
    const isValid = contact.optInWhatsapp ? rand.bool(0.97) : rand.bool(0.62)
    const jid = isValid ? `${contact.phone.replace(/\D/g, "")}@s.whatsapp.net` : null
    const checkedAt = new Date(startedAt.getTime() + i * 1200)
    if (isValid) valid++
    else invalid++
    contact.hasWhatsapp = isValid
    checks.push({
      workspace_id: workspaceId,
      batch_id: batch.id,
      phone_e164: contact.phone,
      result: isValid ? "valid" : "invalid",
      wa_jid: jid,
      business: isValid && rand.bool(0.08),
      contact_id: contact.id,
      checked_at: checkedAt,
    })
    updates.push({ id: contact.id, jid, hasWhatsapp: isValid })
  }

  await prisma.whatsappNumberCheck.createMany({ data: checks, skipDuplicates: true })
  for (const u of updates) {
    await prisma.contact.update({
      where: { id: u.id },
      data: {
        has_whatsapp: u.hasWhatsapp,
        whatsapp_jid: u.jid,
        whatsapp_checked_at: startedAt,
      },
    })
  }

  const finishedAt = new Date(startedAt.getTime() + withPhone.length * 1200)
  await prisma.whatsappNumberCheckBatch.update({
    where: { id: batch.id },
    data: {
      processed: withPhone.length,
      valid_count: valid,
      invalid_count: invalid,
      finished_at: finishedAt,
    },
  })
}

async function seedSegments(
  prisma: PrismaClient,
  workspaceId: number,
  contacts: DemoContact[],
  tagIds: Record<string, number>,
  rand: Rand
): Promise<Record<string, number>> {
  const ids: Record<string, number> = {}

  // ── Static: materialised from the tag pivot, count = pivot rows ───────────
  const statics: { name: string; tag: string }[] = [
    { name: "VIP customers", tag: "VIP" },
    { name: "Gold & Platinum members", tag: "Gold member" },
    { name: "Newsletter subscribers", tag: "Newsletter" },
  ]
  for (const spec of statics) {
    let segment = await prisma.segment.findFirst({
      where: { workspace_id: workspaceId, name: spec.name },
    })
    if (!segment) {
      segment = await prisma.segment.create({
        data: {
          workspace_id: workspaceId,
          name: spec.name,
          type: "static",
          contact_count: 0,
          created_at: dayStart(rand.int(40, 90)),
        },
      })
      const tagFilter =
        spec.name === "Gold & Platinum members"
          ? [tagIds["Gold member"], tagIds["Platinum member"]]
          : [tagIds[spec.tag]]
      const members = await prisma.contactTagPivot.findMany({
        where: { tag_id: { in: tagFilter } },
        select: { contact_id: true },
      })
      const unique = [...new Set(members.map((m) => m.contact_id))]
      await prisma.segmentContact.createMany({
        data: unique.map((cid) => ({ segment_id: segment!.id, contact_id: cid })),
        skipDuplicates: true,
      })
      await prisma.segment.update({
        where: { id: segment.id },
        data: { contact_count: unique.length },
      })
    }
    ids[spec.name] = segment.id
  }

  // ── Dynamic: materialised through the app's own rule compiler ────────────
  const dynamics: { name: string; rules: Prisma.InputJsonValue }[] = [
    {
      name: "WhatsApp opt-in (US)",
      rules: {
        combinator: "AND",
        conditions: [
          { field: "opt_in_whatsapp", operator: "=", value: "1" },
          { field: "country", operator: "=", value: "US" },
        ],
      },
    },
    {
      name: "Joined in the last 30 days",
      rules: {
        combinator: "AND",
        conditions: [
          { field: "created_at", operator: ">=", value: dayStart(30).toISOString() },
        ],
      },
    },
    {
      name: "Email reachable, no WhatsApp",
      rules: {
        combinator: "AND",
        conditions: [
          { field: "opt_in_email", operator: "=", value: "1" },
          { field: "opt_in_whatsapp", operator: "=", value: "0" },
        ],
      },
    },
    {
      name: "European guests",
      rules: {
        combinator: "OR",
        conditions: [
          { field: "country", operator: "=", value: "GB" },
          { field: "country", operator: "=", value: "DE" },
          { field: "country", operator: "=", value: "FR" },
        ],
      },
    },
  ]

  for (const spec of dynamics) {
    let segment = await prisma.segment.findFirst({
      where: { workspace_id: workspaceId, name: spec.name },
    })
    if (!segment) {
      segment = await prisma.segment.create({
        data: {
          workspace_id: workspaceId,
          name: spec.name,
          type: "dynamic",
          rules_json: spec.rules,
          contact_count: 0,
          created_at: dayStart(rand.int(10, 70)),
        },
      })
      const where = buildDynamicWhere(workspaceId, spec.rules as never)
      const matches = await prisma.contact.findMany({ where, select: { id: true } })
      await prisma.segmentContact.createMany({
        data: matches.map((m) => ({ segment_id: segment!.id, contact_id: m.id })),
        skipDuplicates: true,
      })
      await prisma.segment.update({
        where: { id: segment.id },
        data: { contact_count: matches.length },
      })
    }
    ids[spec.name] = segment.id
  }

  void contacts
  return ids
}
