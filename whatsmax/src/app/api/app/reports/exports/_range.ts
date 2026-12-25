import { parseDay, resolveRange } from "@/modules/analytics/client-range"

/**
 * Optional `?from=&to=` on the CSV exports. The Laravel ExportController
 * exports full history; the port's report pages pass their range through so
 * the download matches the screen. Absent both → no created_at filter.
 */
export function exportRange(req: Request): { created_at?: { gte: Date; lte: Date } } {
  const url = new URL(req.url)
  const from = url.searchParams.get("from")
  const to = url.searchParams.get("to")
  if (!parseDay(from) && !parseDay(to)) return {}
  const range = resolveRange({ from, to })
  return { created_at: { gte: range.from, lte: range.to } }
}
