import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, created, fail } from "@/lib/api"
import { env } from "@/lib/env"
import { LIMITS, throttle } from "@/lib/rate-limit"
import { sendTemplatedMail } from "@/lib/mail-templates"
import { sendWelcome } from "@/lib/notifications"
import { emitDomainEvent } from "@/lib/bus"
import { mailConfigured, verificationLink } from "@/app/api/auth/verification"

/**
 * Register a new tenant (mirrors RegisteredUserController::store).
 *
 * Creates the full AdminUser→Client→User→Workspace chain: a Client tenant row,
 * an administrator User linked to it (client_id + client_role), and the user's
 * default Workspace. Captures agree_terms + timezone, sends an email
 * verification link when SMTP is configured (otherwise auto-verifies), and
 * echoes plan_id/cycle back so the client can redirect into checkout.
 */

const schema = z
  .object({
    name: z.string().trim().min(2).max(255),
    email: z.string().email().max(255),
    password: z.string().min(8).max(255),
    password_confirmation: z.string().optional(),
    agree_terms: z.boolean().refine((v) => v === true, {
      message: "You must accept the Terms & Conditions to create an account.",
    }),
    timezone: z.string().max(64).nullable().optional(),
    plan_id: z.union([z.string(), z.number()]).nullable().optional(),
    cycle: z.enum(["month", "year"]).optional(),
  })
  .refine((d) => !d.password_confirmation || d.password === d.password_confirmation, {
    message: "The password confirmation does not match.",
    path: ["password_confirmation"],
  })

function resolveTimezone(tz?: string | null): string {
  const fallback = "Asia/Dhaka"
  if (!tz) return fallback
  try {
    // Throws for invalid identifiers.
    Intl.DateTimeFormat(undefined, { timeZone: tz })
    return tz
  } catch {
    return fallback
  }
}

export const POST = handler(async (req) => {
  // Sign-up is unauthenticated and creates a tenant plus a workspace, so it is
  // throttled per IP before any work happens.
  await throttle(req, "register", LIMITS.register.max, LIMITS.register.windowSec)
  const data = await parseBody(req, schema)
  const email = data.email.toLowerCase().trim()

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } })
  if (existing) {
    return fail("This email is already registered.", 422, {
      errors: { email: ["This email is already registered."] },
    })
  }

  const timezone = resolveTimezone(data.timezone)
  const canMail = await mailConfigured()
  const hash = await bcrypt.hash(data.password, 10)

  const user = await prisma.$transaction(async (tx) => {
    const client = await tx.client.create({
      data: {
        name: data.name,
        email,
        status: "active",
        base_currency: "USD",
        currency_symbol: "$",
        currency_position: "before",
      },
    })
    const u = await tx.user.create({
      data: {
        name: data.name,
        email,
        password: hash,
        role: "client",
        client_role: "administrator",
        status: "active",
        client_id: client.id,
        timezone,
        // No SMTP = can't send verification mail, so auto-verify to avoid a trap.
        email_verified_at: canMail ? null : new Date(),
      },
    })
    const ws = await tx.workspace.create({
      data: {
        name: `${data.name}'s Workspace`,
        owner_id: u.id,
        client_id: client.id,
        default_locale: "en",
      },
    })
    await tx.user.update({ where: { id: u.id }, data: { workspace_id: ws.id } })
    await tx.workspaceUser.create({
      data: { workspace_id: ws.id, user_id: u.id, role: "owner" },
    })
    return u
  })

  await emitDomainEvent("user.registered", { userId: user.id, email: user.email })

  // Send the verification email if the account was not auto-verified; an
  // auto-verified account gets the welcome mail instead.
  if (!user.email_verified_at) {
    const link = verificationLink(user.id, user.email)
    await sendTemplatedMail(
      "email_verification",
      user.email,
      { verification_url: link, user_name: user.name },
      {
        subject: `Verify your ${env.appName} email address`,
        html: `<p>Welcome to ${env.appName}! Confirm your email address to finish setting up your account.</p><p><a href="${link}">Verify email address</a></p>`,
      }
    )
  }
  // SendWelcomeNotification (Registered listener): welcome mail + in-app
  // `user_welcome` notification on every signup path.
  await sendWelcome(user.id)

  // Echo checkout intent for the client to redirect into the pricing flow.
  let checkout: { plan_id: number; cycle: string } | null = null
  if (data.plan_id != null) {
    const planId = Number(data.plan_id)
    if (Number.isInteger(planId)) {
      const plan = await prisma.plan.findUnique({
        where: { id: planId },
        select: { id: true, price_cents: true, monthly_price_cents: true, yearly_price_cents: true },
      })
      const isFree =
        plan &&
        (plan.price_cents ?? 0) === 0 &&
        (plan.monthly_price_cents ?? 0) === 0 &&
        (plan.yearly_price_cents ?? 0) === 0
      if (plan && !isFree) {
        checkout = { plan_id: plan.id, cycle: data.cycle ?? "month" }
      }
    }
  }

  return created({
    ok: true,
    id: user.id,
    email_verified: Boolean(user.email_verified_at),
    checkout,
  })
})
