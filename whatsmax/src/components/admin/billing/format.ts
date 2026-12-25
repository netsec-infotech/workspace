/** Shared formatting helpers for the admin billing area. */

export function fmtMoney(cents: number | null | undefined, currency?: string | null): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: (currency || "USD").toUpperCase(),
  }).format((cents ?? 0) / 100)
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—"
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(iso))
}
