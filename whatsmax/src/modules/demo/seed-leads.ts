import type { Prisma, PrismaClient } from "@prisma/client"
import { scoreLead, effectiveWeights, effectiveThresholds } from "@/modules/leads/services/lead-scorer"
import { activityAt, dayStart, fakeId, type Rand } from "./support"

/**
 * Lead generation: five Google-Places scrape jobs over the Bay Area wellness
 * market, the 72 businesses they returned, the Kanban pipeline they sit in and
 * their follow-up history.
 *
 * Scores are NOT invented — every lead is put through the app's own
 * `scoreLead()` with this workspace's weights, and the score, band and
 * breakdown are stored exactly as the scorer returned them. Re-running
 * "Rescore" in the UI produces identical numbers.
 */

interface ScrapeSpec {
  keyword: string
  location: string
  city: string
  radius: number
  daysAgo: number
  /** Business name fragments the scrape returned. */
  businesses: [name: string, category: string][]
}

const SCRAPES: ScrapeSpec[] = [
  {
    keyword: "yoga studio",
    location: "San Francisco, CA",
    city: "San Francisco",
    radius: 5000,
    daysAgo: 74,
    businesses: [
      ["Ocean Breath Yoga", "Yoga studio"],
      ["Sutter Street Yoga Collective", "Yoga studio"],
      ["Golden Gate Vinyasa", "Yoga studio"],
      ["Presidio Flow Studio", "Yoga studio"],
      ["Mission Mat Room", "Yoga studio"],
      ["Nob Hill Hot Yoga", "Yoga studio"],
      ["Marina Breathwork Loft", "Yoga studio"],
      ["Bay Light Yoga", "Yoga studio"],
      ["Inner Sunset Ashtanga", "Yoga studio"],
      ["Potrero Slow Flow", "Yoga studio"],
      ["Castro Community Yoga", "Yoga studio"],
      ["Embarcadero Rooftop Yoga", "Yoga studio"],
    ],
  },
  {
    keyword: "day spa",
    location: "Oakland, CA",
    city: "Oakland",
    radius: 8000,
    daysAgo: 58,
    businesses: [
      ["Lake Merritt Day Spa", "Day spa"],
      ["Rockridge Retreat", "Day spa"],
      ["Temescal Steam & Soak", "Day spa"],
      ["Jack London Wellness House", "Day spa"],
      ["Piedmont Avenue Spa", "Day spa"],
      ["Grand Lake Hammam", "Day spa"],
      ["Uptown Oakland Bathhouse", "Day spa"],
      ["Adams Point Skin Studio", "Day spa"],
      ["Fruitvale Herbal Spa", "Medical spa"],
      ["Montclair Village Spa", "Day spa"],
      ["Dimond District Float Co.", "Float spa"],
      ["Emeryville Salt Room", "Wellness centre"],
      ["Broadway Thermal Baths", "Day spa"],
      ["Claremont Hills Spa", "Day spa"],
    ],
  },
  {
    keyword: "massage therapist",
    location: "Berkeley, CA",
    city: "Berkeley",
    radius: 6000,
    daysAgo: 41,
    businesses: [
      ["Telegraph Avenue Bodywork", "Massage therapist"],
      ["Elmwood Sports Massage", "Massage therapist"],
      ["North Berkeley Myofascial", "Massage therapist"],
      ["Gourmet Ghetto Massage Room", "Massage therapist"],
      ["Shattuck Deep Tissue Clinic", "Massage therapist"],
      ["Solano Avenue Thai Massage", "Massage therapist"],
      ["Berkeley Hills Craniosacral", "Massage therapist"],
      ["Fourth Street Recovery Rooms", "Sports massage"],
      ["Ashby Prenatal Massage", "Massage therapist"],
      ["West Berkeley Shiatsu", "Massage therapist"],
      ["Ohlone Park Reflexology", "Massage therapist"],
      ["Campus Sports Therapy", "Sports massage"],
    ],
  },
  {
    keyword: "wellness centre",
    location: "Palo Alto, CA",
    city: "Palo Alto",
    radius: 10000,
    daysAgo: 22,
    businesses: [
      ["University Avenue Wellness", "Wellness centre"],
      ["Stanford Recovery Lab", "Wellness centre"],
      ["Midtown Acupuncture & Spa", "Acupuncture clinic"],
      ["El Camino Cryo & Sauna", "Wellness centre"],
      ["Professorville Pilates", "Pilates studio"],
      ["California Avenue Skin Lab", "Medical spa"],
      ["Baylands Breath Studio", "Wellness centre"],
      ["Crescent Park Longevity Club", "Wellness centre"],
      ["Downtown Infrared Rooms", "Wellness centre"],
      ["Barron Park Herbal Clinic", "Acupuncture clinic"],
    ],
  },
  {
    keyword: "beauty salon",
    location: "San Jose, CA",
    city: "San Jose",
    radius: 12000,
    daysAgo: 6,
    businesses: [
      ["Santana Row Beauty Bar", "Beauty salon"],
      ["Willow Glen Skin Studio", "Beauty salon"],
      ["Japantown Facial House", "Beauty salon"],
      ["Rose Garden Lash & Brow", "Beauty salon"],
      ["Almaden Glow Studio", "Beauty salon"],
      ["Downtown San Jose Nail Spa", "Nail salon"],
      ["Naglee Park Hair & Skin", "Beauty salon"],
      ["Alum Rock Beauty Lounge", "Beauty salon"],
      ["Berryessa Brow Studio", "Beauty salon"],
      ["Cambrian Park Med Aesthetics", "Medical spa"],
      ["Evergreen Wax & Skin", "Beauty salon"],
      ["Blossom Hill Beauty Rooms", "Beauty salon"],
      ["Midtown San Jose Glow Lab", "Beauty salon"],
      ["Willow Street Barber & Spa", "Beauty salon"],
    ],
  },
]

const CITY_COORDS: Record<string, [number, number]> = {
  "San Francisco": [37.7749, -122.4194],
  Oakland: [37.8044, -122.2712],
  Berkeley: [37.8715, -122.273],
  "Palo Alto": [37.4419, -122.143],
  "San Jose": [37.3382, -121.8863],
}

const STREETS = [
  "Market St", "Broadway", "Telegraph Ave", "University Ave", "Mission St",
  "Shattuck Ave", "Santana Row", "Polk St", "Grand Ave", "El Camino Real",
]

const CALL_NOTES = [
  "Owner was with a client, asked me to call back Thursday morning.",
  "Spoke to the manager — they already use a booking tool but hate the reminders.",
  "Interested in the no-show recovery flow specifically. Sending the case study.",
  "Not the decision maker. Owner is back from leave next week.",
  "Said their WhatsApp is handled by the receptionist on a personal phone. Good fit.",
  "Happy with what they have. Asked us to check back after the new year.",
]

const STAGE_DEFS = [
  { name: "New", color: "neutral", is_won: false, is_lost: false },
  { name: "Contacted", color: "blue", is_won: false, is_lost: false },
  { name: "Qualified", color: "violet", is_won: false, is_lost: false },
  { name: "Proposal sent", color: "amber", is_won: false, is_lost: false },
  { name: "Won", color: "emerald", is_won: true, is_lost: false },
  { name: "Lost", color: "coral", is_won: false, is_lost: true },
] as const

export async function seedLeads(
  prisma: PrismaClient,
  workspaceId: number,
  agents: { id: number; name: string }[],
  rand: Rand
): Promise<void> {
  if ((await prisma.lead.count({ where: { workspace_id: workspaceId } })) > 0) return

  // Per-workspace scoring config, left on the shipped defaults so the numbers
  // below match what a fresh workspace would compute.
  await prisma.leadScoringConfig.upsert({
    where: { workspace_id: workspaceId },
    create: {
      workspace_id: workspaceId,
      weights: { has_phone: 35, rating: 25, review_volume: 25, has_website: 15 },
      thresholds: { hot: 70, warm: 40 },
    },
    update: {},
  })
  const settings = {
    weights: effectiveWeights({ has_phone: 35, rating: 25, review_volume: 25, has_website: 15 }),
    thresholds: effectiveThresholds({ hot: 70, warm: 40 }),
  }

  const stages: { id: number; name: string; isWon: boolean; isLost: boolean }[] = []
  for (const [position, def] of STAGE_DEFS.entries()) {
    const row = await prisma.leadPipelineStage.create({
      data: {
        workspace_id: workspaceId,
        name: def.name,
        color: def.color,
        position,
        is_won: def.is_won,
        is_lost: def.is_lost,
      },
      select: { id: true },
    })
    stages.push({ id: row.id, name: def.name, isWon: def.is_won, isLost: def.is_lost })
  }

  // Leads pile up in the early stages — a pipeline where everything is "Won"
  // is a pipeline nobody believes.
  const stageMix = [
    [0, 30],
    [1, 24],
    [2, 18],
    [3, 12],
    [4, 8],
    [5, 8],
  ] as const

  // Leads get their own fictional area codes so they can never collide with a
  // contact's number (each block holds 100 of 555-01xx).
  const LEAD_AREA_CODES = [925, 707] as const
  let phoneSeq = 0
  const positionCursor: Record<number, number> = {}

  for (const scrape of SCRAPES) {
    const startedAt = dayStart(scrape.daysAgo)
    startedAt.setHours(9, 30, 0, 0)
    const job = await prisma.leadScrapeJob.create({
      data: {
        workspace_id: workspaceId,
        keyword: scrape.keyword,
        location: scrape.location,
        radius_meters: scrape.radius,
        status: "done",
        leads_found: scrape.businesses.length,
        started_at: startedAt,
        completed_at: new Date(startedAt.getTime() + scrape.businesses.length * 2400),
        created_at: startedAt,
      },
      select: { id: true },
    })
    void job

    const [baseLat, baseLng] = CITY_COORDS[scrape.city]

    for (const [name, category] of scrape.businesses) {
      // Not every business on Google lists a phone or a website — that spread
      // is exactly what the scorer is for.
      const hasPhone = rand.bool(0.88)
      const hasWebsite = rand.bool(0.72)
      const rating = rand.bool(0.92) ? rand.float(3.2, 5, 1) : 0
      const reviewCount = rating > 0 ? rand.int(3, 480) : 0
      const phone = hasPhone
        ? `+1${LEAD_AREA_CODES[Math.floor(phoneSeq / 100) % LEAD_AREA_CODES.length]}555${String(100 + (phoneSeq++ % 100)).padStart(4, "0")}`
        : null
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "")
      const website = hasWebsite ? `https://www.${slug}.com` : null

      const scored = scoreLead(
        { phone, website, rating: rating || null, review_count: reviewCount },
        settings
      )

      const stageIndex = rand.weighted(stageMix)
      const stage = stages[stageIndex]
      positionCursor[stage.id] = (positionCursor[stage.id] ?? 0) + 1

      const createdAt = activityAt(rand, scrape.daysAgo)
      const stageChangedAt =
        stageIndex === 0 ? createdAt : activityAt(rand, Math.max(0, scrape.daysAgo - rand.int(1, 20)))

      const lead = await prisma.lead.create({
        data: {
          workspace_id: workspaceId,
          stage_id: stage.id,
          board_position: positionCursor[stage.id],
          stage_changed_at: stageChangedAt,
          // Open leads get a follow-up date; closed ones don't.
          // A mix of upcoming and overdue follow-ups, so the board's "due"
          // filter has something on both sides of today.
          next_follow_up_at:
            stage.isWon || stage.isLost ? null : dayStart(rand.int(-9, 6)),
          last_activity_at: stageChangedAt,
          name,
          phone,
          email: hasWebsite ? `hello@${slug}.com` : null,
          website,
          address: `${rand.int(100, 2400)} ${rand.pick(STREETS)}`,
          city: scrape.city,
          country: "United States",
          lat: (baseLat + rand.float(-0.04, 0.04, 5)).toFixed(7),
          lng: (baseLng + rand.float(-0.05, 0.05, 5)).toFixed(7),
          category,
          rating: rating > 0 ? rating.toFixed(1) : null,
          review_count: reviewCount,
          score: scored.score,
          score_band: scored.band,
          score_breakdown: scored.breakdown as unknown as Prisma.InputJsonValue,
          scored_at: createdAt,
          google_place_id: `ChIJ${fakeId(rand, 22)}`,
          whatsapp_status: hasPhone ? (rand.bool(0.74) ? "valid" : "invalid") : "unknown",
          pushed_to_contacts: stage.isWon,
          created_at: createdAt,
        },
        select: { id: true },
      })

      // ── Timeline ────────────────────────────────────────────────────────
      const activities: Prisma.LeadActivityCreateManyInput[] = [
        {
          workspace_id: workspaceId,
          lead_id: lead.id,
          user_id: null,
          type: "created",
          body: `Imported from Google Places — "${scrape.keyword}" near ${scrape.location}.`,
          meta: { keyword: scrape.keyword, location: scrape.location } as never,
          occurred_at: createdAt,
          created_at: createdAt,
        },
        {
          workspace_id: workspaceId,
          lead_id: lead.id,
          user_id: null,
          type: "rescored",
          body: `Scored ${scored.score}/100 (${scored.band}).`,
          meta: { score: scored.score, band: scored.band, breakdown: scored.breakdown } as never,
          occurred_at: new Date(createdAt.getTime() + 30_000),
          created_at: new Date(createdAt.getTime() + 30_000),
        },
      ]

      if (stageIndex >= 1) {
        const owner = rand.pick(agents)
        const calledAt = new Date(createdAt.getTime() + rand.int(1, 6) * 24 * 60 * 60 * 1000)
        activities.push({
          workspace_id: workspaceId,
          lead_id: lead.id,
          user_id: owner.id,
          type: "call",
          body: rand.pick(CALL_NOTES),
          meta: {
            outcome: rand.pick(["answered", "voicemail", "no_answer", "interested"]),
          } as never,
          occurred_at: calledAt,
          created_at: calledAt,
        })
        activities.push({
          workspace_id: workspaceId,
          lead_id: lead.id,
          user_id: owner.id,
          type: "stage_changed",
          body: `Moved to ${stage.name}.`,
          meta: { from: "New", to: stage.name } as never,
          occurred_at: stageChangedAt,
          created_at: stageChangedAt,
        })
      }
      if (stageIndex >= 2) {
        activities.push({
          workspace_id: workspaceId,
          lead_id: lead.id,
          user_id: null,
          type: "qualified",
          body: `Qualified automatically — score ${scored.score} is above the hot threshold.`,
          meta: { score: scored.score, band: scored.band } as never,
          occurred_at: new Date(stageChangedAt.getTime() - 3600_000),
          created_at: new Date(stageChangedAt.getTime() - 3600_000),
        })
      }
      if (stageIndex === 3) {
        activities.push({
          workspace_id: workspaceId,
          lead_id: lead.id,
          user_id: rand.pick(agents).id,
          type: "email",
          body: "Sent the partner proposal — 12 months, referral split on treatments booked through us.",
          meta: { template: "partner_proposal" } as never,
          occurred_at: new Date(stageChangedAt.getTime() + 7200_000),
          created_at: new Date(stageChangedAt.getTime() + 7200_000),
        })
      }
      if (stage.isWon) {
        activities.push({
          workspace_id: workspaceId,
          lead_id: lead.id,
          user_id: null,
          type: "pushed_to_contacts",
          body: "Pushed to Contacts as a partner account.",
          meta: {} as never,
          occurred_at: new Date(stageChangedAt.getTime() + 60_000),
          created_at: new Date(stageChangedAt.getTime() + 60_000),
        })
      }
      if (stage.isLost) {
        activities.push({
          workspace_id: workspaceId,
          lead_id: lead.id,
          user_id: rand.pick(agents).id,
          type: "note",
          body: rand.pick([
            "Closed lost — they signed with a competitor last month.",
            "Closed lost — single therapist, no budget for tooling.",
            "Closed lost — no answer after four attempts across three weeks.",
          ]),
          meta: {} as never,
          occurred_at: stageChangedAt,
          created_at: stageChangedAt,
        })
      }

      await prisma.leadActivity.createMany({ data: activities })
      // last_activity_at is denormalised from the timeline (ActivityRecorder
      // keeps them in step), so it is taken from the rows just written.
      let lastActivityAt = createdAt
      for (const a of activities) {
        const at = a.occurred_at as Date
        if (at.getTime() > lastActivityAt.getTime()) lastActivityAt = at
      }
      await prisma.lead.update({
        where: { id: lead.id },
        data: { last_activity_at: lastActivityAt },
      })
    }
  }

  // One job that is still running and one that failed, so the jobs list shows
  // every state the UI can render.
  const runningAt = new Date(Date.now() - 6 * 60_000)
  await prisma.leadScrapeJob.create({
    data: {
      workspace_id: workspaceId,
      keyword: "pilates studio",
      location: "Marin County, CA",
      radius_meters: 15000,
      status: "running",
      leads_found: 4,
      started_at: runningAt,
      created_at: runningAt,
    },
  })
  const failedAt = dayStart(12)
  await prisma.leadScrapeJob.create({
    data: {
      workspace_id: workspaceId,
      keyword: "hotel spa",
      location: "Napa Valley, CA",
      radius_meters: 25000,
      status: "failed",
      leads_found: 0,
      error: "Google Places API returned OVER_QUERY_LIMIT — the daily quota for this key is exhausted.",
      started_at: failedAt,
      completed_at: new Date(failedAt.getTime() + 41_000),
      created_at: failedAt,
    },
  })
}
