import { prisma } from "@/lib/db"
import { HttpError } from "@/lib/api"
import { llmChat } from "@/modules/ai/services/llm"
import type { LlmMessage } from "@/modules/ai/services/llm"

/**
 * AI-assisted composer + planner — ports of SocialPostController@aiGenerate and
 * @aiPlan. Both call the workspace LLM gateway (which meters ai_tokens).
 */

const CHAR_LIMITS: Record<string, number> = {
  twitter: 280,
  tiktok: 2200,
  linkedin: 3000,
  facebook: 63206,
  instagram: 2200,
  youtube: 5000,
}

/** Generate a single post's body copy from a free-text prompt. */
export async function aiGenerateCopy(
  workspaceId: number,
  prompt: string,
  network?: string | null
): Promise<string> {
  const net = network && network.trim() !== "" ? network : "any social network"
  const messages: LlmMessage[] = [
    {
      role: "system",
      content: `You are a social media copywriter. Write engaging, concise posts optimized for ${net}. Return ONLY the post text, no explanations.`,
    },
    { role: "user", content: prompt },
  ]
  const res = await llmChat(workspaceId, messages, {})
  return res.text
}

export interface AiPlanInput {
  topic: string
  campaign_goal?: string | null
  tone?: string | null
  post_count?: number | null
  start_date: string
  end_date: string
  target_accounts: number[]
  timezone?: string | null
}

export interface PlannedPost {
  title: string
  body: string
  suggested_time: string | null
  rationale: string
  platform_notes: Record<string, unknown> | null
}

/** Generate a content-calendar plan (up to 14 posts) as structured JSON. */
export async function aiPlanCalendar(
  workspaceId: number,
  input: AiPlanInput
): Promise<{ posts: PlannedPost[]; accounts: Array<{ id: number; network: string; name: string | null }> }> {
  const requestedIds = [...new Set(input.target_accounts.map((id) => Number(id)))]
  const accounts = await prisma.socialMediaAccount.findMany({
    where: { workspace_id: workspaceId, id: { in: requestedIds }, active: true },
    select: { id: true, network: true, name: true },
  })
  if (accounts.length !== requestedIds.length) {
    throw new HttpError(403, "One or more selected accounts are invalid.", {
      errors: { target_accounts: ["One or more selected accounts are invalid."] },
    })
  }

  const networks = [...new Set(accounts.map((a) => a.network))]
  const postCount = input.post_count ?? 7
  const tone = input.tone ?? "professional"
  const goal = input.campaign_goal ?? "increase engagement and brand awareness"

  const messages = buildPlanMessages(
    input.topic,
    networks,
    postCount,
    tone,
    goal,
    input.start_date,
    input.end_date,
    input.timezone ?? "UTC"
  )

  const res = await llmChat(workspaceId, messages, { temperature: 0.7, max_tokens: 4096 })
  const posts = parsePlanResponse(res.text)
  return { posts, accounts }
}

function buildPlanMessages(
  topic: string,
  networks: string[],
  count: number,
  tone: string,
  goal: string,
  startDate: string,
  endDate: string,
  timezone: string
): LlmMessage[] {
  const networksStr = networks.join(", ")
  const limitLines = networks
    .map((n) => `- ${n}: ${CHAR_LIMITS[n] ?? 5000} characters`)
    .join("\n")

  const system = `You are an expert social media strategist. Generate a content calendar as JSON.

RULES:
1. Output ONLY valid JSON — no markdown, no prose, no code fences.
2. Top-level object must be: {"posts": [...]}
3. Generate exactly ${count} posts spread evenly between ${startDate} and ${endDate}.
4. Each post must have EXACTLY these fields:
   - "title": short title (string, max 100 chars)
   - "body": post content (string)
   - "suggested_time": UTC ISO 8601 datetime (e.g. "2026-06-01T10:00:00Z")
   - "rationale": one sentence explaining timing/approach (string)
   - "platform_notes": object keyed by network with tailored copy variants, or null
5. Character limits per network:
${limitLines}
6. Primary "body" must fit the SHORTEST character limit among: ${networksStr}
7. Tone: ${tone}. Campaign goal: ${goal}.
8. If you cannot produce valid JSON, return exactly: {"error": "generation_failed"}`

  return [
    { role: "system", content: system },
    {
      role: "user",
      content: `Create a ${count}-post campaign calendar for: ${topic}\nPlatforms: ${networksStr}\nSchedule: ${startDate} to ${endDate} (${timezone}).`,
    },
  ]
}

function parsePlanResponse(content: string): PlannedPost[] {
  let cleaned = content.trim().replace(/^```(?:json)?\s*/i, "")
  cleaned = cleaned.replace(/\s*```$/, "")

  let decoded: unknown
  try {
    decoded = JSON.parse(cleaned)
  } catch {
    throw new HttpError(422, "AI returned malformed JSON. Please try again.")
  }

  const obj = decoded as { posts?: unknown; error?: unknown }
  if (obj.error) {
    throw new HttpError(422, "AI failed to generate the plan. Please refine your brief.")
  }
  if (!Array.isArray(obj.posts)) {
    throw new HttpError(422, "AI returned malformed JSON. Please try again.")
  }

  return obj.posts.map((raw, i) => {
    const p = raw as Record<string, unknown>
    if (!p.body || typeof p.body !== "string") {
      throw new HttpError(422, `Post #${i} is missing body content.`)
    }
    return {
      title: typeof p.title === "string" ? p.title : "",
      body: p.body,
      suggested_time: typeof p.suggested_time === "string" ? p.suggested_time : null,
      rationale: typeof p.rationale === "string" ? p.rationale : "",
      platform_notes:
        p.platform_notes && typeof p.platform_notes === "object"
          ? (p.platform_notes as Record<string, unknown>)
          : null,
    }
  })
}

/**
 * Laravel answers AI failures with `422 {error}` (SocialPostController@aiGenerate
 * / @aiPlan catch-all). HttpErrors keep their status (402 quota, 403 accounts)
 * and gain the same `error` key; anything else (provider outage, missing LLM
 * config) becomes a 422 with the real message instead of a generic 500.
 */
export function toAiHttpError(err: unknown): HttpError {
  if (err instanceof HttpError) {
    return new HttpError(err.status, err.message, { error: err.message, ...err.extra }, err.headers)
  }
  const message = err instanceof Error && err.message ? err.message : "AI generation failed."
  return new HttpError(422, message, { error: message })
}
