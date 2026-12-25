import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, created } from "@/lib/api"
import { LIMITS, throttle } from "@/lib/rate-limit"

/**
 * Public contact form endpoint. Mirrors Laravel ContactController@store:
 * validates name/email/subject/message and creates a ContactMessage row.
 * No auth required (marketing page).
 */
const schema = z.object({
  name: z.string().trim().min(1).max(255),
  email: z.string().trim().email().max(255),
  subject: z.string().trim().max(255).optional().or(z.literal("")),
  message: z.string().trim().min(1).max(5000),
})

function clientIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for")
  if (fwd) return fwd.split(",")[0]!.trim().slice(0, 45)
  return req.headers.get("x-real-ip")?.slice(0, 45) ?? null
}

export const POST = handler(async (req) => {
  // Unauthenticated and it writes a row, so throttle per IP before parsing.
  await throttle(req, "contact-form", LIMITS.contactForm.max, LIMITS.contactForm.windowSec)
  const data = await parseBody(req, schema)

  await prisma.contactMessage.create({
    data: {
      name: data.name,
      email: data.email.toLowerCase(),
      subject: data.subject ? data.subject : null,
      message: data.message,
      ip_address: clientIp(req),
    },
  })

  return created({ ok: true })
})
