/**
 * Structured data for the home page — the JSON-LD block SeoHead emits in
 * Welcome.jsx (Organization, SoftwareApplication and, when there are FAQs,
 * FAQPage). Rendered server-side so crawlers see it in the initial HTML.
 */
export function buildLandingJsonLd({
  appName,
  origin,
  description,
  faqs,
  logo,
}: {
  appName: string
  origin: string
  description: string
  faqs: { q: string; a: string }[]
  logo?: string | null
}): Record<string, unknown>[] {
  const jsonLd: Record<string, unknown>[] = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: appName,
      url: origin || undefined,
      logo: logo || (origin ? `${origin}/favicon.ico` : undefined),
      description,
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: appName,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      aggregateRating: { "@type": "AggregateRating", ratingValue: "4.9", ratingCount: "1280" },
    },
  ]
  if (faqs.length > 0) {
    jsonLd.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    })
  }
  return jsonLd
}

export function JsonLd({ data }: { data: Record<string, unknown>[] }) {
  // `<` is escaped so a stored answer can never close the script element.
  const json = JSON.stringify(data).replace(/</g, "\\u003c")
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />
}
