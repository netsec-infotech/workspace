import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseQuery, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { isDemo, maskName, maskPhone } from "@/lib/demo"

/**
 * GET /api/app/search?q= — client quick-search (⌘K). Port of
 * Client\SearchController@search: navigation pages, plus the tenant records a
 * palette is actually used to jump to (contacts, conversations, campaigns) —
 * the same shape the admin palette already returns.
 */

const querySchema = z.object({ q: z.string().optional() })

interface SearchResult {
  type: "page" | "contact" | "conversation" | "campaign"
  label: string
  sub?: string
  href: string
  icon: string
}

/**
 * Searchable destinations. Labels are the English strings the palette matches
 * on; the sidebar renders its own translated copies from src/config/nav.ts.
 */
const NAV_ITEMS: Array<{ label: string; href: string; icon: string }> = [
  { label: "Dashboard", href: "/app", icon: "LayoutDashboard" },
  { label: "Inbox", href: "/app/inbox", icon: "Inbox" },
  { label: "Contacts", href: "/app/contacts", icon: "Users" },
  { label: "Segments", href: "/app/segments", icon: "Layers" },
  { label: "Campaigns", href: "/app/campaigns", icon: "Radio" },
  { label: "Automations", href: "/app/automations", icon: "Zap" },
  { label: "Chatbots", href: "/app/ai/chatbots", icon: "Bot" },
  { label: "Knowledge Bases", href: "/app/ai/knowledge-bases", icon: "Database" },
  { label: "AI Providers", href: "/app/ai/providers", icon: "Bot" },
  { label: "WhatsApp Templates", href: "/app/whatsapp/templates", icon: "MessageSquare" },
  { label: "WhatsApp Widget", href: "/app/whatsapp/widget", icon: "MessageSquare" },
  { label: "Auto Replies", href: "/app/whatsapp/auto-replies", icon: "MessageSquare" },
  { label: "Social Accounts", href: "/app/social/accounts", icon: "Share2" },
  { label: "Social Composer", href: "/app/social/composer", icon: "Share2" },
  { label: "Social Calendar", href: "/app/social/calendar", icon: "CalendarDays" },
  { label: "Stores", href: "/app/ecommerce/stores", icon: "ShoppingBag" },
  { label: "Orders", href: "/app/ecommerce/orders", icon: "Receipt" },
  { label: "Products", href: "/app/ecommerce/products", icon: "Package" },
  { label: "Lead Scraper", href: "/app/leads", icon: "MapPin" },
  { label: "Lead Pipeline", href: "/app/leads/pipeline", icon: "Columns3" },
  { label: "Email Server", href: "/app/email-server", icon: "Mail" },
  { label: "SMS Gateways", href: "/app/sms-gateways", icon: "MessageSquare" },
  { label: "Support Tickets", href: "/app/support", icon: "LifeBuoy" },
  { label: "Subscription", href: "/app/subscription", icon: "CreditCard" },
  { label: "Billing History", href: "/app/billing", icon: "CreditCard" },
  { label: "Pricing / Plans", href: "/app/pricing", icon: "Package" },
  { label: "API Tokens", href: "/app/api-tokens", icon: "Key" },
  { label: "Webhooks", href: "/app/webhooks", icon: "Webhook" },
  { label: "API Docs", href: "/app/api-docs", icon: "BookOpen" },
  { label: "Media Library", href: "/app/media", icon: "Image" },
  { label: "Workspaces", href: "/app/workspaces", icon: "Layers" },
  { label: "Settings", href: "/app/settings", icon: "Settings" },
  { label: "Team", href: "/app/team", icon: "Users" },
  { label: "Audit Log", href: "/app/audit-log", icon: "FileText" },
  { label: "Notifications", href: "/app/notifications", icon: "Bell" },
  { label: "Profile", href: "/app/profile", icon: "User" },
  { label: "Two-Factor Auth", href: "/app/profile?tab=security", icon: "ShieldCheck" },
  { label: "Sessions", href: "/app/profile?tab=sessions", icon: "Monitor" },
  { label: "Notification Preferences", href: "/app/settings/notifications", icon: "Bell" },
  { label: "Export Data", href: "/app/settings/data-export", icon: "Download" },
  { label: "Getting Started", href: "/app/onboarding", icon: "Rocket" },
]

function contactLabel(c: { first_name: string | null; last_name: string | null }): string {
  const name = [c.first_name, c.last_name].filter(Boolean).join(" ").trim()
  return name || "Unnamed contact"
}

export const GET = handler(async (req) => {
  await requireUser()

  const query = (parseQuery(req, querySchema).q ?? "").trim()
  if (query.length < 2) return ok({ results: [] })

  const lower = query.toLowerCase()
  const results: SearchResult[] = []

  for (const item of NAV_ITEMS) {
    if (item.label.toLowerCase().includes(lower)) {
      results.push({ ...item, type: "page" })
    }
  }

  // Records are workspace-scoped; without a workspace only pages are searchable.
  const workspaceId = await getWorkspaceId()
  if (!workspaceId) return ok({ results: results.slice(0, 15) })

  const [contacts, campaigns] = await Promise.all([
    prisma.contact.findMany({
      where: {
        workspace_id: workspaceId,
        deleted_at: null,
        OR: [
          { first_name: { contains: query } },
          { last_name: { contains: query } },
          { phone_e164: { contains: query } },
          { email: { contains: query } },
        ],
      },
      take: 5,
      orderBy: { id: "desc" },
      select: { uuid: true, first_name: true, last_name: true, phone_e164: true },
    }),
    prisma.campaign.findMany({
      where: { workspace_id: workspaceId, name: { contains: query } },
      take: 5,
      orderBy: { id: "desc" },
      select: { uuid: true, name: true, channel: true, status: true },
    }),
  ])

  // Conversations have no searchable text of their own — they are found through
  // the contact they belong to.
  const conversations = await prisma.conversation.findMany({
    where: {
      workspace_id: workspaceId,
      contact: {
        OR: [
          { first_name: { contains: query } },
          { last_name: { contains: query } },
          { phone_e164: { contains: query } },
        ],
      },
    },
    take: 5,
    orderBy: { last_message_at: "desc" },
    select: {
      uuid: true,
      status: true,
      contact: { select: { first_name: true, last_name: true } },
    },
  })

  const demo = isDemo()

  for (const c of contacts) {
    results.push({
      type: "contact",
      label: demo ? maskName(contactLabel(c)) : contactLabel(c),
      sub: demo ? maskPhone(c.phone_e164) : (c.phone_e164 ?? undefined),
      href: `/app/contacts/${c.uuid}`,
      icon: "User",
    })
  }
  for (const c of conversations) {
    const name = contactLabel(c.contact)
    results.push({
      type: "conversation",
      label: demo ? maskName(name) : name,
      sub: c.status,
      href: `/app/inbox/${c.uuid}`,
      icon: "Inbox",
    })
  }
  for (const c of campaigns) {
    results.push({
      type: "campaign",
      label: c.name,
      sub: `${c.channel} · ${c.status}`,
      href: `/app/campaigns/${c.uuid}`,
      icon: "Radio",
    })
  }

  return ok({ results: results.slice(0, 20) })
})
