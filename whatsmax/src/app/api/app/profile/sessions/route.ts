import bcrypt from "bcryptjs"
import { z } from "zod"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { getCurrentSessionId, requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import {
  listSessions,
  revokeSession,
  revokeOtherSessions,
} from "@/app/api/auth/session-registry"

/**
 * Active-session listing + revocation (mirrors Auth/SessionController).
 *
 * NextAuth uses a stateless JWT strategy, so there's no `sessions` table to
 * read like Laravel. Each sign-in mints a session id that lives in the JWT and
 * in the Redis registry (see session-registry.ts). The current device is the
 * entry whose id equals this request's JWT session id, and revoking an entry
 * denylists that id — `getCurrentUser()` then rejects the JWT on its next request.
 */

export const GET = handler(async (req) => {
  const user = await requireUser()
  const currentId = await getCurrentSessionId()

  const entries = await listSessions(user.id)
  const sessions = entries.map((e) => ({
    id: e.id,
    ip_address: e.ip || null,
    user_agent: e.ua,
    last_active_at: e.at,
    is_current: e.id === currentId,
  }))

  // Always show the current browser, even if its entry is not in the registry
  // (Redis was down at sign-in, or the JWT predates session ids).
  if (!sessions.some((s) => s.is_current)) {
    sessions.unshift({
      id: currentId ?? "current",
      ip_address: null,
      user_agent: req.headers.get("user-agent") || "Unknown device",
      last_active_at: new Date().toISOString(),
      is_current: true,
    })
  }

  return ok({ sessions, current_id: currentId })
})

const deleteSchema = z.object({
  id: z.string().max(64).optional(),
  password: z.string().min(1, "The password field is required."),
})

export const DELETE = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const { id, password } = await parseBody(req, deleteSchema)

  // SessionController::destroy — `'password' => ['required', 'current_password']`.
  if (!(await bcrypt.compare(password, user.password))) {
    return fail("The password is incorrect.", 422, {
      errors: { password: ["The password is incorrect."] },
    })
  }

  const currentId = await getCurrentSessionId()

  if (id && id !== "current" && id !== currentId) {
    const found = await revokeSession(user.id, id)
    if (!found) return fail("Session not found.", 404)
    return ok({ ok: true, message: "Session revoked." })
  }

  // Revoke all other sessions, keeping the current device.
  const revoked = await revokeOtherSessions(user.id, currentId)
  if (!revoked) {
    return fail("Sessions could not be revoked right now. Please try again.", 503)
  }
  return ok({ ok: true, message: "All other sessions have been revoked." })
})
