import { cn } from "@/lib/utils"
import { brandInitials, resolveBrand } from "@/lib/brand-logos"

/**
 * Official brand mark for a provider, gateway, integration or channel.
 *
 * Pass whatever id the surface already holds (`twilio`, `oauth_shopify`,
 * `storage_s3`) or the display name (`"Google Workspace"`); resolution happens
 * in `@/lib/brand-logos`. A brand with no registered artwork renders the
 * initials chip in its brand colour, so nothing ever renders empty.
 */

const SIZES = {
  sm: { box: "h-7 w-7 rounded-lg", img: "h-4 w-4", text: "text-[0.6rem]" },
  md: { box: "h-9 w-9 rounded-xl", img: "h-5 w-5", text: "text-xs" },
  lg: { box: "h-10 w-10 rounded-xl", img: "h-6 w-6", text: "text-xs" },
  xl: { box: "h-12 w-12 rounded-2xl", img: "h-7 w-7", text: "text-sm" },
} as const

export type BrandLogoSize = keyof typeof SIZES

export function BrandLogo({
  brand,
  label,
  size = "md",
  className,
}: {
  /** Provider / gateway / integration / channel id, or the brand's display name. */
  brand: string
  /** Name shown in the initials fallback and the accessible label. */
  label?: string
  size?: BrandLogoSize
  className?: string
}) {
  const resolved = resolveBrand(brand)
  const name = label ?? resolved?.label ?? brand
  const s = SIZES[size]

  if (!resolved?.file) {
    // A known brand with no artwork keeps its own colour; an unknown name (the
    // marketing pages let admins type anything) falls back to the app gradient.
    return (
      <span
        aria-hidden
        className={cn(
          "flex shrink-0 items-center justify-center font-bold uppercase",
          resolved ? "text-white" : "bg-brand-gradient text-primary-foreground",
          s.box,
          s.text,
          className
        )}
        style={resolved ? { backgroundColor: resolved.hex } : undefined}
      >
        {brandInitials(name)}
      </span>
    )
  }

  return (
    <span
      className={cn(
        // A constant light tile keeps dark-on-transparent marks (X, Anthropic,
        // TikTok) legible in dark mode without recolouring the logo.
        "ring-border/60 flex shrink-0 items-center justify-center bg-white ring-1",
        s.box,
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- static local marks, no loader needed */}
      <img src={resolved.file} alt={name} className={cn("object-contain", s.img)} loading="lazy" />
    </span>
  )
}
