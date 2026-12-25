import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { clearSessions } from "@/app/api/auth/session-registry"
import { isValidTimezone } from "@/lib/format-tz"
import { verificationLink } from "@/app/api/auth/verification"
import { sendTemplatedMail } from "@/lib/mail-templates"
import { env } from "@/lib/env"

/**
 * Update the current user's profile — name, email, locale, timezone, theme.
 * Mirrors ProfileController::update + Settings preferences.
 */

const schema = z.object({
  name: z.string().trim().min(1).max(255),
  email: z.string().email().max(255),
  locale: z.string().max(10).nullable().optional(),
  timezone: z.string().max(64).nullable().optional(),
  // Optional: the topbar toggle persists the theme; kept for older callers.
  theme: z.enum(["light", "dark"]).optional(),
})

export const PUT = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const body = await parseBody(req, schema)
  const email = body.email.toLowerCase().trim()

  // ProfileUpdateRequest: `timezone:all` + locale within the enabled set.
  if (body.timezone && !isValidTimezone(body.timezone)) {
    return fail("The timezone must be a valid IANA timezone.", 422, {
      errors: { timezone: ["The timezone must be a valid IANA timezone."] },
    })
  }
  if (body.locale) {
    const enabled = await prisma.locale.findMany({ where: { enabled: true }, select: { code: true } })
    const codes = enabled.length ? enabled.map((l) => l.code) : ["en"]
    if (!codes.includes(body.locale)) {
      return fail("The selected language is not enabled.", 422, {
        errors: { locale: ["The selected language is not enabled."] },
      })
    }
  }

  if (email !== user.email) {
    const taken = await prisma.user.findFirst({
      where: { email, id: { not: user.id } },
      select: { id: true },
    })
    if (taken) {
      return fail("That email address is already in use.", 422, {
        errors: { email: ["That email address is already in use."] },
      })
    }
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      name: body.name,
      email,
      locale: body.locale ?? null,
      timezone: body.timezone ?? null,
      ...(body.theme ? { theme: body.theme } : {}),
      // Reset verification if the email changed (mirrors Laravel behaviour).
      ...(email !== user.email ? { email_verified_at: null } : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      locale: true,
      timezone: true,
      theme: true,
    },
  })

  // A changed address must be verified again: send the link straight away so
  // the `verified` gate (src/lib/session.ts) has something to resend from.
  if (email !== user.email) {
    const link = verificationLink(user.id, email)
    await sendTemplatedMail(
      "email_verification",
      email,
      { verification_url: link, user_name: body.name },
      {
        subject: `Verify your ${env.appName} email address`,
        html: `<p>Confirm your new email address to keep using your ${env.appName} account.</p><p><a href="${link}">Verify email address</a></p>`,
      }
    ).catch(() => {})
  }

  return ok({ ...updated, email_verified: email === user.email ? Boolean(user.email_verified_at) : false })
})

/**
 * Delete the current user's account (mirrors ProfileController::destroy).
 * Requires the current password. Relations cascade / null-out per the schema;
 * the client is responsible for calling signOut() afterwards.
 */
const deleteSchema = z.object({ password: z.string().min(1) })

export const DELETE = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const { password } = await parseBody(req, deleteSchema)

  const valid = await bcrypt.compare(password, user.password)
  if (!valid) {
    return fail("The password is incorrect.", 422, {
      errors: { password: ["The password is incorrect."] },
    })
  }

  await clearSessions(user.id)
  await prisma.$transaction(async (tx) => {
    // Detach owned workspaces so the owner FK doesn't block the delete
    // (mirrors Laravel's nullOnDelete). Memberships cascade automatically.
    await tx.workspace.updateMany({
      where: { owner_id: user.id },
      data: { owner_id: null },
    })
    await tx.user.delete({ where: { id: user.id } })
  })

  return ok({ ok: true })
})
