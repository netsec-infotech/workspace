import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

export function PageHeader({
  title,
  description,
  icon: Icon,
  eyebrow,
  className,
  children,
}: {
  title: string
  description?: string
  /** Optional glyph before the title, matching the page's nav icon. */
  icon?: LucideIcon
  /** Small label above the title — section, breadcrumb tail or status. */
  eyebrow?: string
  className?: string
  children?: React.ReactNode
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between",
        className
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        {Icon && <Icon className="text-muted-foreground mt-1.5 size-5 shrink-0" aria-hidden />}
        <div className="min-w-0 space-y-1">
          {eyebrow && (
            <p className="text-muted-foreground text-xs font-medium">{eyebrow}</p>
          )}
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {description && (
            <p className="text-muted-foreground text-sm text-pretty">{description}</p>
          )}
        </div>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}
