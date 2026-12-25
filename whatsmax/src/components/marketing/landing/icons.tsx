import { createElement } from "react"
import {
  ArrowRight,
  BarChart2,
  CheckCircle,
  Cpu,
  Globe,
  Layout,
  MessageSquare,
  Server,
  Share2,
  ShieldCheck,
  Star,
  TrendingUp,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react"

/**
 * The icon slugs the site-content editor offers (Index.jsx ICON_OPTIONS),
 * mapped to lucide components — the port of Welcome.jsx's ICONS table. Unknown
 * or blank slugs fall back to a star so a typo never blanks a card.
 */
export const LANDING_ICONS: Record<string, LucideIcon> = {
  cpu: Cpu,
  "message-square": MessageSquare,
  "bar-chart-2": BarChart2,
  users: Users,
  "share-2": Share2,
  "shield-check": ShieldCheck,
  zap: Zap,
  star: Star,
  layout: Layout,
  "arrow-right": ArrowRight,
  globe: Globe,
  "trending-up": TrendingUp,
  "check-circle": CheckCircle,
  server: Server,
}

export function landingIcon(slug: string | undefined): LucideIcon {
  return (slug && LANDING_ICONS[slug]) || Star
}

/** Render an icon by its slug — looked up in the table rather than created in render. */
export function LandingIcon({ slug, className }: { slug: string | undefined; className?: string }) {
  return createElement(landingIcon(slug), { className, "aria-hidden": true })
}
