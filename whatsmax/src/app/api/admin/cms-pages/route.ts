import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"

export const cmsPageSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens."),
  title: z.string().trim().min(1).max(255),
  content: z.string().max(1_000_000).optional().nullable(),
  meta_title: z.string().max(255).optional().nullable(),
  meta_description: z.string().max(500).optional().nullable(),
  published: z.boolean(),
  layout: z.enum(["marketing", "legal"]),
})

export const GET = handler(async () => {
  await requirePermission("view_settings")
  const pages = await prisma.cmsPage.findMany({ orderBy: { created_at: "desc" } })
  return ok(pages)
})

export const POST = handler(async (req) => {
  await requirePermission("manage_settings")
  guardDemo()
  const data = await parseBody(req, cmsPageSchema)

  const exists = await prisma.cmsPage.findUnique({ where: { slug: data.slug } })
  if (exists) return fail("A page with that slug already exists.", 422)

  const page = await prisma.cmsPage.create({
    data: {
      slug: data.slug,
      title: data.title,
      content: data.content ?? null,
      meta_title: data.meta_title ?? null,
      meta_description: data.meta_description ?? null,
      published: data.published,
      layout: data.layout,
    },
  })
  return created(page)
})
