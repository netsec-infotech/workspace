import { Check, X } from "lucide-react"

/** Problem / solution columns — Welcome.jsx ProblemSolutionSection. */
export function ProblemSolution({
  problemsTitle,
  problems,
  solutionTitle,
  solutionDesc,
  solutions,
}: {
  problemsTitle: string
  problems: string[]
  solutionTitle: string
  solutionDesc?: string
  solutions: string[]
}) {
  if (problems.length === 0 && solutions.length === 0) return null
  return (
    <section className="bg-muted border-border border-y">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-20 sm:px-6 md:grid-cols-2 lg:px-8 lg:py-28">
        <div data-reveal-on-scroll className="bg-card border-border rounded-3xl border p-8 sm:p-10">
          <h3 className="font-display text-2xl font-bold tracking-tight">{problemsTitle}</h3>
          <ul className="mt-6 space-y-4">
            {problems.map((item, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="bg-destructive/10 text-destructive mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full">
                  <X className="h-3.5 w-3.5" aria-hidden />
                </span>
                <span className="text-muted-foreground text-sm leading-relaxed md:text-base">
                  {item}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div
          data-reveal-on-scroll
          className="border-brand-gradient bg-card rounded-3xl p-8 sm:p-10"
        >
          <h3 className="font-display text-2xl font-bold tracking-tight">{solutionTitle}</h3>
          {solutionDesc && (
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed md:text-base">
              {solutionDesc}
            </p>
          )}
          <ul className="mt-6 space-y-4">
            {solutions.map((item, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="bg-brand-gradient text-primary-foreground mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full">
                  <Check className="h-3.5 w-3.5" aria-hidden />
                </span>
                <span className="text-sm leading-relaxed md:text-base">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
