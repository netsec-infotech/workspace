import bcrypt from "bcryptjs"
import { z } from "zod"
import { HttpError, parseBody } from "@/lib/api"
import { randomToken } from "@/lib/crypto"

const passwordSchema = z.object({
  password: z.string().min(1, "The password field is required."),
})

/**
 * Laravel's `'password' => ['required', 'current_password']` rule, used by
 * TwoFactorController::disable and ::regenerateCodes. Throws a 422 carrying a
 * field error so the form can show it under the password input.
 */
export async function requireCurrentPassword(req: Request, hash: string): Promise<void> {
  const { password } = await parseBody(req, passwordSchema)
  if (!(await bcrypt.compare(password, hash))) {
    throw new HttpError(422, "The password is incorrect.", {
      errors: { password: ["The password is incorrect."] },
    })
  }
}

/** Eight `XXXX-XXXX` codes — TwoFactorController::generateRecoveryCodes(). */
export function generateRecoveryCodes(): string[] {
  const chunk = () =>
    randomToken(8)
      .replace(/[^a-zA-Z0-9]/g, "")
      .padEnd(4, "x")
      .slice(0, 4)
  return Array.from({ length: 8 }, () => `${chunk()}-${chunk()}`.toLowerCase())
}
