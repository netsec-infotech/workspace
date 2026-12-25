import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { env } from "@/lib/env"
import { notifyUsers } from "@/lib/notifications"
import { noteSchema } from "@/modules/inbox/schemas"
import { getConversation } from "@/modules/inbox/services/inbox-service"

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

type Ctx = { params: Promise<{ uuid: string }> }

export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const conversation = await getConversation(workspaceId, uuid)
  const notes = await prisma.internalNote.findMany({
    where: { conversation_id: conversation.id },
    orderBy: { id: "desc" },
    include: { user: { select: { id: true, name: true } } },
  })
  return ok(notes)
})

export const POST = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const conversation = await getConversation(workspaceId, uuid)
  const { body } = await parseBody(req, noteSchema)

  // Parse @mentions and resolve them by EXACT name among workspace users
  // (InternalNoteController@store: whereIn('name', …)). `\w+` cannot span a
  // space, so — as in Laravel — only single-word names are mentionable.
  const mentions = [...new Set([...body.matchAll(/@(\w+)/g)].map((m) => m[1]))]
  const mentionedUsers = mentions.length
    ? await prisma.user.findMany({
        where: {
          name: { in: mentions },
          OR: [
            { workspace_id: workspaceId },
            { workspaceMemberships: { some: { workspace_id: workspaceId } } },
            { ownedWorkspaces: { some: { id: workspaceId } } },
          ],
        },
        select: { id: true, name: true },
      })
    : []

  const note = await prisma.internalNote.create({
    data: {
      conversation_id: conversation.id,
      user_id: user.id,
      body,
      mentioned_user_ids: mentionedUsers.map((u) => u.id) as never,
    },
    include: { user: { select: { id: true, name: true } } },
  })

  // MentionedInNoteNotification → everyone mentioned except the author
  // (database + broadcast + mail + web push, preference event `mention`).
  const recipients = mentionedUsers.filter((u) => u.id !== user.id).map((u) => u.id)
  if (recipients.length) {
    const url = `/app/inbox/${conversation.uuid}`
    const absolute = `${env.appUrl.replace(/\/+$/, "")}${url}`
    try {
      await notifyUsers(
        recipients,
        "mention",
        {
          title: `@mention from ${user.name}`,
          message: body.slice(0, 100),
          conversation_id: conversation.id,
          conversation_uuid: conversation.uuid,
          mentioned_by: user.name,
          snippet: body.slice(0, 120),
          url,
        },
        {
          push: true,
          mail: {
            subject: `${user.name} mentioned you in a note`,
            html:
              `<p>${escapeHtml(user.name)} mentioned you in a conversation note.</p>` +
              `<blockquote>${escapeHtml(body.slice(0, 200))}</blockquote>` +
              `<p><a href="${absolute}">View Conversation</a></p>`,
          },
        }
      )
    } catch (err) {
      console.error("[inbox] mention notify failed:", err)
    }
  }
  return created(note)
})
