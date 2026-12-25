/**
 * Drop null / undefined / empty-string fields before a contact upsert, so a
 * commerce payload that lacks a field (phone-only checkout, email-only
 * BigCommerce cart) can never overwrite what the contact already has. Mirrors
 * the `array_filter(fn ($v) => $v !== null && $v !== '')` in
 * ProcessEcommerceWebhookJob::resolveContact and OrderController::refresh.
 */
export function stripEmpty<T extends Record<string, unknown>>(data: T): { [K in keyof T]?: NonNullable<T[K]> } {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data)) {
    if (value === null || value === undefined) continue
    if (typeof value === "string" && value.trim() === "") continue
    out[key] = value
  }
  return out as { [K in keyof T]?: NonNullable<T[K]> }
}
