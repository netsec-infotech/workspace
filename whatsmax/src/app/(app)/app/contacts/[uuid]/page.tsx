import Link from "next/link"
import { notFound } from "next/navigation"
import { format } from "date-fns"
import { ArrowLeft, Phone, Mail, Globe, Languages, MessageSquare, Check, X } from "lucide-react"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { maskName, maskPhone, maskEmail, maskText, isDemo } from "@/lib/demo"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { ContactDetailActions } from "@/components/contacts/contact-detail-actions"
import { ContactAvatarUploader } from "@/components/contacts/contact-avatar-uploader"
import { avatarUrl as resolveAvatarUrl } from "@/modules/shared/services/contact-service"
import { getT } from "@/lib/t"

// Inbox status badge labels (conversation.status enum → inbox.* keys)
const CONV_STATUS_KEYS: Record<string, string> = {
  open: "inbox.status_open",
  pending: "inbox.status_pending",
  resolved: "inbox.status_resolved",
}

export async function generateMetadata({ params }: { params: Promise<{ uuid: string }> }) {
  const { t } = await getT()
  const workspaceId = await getWorkspaceId()
  const { uuid } = await params
  const contact = workspaceId
    ? await prisma.contact.findFirst({
        where: { uuid, workspace_id: workspaceId, deleted_at: null },
        select: { first_name: true, last_name: true },
      })
    : null
  // Show.jsx: `${first} ${last} · Contact`
  const name = contact ? [contact.first_name, contact.last_name].filter(Boolean).join(" ") : ""
  return { title: name ? `${name} · ${t("contacts_page.contact_alt")}` : t("contacts_page.contact_alt") }
}

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ uuid: string }>
}) {
  await requireUserPage()
  const { t } = await getT()
  const workspaceId = await getWorkspaceId()
  const { uuid } = await params
  if (!workspaceId) notFound()

  const contact = await prisma.contact.findFirst({
    where: { uuid, workspace_id: workspaceId, deleted_at: null },
    include: {
      tagPivots: { include: { tag: true } },
      segmentPivots: { include: { segment: true } },
      conversations: {
        orderBy: { last_message_at: "desc" },
        take: 10,
        include: {
          // Laravel Show: last 5 messages per conversation + the channel name.
          messages: { orderBy: { sent_at: "desc" }, take: 5 },
          channelAccount: { select: { channel: true, display_name: true } },
        },
      },
    },
  })
  if (!contact) notFound()

  // Form chips: every static segment + workspace tag (ContactController::show).
  const [staticSegments, workspaceTags, avatarSrc] = await Promise.all([
    prisma.segment.findMany({
      where: { workspace_id: workspaceId, type: "static" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.contactTag.findMany({
      where: { workspace_id: workspaceId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    resolveAvatarUrl(contact.avatar).catch(() => null),
  ])

  const demo = isDemo()
  const first = demo ? maskName(contact.first_name) : contact.first_name ?? ""
  const last = demo ? maskName(contact.last_name) : contact.last_name ?? ""
  const phone = demo ? maskPhone(contact.phone_e164) : contact.phone_e164 ?? ""
  const email = demo ? maskEmail(contact.email) : contact.email ?? ""
  const name = [first, last].filter(Boolean).join(" ") || phone || email || t("contacts_page.unknown_contact")
  const initials = (first[0] ?? "") + (last[0] ?? "") || phone.slice(-2) || "?"

  const optins = [
    { label: t("contacts_page.channel_wa"), value: contact.opt_in_whatsapp },
    { label: t("contacts_page.channel_sms"), value: contact.opt_in_sms },
    { label: t("common.email"), value: contact.opt_in_email },
  ]
  const customFields = (contact.custom_fields as Record<string, unknown> | null) ?? {}

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/app/contacts">
          <ArrowLeft className="mr-2 h-4 w-4" /> {t("contacts_page.back_to_contacts")}
        </Link>
      </Button>

      <PageHeader title={name}>
        <ContactDetailActions
          contact={{
            uuid: contact.uuid,
            first_name: contact.first_name,
            last_name: contact.last_name,
            phone_e164: contact.phone_e164,
            email: contact.email,
            country: contact.country,
            language: contact.language,
            opt_in_whatsapp: contact.opt_in_whatsapp,
            opt_in_sms: contact.opt_in_sms,
            opt_in_email: contact.opt_in_email,
            segment_ids: contact.segmentPivots
              .filter((p) => p.segment.type === "static")
              .map((p) => p.segment.id),
            tag_names: contact.tagPivots.map((p) => p.tag.name),
          }}
          staticSegments={staticSegments}
          tags={workspaceTags}
        />
      </PageHeader>

      <PageOverview feature="contact-detail" />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <div className="flex flex-col items-center gap-4 text-center">
              <ContactAvatarUploader
                uuid={contact.uuid}
                name={name}
                initials={initials.toUpperCase()}
                avatarUrl={avatarSrc}
                synced={Boolean(contact.avatar?.startsWith("http"))}
              />
              <div>
                <CardTitle>{name}</CardTitle>
                <p className="text-muted-foreground text-sm capitalize">
                  {contact.source ?? "manual"}
                </p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <Phone className="text-muted-foreground h-4 w-4" />
              <span className="font-mono">{phone || "—"}</span>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="text-muted-foreground h-4 w-4" />
              <span>{email || "—"}</span>
            </div>
            <div className="flex items-center gap-2">
              <Globe className="text-muted-foreground h-4 w-4" />
              <span>{contact.country || "—"}</span>
            </div>
            <div className="flex items-center gap-2">
              <Languages className="text-muted-foreground h-4 w-4" />
              <span>{contact.language || "—"}</span>
            </div>
            <Separator />
            <div>
              <p className="mb-2 font-medium">{t("contacts_page.col_tags")}</p>
              <div className="flex flex-wrap gap-1">
                {contact.tagPivots.length === 0 && (
                  <span className="text-muted-foreground">{t("contacts_page.no_tags")}</span>
                )}
                {contact.tagPivots.map((p) => (
                  <Badge
                    key={p.tag.id}
                    variant="secondary"
                    style={{ backgroundColor: `${p.tag.color}20`, color: p.tag.color }}
                  >
                    {p.tag.name}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 font-medium">{t("contacts_page.segments")}</p>
              <div className="flex flex-wrap gap-1">
                {contact.segmentPivots.length === 0 && (
                  <span className="text-muted-foreground">{t("contacts_page.no_segments")}</span>
                )}
                {contact.segmentPivots.map((p) => (
                  <Badge key={p.segment.id} variant="outline">
                    {p.segment.name}
                    {p.segment.type === "dynamic" && (
                      <span className="text-muted-foreground ml-1 text-[10px]">{t("contacts_page.seg_auto_badge")}</span>
                    )}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 font-medium">{t("contacts_page.marketing_consent")}</p>
              <div className="space-y-1">
                {optins.map((o) => (
                  <div key={o.label} className="flex items-center justify-between">
                    <span className="text-muted-foreground">{o.label}</span>
                    {o.value ? (
                      <Check className="h-4 w-4 text-green-700 dark:text-green-400" />
                    ) : (
                      <X className="text-muted-foreground h-4 w-4" />
                    )}
                  </div>
                ))}
              </div>
            </div>
            <Separator />
            <p className="text-muted-foreground text-xs">
              {t("contacts_page.added_on", { date: format(contact.created_at, "MMM d, yyyy") })}
            </p>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          {Object.keys(customFields).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>{t("contacts_page.custom_fields")}</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  {Object.entries(customFields).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd>{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{t("contacts_page.recent_conversations")}</CardTitle>
            </CardHeader>
            <CardContent>
              {contact.conversations.length === 0 ? (
                <p className="text-muted-foreground text-sm">{t("contacts_page.no_conversations")}</p>
              ) : (
                <ul className="divide-y">
                  {contact.conversations.map((conv) => {
                    const channel = conv.channelAccount?.channel ?? t("contacts_page.unknown_channel")
                    return (
                      <li key={conv.id}>
                        <Link
                          href={`/app/inbox/${conv.uuid}`}
                          className="hover:bg-muted/50 -mx-2 flex items-start gap-3 rounded-md px-2 py-3"
                        >
                          <MessageSquare className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex min-w-0 items-center gap-2">
                                <span className="truncate text-sm font-medium capitalize">
                                  {channel}
                                </span>
                                <Badge
                                  variant={conv.status === "open" ? "default" : "secondary"}
                                  className="capitalize"
                                >
                                  {CONV_STATUS_KEYS[conv.status] ? t(CONV_STATUS_KEYS[conv.status]) : conv.status}
                                </Badge>
                              </span>
                              {conv.last_message_at && (
                                <span className="text-muted-foreground text-xs">
                                  {format(conv.last_message_at, "MMM d, HH:mm")}
                                </span>
                              )}
                            </div>
                            {conv.messages.length === 0 ? (
                              <p className="text-muted-foreground truncate text-sm">—</p>
                            ) : (
                              <div className="mt-1 space-y-1">
                                {[...conv.messages].reverse().map((msg) => (
                                  <p
                                    key={msg.id}
                                    className={
                                      msg.direction === "in"
                                        ? "bg-muted w-fit max-w-xs truncate rounded-lg px-2 py-1 text-sm"
                                        : "bg-primary text-primary-foreground ml-auto w-fit max-w-xs truncate rounded-lg px-2 py-1 text-sm"
                                    }
                                  >
                                    {demo ? maskText(msg.body ?? "") : msg.body || t("contacts_page.media_placeholder")}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
