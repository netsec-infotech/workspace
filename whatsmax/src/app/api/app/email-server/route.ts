import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { encrypt } from "@/lib/crypto"
import { smtpSchema } from "@/modules/broadcasting/schemas"

/** EmailServerController::index — the password is never exposed. */
export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const config = await prisma.workspaceSmtpConfig.findFirst({
    where: { workspace_id: workspaceId },
    select: {
      id: true,
      host: true,
      port: true,
      username: true,
      encryption: true,
      from_email: true,
      from_name: true,
      is_active: true,
    },
  })
  if (!config) return ok(null)
  return ok({
    ...config,
    password: "",
    summary: `${config.host}:${config.port} (${config.encryption})`,
  })
})

/**
 * PUT — store + update in one. First save requires a password
 * (EmailServerController::store); afterwards a blank password keeps the stored
 * one (::update), so re-saving never wipes working credentials.
 */
async function save(req: Request) {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, smtpSchema)

  const existing = await prisma.workspaceSmtpConfig.findFirst({
    where: { workspace_id: workspaceId },
  })

  const password = data.password ?? ""
  if (!existing && password === "") {
    throw new HttpError(422, "The password field is required.", {
      errors: { password: ["The password field is required."] },
    })
  }

  const base = {
    host: data.host,
    port: data.port,
    username: data.username,
    encryption: data.encryption,
    from_email: data.from_email,
    from_name: data.from_name,
  }

  const config = existing
    ? await prisma.workspaceSmtpConfig.update({
        where: { id: existing.id },
        data: {
          ...base,
          is_active: data.is_active ?? existing.is_active,
          ...(password !== "" ? { password: encrypt(password) } : {}),
        },
      })
    : await prisma.workspaceSmtpConfig.create({
        data: { workspace_id: workspaceId, ...base, password: encrypt(password), is_active: true },
      })

  return ok({
    id: config.id,
    is_active: config.is_active,
    message: existing
      ? "Email server configuration updated."
      : "Email server configuration saved.",
  })
}

export const PUT = handler(save)
export const POST = handler(save)

/** DELETE — EmailServerController::destroy. Campaigns fall back to the platform SMTP. */
export const DELETE = handler(async () => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  await prisma.workspaceSmtpConfig.deleteMany({ where: { workspace_id: workspaceId } })
  return noContent()
})
