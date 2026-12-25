/**
 * Streaming CSV responses — the Next.js equivalent of the Laravel
 * `response()->stream()` + league/csv writer used by the report exports.
 *
 * Rows are produced by an async generator and pushed as they are read, so an
 * export of a hundred thousand rows never materialises in memory (nor holds the
 * request open building one giant string).
 */

/** RFC 4180 quoting: always quote, double any embedded quote. */
export function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value)
  return `"${s.replace(/"/g, '""')}"`
}

export function csvRow(values: unknown[]): string {
  return values.map(csvCell).join(",") + "\n"
}

/** ISO-8601 or empty, matching `->toIso8601String()` on a nullable date. */
export function csvDate(date: Date | null | undefined): string {
  return date ? date.toISOString() : ""
}

export function streamCsv(
  filename: string,
  header: string[],
  rows: () => AsyncGenerator<unknown[]>
): Response {
  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(encoder.encode(csvRow(header)))
      try {
        for await (const row of rows()) {
          controller.enqueue(encoder.encode(csvRow(row)))
        }
      } catch (e) {
        console.error(`[csv] export "${filename}" failed mid-stream:`, e)
      }
      controller.close()
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      // Nginx buffers a streamed response by default, which would defeat the point.
      "X-Accel-Buffering": "no",
      "Cache-Control": "no-store",
    },
  })
}
