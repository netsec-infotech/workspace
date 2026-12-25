import { z } from "zod"
import { encrypt } from "@/lib/crypto"
import { keepsStoredPassword } from "@/components/admin/content/email-system/shared"

/**
 * Validation for the SMTP configuration routes. Rules mirror
 * EmailSystemController@storeSmtp / @updateSmtp.
 *
 * Laravel's flag is `activate`; `is_active` is accepted as an alias because the
 * earlier single-config contract of this port used that name.
 */

const fields = {
  host: z.string().trim().min(1).max(255),
  port: z.coerce.number().int().min(1).max(65535),
  username: z.string().trim().min(1).max(255),
  encryption: z.enum(["tls", "ssl", "none"]),
  from_email: z.string().trim().email().max(255),
  from_name: z.string().trim().min(1).max(255),
  activate: z.boolean().optional(),
  is_active: z.boolean().optional(),
}

/** Store: the password is required. */
export const smtpStoreSchema = z.object({
  ...fields,
  password: z.string().min(1).max(255),
})

/** Update: a blank (or masked) password keeps the stored one. */
export const smtpUpdateSchema = z.object({
  ...fields,
  password: z.string().max(255).nullable().optional(),
})

export type SmtpStoreInput = z.infer<typeof smtpStoreSchema>
export type SmtpUpdateInput = z.infer<typeof smtpUpdateSchema>

/** `undefined` when the request did not say either way. */
export function requestedActive(data: { activate?: boolean; is_active?: boolean }): boolean | undefined {
  return data.activate ?? data.is_active
}

/** Column values shared by create and update (everything but password / is_active). */
export function smtpColumns(data: SmtpUpdateInput) {
  return {
    host: data.host,
    port: data.port,
    username: data.username,
    encryption: data.encryption,
    from_email: data.from_email,
    from_name: data.from_name,
  }
}

/** `{ password }` to write, or `{}` when the stored one must be kept. */
export function passwordPatch(password: string | null | undefined): { password?: string } {
  return keepsStoredPassword(password) ? {} : { password: encrypt(password as string) }
}
