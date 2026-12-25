import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { maskContact } from "@/lib/demo"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/page-header"
import {
  SegmentContactsClient,
  type SegmentMember,
} from "@/components/segments/segment-contacts-client"
import { getT } from "@/lib/t"

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { t } = await getT()
  const workspaceId = await getWorkspaceId()
  const segmentId = Number((await params).id)
  const segment =
    workspaceId && Number.isInteger(segmentId) && segmentId > 0
      ? await prisma.segment.findFirst({ where: { id: segmentId, workspace_id: workspaceId }, select: { name: true } })
      : null
  return { title: segment ? t("contacts_page.seg_head_title", { name: segment.name }) : t("contacts_page.segments") }
}

const contactSelect = {
  id: true,
  uuid: true,
  first_name: true,
  last_name: true,
  phone_e164: true,
  email: true,
} as const

function toMember(c: {
  id: number
  uuid: string
  first_name: string | null
  last_name: string | null
  phone_e164: string | null
  email: string | null
}): SegmentMember {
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
  }
}

/**
 * Static segment membership manager — ports SegmentController::manageContacts
 * + Pages/Contacts/SegmentContacts.jsx. Dynamic segments are rule-driven
 * (403 in Laravel) → not found here.
 */
export default async function SegmentContactsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ search?: string }>
}) {
  await requireUserPage()
  const { t } = await getT()
  const workspaceId = await getWorkspaceId()
  const { id } = await params
  const { search } = await searchParams
  const segmentId = Number(id)
  if (!workspaceId || !Number.isInteger(segmentId) || segmentId <= 0) notFound()

  const segment = await prisma.segment.findFirst({
    where: { id: segmentId, workspace_id: workspaceId },
  })
  if (!segment || segment.type !== "static") notFound()

  const [members, available] = await Promise.all([
    prisma.contact.findMany({
      where: {
        workspace_id: workspaceId,
        deleted_at: null,
        segmentPivots: { some: { segment_id: segment.id } },
      },
      orderBy: { first_name: "asc" },
      select: contactSelect,
    }),
    prisma.contact.findMany({
      where: {
        workspace_id: workspaceId,
        deleted_at: null,
        segmentPivots: { none: { segment_id: segment.id } },
        ...(search
          ? {
              OR: [
                { first_name: { contains: search } },
                { last_name: { contains: search } },
                { phone_e164: { contains: search } },
                { email: { contains: search } },
              ],
            }
          : {}),
      },
      orderBy: { first_name: "asc" },
      take: 50,
      select: contactSelect,
    }),
  ])

  return (
    <div className="max-w-5xl space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/app/segments">
          <ArrowLeft className="mr-2 h-4 w-4" /> {t("contacts_page.back_to_segments")}
        </Link>
      </Button>
      <PageHeader
        title={t("contacts_page.seg_manage_title", { name: segment.name })}
        description={t("contacts_page.seg_manage_subtitle")}
      />
      <SegmentContactsClient
        segment={{ id: segment.id, name: segment.name }}
        members={members.map(toMember)}
        available={available.map(toMember)}
        search={search ?? ""}
      />
    </div>
  )
}
