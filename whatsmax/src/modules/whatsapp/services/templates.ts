import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { isDemo, maskPhone } from "@/lib/demo"

/**
 * Read-side helpers for the template index + editor pages — port of
 * WhatsappTemplateController@index / @create / @edit.
 */

export interface TemplatePhoneNumber {
  phone_number_id: string
  display_phone: string | null
  verified_name: string | null
  waba_id: string | null
}

/** Every phone number of the workspace's WABAs, with the Meta WABA id it belongs to. */
export async function listTemplatePhoneNumbers(workspaceId: number): Promise<TemplatePhoneNumber[]> {
  const phones = await prisma.whatsappPhoneNumber.findMany({
    where: { waba: { workspace_id: workspaceId } },
    include: { waba: { select: { waba_id: true } } },
    orderBy: { id: "asc" },
  })
  const demo = isDemo()
  return phones.map((p) => ({
    phone_number_id: p.phone_number_id,
    // WhatsappPhoneNumber::demoMask
    display_phone: demo && p.display_phone ? maskPhone(p.display_phone) : p.display_phone,
    verified_name: p.verified_name,
    waba_id: p.waba?.waba_id ?? null,
  }))
}

export const TEMPLATE_STATUSES = ["APPROVED", "PENDING", "REJECTED", "PAUSED"] as const
export type TemplateStatusFilter = (typeof TEMPLATE_STATUSES)[number]

export interface TemplateFilters {
  status?: string | null
  search?: string | null
  phone_number_id?: string | null
}

/** Workspace-scoped `where` for the index filters (status / name search / phone → WABA). */
export function templateWhere(
  workspaceId: number,
  filters: TemplateFilters,
  phoneNumbers: TemplatePhoneNumber[]
): Prisma.WhatsappTemplateWhereInput {
  const where: Prisma.WhatsappTemplateWhereInput = { workspace_id: workspaceId }

  const status = (filters.status ?? "").toUpperCase()
  if ((TEMPLATE_STATUSES as readonly string[]).includes(status)) {
    where.status = status as TemplateStatusFilter
  }

  const search = (filters.search ?? "").trim()
  if (search) where.name = { contains: search }

  if (filters.phone_number_id) {
    const phone = phoneNumbers.find((p) => p.phone_number_id === filters.phone_number_id)
    if (phone?.waba_id) where.waba_id = phone.waba_id
  }
  return where
}

export async function listTemplates(
  workspaceId: number,
  filters: TemplateFilters,
  phoneNumbers: TemplatePhoneNumber[]
) {
  return prisma.whatsappTemplate.findMany({
    where: templateWhere(workspaceId, filters, phoneNumbers),
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
  })
}
