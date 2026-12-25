import { cn } from "@/lib/utils"

/**
 * The heading block and body of every auth page. It sits straight on the page
 * rather than in a card: the split layout already frames the form, and a card
 * inside that frame is a box in a box.
 */
export function AuthPanel({
  title,
  description,
  children,
  className,
}: {
  title: string
  description?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <div data-reveal>
      <h1 className="font-display text-3xl leading-tight font-bold tracking-tight text-balance">
        {title}
      </h1>
      {description && (
        <p className="text-muted-foreground mt-2 text-sm leading-relaxed text-pretty">
          {description}
        </p>
      )}
      <div className={cn("mt-8 space-y-5", className)}>{children}</div>
    </div>
  )
}
