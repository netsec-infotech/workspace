import { randomUUID } from "crypto"
import type { Lead, LeadPipelineStage, Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { maskFields } from "@/lib/demo"
import { trackUsage } from "@/lib/usage"
import { resolveGooglePlacesKey } from "@/modules/integrations/credential-resolver"
import { recordCreated, recordPushedToContacts } from "./activity-recorder"
import { firstStage, rescoreLead } from "./pipeline-manager"

/**
 * Leads module service. Mirrors app/Modules/Leads:
 *  - listLeads / listJobs (workspace-scoped reads)
 *  - pushToContacts (firstOrCreate a Contact by phone, mark the lead pushed)
 *  - createScrapeJob + runScrape — port of GooglePlacesScraper + ScrapeLeadsJob.
 *
 * The scraper resolves the system Google Places API key through the central
 * credential resolver and performs a live Text Search with next_page_token
 * pagination, enriching each place with a Place Details lookup for
 * phone/website. With no key configured the job FAILS with
 * "Google Places API key not configured." exactly like Laravel — it never
 * fabricates businesses.
 */

export interface ScrapeInput {
  keyword: string
  location: string
  radius_meters?: number
}

// ---- Google Places live scraper -------------------------------------------

const PLACES_TEXTSEARCH_URL =
  "https://maps.googleapis.com/maps/api/place/textsearch/json"
const PLACES_DETAILS_URL =
  "https://maps.googleapis.com/maps/api/place/details/json"
/** Http::timeout(15) in GooglePlacesScraper::http(). */
const HTTP_TIMEOUT_MS = 15_000
/** Text Search never returns more than 3 pages / 60 results. */
const MAX_PAGES = 3
/**
 * next_page_token is not valid the instant it is issued. Google gives no signal
 * other than INVALID_REQUEST, so poll with backoff instead of one fixed sleep.
 */
export const TOKEN_RETRY_DELAYS_MS = [2000, 3000, 5000]
/** Statuses that mean "no data", not "broken". */
const EMPTY_STATUSES = ["ZERO_RESULTS", "NOT_FOUND"]

export const PLACES_KEY_MISSING = "Google Places API key not configured."
export const SCRAPE_STOPPED =
  "Scrape job was stopped before it finished (timed out or the worker restarted)."

/** CredentialResolver::googlePlaces()?->apiKey() — `google_places` only. */
export async function resolveGooglePlacesApiKey(): Promise<string | null> {
  return resolveGooglePlacesKey()
}

/**
 * The key travels as a query parameter; any error text that embeds the request
 * URL would hand every tenant the install's shared Google key, because the
 * message is stored on the scrape job and shipped with the job list.
 * Mirrors GooglePlacesScraper::redactKey.
 */
export function redactKey(message: string, apiKey: string | null): string {
  let out = message
  if (apiKey) out = out.split(apiKey).join("[redacted]")
  // Belt and braces: a key from another source that never passed through apiKey.
  return out.replace(/([?&]key=)[^&\s"']+/gi, "$1[redacted]")
}

/** Human-readable failure for a non-OK Places status — GooglePlacesScraper::describe. */
export function describePlacesStatus(status: string, res: Record<string, unknown>): string {
  const detail = typeof res.error_message === "string" && res.error_message ? res.error_message : null
  let hint: string
  switch (status) {
    case "REQUEST_DENIED":
      hint =
        "Google rejected the API key (check the key, its referrer/IP restrictions, and that Places API + billing are enabled)."
      break
    case "OVER_QUERY_LIMIT":
      hint = "Google Places quota exceeded or billing not enabled for this key."
      break
    case "INVALID_REQUEST":
      hint = "Google rejected the request parameters."
      break
    default:
      hint = `Google Places returned status ${status}.`
  }
  return detail ? `${hint} Google said: ${detail}` : hint
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * GET + JSON with Laravel's `retry(2, 500)->throw()` semantics: one retry after
 * 500 ms on a network error / non-2xx, then throw. Error text never carries the
 * URL (and so never the key).
 */
async function fetchJson(
  url: string,
  params: Record<string, string>
): Promise<Record<string, unknown>> {
  const qs = new URLSearchParams(params).toString()
  let lastError: Error = new Error("Google Places request failed.")
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await sleep(500)
    try {
      const res = await fetch(`${url}?${qs}`, { signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) })
      if (!res.ok) {
        lastError = new Error(`Google Places request failed with HTTP ${res.status}.`)
        continue
      }
      const body = (await res.json()) as unknown
      if (!body || typeof body !== "object") {
        lastError = new Error("Google Places returned an unreadable response.")
        continue
      }
      return body as Record<string, unknown>
    } catch (err) {
      const name = err instanceof Error ? err.name : ""
      lastError =
        name === "TimeoutError" || name === "AbortError"
          ? new Error("Google Places request timed out.")
          : new Error(
              `Google Places request failed: ${err instanceof Error ? err.message : "network error"}`
            )
    }
  }
  throw lastError
}

/**
 * Text Search request. Google answers HTTP 200 for its own errors, so the
 * body's `status` is the only real signal — without this an expired key or
 * exhausted quota looks exactly like a search with no matches.
 *
 * Paged requests tolerate INVALID_REQUEST while the token settles.
 * Mirrors GooglePlacesScraper::places.
 */
async function placesSearch(
  params: Record<string, string>,
  isPagedRequest: boolean
): Promise<Record<string, unknown>> {
  const attempts: (number | null)[] = isPagedRequest ? TOKEN_RETRY_DELAYS_MS : [null]

  for (let i = 0; i < attempts.length; i++) {
    const delay = attempts[i]
    if (delay !== null) await sleep(delay)

    const res = await fetchJson(PLACES_TEXTSEARCH_URL, params)
    const status = typeof res.status === "string" && res.status ? res.status : "UNKNOWN"

    if (status === "OK") return res
    if (EMPTY_STATUSES.includes(status)) return {}

    // Token may still be settling; retry until the delays run out.
    if (status === "INVALID_REQUEST" && isPagedRequest && i < attempts.length - 1) continue

    throw new Error(describePlacesStatus(status, res))
  }
  return {}
}

/**
 * Details supplies the phone number. One failure must not sink the run — a lead
 * without a phone still beats no lead. Mirrors GooglePlacesScraper::details.
 */
async function placeDetails(placeId: string, apiKey: string): Promise<Record<string, unknown>> {
  try {
    const res = await fetchJson(PLACES_DETAILS_URL, {
      place_id: placeId,
      fields: "formatted_phone_number,international_phone_number,website,url",
      key: apiKey,
    })
    if (res.status !== "OK") {
      console.warn(
        `[leads] details lookup failed for ${placeId}: ${String(res.status ?? "UNKNOWN")}`
      )
      return {}
    }
    return (res.result as Record<string, unknown> | undefined) ?? {}
  } catch (err) {
    console.warn(
      `[leads] details lookup errored for ${placeId}: ${redactKey(
        err instanceof Error ? err.message : String(err),
        apiKey
      )}`
    )
    return {}
  }
}

interface PlaceResult {
  place_id?: string
  name?: string
  formatted_address?: string
  types?: string[]
  rating?: number
  user_ratings_total?: number
  geometry?: { location?: { lat?: number; lng?: number } }
}

/** Derive a coarse country label from a formatted address (last comma part). */
function countryFromAddress(address: string | undefined): string | null {
  if (!address) return null
  const parts = address.split(",").map((p) => p.trim()).filter(Boolean)
  return parts.length ? parts[parts.length - 1].slice(0, 64) : null
}

/**
 * Upsert one scraped lead, keyed on (workspace, google_place_id) so two tenants
 * scraping the same city each keep their own copy.
 *
 * Only a brand-new lead is filed into the first stage and gets a "created"
 * timeline entry — re-scraping a query must not yank a lead a salesperson has
 * already moved back to column one. Rescoring happens either way, because a
 * re-scrape can bring a new rating or phone number.
 *
 * @returns 1 if the lead is new to this workspace, else 0 (wasRecentlyCreated).
 */
async function upsertScrapedLead(
  workspaceId: number,
  googlePlaceId: string,
  data: Omit<Prisma.LeadUncheckedCreateInput, "workspace_id" | "google_place_id">,
  stage: LeadPipelineStage | null
): Promise<number> {
  const existing = await prisma.lead.findUnique({
    where: {
      workspace_id_google_place_id: { workspace_id: workspaceId, google_place_id: googlePlaceId },
    },
  })

  let lead: Lead
  if (existing) {
    lead = await prisma.lead.update({ where: { id: existing.id }, data })
  } else {
    let placement: Partial<Prisma.LeadUncheckedCreateInput> = {}
    if (stage) {
      const max = await prisma.lead.aggregate({
        where: { workspace_id: workspaceId, stage_id: stage.id },
        _max: { board_position: true },
      })
      placement = {
        stage_id: stage.id,
        stage_changed_at: new Date(),
        board_position: (max._max.board_position ?? -1) + 1,
      }
    }

    lead = await prisma.lead.create({
      data: {
        ...data,
        ...placement,
        workspace_id: workspaceId,
        google_place_id: googlePlaceId,
      },
    })
    await recordCreated(lead, "google_places")
  }

  await rescoreLead(lead)
  return existing ? 0 : 1
}

/** @returns 1 if the lead is new to this workspace, else 0. */
async function upsertPlace(
  workspaceId: number,
  place: PlaceResult,
  apiKey: string,
  stage: LeadPipelineStage | null
): Promise<number> {
  const placeId = place.place_id
  if (!placeId) return 0

  const details = await placeDetails(placeId, apiKey)

  const geometry = place.geometry?.location ?? {}
  const phone =
    (details.international_phone_number as string | undefined) ??
    (details.formatted_phone_number as string | undefined) ??
    null
  const website = (details.website as string | undefined) ?? null
  const address = place.formatted_address ?? null
  const category = (place.types ?? []).slice(0, 3).join(", ") || null
  const lat = geometry.lat ?? null
  const lng = geometry.lng ?? null

  const data = {
    name: place.name ?? null,
    phone,
    website,
    address,
    category,
    country: countryFromAddress(address ?? undefined),
    lat: lat as number | null,
    lng: lng as number | null,
    rating: place.rating ?? null,
    review_count: place.user_ratings_total ?? 0,
  }

  return upsertScrapedLead(workspaceId, placeId, data, stage)
}

/**
 * Create a pending scrape job row. The route enqueues it on the leads queue;
 * the worker calls runScrape(jobId).
 */
export async function createScrapeJob(workspaceId: number, input: ScrapeInput) {
  return prisma.leadScrapeJob.create({
    data: {
      workspace_id: workspaceId,
      keyword: input.keyword,
      location: input.location,
      radius_meters: input.radius_meters ?? 5000,
      status: "pending",
    },
  })
}

/**
 * Execute a scrape job end-to-end — port of GooglePlacesScraper::run +
 * ScrapeLeadsJob::handle. `leads_found` counts every place seen; `lead_credits`
 * is billed only for leads NEW to the workspace, so re-scraping the same query
 * does not burn credits twice. A mid-run failure still records what was seen
 * and bills the leads already written — they are real and still owed.
 */
export async function runScrape(jobId: number) {
  const job = await prisma.leadScrapeJob.findUnique({ where: { id: jobId } })
  if (!job || job.status === "done") return job

  await prisma.leadScrapeJob.update({
    where: { id: jobId },
    data: { status: "running", started_at: new Date() },
  })

  let created = 0
  let seen = 0
  // Hoisted so the catch can strip it out of the error text.
  let apiKey: string | null = null

  try {
    apiKey = await resolveGooglePlacesApiKey()
    if (!apiKey) throw new Error(PLACES_KEY_MISSING)

    const query = `${job.keyword} in ${job.location}`
    let pageToken: string | null = null
    let page = 0

    // Resolved once per run: stagesFor() both queries and back-fills, so calling
    // it per place would repeat the seed/adopt work for every result.
    const stage = await firstStage(job.workspace_id)

    do {
      const params: Record<string, string> = { query, key: apiKey }
      if (pageToken) params.pagetoken = pageToken

      const res = await placesSearch(params, pageToken !== null)
      const places = (res.results ?? []) as PlaceResult[]

      for (const place of places) {
        seen++
        created += await upsertPlace(job.workspace_id, place, apiKey, stage)
      }

      pageToken = (res.next_page_token as string | undefined) ?? null
      page++
    } while (pageToken && page < MAX_PAGES)

    const updated = await prisma.leadScrapeJob.update({
      where: { id: jobId },
      data: { status: "done", leads_found: seen, error: null, completed_at: new Date() },
    })

    if (created > 0) await trackUsage(job.workspace_id, "lead_credits", created)
    return updated
  } catch (err) {
    const message = redactKey(err instanceof Error ? err.message : "Scrape failed.", apiKey)
    console.error(`[leads] scrape job ${jobId} failed: ${message}`)

    const updated = await prisma.leadScrapeJob.update({
      where: { id: jobId },
      data: { status: "failed", leads_found: seen, error: message, completed_at: new Date() },
    })

    // Leads written before the failure are real and still owed.
    if (created > 0) await trackUsage(job.workspace_id, "lead_credits", created)
    return updated
  }
}

/**
 * ScrapeLeadsJob::failed — runScrape catches its own errors, so this only fires
 * when the worker kills the job from the outside (stall, crash, restart).
 * Without it the row stays "running" forever and the UI shows a scrape that
 * never ends.
 */
export async function markScrapeFailed(jobId: number, reason?: string | null) {
  if (!Number.isInteger(jobId) || jobId <= 0) return
  const job = await prisma.leadScrapeJob.findUnique({ where: { id: jobId } })
  if (!job || job.status === "done" || job.status === "failed") return
  await prisma.leadScrapeJob.update({
    where: { id: jobId },
    data: {
      status: "failed",
      error: redactKey(reason || SCRAPE_STOPPED, null),
      completed_at: new Date(),
    },
  })
}

// ---- Demo masking ----------------------------------------------------------

/**
 * Lead::demoMask / LeadActivity::demoMask. Laravel masks in the model so every
 * output is masked; the port has no model layer, so every serialiser (RSC pages
 * AND the JSON GET routes) must pass through these. No-ops outside demo mode.
 */
export function maskLead<T extends Record<string, unknown>>(lead: T): T {
  return maskFields(lead, {
    name: "name",
    phone: "phone",
    email: "email",
    // 'redact' → six dots for any set value; 'null' → dropped (Demo::maskValue).
    website: "redact",
    address: "redact",
    lat: "null",
    lng: "null",
  })
}

export function maskLeadActivity<T extends Record<string, unknown>>(activity: T): T {
  return maskFields(activity, { body: "text" })
}

// ---- Reads -----------------------------------------------------------------

export interface ListLeadsParams {
  search?: string
  page?: number
  perPage?: number
}

export async function listLeads(workspaceId: number, params: ListLeadsParams) {
  const page = Math.max(1, params.page ?? 1)
  const perPage = Math.min(100, Math.max(1, params.perPage ?? 50))

  const where: Prisma.LeadWhereInput = { workspace_id: workspaceId }
  if (params.search) {
    where.OR = [
      { name: { contains: params.search } },
      { phone: { contains: params.search } },
      { email: { contains: params.search } },
      { category: { contains: params.search } },
      { city: { contains: params.search } },
      { address: { contains: params.search } },
    ]
  }

  const [total, data] = await Promise.all([
    prisma.lead.count({ where }),
    prisma.lead.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  return { data, total, page, perPage, lastPage: Math.max(1, Math.ceil(total / perPage)) }
}

export async function listJobs(workspaceId: number, limit = 10) {
  return prisma.leadScrapeJob.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { id: "desc" },
    take: limit,
  })
}

// ---- Mutations -------------------------------------------------------------

/** "+1 212-555-0100" → "+12125550100". Non-international formats are left alone. */
export function normalizeLeadPhone(phone: string | null | undefined): string | null {
  const raw = (phone ?? "").trim()
  if (!raw) return null
  if (raw.startsWith("+")) {
    const digits = raw.replace(/\D/g, "")
    return digits ? `+${digits}` : null
  }
  return raw.slice(0, 20)
}

/** explode(' ', $name, 2) — first word, then the rest. */
export function splitLeadName(name: string | null | undefined): [string | null, string | null] {
  const trimmed = (name ?? "").trim()
  if (!trimmed) return [null, null]
  const idx = trimmed.search(/\s/)
  if (idx === -1) return [trimmed.slice(0, 128), null]
  return [trimmed.slice(0, idx).slice(0, 128), trimmed.slice(idx).trim().slice(0, 128) || null]
}

/**
 * Push leads (by id) to contacts — mirrors LeadController::pushToContacts.
 *
 * `Contact::firstOrCreate` semantics: a contact already matched by phone is
 * left UNTOUCHED (its name, email and source are the tenant's data, not ours)
 * apart from gaining `lead_id` when it has none. Already-pushed leads are
 * skipped, so a bulk re-push writes no duplicate timeline rows. Like Laravel's
 * firstOrCreate path, no contact.created event is fired.
 *
 * The contact carries lead_id back to the lead: pipeline automations act on
 * contacts, so a lead without that link cannot drive one.
 */
export async function pushToContacts(
  workspaceId: number,
  ids: number[],
  userId: number | null = null
) {
  const leads = await prisma.lead.findMany({
    where: { workspace_id: workspaceId, id: { in: ids }, pushed_to_contacts: false },
  })

  let pushed = 0
  let skipped = 0
  for (const lead of leads) {
    if (!lead.phone && !lead.email) {
      skipped++
      continue
    }

    const phone = normalizeLeadPhone(lead.phone)
    const email = lead.email?.trim().toLowerCase() || null
    const [first, last] = splitLeadName(lead.name)

    let contact = phone
      ? await prisma.contact.findFirst({
          where: {
            workspace_id: workspaceId,
            phone_e164: { in: [...new Set([phone, (lead.phone ?? "").trim().slice(0, 20)])] },
          },
        })
      : email
        ? await prisma.contact.findFirst({ where: { workspace_id: workspaceId, email } })
        : null

    if (!contact) {
      if (!phone && !email) {
        skipped++
        continue
      }
      try {
        contact = await prisma.contact.create({
          data: {
            uuid: randomUUID(),
            workspace_id: workspaceId,
            phone_e164: phone,
            email,
            first_name: first,
            last_name: last,
            source: "lead_scraper",
            lead_id: lead.id,
          },
        })
      } catch (err) {
        // Lost a race on (workspace_id, phone_e164): take the winner's row.
        if ((err as { code?: string }).code !== "P2002" || !phone) throw err
        contact = await prisma.contact.findFirst({
          where: { workspace_id: workspaceId, phone_e164: phone },
        })
        if (!contact) throw err
      }
    } else {
      // An existing contact predates this lead and so has no lead_id. A
      // soft-deleted match is restored (the unique index would otherwise make
      // the push impossible); nothing else on the row is touched.
      const patch: Prisma.ContactUncheckedUpdateInput = {}
      if (!contact.lead_id) patch.lead_id = lead.id
      if (contact.deleted_at) patch.deleted_at = null
      if (Object.keys(patch).length > 0) {
        contact = await prisma.contact.update({ where: { id: contact.id }, data: patch })
      }
    }

    // Claim the lead atomically so two concurrent pushes record one activity.
    const claimed = await prisma.lead.updateMany({
      where: { id: lead.id, workspace_id: workspaceId, pushed_to_contacts: false },
      data: { pushed_to_contacts: true },
    })
    if (claimed.count === 0) continue

    await recordPushedToContacts(lead, contact.id, userId)
    pushed++
  }

  return { pushed, skipped, already_pushed: Math.max(0, ids.length - leads.length) }
}
