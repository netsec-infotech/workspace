import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { decryptJson } from "@/lib/crypto"
import { getDriver } from "@/modules/inbox/services/channel-driver"
import { getSmsDriver } from "@/modules/broadcasting/services/sms-driver"
import { messageSendSchema } from "../../_lib/schemas"
import { v1Handler, parseInput, apiError } from "../../_lib/http"

/**
 * POST /api/v1/messages/send — outbound transactional message to a known contact.
 * WhatsApp (text or template) and SMS supported; email not yet implemented.
 */
export const POST = v1Handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "messages:write")
  guardDemo()
  const data = await parseInput(req, messageSendSchema)

  const contact = await prisma.contact.findFirst({
    where: { id: data.contact_id, workspace_id: workspaceId, deleted_at: null },
  })
  if (!contact) throw apiError(404, "Contact not found.")
  if (!contact.phone_e164) throw apiError(422, "Contact has no E.164 phone number.")

  try {
    let providerMessageId = ""

    if (data.channel === "whatsapp") {
      const account = await prisma.channelAccount.findFirst({
        where: { workspace_id: workspaceId, channel: "whatsapp", status: "active" },
      })
      if (!account) throw apiError(422, "No active WhatsApp channel account for this workspace.")

      if (data.template_name) {
        const vars = data.template_vars ? Object.values(data.template_vars) : []
        const components = vars.length
          ? [{ type: "body", parameters: vars.map((v) => ({ type: "text", text: String(v) })) }]
          : []
        providerMessageId = await getDriver("whatsapp").send({
          channelAccount: account,
          to: contact.phone_e164,
          type: "template",
          body: null,
          payload: { template: { name: data.template_name, language: "en", components } },
        })
      } else {
        providerMessageId = await getDriver("whatsapp").send({
          channelAccount: account,
          to: contact.phone_e164,
          type: "text",
          body: data.body ?? "",
        })
      }
    } else if (data.channel === "sms") {
      const cfg = await prisma.smsProviderConfig.findFirst({
        where: { workspace_id: workspaceId, is_default: true },
      })
      if (!cfg) throw apiError(422, "No default SMS provider configured.")
      const creds = decryptJson<Record<string, string>>(cfg.credentials) ?? {}
      const result = await getSmsDriver(cfg.provider).send(
        contact.phone_e164,
        data.body ?? "",
        creds,
        cfg.sender_id ?? undefined
      )
      providerMessageId = result.id
    } else {
      throw apiError(422, `Channel '${data.channel}' send not yet implemented.`)
    }

    return ok({ provider_message_id: providerMessageId, status: "sent" })
  } catch (e) {
    throw apiError(422, (e as Error).message)
  }
})
