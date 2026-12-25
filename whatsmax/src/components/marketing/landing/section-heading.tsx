import { cn } from "@/lib/utils"

/** The pill above a section title — Welcome.jsx `Badge`. Renders nothing when blank. */
export function SectionBadge({ text, className }: { text?: string; className?: string }) {
  if (!text) return null
  return (
    <span
      className={cn(
        "bg-accent text-accent-foreground inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[10px] font-bold tracking-widest uppercase",
        className
      )}
    >
      <span aria-hidden className="bg-brand-alt inline-block h-1.5 w-1.5 rounded-full" />
      {text}
    </span>
  )
}

/** Centered badge + title + subtitle block shared by the home-page sections. */
export function SectionHeading({
  badge,
  title,
  subtitle,
  align = "center",
  className,
}: {
  badge?: string
  title: string
  subtitle?: string
  align?: "center" | "left"
  className?: string
}) {
  const centered = align === "center"
  return (
    <div
      className={cn(
        "flex max-w-2xl flex-col",
        centered ? "mx-auto items-center text-center" : "items-start",
        className
      )}
    >
      <SectionBadge text={badge} />
      <h2 className="font-display mt-4 text-3xl leading-tight font-bold tracking-tight text-balance md:text-4xl lg:text-5xl">
        {title}
      </h2>
      <span aria-hidden className="bg-brand-gradient mt-5 h-1 w-16 rounded-full" />
      {subtitle && (
        <p className="text-muted-foreground mt-4 text-base leading-relaxed text-pretty md:text-lg">
          {subtitle}
        </p>
      )}
    </div>
  )
}
