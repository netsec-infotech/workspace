import { prisma } from "@/lib/db"
import { handler, fail } from "@/lib/api"
import { getCurrentUser } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { requireBearer } from "@/lib/bearer"
import { canAccessWorkspace } from "@/lib/workspace-access"
import { authorizeChannel } from "@/lib/pusher"

/**
 * Pusher private/presence channel authorization — port of Laravel's
 * `/broadcasting/auth` + BroadcastChannelsServiceProvider.
 *
 * Two callers:
 *  - the web app (pusher-js, Auth.js session cookie) on the uuid-keyed channels;
 *  - the Flutter agent app (Sanctum-style `Authorization: Bearer`) on Laravel's
 *    channel names: `private-workspace.{id}`, `private-conversation.{numeric id}`,
 *    `private-App.Models.User.{id}` and `presence-conversation.{id}`.
 *
 * Also served at `/broadcasting/auth` (src/app/broadcasting/auth/route.ts).
 */

interface Actor {
  id: number
  name: string
  avatar: string | null
  /** users.workspace_id — Laravel's primary workspace. */
  primaryWorkspaceId: number | null
  /** Active workspace of this request (session / token). */
  activeWorkspaceId: number | null
}

async function resolveActor(req: Request): Promise<Actor | null> {
  const header = req.headers.get("authorization") ?? ""
  if (/^Bearer\s+/i.test(header)) {
    const { user, workspaceId } = await requireBearer(req)
    return {
      id: user.id,
      name: user.name,
      avatar: user.avatar ?? null,
      primaryWorkspaceId: user.workspace_id ?? null,
      activeWorkspaceId: workspaceId,
    }
  }
  const user = await getCurrentUser()
  if (!user) return null
  return {
    id: user.id,
    name: user.name,
    avatar: user.avatar ?? null,
    primaryWorkspaceId: user.workspace_id ?? null,
    activeWorkspaceId: await getWorkspaceId(),
  }
}

/** BroadcastChannelsServiceProvider::userCanAccessWorkspace. */
async function canAccess(actor: Actor, workspaceId: number): Promise<boolean> {
  if (!Number.isInteger(workspaceId) || workspaceId <= 0) return false
  if (actor.primaryWorkspaceId === workspaceId) return true
  if (actor.activeWorkspaceId === workspaceId) return true
  return canAccessWorkspace(actor.id, workspaceId)
}

/** Conversation key is the uuid on web channels, the numeric id on Laravel's. */
async function canAccessConversation(actor: Actor, key: string): Promise<boolean> {
  if (!key) return false
  const conversation = await prisma.conversation.findFirst({
    where: /^\d+$/.test(key) ? { id: Number(key) } : { uuid: key },
    select: { workspace_id: true },
  })
  if (!conversation) return false
  return canAccess(actor, conversation.workspace_id)
}

async function readParams(req: Request): Promise<{ socketId: string; channel: string }> {
  const type = req.headers.get("content-type") ?? ""
  if (type.includes("application/json")) {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    return {
      socketId: String(body.socket_id ?? ""),
      channel: String(body.channel_name ?? ""),
    }
  }
  const form = await req.formData()
  return {
    socketId: String(form.get("socket_id") ?? ""),
    channel: String(form.get("channel_name") ?? ""),
  }
}

export const POST = handler(async (req) => {
  const actor = await resolveActor(req)
  if (!actor) return fail("Unauthenticated.", 401)

  const { socketId, channel } = await readParams(req)
  if (!socketId || !channel) return fail("Missing socket or channel.", 400)

  let allowed = false
  let presence = false

  if (channel.startsWith("private-workspace.")) {
    allowed = await canAccess(actor, Number(channel.slice("private-workspace.".length)))
  } else if (channel.startsWith("private-user.")) {
    allowed = Number(channel.slice("private-user.".length)) === actor.id
  } else if (channel.startsWith("private-App.Models.User.")) {
    // Laravel's default notification channel.
    allowed = Number(channel.slice("private-App.Models.User.".length)) === actor.id
  } else if (channel.startsWith("private-conversation.")) {
    allowed = await canAccessConversation(actor, channel.slice("private-conversation.".length))
  } else if (channel.startsWith("presence-")) {
    // Echo.join('presence-conversation.{id}') yields the doubled prefix
    // `presence-presence-conversation.{id}` on the wire — accept both spellings.
    const name = channel.replace(/^(presence-)+/, "")
    if (!name.startsWith("conversation.")) return fail("Unknown channel.", 400)
    presence = true
    allowed = await canAccessConversation(actor, name.slice("conversation.".length))
  } else {
    return fail("Unknown channel.", 400)
  }

  if (!allowed) return fail("Forbidden channel.", 403)

  const auth = await authorizeChannel(
    socketId,
    channel,
    presence
      ? {
          user_id: String(actor.id),
          user_info: { id: actor.id, name: actor.name, avatar: actor.avatar },
        }
      : undefined
  )
  if (!auth) return fail("Realtime is not configured.", 503)
  return Response.json(auth)
})
