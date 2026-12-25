import bcrypt from "bcryptjs"
import { prisma } from "@/lib/db"
import { ok, HttpError } from "@/lib/api"
import { mintToken } from "@/lib/bearer"
import { LIMITS, throttle } from "@/lib/rate-limit"
import { userPayload } from "../../_lib/mobile"
import { loginSchema } from "../../_lib/schemas"
import { mobileHandler, parseInput, abortError } from "../../_lib/http"

/** POST /api/v1/auth/login — issue a bearer token for mobile clients. */
export const POST = mobileHandler(async (req) => {
  // routes/api.php: `throttle:10,1` on v1/auth (per IP).
  await throttle(req, "v1-login", LIMITS.apiLogin.max, LIMITS.apiLogin.windowSec)
  const data = await parseInput(req, loginSchema)

  const user = await prisma.user.findUnique({ where: { email: data.email.toLowerCase().trim() } })
  if (!user || !(await bcrypt.compare(data.password, user.password))) {
    throw new HttpError(422, "The provided credentials are incorrect.", {
      errors: { email: ["The provided credentials are incorrect."] },
    })
  }
  if (user.status !== "active") throw abortError(403, "Account is not active.")

  const deviceName = data.device_name || "ChatAgent Mobile"
  const minted = await mintToken(user.id, deviceName, ["*"])

  return ok({ token: minted.plainTextToken, user: await userPayload(user) })
})
