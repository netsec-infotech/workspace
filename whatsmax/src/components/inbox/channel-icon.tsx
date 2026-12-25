import { MessageSquare, Mail } from "lucide-react"
import { CHANNELS, CHANNEL_KEYS, channelCap } from "@/modules/inbox/services/channel-registry"
import { resolveBrand } from "@/lib/brand-logos"

/**
 * Channel brand icons + labels — shared by inbox & setup.
 *
 * Labels and colours are projections of the channel registry
 * (`@/modules/inbox/services/channel-registry`); adding a channel there is
 * enough to make it render everywhere these maps are consumed. The artwork is
 * the official mark from `public/brand/logos` (see `@/lib/brand-logos`), so a
 * brand only has to be registered once for every surface to pick it up.
 */
export const CHANNEL_LABELS: Record<string, string> = Object.fromEntries(
  CHANNEL_KEYS.map((k) => [k, CHANNELS[k].brand])
)

export const CHANNEL_COLORS: Record<string, string> = Object.fromEntries(
  CHANNEL_KEYS.map((k) => [k, CHANNELS[k].color])
)

export function ChannelBrandIcon({
  channel,
  className = "h-4 w-4",
}: {
  channel: string
  className?: string
}) {
  const cap = channelCap(channel)
  const color = cap?.color
  // `icon` names the brand mark ("whatsapp" for both the Cloud API and the QR
  // channel); channels with no brand of their own fall through to a glyph.
  const brand = cap?.icon ? resolveBrand(cap.icon) : null

  if (brand?.file) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- static local mark, no loader needed
      <img
        src={brand.file}
        alt={cap?.brand ?? brand.label}
        className={`${className} object-contain`}
        loading="lazy"
      />
    )
  }

  if (cap?.icon === "mail") return <Mail className={className} style={{ color }} />
  return <MessageSquare className={className} style={{ color }} />
}
