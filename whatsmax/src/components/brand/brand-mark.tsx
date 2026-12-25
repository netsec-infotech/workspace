import { useId } from "react"
import {
  ARROW_PATH,
  FOLD_OPACITY,
  FOLD_PATH,
  GLYPH_TRANSFORM,
  STROKE_WIDTH,
  TILE_GRADIENT,
  TILE_RADIUS,
  VIEW_BOX,
} from "@/components/brand/mark-paths"
import { cn } from "@/lib/utils"

/**
 * The product mark: the supplied send-arrow artwork on a rounded tile painted
 * with the brand gradient. The gradient stops and the stroke come from the
 * --logo-tile-from / --logo-tile-to / --logo-stroke tokens rather than literals;
 * the stops are set through `style` because `var()` does not resolve in an SVG
 * presentation attribute. The gradient id is per instance, so two marks on one
 * page never share a definition.
 * Because the tile is its own ground, the mark looks the same on the page, the
 * dark page and the ink panel, and no call site has to know which surface it is
 * on. See mark-paths.ts for the geometry and globals.css for the tokens.
 *
 * Pass `title` when the mark stands alone; leave it off when a wordmark sits
 * beside it, so screen readers do not read the brand name twice.
 */
export function BrandMark({ className, title }: { className?: string; title?: string }) {
  const gradientId = useId()
  return (
    <svg
      viewBox={VIEW_BOX}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" {...TILE_GRADIENT}>
          <stop offset="0" style={{ stopColor: "var(--logo-tile-from)" }} />
          <stop offset="1" style={{ stopColor: "var(--logo-tile-to)" }} />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx={TILE_RADIUS} fill={`url(#${gradientId})`} />
      <g
        transform={GLYPH_TRANSFORM}
        stroke="var(--logo-stroke)"
        strokeWidth={STROKE_WIDTH}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={ARROW_PATH} />
        <path d={FOLD_PATH} opacity={FOLD_OPACITY} />
      </g>
    </svg>
  )
}

/**
 * The same mark drawn from `currentColor` alone, for surfaces that set the
 * colour themselves — a button that inverts on hover, a ground whose colour is
 * not known ahead of time. With one colour the tile cannot be a fill, so it is
 * an outline of the same shape, inset by half its stroke to stay in the box.
 */
export function BrandMarkMono({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox={VIEW_BOX}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={cn("shrink-0", className)}
    >
      <rect x="0.65" y="0.65" width="22.7" height="22.7" rx={TILE_RADIUS - 0.65} strokeWidth="1.3" />
      <g transform={GLYPH_TRANSFORM} strokeWidth={STROKE_WIDTH}>
        <path d={ARROW_PATH} />
        <path d={FOLD_PATH} opacity={FOLD_OPACITY} />
      </g>
    </svg>
  )
}

/**
 * The lockup: mark plus wordmark. `nameClassName` carries the typography, which
 * differs by surface (the display face on marketing, the app face in the
 * sidebar), and `children` takes any suffix such as the admin badge.
 *
 * When an admin uploaded a logo (Settings → General) the image replaces the
 * whole lockup, as in Laravel's layouts: a white-label logo already contains
 * the name, so the wordmark beside it would say it twice. `children` still
 * renders, because the "Admin" suffix is not part of the artwork.
 */
export function BrandLogo({
  name,
  logoUrl,
  className,
  markClassName,
  nameClassName,
  logoClassName,
  children,
}: {
  name: string
  logoUrl?: string | null
  className?: string
  markClassName?: string
  nameClassName?: string
  logoClassName?: string
  children?: React.ReactNode
}) {
  if (logoUrl) {
    return (
      <span className={cn("flex items-center gap-2.5", className)}>
        {/* Storage backends vary (local, S3, Spaces), so next/image's loader
            config cannot cover them — a plain <img> always renders. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoUrl}
          alt={name}
          className={cn("h-9 w-auto max-w-[180px] object-contain", logoClassName)}
        />
        {children && (
          <span className={cn("font-display text-xl font-bold tracking-tight", nameClassName)}>
            {children}
          </span>
        )}
      </span>
    )
  }

  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BrandMark className={cn("h-9 w-9", markClassName)} />
      <span className={cn("font-display text-xl font-bold tracking-tight", nameClassName)}>
        {name}
        {children}
      </span>
    </span>
  )
}
