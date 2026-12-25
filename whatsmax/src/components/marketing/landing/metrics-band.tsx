/**
 * Numbers band under the hero — Welcome.jsx MetricsSection. An ink panel so it
 * reads as the hero's closing rule rather than another light section.
 */
export function MetricsBand({ metrics }: { metrics: { value: string; label: string }[] }) {
  if (metrics.length === 0) return null
  return (
    <section className="bg-ink text-ink-foreground">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <dl className="grid grid-cols-2 gap-6 lg:grid-cols-4">
          {metrics.map((m, i) => (
            <div key={`${m.label}-${i}`} className="text-center">
              <dd className="text-brand-gradient font-display text-3xl font-bold tracking-tight sm:text-4xl">
                {m.value}
              </dd>
              <dt className="text-ink-muted mt-1 text-sm">{m.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
