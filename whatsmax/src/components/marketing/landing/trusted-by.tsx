/**
 * Trusted-by wordmarks — Welcome.jsx TrustedBySection. Text wordmarks on
 * purpose: a white-label install has no vendor logo files to swap in.
 */
export function TrustedBy({ heading, brands }: { heading: string; brands: string[] }) {
  if (brands.length === 0) return null
  return (
    <section className="border-border border-y">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {heading && (
          <p className="text-muted-foreground text-center text-xs font-medium tracking-widest uppercase">
            {heading}
          </p>
        )}
        <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-4 sm:gap-x-14">
          {brands.map((brand, i) => (
            <li
              key={`${brand}-${i}`}
              className="text-muted-foreground/60 hover:text-muted-foreground font-display text-lg font-bold tracking-tight transition-colors select-none sm:text-xl"
            >
              {brand}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
