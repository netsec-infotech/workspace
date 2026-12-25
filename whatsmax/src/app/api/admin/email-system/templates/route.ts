import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { templateMeta } from "@/components/admin/content/email-system/shared"

const templateCreateSchema = z.object({
  name: z.string().trim().min(1).max(255),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, "Use lowercase letters, numbers, hyphens or underscores."),
  subject: z.string().max(255).optional().nullable(),
  type: z.string().max(32).default("email"),
  content: z.string().max(1_000_000).optional().nullable(),
  enabled: z.boolean(),
})

export const GET = handler(async () => {
  await requirePermission("view_email_settings")
  const templates = await prisma.template.findMany({
    where: { type: "email" },
    orderBy: { name: "asc" },
  })
  // `description` / `placeholders` are lifted out of `meta`, as EmailSystemController@index does.
  return ok(templates.map((t) => ({ ...t, ...templateMeta(t.meta) })))
})

export const POST = handler(async (req) => {
  await requirePermission("manage_email_settings")
  guardDemo()
  const data = await parseBody(req, templateCreateSchema)

  const exists = await prisma.template.findUnique({ where: { slug: data.slug } })
  if (exists) return fail("A template with that slug already exists.", 422)

  const template = await prisma.template.create({
    data: {
      name: data.name,
      slug: data.slug,
      subject: data.subject ?? null,
      type: data.type || "email",
      content: data.content ?? null,
      enabled: data.enabled,
    },
  })
  return created({ ...template, ...templateMeta(template.meta) })
})
