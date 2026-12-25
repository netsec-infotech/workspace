import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { SupportCreateForm } from "@/components/admin/content/support-create-form"

export const metadata = { title: "New support ticket" }

/** Mirrors Admin SupportTicketController@create + Pages/Admin/Support/Create.jsx. */
export default async function AdminSupportCreatePage() {
  await requirePermissionPage("manage_settings")

  const customers = await prisma.user.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true },
  })

  return <SupportCreateForm customers={customers} />
}
