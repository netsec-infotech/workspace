/**
 * LLM provider drivers — ports of app/Modules/AI/Services/Llm/{LlmProviderInterface,
 * OpenAiProvider,AnthropicProvider,GeminiProvider,LlmResponse}.php.
 *
 * Each provider mirrors the exact request/response mapping and error handling of
 * the Laravel source (Http::retry(2, 500) → 2 attempts with a 500ms delay).
 */

export type LlmProviderName = "openai" | "anthropic" | "gemini"

export type LlmRole = "system" | "user" | "assistant"

export interface LlmMessage {
  role: LlmRole
  content: string
}

export interface LlmChatOpts {
  model?: string
  max_tokens?: number
  temperature?: number
}

/** Port of Llm\LlmResponse (plus the resolved provider name). */
export interface LlmChatResult {
  text: string
  promptTokens: number
  completionTokens: number
  model: string
  provider: LlmProviderName
  latencyMs: number
}

/** Port of Llm\LlmProviderInterface. */
export interface LlmProvider {
  readonly name: LlmProviderName
  chat(messages: LlmMessage[], opts?: LlmChatOpts): Promise<LlmChatResult>
  /** Returns one vector per input text. */
  embed(texts: string[]): Promise<number[][]>
}

// ---------------------------------------------------------------------------
// HTTP helper (Laravel Http::retry(2, 500)->timeout(...) equivalent)
// ---------------------------------------------------------------------------

const ATTEMPTS = 2
const RETRY_DELAY_MS = 500

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function postJson(
  label: string,
  url: string,
  body: unknown,
  headers: Record<string, string>,
  timeoutMs: number
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
  let lastErr: unknown
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    let res: Response
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (err) {
      // Network error / timeout — retry, then surface as a provider failure.
      lastErr = err
      if (attempt < ATTEMPTS) {
        await sleep(RETRY_DELAY_MS)
        continue
      }
      throw new Error(
        `${label} failed: ${err instanceof Error ? err.message : String(err)}`
      )
    }

    if (!res.ok) {
      const text = await res.text().catch(() => "")
      // Retry transient upstream errors, mirroring Laravel's Http::retry.
      if (attempt < ATTEMPTS && (res.status >= 500 || res.status === 429)) {
        lastErr = new Error(`${label} failed: ${text}`)
        await sleep(RETRY_DELAY_MS)
        continue
      }
      throw new Error(`${label} failed: ${text}`)
    }

    return res.json()
  }
  throw lastErr instanceof Error ? lastErr : new Error(`${label} failed.`)
}

// ---------------------------------------------------------------------------
// OpenAI
// ---------------------------------------------------------------------------

const OPENAI_BASE = "https://api.openai.com/v1"

export class OpenAiProvider implements LlmProvider {
  readonly name = "openai" as const

  constructor(
    private readonly apiKey: string,
    private readonly chatModel: string = "gpt-4o-mini",
    private readonly embedModel: string = "text-embedding-3-small",
    private readonly organization: string | null = null
  ) {}

  async chat(messages: LlmMessage[], opts: LlmChatOpts = {}): Promise<LlmChatResult> {
    const start = Date.now()
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
    }
    if (this.organization) headers["OpenAI-Organization"] = this.organization

    const json = await postJson(
      "OpenAI chat",
      `${OPENAI_BASE}/chat/completions`,
      {
        model: opts.model ?? this.chatModel,
        messages,
        max_tokens: opts.max_tokens ?? 1024,
        temperature: opts.temperature ?? 0.7,
      },
      headers,
      60_000
    )

    return {
      text: json.choices?.[0]?.message?.content ?? "",
      promptTokens: json.usage?.prompt_tokens ?? 0,
      completionTokens: json.usage?.completion_tokens ?? 0,
      model: json.model ?? opts.model ?? this.chatModel,
      provider: this.name,
      latencyMs: Date.now() - start,
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return []

    const json = await postJson(
      "OpenAI embed",
      `${OPENAI_BASE}/embeddings`,
      { model: this.embedModel, input: texts },
      { Authorization: `Bearer ${this.apiKey}` },
      30_000
    )

    return ((json.data ?? []) as { embedding?: number[] }[]).map(
      (d) => d.embedding ?? []
    )
  }
}

// ---------------------------------------------------------------------------
// Anthropic
// ---------------------------------------------------------------------------

const ANTHROPIC_BASE = "https://api.anthropic.com/v1"

export class AnthropicProvider implements LlmProvider {
  readonly name = "anthropic" as const

  constructor(
    private readonly apiKey: string,
    private readonly chatModel: string = "claude-3-haiku-20240307"
  ) {}

  async chat(messages: LlmMessage[], opts: LlmChatOpts = {}): Promise<LlmChatResult> {
    const start = Date.now()

    // Anthropic separates the system turn from the conversation turns
    let system: string | null = null
    const turns: { role: string; content: string }[] = []
    for (const m of messages) {
      if (m.role === "system") {
        system = m.content
      } else {
        turns.push({ role: m.role, content: m.content })
      }
    }

    const body: Record<string, unknown> = {
      model: opts.model ?? this.chatModel,
      max_tokens: opts.max_tokens ?? 1024,
      messages: turns,
    }
    if (system !== null) body.system = system

    const json = await postJson(
      "Anthropic chat",
      `${ANTHROPIC_BASE}/messages`,
      body,
      {
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      60_000
    )

    return {
      text: json.content?.[0]?.text ?? "",
      promptTokens: json.usage?.input_tokens ?? 0,
      completionTokens: json.usage?.output_tokens ?? 0,
      model: json.model ?? opts.model ?? this.chatModel,
      provider: this.name,
      latencyMs: Date.now() - start,
    }
  }

  async embed(): Promise<number[][]> {
    throw new Error(
      "Anthropic does not support embeddings natively. Use OpenAI or Gemini."
    )
  }
}

// ---------------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------------

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta"

export class GeminiProvider implements LlmProvider {
  readonly name = "gemini" as const

  constructor(
    private readonly apiKey: string,
    private readonly chatModel: string = "gemini-1.5-flash",
    private readonly embedModel: string = "text-embedding-004"
  ) {}

  async chat(messages: LlmMessage[], opts: LlmChatOpts = {}): Promise<LlmChatResult> {
    const start = Date.now()
    const model = opts.model ?? this.chatModel

    // Extract system instruction separately; remaining turns mapped to user/model
    let systemInstruction: { parts: { text: string }[] } | null = null
    const contents: { role: "user" | "model"; parts: { text: string }[] }[] = []
    for (const m of messages) {
      if (m.role === "system") {
        systemInstruction = { parts: [{ text: m.content }] }
      } else {
        contents.push({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })
      }
    }

    const body: Record<string, unknown> = {
      contents,
      generationConfig: { maxOutputTokens: opts.max_tokens ?? 1024 },
    }
    if (systemInstruction) body.systemInstruction = systemInstruction

    const json = await postJson(
      "Gemini chat",
      `${GEMINI_BASE}/models/${model}:generateContent?key=${this.apiKey}`,
      body,
      {},
      60_000
    )

    const meta = json.usageMetadata ?? {}

    return {
      text: json.candidates?.[0]?.content?.parts?.[0]?.text ?? "",
      promptTokens: meta.promptTokenCount ?? 0,
      completionTokens: meta.candidatesTokenCount ?? 0,
      model,
      provider: this.name,
      latencyMs: Date.now() - start,
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return []

    const requests = texts.map((text) => ({
      model: `models/${this.embedModel}`,
      content: { parts: [{ text }] },
    }))

    const json = await postJson(
      "Gemini batch embed",
      `${GEMINI_BASE}/models/${this.embedModel}:batchEmbedContents?key=${this.apiKey}`,
      { requests },
      {},
      60_000
    )

    return ((json.embeddings ?? []) as { values?: number[] }[]).map(
      (e) => e.values ?? []
    )
  }
}
