import { ChevronRight, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { FEATURE_OVERVIEWS } from "@/config/feature-overviews"
import type { StatAccent } from "@/components/dashboard/stat-card"

/**
 * Orientation line for a feature page: the three moves that get you through
 * it, as one quiet row under the page header. Pass a `feature` key from
 * `config/feature-overviews.ts`, or override the steps inline.
 *
 * It sits directly under a `PageHeader` that already carries the page's title
 * and description, so neither is repeated here — the description is only the
 * fallback for an entry that has no steps. `icon`, `title` and `accent` are
 * still accepted so existing call sites and the config keep their shape.
 *
 * Renders nothing for an unrecognised key, so a page can be added before its
 * copy is written.
 */
export function PageOverview({
  feature,
  description,
  steps,
  className,
}: {
  feature?: string
  icon?: LucideIcon
  title?: string
  description?: string
  steps?: string[]
  accent?: StatAccent
  className?: string
}) {
  const cfg = feature ? FEATURE_OVERVIEWS[feature] : undefined
  const list = steps ?? cfg?.steps ?? []
  const desc = description ?? cfg?.description

  if (list.length === 0) {
    if (!desc) return null
    return <p className={cn("text-muted-foreground -mt-3 text-[13px]", className)}>{desc}</p>
  }

  return (
    <ol
      aria-label="How this page works"
      // Pulled up towards the header: the page stack is `space-y-6`, and at
      // that distance the line reads as its own section instead of a footnote
      // to the title.
      className={cn(
        "text-muted-foreground -mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px]",
        className
      )}
    >
      {list.map((step, i) => (
        <li key={step} className="flex items-center gap-1.5">
          {i > 0 && <ChevronRight className="size-3.5 opacity-40" aria-hidden />}
          <span className="text-muted-foreground tabular-nums">{i + 1}.</span>
          {step}
        </li>
      ))}
    </ol>
  )
}
