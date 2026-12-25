import {
  LayoutDashboard,
  CreditCard,
  Package,
  FileText,
  Users,
  Settings,
  Layers,
  Rocket,
  Webhook,
  Key,
  BookOpen,
  Image,
  Radio,
  Inbox,
  Bot,
  Database,
  Zap,
  Share2,
  MapPin,
  Tag,
  LifeBuoy,
  Mail,
  MessageSquare,
  ShoppingBag,
  CalendarDays,
  Receipt,
  Globe,
  Coins,
  ShieldCheck,
  Server,
  ListTree,
  Columns3,
  Building2,
  Megaphone,
  Plug,
  BarChart3,
  Code2,
  MessageSquareText,
  MessageSquareReply,
  MessageCircle,
  Send,
  Smartphone,
  Newspaper,
  AtSign,
  Sparkles,
  Percent,
  Landmark,
  Timer,
  PlugZap,
  type LucideIcon,
} from "lucide-react"

export interface NavItem {
  labelKey?: string
  label?: string
  href: string
  icon: LucideIcon
  /** Path prefix used to compute the active state (defaults to href). */
  match?: string
  external?: boolean
  /**
   * Admin RBAC: permission key(s) required to see the item (any-of). Mirrors
   * `permission` / `permissionAlt` in Laravel's AdminLayout.jsx. Items without
   * one are visible to every admin.
   */
  permission?: string | string[]
}

export interface NavGroup {
  labelKey?: string
  label?: string
  /** Shown beside the group heading; helps the eye find a section by shape. */
  icon?: LucideIcon
  /**
   * Pinned open. Set on the sections used every day; the rest collapse so a
   * fifteen-group nav is not one long undifferentiated scroll. A group holding
   * the current page always opens regardless.
   */
  alwaysOpen?: boolean
  items: NavItem[]
}

/** Client/app sidebar — mirrors useClientNav.jsx (usage-frequency order). */
export const clientNav: NavGroup[] = [
  {
    labelKey: "nav.group_overview",
    icon: LayoutDashboard,
    alwaysOpen: true,
    items: [{ labelKey: "nav.dashboard", href: "/app", icon: LayoutDashboard, match: "/app" }],
  },
  {
    labelKey: "nav.group_inbox",
    icon: Inbox,
    alwaysOpen: true,
    items: [
      { labelKey: "nav.inbox", href: "/app/inbox", icon: Inbox },
      { labelKey: "nav.channel_setup", href: "/app/inbox/setup", icon: PlugZap },
    ],
  },
  {
    labelKey: "nav.group_social_media",
    icon: Share2,
    alwaysOpen: true,
    items: [
      { labelKey: "nav.post_composer", href: "/app/social/composer", icon: FileText },
      { labelKey: "nav.posts", href: "/app/social/posts", icon: Newspaper },
      { labelKey: "nav.calendar", href: "/app/social/calendar", icon: CalendarDays },
      { labelKey: "nav.social_accounts", href: "/app/social/accounts", icon: AtSign },
    ],
  },
  {
    labelKey: "nav.group_messaging",
    icon: MessageSquare,
    alwaysOpen: true,
    items: [
      { labelKey: "nav.templates", href: "/app/whatsapp/templates", icon: MessageSquareText },
      { labelKey: "nav.auto_replies", href: "/app/whatsapp/auto-replies", icon: MessageSquareReply },
      { labelKey: "nav.chat_widget", href: "/app/whatsapp/widget", icon: MessageCircle },
    ],
  },
  {
    labelKey: "nav.group_contacts",
    icon: Users,
    alwaysOpen: true,
    items: [
      { labelKey: "nav.contacts", href: "/app/contacts", icon: Users },
      { labelKey: "nav.segments", href: "/app/segments", icon: Tag },
    ],
  },
  {
    labelKey: "nav.group_broadcasting",
    icon: Megaphone,
    alwaysOpen: true,
    items: [
      { labelKey: "nav.campaigns", href: "/app/campaigns", icon: Send },
      { labelKey: "nav.sms_gateways", href: "/app/sms-gateways", icon: Smartphone },
      { labelKey: "nav.email_server", href: "/app/email-server", icon: Mail },
    ],
  },
  {
    labelKey: "nav.group_automations",
    icon: Zap,
    alwaysOpen: true,
    items: [{ labelKey: "nav.automations", href: "/app/automations", icon: Zap }],
  },
  {
    labelKey: "nav.group_ecommerce",
    icon: ShoppingBag,
    items: [
      { labelKey: "nav.orders", href: "/app/ecommerce/orders", icon: Package },
      { labelKey: "nav.products", href: "/app/ecommerce/products", icon: Tag },
      { labelKey: "nav.stores", href: "/app/ecommerce/stores", icon: ShoppingBag },
    ],
  },
  {
    labelKey: "nav.group_ai",
    icon: Bot,
    items: [
      { labelKey: "nav.chatbots", href: "/app/ai/chatbots", icon: Bot },
      { labelKey: "nav.knowledge_bases", href: "/app/ai/knowledge-bases", icon: Database },
      { labelKey: "nav.ai_providers", href: "/app/ai/providers", icon: Sparkles },
    ],
  },
  {
    labelKey: "nav.group_leads",
    icon: MapPin,
    items: [
      { labelKey: "nav.lead_scraper", href: "/app/leads", icon: MapPin },
      { labelKey: "nav.lead_pipeline", href: "/app/leads/pipeline", icon: Columns3 },
    ],
  },
  {
    labelKey: "nav.group_reports",
    icon: BarChart3,
    items: [
      { labelKey: "nav.reports_inbox", href: "/app/reports/inbox", icon: Inbox },
      { labelKey: "nav.campaigns", href: "/app/reports/campaigns", icon: Send },
      { labelKey: "nav.automations", href: "/app/reports/automations", icon: Zap },
      { labelKey: "nav.ai_usage", href: "/app/reports/ai", icon: Bot },
      { labelKey: "nav.social", href: "/app/reports/social", icon: Share2 },
    ],
  },
  {
    labelKey: "nav.group_support",
    icon: LifeBuoy,
    items: [{ labelKey: "nav.support_tickets", href: "/app/support", icon: LifeBuoy }],
  },
  {
    labelKey: "nav.group_billing",
    icon: CreditCard,
    items: [
      { labelKey: "nav.subscription", href: "/app/subscription", icon: CreditCard },
      { labelKey: "nav.billing", href: "/app/billing", icon: Receipt },
      { labelKey: "nav.plans", href: "/app/pricing", icon: Package },
    ],
  },
  {
    labelKey: "nav.group_developer",
    icon: Code2,
    items: [
      { labelKey: "nav.api_tokens", href: "/app/api-tokens", icon: Key },
      { labelKey: "nav.webhooks", href: "/app/webhooks", icon: Webhook },
      { labelKey: "nav.api_docs", href: "/app/api-docs", icon: BookOpen },
      { labelKey: "nav.media_library", href: "/app/media", icon: Image },
    ],
  },
  {
    labelKey: "nav.group_account",
    icon: Settings,
    items: [
      { labelKey: "ui.getting_started", href: "/app/onboarding", icon: Rocket },
      { labelKey: "nav.workspaces", href: "/app/workspaces", icon: Layers },
      { labelKey: "nav.settings", href: "/app/settings", icon: Settings },
      { labelKey: "nav.team", href: "/app/team", icon: Users },
      { labelKey: "nav.audit_log", href: "/app/audit-log", icon: FileText },
    ],
  },
]

/** Admin panel sidebar. */
export const adminNav: NavGroup[] = [
  {
    labelKey: "nav.group_overview",
    icon: LayoutDashboard,
    alwaysOpen: true,
    items: [{ labelKey: "admin.dashboard", href: "/admin", icon: LayoutDashboard, match: "/admin" }],
  },
  {
    labelKey: "nav.group_clients_billing",
    icon: CreditCard,
    alwaysOpen: true,
    items: [
      { labelKey: "admin.client_management", href: "/admin/clients", icon: Building2, permission: "view_clients" },
      { labelKey: "admin.nav.plans", href: "/admin/plans", icon: Package, permission: "view_plans" },
      { labelKey: "admin.nav.subscriptions", href: "/admin/subscriptions", icon: CreditCard, permission: "view_subscriptions" },
      { labelKey: "admin.nav.payments", href: "/admin/payments", icon: Receipt, permission: "view_payment_gateways" },
      { labelKey: "admin.payment_gateways", href: "/admin/payment-gateways", icon: Landmark, permission: "view_payment_gateways" },
      { labelKey: "admin.nav.coupons", href: "/admin/coupons", icon: Tag, permission: "view_plans" },
      { labelKey: "admin.tax_rates", href: "/admin/tax-rates", icon: Percent, permission: "view_plans" },
    ],
  },
  {
    labelKey: "nav.group_content",
    icon: FileText,
    items: [
      { labelKey: "admin.landing_page", href: "/admin/landing-page", icon: Megaphone, permission: "view_settings" },
      { labelKey: "admin.cms_pages", href: "/admin/cms-pages", icon: FileText, permission: "view_settings" },
      { labelKey: "admin.email", href: "/admin/email-system", icon: Mail, permission: "view_email_settings" },
      { labelKey: "admin.nav.support", href: "/admin/support", icon: LifeBuoy, permission: "view_settings" },
    ],
  },
  {
    labelKey: "nav.group_configuration",
    icon: Settings,
    items: [
      { labelKey: "admin.languages", href: "/admin/locales", icon: Globe, permission: "view_languages" },
      { labelKey: "admin.nav.currencies", href: "/admin/currencies", icon: Coins, permission: "view_currencies" },
      { labelKey: "admin.nav.integrations", href: "/admin/integrations", icon: Plug, permission: "manage_integrations" },
      { labelKey: "admin.nav.ai", href: "/admin/ai", icon: Bot, permission: "view_settings" },
      { labelKey: "admin.nav.settings", href: "/admin/settings", icon: Settings, permission: "view_settings" },
      { labelKey: "admin.pusher_settings", href: "/admin/pusher", icon: Radio, permission: "manage_settings" },
    ],
  },
  {
    labelKey: "nav.group_system",
    icon: Server,
    items: [
      { labelKey: "admin.roles_permissions", href: "/admin/roles", icon: ShieldCheck, permission: ["view_admin_roles", "manage_admin_roles"] },
      { labelKey: "admin.nav.admins", href: "/admin/admins", icon: Users, permission: "view_admins" },
      { labelKey: "admin.audit_log", href: "/admin/audit-log", icon: ListTree, permission: "view_settings" },
      { labelKey: "admin.cron_setup", href: "/admin/cron", icon: Timer, permission: "view_settings" },
      { labelKey: "admin.nav.queue", href: "/admin/queue", icon: Layers, permission: "view_settings" },
    ],
  },
]

/**
 * Drop the items an admin may not see, then any group left empty — mirrors
 * `useAdminNav()` in Laravel's AdminLayout.jsx. `"*"` is the super-admin grant.
 */
export function filterNavByPermissions(groups: NavGroup[], permissions: readonly string[]): NavGroup[] {
  const mine = new Set(permissions)
  if (mine.has("*")) return groups
  return groups
    .map((g) => ({
      ...g,
      items: g.items.filter((item) => {
        if (!item.permission) return true
        const wanted = Array.isArray(item.permission) ? item.permission : [item.permission]
        return wanted.some((k) => mine.has(k))
      }),
    }))
    .filter((g) => g.items.length > 0)
}
