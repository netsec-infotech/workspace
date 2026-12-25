/**
 * Domain-event payload → automation run context normalisation (pure).
 *
 * Laravel's AutomationTriggerListener::handleMessageReceived seeds every
 * message-driven run with exactly these keys:
 *
 *   ['message_id' => …, 'message_channel' => …, 'message_body' => …]
 *
 * and the engine reads `context.message_body` everywhere (keyword filter,
 * ask-question answers, `{{context.message_body}}`, the `message.body`
 * condition field, the AI / chatbot user message). The port's inbound pipeline
 * historically emitted the body as `text` and the channel as `channel`, so the
 * engine accepts every spelling and always writes the Laravel-shaped keys.
 */

type Payload = Record<string, unknown>

function firstString(...values: unknown[]): string {
  for (const v of values) {
    if (v == null) continue
    if (typeof v === "string") return v
    if (typeof v === "number" || typeof v === "boolean") return String(v)
  }
  return ""
}

/** The inbound message body, whichever key the emitter used. */
export function messageBodyFrom(payload: Payload): string {
  return firstString(payload.text, payload.message_body, payload.body)
}

/** The inbound message channel, whichever key the emitter used. */
export function messageChannelFrom(payload: Payload): string | null {
  const v = firstString(payload.message_channel, payload.channel)
  return v === "" ? null : v
}

/** The contact an event is about — `contact.created` carries it as `id`. */
export function contactIdFrom(event: string, payload: Payload): number | null {
  const raw =
    payload.contact_id ?? payload.contactId ?? (event === "contact.created" ? payload.id : undefined)
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

/**
 * Return a copy of the payload carrying the Laravel-shaped context keys for the
 * given event. Non-message events pass through unchanged.
 */
export function normalizeEventPayload(event: string, payload: Payload): Payload {
  if (event !== "message.received") return payload
  const out: Payload = { ...payload }
  out.message_body = messageBodyFrom(payload)
  out.message_channel = messageChannelFrom(payload)
  if (out.message_id == null && payload.messageId != null) out.message_id = payload.messageId
  return out
}
