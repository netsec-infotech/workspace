import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { listContacts } from "@/modules/shared/services/contact-service"
import { maskContact } from "@/lib/demo"
import { ContactsClient, type ContactRow } from "@/components/contacts/contacts-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("contacts_page.title") }
}

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; tag?: string; segment?: string; page?: string }>
}) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const sp = await searchParams
  const page = Number(sp.page ?? "1") || 1
  const segmentId = Number(sp.segment) || undefined

  if (!workspaceId) {
    return (
      <ContactsClient
        contacts={[]}
        total={0}
        page={1}
        perPage={50}
        lastPage={1}
        tags={[]}
        segments={[]}
        filters={{}}
      />
    )
  }

  const [result, tags, segments, activeSegment] = await Promise.all([
    listContacts(workspaceId, { search: sp.search, tag: sp.tag, segment: segmentId, page }),
    prisma.contactTag.findMany({
      where: { workspace_id: workspaceId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    // Static segments feed the add/edit form chips and the bulk "Segments" modal
    // (ContactController::index passes the same list).
    prisma.segment.findMany({
      where: { workspace_id: workspaceId, type: "static" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    segmentId
      ? prisma.segment.findFirst({
          where: { id: segmentId, workspace_id: workspaceId },
          select: { id: true, name: true },
        })
      : null,
  ])

  const contacts: ContactRow[] = result.data.map((c) => {
    const masked = maskContact({
      first_name: c.first_name,
      last_name: c.last_name,
      phone_e164: c.phone_e164,
      email: c.email,
    })
    return {
      id: c.id,
      uuid: c.uuid,
      first_name: masked.first_name as string | null,
      last_name: masked.last_name as string | null,
      phone_e164: masked.phone_e164 as string | null,
      email: masked.email as string | null,
      country: c.country,
      language: c.language,
      opt_in_whatsapp: c.opt_in_whatsapp,
      opt_in_sms: c.opt_in_sms,
      opt_in_email: c.opt_in_email,
      created_at: c.created_at.toISOString(),
      avatar_url: c.avatar_url,
      segment_ids: c.segmentPivots.filter((p) => p.segment.type === "static").map((p) => p.segment.id),
      tag_names: c.tagPivots.map((p) => p.tag.name),
      tagPivots: c.tagPivots.map((p) => ({
        tag: { id: p.tag.id, name: p.tag.name, color: p.tag.color },
      })),
    }
  })

  return (
    <ContactsClient
      contacts={contacts}
      total={result.total}
      page={result.page}
      perPage={result.perPage}
      lastPage={result.lastPage}
      tags={tags}
      segments={segments}
      filters={{
        search: sp.search,
        tag: sp.tag,
        segment: activeSegment ? { id: activeSegment.id, name: activeSegment.name } : undefined,
      }}
    />
  )
}
