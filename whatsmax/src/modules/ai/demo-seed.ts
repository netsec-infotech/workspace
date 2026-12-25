import type { Prisma, PrismaClient } from "@prisma/client"
import { randomUUID } from "crypto"

/**
 * AI demo data for the SpaGreen workspace — port of DemoSeeder::seedAi()
 * (knowledge base + 4 indexed text documents with chunks, the "Aria" chatbot
 * and 44 AiRun rows). No `@/` imports, so `prisma/seed.ts` (run by tsx) can
 * import it directly. Idempotent — each block is skipped when it already
 * exists.
 *
 * Deviation: the Laravel seeder also stores placeholder provider keys
 * (`sk-demo-placeholder`). Those would make every demo LLM/embedding call fail
 * against the real APIs, so provider configs are left for the user to add.
 */

const KB_NAME = "SpaGreen Services & Policies"
const BOT_NAME = "Aria — SpaGreen Concierge"
const SECOND_BOT_NAME = "Bloom — Shop & Orders"

const DOCS: [string, string][] = [
  [
    "Treatment Menu & Descriptions",
    "SpaGreen Wellness offers a curated menu of massage, facial and body treatments.\n\nMassages: Swedish (60 min, $95) for relaxation; Deep Tissue (60 min, $120) for muscle tension; Hot Stone (75 min, $140) using heated basalt stones.\n\nFacials: Signature Glow Facial (60 min, $115); Hot Stone Facial (75 min, $135); Anti-Ageing Collagen Facial (90 min, $175).\n\nRituals: Aromatherapy Ritual (90 min, $160); Couples Aromatherapy (90 min, $300 for two).\n\nPackages: Bridal Glow Package from $290 per person; Corporate Wellness afternoons by quote.",
  ],
  [
    "Membership & Pricing",
    "SpaGreen offers three memberships.\n\nSilver ($49/mo): 10% off all treatments and products, priority booking.\n\nGold ($79/mo): one 60-minute treatment included monthly, 15% off everything, free birthday add-on.\n\nPlatinum ($129/mo): two treatments included monthly, 20% off, complimentary refreshments, guest passes.\n\nMemberships can be paused once per year and cancelled any time with 30 days notice.",
  ],
  [
    "Booking & Cancellation Policy",
    "Appointments can be booked online at spagreen.net/book, via WhatsApp, or by phone.\n\nWe ask for 24 hours notice to change or cancel an appointment. Cancellations within 24 hours are charged 50% of the treatment price. No-shows are charged in full.\n\nPlease arrive 10 minutes early to enjoy our relaxation lounge. Late arrivals may have their treatment shortened to respect the next guest.",
  ],
  [
    "Therapist Profiles & Specialisms",
    "Priya Nair — 9 years, deep tissue and sports recovery. Certified in prenatal massage. Works Tuesday to Saturday.\n\nDaniel Okafor — 6 years, Swedish, hot stone and aromatherapy. Speaks English and French. Works Monday, Wednesday, Friday and Sunday.\n\nMaya Rodríguez — operations manager and facialist. Runs the Signature Glow and Anti-Ageing Collagen facials. Weekdays only.\n\nLucas Meyer — 3 years, Swedish and reflexology. Newest member of the team, available for evening appointments.",
  ],
  [
    "Gift Cards, Packages & Corporate",
    "Digital gift cards start at $50, arrive by email within seconds and never expire. They can be spent on treatments or retail.\n\nThe Bridal Glow Package is $290 per person and includes a 60-minute facial, a scalp ritual and make-up-ready prep.\n\nCorporate wellness afternoons are quoted per event. Most teams of 20-40 choose on-site chair massage plus a breathwork session; a typical afternoon for 40 people runs around $4,000.",
  ],
  [
    "Accessibility, Parking & Getting Here",
    "SpaGreen is at 1180 Sutter Street, San Francisco. The entrance is step-free and both treatment floors are served by a lift.\n\nParking: the garage on the corner of Polk and Sutter validates two hours for any treatment of 60 minutes or more.\n\nPublic transport: the 2, 3 and 19 lines all stop within three blocks. There is a bike rack directly outside.",
  ],
  [
    "Product Care & Ingredients FAQ",
    "Our retail range is vegan, cruelty-free and made with naturally-derived ingredients.\n\nThe Lavender Calm Body Oil ($32) is safe for sensitive skin and pregnancy. The Detox Clay Mask ($28) should be used 1–2 times weekly. Our Soy Wellness Candles ($24) burn for approximately 45 hours.\n\nStore products away from direct sunlight. Patch-test new products 24 hours before full use.",
  ],
]

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length
const rand = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1))
const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000)

export async function seedAiDemoData(prisma: PrismaClient, workspaceId: number): Promise<void> {
  let kb = await prisma.aiKnowledgeBase.findFirst({
    where: { workspace_id: workspaceId, name: KB_NAME },
  })
  if (!kb) {
    kb = await prisma.aiKnowledgeBase.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        name: KB_NAME,
        embedding_model: "text-embedding-3-small",
        dimensions: 1536,
        status: "active",
      },
    })
  }

  for (const [i, [title, content]] of DOCS.entries()) {
    let doc = await prisma.aiKbDocument.findFirst({ where: { kb_id: kb.id, title } })
    if (!doc) {
      doc = await prisma.aiKbDocument.create({
        data: {
          uuid: randomUUID(),
          kb_id: kb.id,
          title,
          source_type: "text",
          // The body lives in source_ref (as in Laravel) so re-indexing works.
          source_ref: content.slice(0, 512),
          status: "indexed",
          tokens: wordCount(content),
          last_indexed_at: daysAgo(30 - i),
        },
      })
    }
    const chunkCount = await prisma.aiKbChunk.count({ where: { document_id: doc.id } })
    if (chunkCount === 0) {
      const paras = content
        .split("\n\n")
        .map((p) => p.trim())
        .filter(Boolean)
      await prisma.aiKbChunk.createMany({
        data: paras.map((para, ord) => ({
          kb_id: kb!.id,
          document_id: doc!.id,
          ord,
          content: para,
          tokens: wordCount(para),
          embedding: null,
        })),
      })
    }
  }

  let bot = await prisma.aiChatbot.findFirst({
    where: { workspace_id: workspaceId, name: BOT_NAME },
  })
  if (!bot) {
    bot = await prisma.aiChatbot.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        name: BOT_NAME,
        ai_kb_id: kb.id,
        system_prompt:
          "You are Aria, the warm and knowledgeable virtual concierge for SpaGreen Wellness, a premium spa. Help guests with treatments, bookings, memberships, products and policies using the knowledge base. Be calm, friendly and concise. If you can't help, offer to connect them with the team. Never invent prices — use the menu.",
        tone: "friendly",
        max_context_chunks: 5,
        fallback_reply:
          "I want to make sure you get the perfect answer — let me connect you with one of our team. In the meantime, you can book any time at spagreen.net/book 🌿",
        channels: ["whatsapp", "instagram", "messenger", "playground"],
        enabled: true,
      },
    })
  }

  // Second chatbot: the shop assistant, on a different model, so the AI
  // reports have more than one series to compare.
  let shopBot = await prisma.aiChatbot.findFirst({
    where: { workspace_id: workspaceId, name: SECOND_BOT_NAME },
  })
  if (!shopBot) {
    shopBot = await prisma.aiChatbot.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        name: SECOND_BOT_NAME,
        ai_kb_id: kb.id,
        system_prompt:
          "You are Bloom, SpaGreen's shop assistant. Answer questions about retail products, ingredients, orders and delivery. Quote prices only from the knowledge base. If an order needs looking up or changing, hand over to the team.",
        tone: "concise",
        max_context_chunks: 4,
        fallback_reply:
          "I'll pass this to the shop team — they can see your order and will reply shortly 🌿",
        channels: ["whatsapp", "instagram", "playground"],
        enabled: true,
      },
    })
  }

  // AI usage logs — 90 days, so the 7/30/90-day report ranges all have data.
  // Costs are the real gpt-4o-mini / gpt-4o list prices applied to the tokens
  // on the row, so "spend" in the AI report is the sum of these and nothing else.
  const PRICING: Record<string, { prompt: number; completion: number }> = {
    // USD per token.
    "gpt-4o-mini": { prompt: 0.00000015, completion: 0.0000006 },
    "gpt-4o": { prompt: 0.0000025, completion: 0.00001 },
  }

  for (const [chatbot, count, model] of [
    [bot, 186, "gpt-4o-mini"],
    [shopBot, 74, "gpt-4o"],
  ] as const) {
    const existingRuns = await prisma.aiRun.count({ where: { chatbot_id: chatbot.id } })
    if (existingRuns > 0) continue

    const convos = await prisma.conversation.findMany({
      where: { workspace_id: workspaceId },
      select: { id: true },
    })
    const price = PRICING[model]
    const rows: Prisma.AiRunCreateManyInput[] = []
    for (let i = 0; i < count; i++) {
      const prompt = rand(180, 900)
      const completion = rand(40, 320)
      // Recency-weighted: usage grows as the workspace does.
      const r = Math.random()
      const at = daysAgo(Math.floor(r * r * 90))
      at.setHours(rand(8, 20), rand(0, 59), 0, 0)
      rows.push({
        chatbot_id: chatbot.id,
        conversation_id: convos.length ? convos[rand(0, convos.length - 1)].id : null,
        prompt_tokens: prompt,
        completion_tokens: completion,
        cost_cents: Math.ceil((prompt * price.prompt + completion * price.completion) * 100),
        latency_ms: rand(420, 2600),
        model,
        status: i % 41 === 9 ? "guardrail_trip" : i % 37 === 17 ? "error" : "ok",
        created_at: at,
      })
    }
    await prisma.aiRun.createMany({ data: rows })
  }
}
