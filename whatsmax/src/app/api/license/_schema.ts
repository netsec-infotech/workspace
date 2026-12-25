import { z } from "zod"
import { fail } from "@/lib/api"
import * as license from "@/modules/license/license-manager"

/**
 * Shared validation for the PUBLIC activation endpoint (guest /license page) —
 * LicenseController::activate: `client_name` (the Envato buyer name) is required
 * for the `envato` verify type.
 */
export const activationSchema = z.object({
  license_code: z.string().trim().min(1, "Enter your license code.").max(255),
  verify_type: z.enum(license.LICENSE_TYPES).nullable().optional(),
  client_name: z.string().trim().max(255).nullable().optional(),
})

export type ActivationInput = z.infer<typeof activationSchema>

/** 422 when an Envato activation is missing the buyer name; null when fine. */
export function missingClientName(input: ActivationInput): Response | null {
  const type = input.verify_type ?? license.defaultVerifyType()
  if (type === "envato" && !input.client_name) {
    const message = "The Envato buyer name field is required."
    return fail(message, 422, { errors: { client_name: [message] } })
  }
  return null
}
