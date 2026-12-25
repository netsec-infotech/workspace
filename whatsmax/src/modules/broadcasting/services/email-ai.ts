/**
 * AI email writer — port of EmailAiController (generate + improveSubject).
 *
 * Uses the workspace's LLM provider (LlmManager::forWorkspace equivalent) with
 * the exact prompts and the same tolerant response parsing as Laravel: models
 * that answer in markdown / JSON / "strategy" prose are coerced or retried.
 */

import { HttpError } from "@/lib/api"
import { forWorkspace, type LlmProvider } from "@/modules/ai/services/llm"

export type EmailTone = "professional" | "friendly" | "urgent" | "informative"

const NO_PROVIDER = "No AI provider configured. Set one up in AI → Providers."

async function resolveLlm(workspaceId: number): Promise<LlmProvider> {
  try {
    return await forWorkspace(workspaceId)
  } catch {
    throw new HttpError(422, NO_PROVIDER, { error: NO_PROVIDER })
  }
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, "")
}

// ── improveSubject ──────────────────────────────────────────────────────────

const SUBJECT_SYSTEM_PROMPT = `You are an expert email copywriter. Your only task is to write short email subject lines — the text that appears in an inbox before opening an email.

Output EXACTLY 3 lines numbered like this, and nothing else:
1. <subject line>
2. <subject line>
3. <subject line>

═══ EXAMPLE INPUT ═══
Current subject: Welcome to Acme

═══ EXAMPLE OUTPUT ═══
1. Your Acme journey starts today 🎉
2. Ready to get started? Your account awaits
3. Welcome, {{contact.first_name}} — here's what's next

═══ EXAMPLE INPUT ═══
Current subject: 50% off this weekend only

═══ EXAMPLE OUTPUT ═══
1. Save 50% before Sunday — don't miss out
2. Is this the best deal we've ever offered?
3. 50% off ends Sunday — grab yours now

Rules:
- Each subject line must be under 60 characters of plain text.
- Line 1: highlight the main benefit or offer.
- Line 2: curiosity or question that makes the reader want to open.
- Line 3: direct, urgent, and clear.
- A subject line is a SHORT PHRASE — never a sentence explaining strategy.
- Preserve any {{contact.field}} tokens if present in the original.
- No markdown, no bold (**), no explanations — just the 3 subject lines.`

const SUBJECT_STRATEGY_WORDS = [
  "utilize",
  "platforms like",
  "showcase",
  "testimonial",
  "influencer",
  "newsletter",
  "bi-weekly",
  "collaboration",
  "strategies",
  "engagement rate",
  "target audience",
  "campaign goal",
]

/** Parse + validate subject suggestions (numbered list, else one per line). */
export function parseSubjectSuggestions(text: string): string[] {
  let candidates = [...text.matchAll(/^\s*\d+[.)]\s*(.+)/gm)].map((m) => m[1])
  if (candidates.length === 0) {
    candidates = text.split("\n").filter((l) => l.trim() !== "")
  }

  const results: string[] = []
  for (const line of candidates) {
    const clean = line
      .replace(/\*{1,2}(.*?)\*{1,2}/g, "$1")
      .replace(/^[\s"'*\-•]+|[\s"'*\-•]+$/g, "")
    if (clean === "" || [...clean].length > 80) continue
    const lowered = clean.toLowerCase()
    if (SUBJECT_STRATEGY_WORDS.some((w) => lowered.includes(w))) continue
    results.push(clean)
  }
  return results
}

export async function improveSubject(
  workspaceId: number,
  input: { subject: string; body?: string | null }
): Promise<{ suggestions: string[] }> {
  const llm = await resolveLlm(workspaceId)

  let bodySnippet = ""
  if (input.body) {
    bodySnippet = `\nEmail body context (first 300 chars): ${[...stripTags(input.body)].slice(0, 300).join("")}`
  }

  let content: string
  try {
    const response = await llm.chat(
      [
        { role: "system", content: SUBJECT_SYSTEM_PROMPT },
        { role: "user", content: `Current subject: ${input.subject}${bodySnippet}` },
      ],
      { max_tokens: 200 }
    )
    content = response.text.trim()
  } catch (e) {
    const message = `AI suggestion failed: ${(e as Error).message}`
    throw new HttpError(500, message, { error: message })
  }

  const suggestions = parseSubjectSuggestions(content)
  if (suggestions.length === 0) {
    const message = "Could not generate subject lines. Please try again."
    throw new HttpError(422, message, { error: message })
  }
  return { suggestions: suggestions.slice(0, 3) }
}

// ── generate ────────────────────────────────────────────────────────────────

function generateSystemPrompt(tone: EmailTone): string {
  return `You are an email copywriter. Your ONLY job is to write the text of a single marketing or transactional email that will be sent to recipients.

You must respond with EXACTLY two sections — nothing else before, between, or after:

SUBJECT: <one subject line, plain text, max 60 chars>
BODY:
<email body using only HTML tags with inline style= attributes>

═══ EXAMPLE INPUT ═══
Write a welcome email for new customers who just signed up.

═══ EXAMPLE OUTPUT ═══
SUBJECT: Welcome aboard, {{contact.first_name}}!
BODY:
<p style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#333;margin:0 0 14px;">Hi {{contact.first_name}},</p>
<p style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#333;margin:0 0 14px;">Welcome! We're thrilled to have you with us. Your account is ready and you can start exploring right away.</p>
<p style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#333;margin:0 0 20px;">Here's what you can do first:</p>
<ul style="font-family:sans-serif;font-size:15px;line-height:1.8;color:#333;margin:0 0 20px;padding-left:20px;">
<li>Complete your profile</li>
<li>Browse our features</li>
<li>Reach out if you need help</li>
</ul>
<div style="text-align:center;margin:24px 0;">
<a href="#" style="display:inline-block;padding:13px 28px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:6px;font-family:sans-serif;font-size:15px;font-weight:600;">Get Started</a>
</div>
<p style="font-family:sans-serif;font-size:14px;line-height:1.6;color:#6b7280;margin:0;">Warm regards,<br>The Team</p>
═══ END EXAMPLE ═══

Rules you MUST follow:
- Write the email body as if it will be sent directly to a recipient. It must read like a real email — greeting, content, CTA, sign-off.
- Do NOT write marketing strategies, bullet-point plans, campaign ideas, or advice. Write the actual email text.
- Use ONLY HTML tags with inline style= attributes. No markdown (no ##, no **, no dashes for lists).
- Do NOT include <html>, <head>, or <body> tags.
- Tone: ${tone}.
- Use {{contact.first_name}} naturally for personalisation.
- Keep it concise: 150–300 words in the body.`
}

const P_STYLE = "font-family:sans-serif;font-size:15px;line-height:1.6;color:#333;margin:0 0 12px;"

/** If the content looks like markdown rather than HTML, convert it. */
export function ensureHtml(content: string): string {
  if (/<[a-z][^>]*>/i.test(content)) return content

  let html = content

  html = html.replace(/^(#{1,3})\s+(.+)$/gm, (_m, hashes: string, text: string) => {
    const level = hashes.length
    const size = ({ 1: "22px", 2: "18px", 3: "16px" } as Record<number, string>)[level]
    return `<h${level} style="font-family:sans-serif;font-size:${size};font-weight:700;color:#111;margin:16px 0 8px;">${text}</h${level}>`
  })

  // Lists first, so a leading "* " bullet is not mistaken for italics.
  html = html.replace(/^(\s*[-*•]\s+.+(\n\s*[-*•]\s+.+)*)/gm, (block: string) => {
    const items = block
      .split("\n")
      .map((line) => line.trim().replace(/^[-*•]\s+/, "").trim())
      .map((text) => `<li style="margin-bottom:6px;">${text}</li>`)
      .join("")
    return `<ul style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#333;margin:0 0 12px;padding-left:20px;">${items}</ul>`
  })

  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>")

  const out: string[] = []
  for (const raw of html.trim().split(/\n{2,}/)) {
    const para = raw.trim()
    if (para === "") continue
    if (/^<[a-z]/i.test(para)) out.push(para)
    else out.push(`<p style="${P_STYLE}">${para.replace(/\n/g, "<br>")}</p>`)
  }
  return out.join("\n").trim()
}

/** Parse an AI response into {subject, body}; tries SUBJECT/BODY, JSON, then line split. */
export function parseEmailResponse(input: string): { subject: string; body: string } | null {
  let raw = input.trim()
  raw = raw.replace(/^```[a-z]*\s*/i, "")
  raw = raw.trim().replace(/\s*```\s*$/, "")

  const m = raw.match(/SUBJECT:\s*(.+?)\s*\nBODY:\s*\n?([\s\S]+)$/i)
  if (m) return { subject: m[1].trim(), body: ensureHtml(m[2].trim()) }

  try {
    const json = JSON.parse(raw) as { subject?: unknown; body?: unknown }
    if (json && typeof json === "object" && json.subject && json.body) {
      return { subject: String(json.subject), body: ensureHtml(String(json.body)) }
    }
  } catch {
    /* not JSON */
  }

  const lines = raw.split("\n").filter((l) => l.trim() !== "")
  if (lines.length >= 2) {
    return {
      subject: stripTags(lines[0].trim()),
      body: ensureHtml(lines.slice(1).join("\n").trim()),
    }
  }
  return null
}

const STRATEGY_SIGNALS = [
  "marketing strateg",
  "campaign strateg",
  "suggested strateg",
  "campaign detail",
  "social media post",
  "influencer",
  "target audience",
  "key performance",
  "marketing plan",
  "content calendar",
  "engagement rate",
  "call to action strategy",
  "campaign goal",
]

/** Heuristic: did the model return a marketing plan instead of an email? */
export function looksLikeStrategy(body: string): boolean {
  const excerpt = [...stripTags(body).toLowerCase()].slice(0, 400).join("")
  const hits = STRATEGY_SIGNALS.filter((s) => excerpt.includes(s)).length
  const hasGreeting = /\b(hi|hello|dear|hey|greetings|good (morning|afternoon|evening))\b/i.test(
    excerpt
  )
  return hits >= 2 || (hits >= 1 && !hasGreeting)
}

export async function generateEmail(
  workspaceId: number,
  input: { prompt: string; campaign_name?: string | null; tone?: EmailTone | null }
): Promise<{ subject: string; body: string }> {
  const llm = await resolveLlm(workspaceId)

  const system = generateSystemPrompt(input.tone ?? "professional")
  const campaignCtx = input.campaign_name ? `Campaign name: "${input.campaign_name}".` : ""
  const userPrompt = `${campaignCtx} ${input.prompt}`.trim()

  try {
    const first = await llm.chat(
      [
        { role: "system", content: system },
        { role: "user", content: userPrompt },
      ],
      { max_tokens: 2000 }
    )
    let parsed = parseEmailResponse(first.text)

    // Strategy/plan content instead of an email → retry once, more explicit.
    if (parsed && looksLikeStrategy(parsed.body)) {
      const retry = await llm.chat(
        [
          { role: "system", content: system },
          {
            role: "user",
            content: `Write the actual email (not a strategy or plan). ${userPrompt}`,
          },
        ],
        { max_tokens: 2000 }
      )
      const retryParsed = parseEmailResponse(retry.text)
      if (retryParsed && !looksLikeStrategy(retryParsed.body)) parsed = retryParsed
    }

    if (!parsed) {
      const message = "AI returned an unexpected format. Try rephrasing your prompt."
      throw new HttpError(422, message, { error: message })
    }
    return parsed
  } catch (e) {
    if (e instanceof HttpError) throw e
    const message = `AI generation failed: ${(e as Error).message}`
    throw new HttpError(500, message, { error: message })
  }
}
