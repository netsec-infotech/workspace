import { z } from "zod"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"

/**
 * Change the current user's password. Verifies the current password with
 * bcrypt.compare and stores the new one with bcrypt.hash.
 * Mirrors PasswordController::update.
 */

const schema = z
  .object({
    current_password: z.string().min(1),
    password: z.string().min(8).max(255),
    password_confirmation: z.string().min(1),
  })
  .refine((d) => d.password === d.password_confirmation, {
    message: "The password confirmation does not match.",
    path: ["password_confirmation"],
  })

export const PUT = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const body = await parseBody(req, schema)

  const valid = await bcrypt.compare(body.current_password, user.password)
  if (!valid) {
    return fail("The current password is incorrect.", 422, {
      errors: { current_password: ["The current password is incorrect."] },
    })
  }

  const hashed = await bcrypt.hash(body.password, 12)
  await prisma.user.update({
    where: { id: user.id },
    data: { password: hashed },
  })

  return ok({ message: "Password updated." })
})
