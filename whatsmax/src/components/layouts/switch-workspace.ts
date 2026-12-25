import { getCsrfToken } from "next-auth/react"

/**
 * Switch the active workspace — the client half of WorkspaceController@switch.
 *
 * 1. `POST /api/app/workspaces/switch` authorises the target (owner or member)
 *    and stores it as `users.workspace_id`.
 * 2. The Auth.js session JWT is then updated so every following request is
 *    scoped to it. This is what `useSession().update({ workspaceId })` does
 *    under the hood, without needing a <SessionProvider> in the app shell; the
 *    JWT callback re-validates access, so the id is never trusted blindly.
 */
export async function switchWorkspace(
  workspaceId: number
): Promise<{ ok: true } | { ok: false; message: string }> {
  const res = await fetch("/api/app/workspaces/switch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workspace_id: workspaceId }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    // Empty message: the caller shows its translated fallback (workspaces.switch_failed).
    return { ok: false, message: body?.message || "" }
  }
  await updateSessionWorkspace(workspaceId)
  return { ok: true }
}

/** Push `workspaceId` into the session JWT (Auth.js `update` trigger). */
export async function updateSessionWorkspace(workspaceId: number): Promise<void> {
  const csrfToken = await getCsrfToken()
  await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ csrfToken, data: { workspaceId } }),
  }).catch(() => {})
}
