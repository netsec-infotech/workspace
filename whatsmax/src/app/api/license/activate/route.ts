import { handler, parseBody, ok, fail } from "@/lib/api"
import { throttle } from "@/lib/rate-limit"
import * as license from "@/modules/license/license-manager"
import { activationSchema, missingClientName } from "../_schema"

/**
 * PUBLIC — guest license re-activation (mirrors LicenseController::activate).
 * `EnsureLicensed` sends an unlicensed admin panel to /license; that page posts
 * here. Activates, then confirms with a fresh (uncached) verify.
 */
export const POST = handler(async (req) => {
  await throttle(req, "license-activate", 10, 60)

  if (!license.enabled()) {
    return ok({ ok: true, message: "License verification is disabled.", redirect: "/login" })
  }

  const input = await parseBody(req, activationSchema)
  const invalid = missingClientName(input)
  if (invalid) return invalid

  const licenseError = (message: string) =>
    fail(message, 422, { errors: { license_code: [message] } })

  const activation = await license.activate(
    input.license_code,
    input.client_name ?? "",
    input.verify_type ?? null
  )
  if (!activation.ok) return licenseError(activation.message)

  const verification = await license.verify({ useCache: false })
  if (!verification.ok) return licenseError(verification.message)

  return ok({ ok: true, message: "License activated — thank you!", redirect: "/login" })
})
