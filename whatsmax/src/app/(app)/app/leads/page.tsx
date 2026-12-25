import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import { listLeads, listJobs, maskLead } from "@/modules/leads/services/lead-service"
import { LeadsClient, type LeadRow, type JobRow } from "@/components/leads/leads-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("leads.title") }
}

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>
}) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const sp = await searchParams
  const page = Number(sp.page ?? "1") || 1

  if (!workspaceId) {
    return (
      <LeadsClient
        leads={[]}
        jobs={[]}
        total={0}
        page={1}
        perPage={50}
        lastPage={1}
        filters={{}}
      />
    )
  }

  const [result, jobs] = await Promise.all([
    listLeads(workspaceId, { search: sp.search, page }),
    listJobs(workspaceId, 10),
  ])

  // maskLead is a no-op outside demo mode (Lead::demoMask).
  const leads: LeadRow[] = result.data.map((row) => {
    const l = maskLead(row)
    return {
      id: l.id,
      name: l.name,
      phone: l.phone,
      email: l.email,
      website: l.website,
      address: l.address,
      city: l.city,
      country: l.country,
      category: l.category,
      rating: l.rating === null ? null : Number(l.rating),
      review_count: l.review_count,
      score: l.score,
      score_band: l.score_band,
      pushed_to_contacts: l.pushed_to_contacts,
      created_at: l.created_at.toISOString(),
    }
  })

  const jobRows: JobRow[] = jobs.map((j) => ({
    id: j.id,
    keyword: j.keyword,
    location: j.location,
    radius_meters: j.radius_meters,
    status: j.status,
    leads_found: j.leads_found,
    error: j.error,
    created_at: j.created_at.toISOString(),
  }))

  return (
    <LeadsClient
      leads={leads}
      jobs={jobRows}
      total={result.total}
      page={result.page}
      perPage={result.perPage}
      lastPage={result.lastPage}
      filters={{ search: sp.search }}
    />
  )
}
