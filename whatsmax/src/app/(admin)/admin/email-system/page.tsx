import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { EmailSystemClient } from "@/components/admin/content/email-system-client"
import {
  serializeSmtp,
  templateMeta,
  type TemplateRow,
} from "@/components/admin/content/email-system/shared"

export const metadata = { title: "Email system" }

// Mirrors EmailSystemController@index.
export default async function AdminEmailSystemPage() {
  await requirePermissionPage("view_email_settings")

  const [templateRows, smtpRows] = await Promise.all([
    prisma.template.findMany({ where: { type: "email" }, orderBy: { name: "asc" } }),
    prisma.smtpConfiguration.findMany({ orderBy: [{ is_active: "desc" }, { id: "asc" }] }),
  ])

  const templates: TemplateRow[] = templateRows.map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    subject: t.subject,
    content: t.content,
    enabled: t.enabled,
    ...templateMeta(t.meta),
    updated_at: t.updated_at.toISOString(),
  }))

  // serializeSmtp drops the stored password before anything reaches the client.
  return <EmailSystemClient templates={templates} smtpConfigurations={smtpRows.map(serializeSmtp)} />
}
