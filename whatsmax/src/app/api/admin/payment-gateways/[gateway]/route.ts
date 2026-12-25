import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, notFound } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { encryptJson } from "@/lib/crypto"
import { gatewayDef } from "@/components/admin/config/gateways"
import {
  describeGateway,
  describeGatewayWithCredentials,
  mergeCredentialSet,
  readCredentialSets,
} from "@/modules/billing/admin-config"
import { hasSecret } from "@/modules/billing/credentials"
import type { GatewayKey } from "@/modules/billing/types"

type Ctx = { params: Promise<{ gateway: string }> }

const credentialSet = z.record(z.string(), z.string().max(512))

const bodySchema = z.object({
  enabled: z.boolean().optional(),
  test_mode: z.boolean().optional(),
  /**
   * `{ test: {...}, live: {...} }` — either side optional. A flat map (the
   * pre-parity request shape) is still accepted and applied to the active mode.
   */
  credentials: z
    .union([
      z.object({ test: credentialSet.optional(), live: credentialSet.optional() }).strict(),
      credentialSet,
    ])
    .optional(),
})

/** GET /api/admin/payment-gateways/[gateway] — config with masked test + live credentials. */
export const GET = handler(async (_req, ctx: Ctx) => {
  await requirePermission("view_payment_gateways")
  const { gateway } = await ctx.params
  const def = gatewayDef(gateway)
  if (!def) throw notFound("Unknown gateway.")

  const config = await prisma.paymentGatewayConfig.findUnique({ where: { gateway } })
  return ok(describeGatewayWithCredentials(def, config))
})

/**
 * PUT /api/admin/payment-gateways/[gateway] — upsert config. Ports
 * PaymentGatewayConfigController@update: test and live credential sets are
 * stored separately as `{test, live}` (encrypted), blank / •••• values keep the
 * stored secret, and a gateway cannot be ENABLED unless the mode it will run in
 * has a secret key.
 */
export const PUT = handler(async (req, ctx: Ctx) => {
  await requirePermission("manage_payment_gateways")
  guardDemo()
  const { gateway } = await ctx.params
  const def = gatewayDef(gateway)
  if (!def) throw notFound("Unknown gateway.")
  const key = gateway as GatewayKey

  const body = await parseBody(req, bodySchema)
  const existing = await prisma.paymentGatewayConfig.findUnique({ where: { gateway } })

  const enabled = body.enabled ?? existing?.enabled ?? false
  const testMode = body.test_mode ?? existing?.test_mode ?? true

  // Legacy flat rows were read into the mode the row was in when they were saved.
  const stored = readCredentialSets(key, existing)

  let incomingTest: Record<string, string> | undefined
  let incomingLive: Record<string, string> | undefined
  const c = body.credentials as Record<string, unknown> | undefined
  if (c) {
    const nested =
      Object.keys(c).every((k) => k === "test" || k === "live") &&
      Object.values(c).every((v) => typeof v === "object" && v !== null)
    if (nested) {
      incomingTest = c.test as Record<string, string> | undefined
      incomingLive = c.live as Record<string, string> | undefined
    } else if (testMode) {
      incomingTest = c as Record<string, string>
    } else {
      incomingLive = c as Record<string, string>
    }
  }

  const merged = {
    test: mergeCredentialSet(def, stored.test, incomingTest),
    live: mergeCredentialSet(def, stored.live, incomingLive),
  }

  if (enabled && !hasSecret(key, merged[testMode ? "test" : "live"])) {
    const field = `credentials.${testMode ? "test" : "live"}.secret_key`
    const message = "Secret key is required when enabling the gateway."
    return fail(message, 422, { errors: { [field]: [message] } })
  }

  const config = await prisma.paymentGatewayConfig.upsert({
    where: { gateway },
    create: { gateway, enabled, test_mode: testMode, credentials: encryptJson(merged) },
    update: { enabled, test_mode: testMode, credentials: encryptJson(merged) },
  })

  return ok(describeGateway(def, config))
})
