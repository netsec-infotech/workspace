import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, fail, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { templateMeta } from "@/components/admin/content/email-system/shared"

type Ctx = { params: Promise<{ id: string }> }

const templateUpdateSchema = z.object({
  name: z.string().trim().min(1).max(255),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, "Use lowercase letters, numbers, hyphens or underscores."),
  subject: z.string().max(255).optional().nullable(),
  content: z.string().max(1_000_000).optional().nullable(),
  enabled: z.boolean(),
})

export const PUT = handler(async (req, ctx: Ctx) => {
  await requirePermission("manage_email_settings")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Template")
  const template = await prisma.template.findUnique({ where: { id } })
  if (!template) throw notFound("Template not found.")

  const data = await parseBody(req, templateUpdateSchema)
  const slugClash = await prisma.template.findFirst({ where: { slug: data.slug, id: { not: id } } })
  if (slugClash) return fail("A template with that slug already exists.", 422)

  const updated = await prisma.template.update({
    where: { id },
    data: {
      name: data.name,
      slug: data.slug,
      subject: data.subject ?? null,
      content: data.content ?? null,
      enabled: data.enabled,
    },
  })
  return ok({ ...updated, ...templateMeta(updated.meta) })
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requirePermission("manage_email_settings")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Template")
  const template = await prisma.template.findUnique({ where: { id } })
  if (!template) throw notFound("Template not found.")
  await prisma.template.delete({ where: { id } })
  return noContent()
})
