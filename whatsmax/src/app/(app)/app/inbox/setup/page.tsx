import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { listQrAccounts } from "@/modules/whatsapp-qr/services/session-service"
import { isDemo, maskName, maskPhone } from "@/lib/demo"
import { resolveMetaLoose } from "@/modules/integrations/credential-resolver"
import { metaWebhookUrl as buildMetaWebhookUrl } from "@/modules/inbox/services/meta-subscription"
import {
  readWebhookToken,
  whatsappGlobalWebhookUrl,
  whatsappWebhookUrl,
} from "@/modules/whatsapp/services/embedded-signup"
import { wechatCreds, wechatMeta } from "@/modules/wechat/services/wechat-connect"
import { SetupPageClient } from "@/components/inbox/setup/setup-page-client"
import type {
  ChatbotOption,
  ConnectedAccount,
  WabaView,
} from "@/components/inbox/setup/types"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("inbox.channel_setup") }
}

function metaJsonRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function aiChatbotId(meta: Record<string, unknown>): number | null {
  const raw = meta.ai_chatbot_id
  return typeof raw === "number" ? raw : raw != null ? Number(raw) || null : null
}

/**
 * QR-linked WhatsApp is an operator-level opt-in (WHATSAPP_QR_ENABLED). The
 * registry says the channel *can* be connected here; this flag says whether
 * this deployment offers it at all.
 */
async function loadQrAccounts(workspaceId: number | null) {
  if (!env.whatsappQrEnabled || !workspaceId) return null
  return listQrAccounts(workspaceId)
}

export default async function InboxSetupPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()

  const [wabasRaw, accountsRaw, chatbotsRaw] = workspaceId
    ? await Promise.all([
        prisma.whatsappBusinessAccount.findMany({
          where: { workspace_id: workspaceId },
          orderBy: { id: "asc" },
          include: { phoneNumbers: { orderBy: { id: "asc" } } },
        }),
        prisma.channelAccount.findMany({
          where: { workspace_id: workspaceId },
          orderBy: { id: "asc" },
          select: {
            id: true,
            channel: true,
            display_name: true,
            phone_number_id: true,
            business_account_id: true,
            status: true,
            meta_json: true,
          },
        }),
        prisma.aiChatbot.findMany({
          where: { workspace_id: workspaceId, enabled: true },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        }),
      ])
    : [[], [], []]

  const chatbots: ChatbotOption[] = chatbotsRaw.map((c) => ({ id: c.id, name: c.name }))

  // WhatsApp channel accounts keyed by waba_id (business_account_id) → phone id map.
  const whatsappAccounts = accountsRaw.filter(
    (a) => a.channel === "whatsapp" && a.phone_number_id,
  )

  // Laravel's WhatsappPhoneNumber::demoMask() — hide the business number / names.
  const demo = isDemo()
  const phone = (v: string | null) => (demo && v ? maskPhone(v) : v)
  const name = (v: string | null) => (demo && v ? maskName(v) : v)

  const channelAccountsByWaba: Record<number, ConnectedAccount[]> = {}
  const wabas: WabaView[] = wabasRaw.map((w) => {
    const accounts = whatsappAccounts
      .filter((a) => a.business_account_id === w.waba_id)
      .map((a) => ({
        id: a.id,
        display_name: a.display_name,
        status: a.status,
        phone_number_id: a.phone_number_id,
        ai_chatbot_id: aiChatbotId(metaJsonRecord(a.meta_json)),
      }))
    channelAccountsByWaba[w.id] = accounts

    // Manual WABAs verify against their own /api/webhooks/whatsapp/{token}
    // endpoint; embedded-signup WABAs share the global callback, so their
    // per-WABA token is never needed client-side.
    const connectedVia =
      metaJsonRecord(w.meta_json).connected_via === "manual" ? "manual" : "embedded_signup"
    const token = connectedVia === "manual" ? readWebhookToken(w.webhook_verify_token) : null

    return {
      id: w.id,
      waba_id: w.waba_id,
      status: w.status,
      connected_via: connectedVia,
      webhook_url: token ? whatsappWebhookUrl(token) : null,
      webhook_verify_token: token,
      phone_numbers: w.phoneNumbers.map((p) => ({
        id: p.id,
        phone_number_id: p.phone_number_id,
        display_phone: phone(p.display_phone),
        verified_name: name(p.verified_name),
        quality_rating: p.quality_rating,
        name_status: p.name_status,
        requested_verified_name: name(p.requested_verified_name),
        account_mode: p.account_mode,
        code_verification_status: p.code_verification_status,
      })),
    }
  })

  const mapAccount = (
    a: (typeof accountsRaw)[number],
    pageIdKey: "instagram_page_id" | "page_id",
  ): ConnectedAccount => {
    const meta = metaJsonRecord(a.meta_json)
    return {
      id: a.id,
      display_name: a.display_name,
      status: a.status,
      page_id: meta[pageIdKey] != null ? String(meta[pageIdKey]) : null,
      ai_chatbot_id: aiChatbotId(meta),
    }
  }

  const instagramAccounts = accountsRaw
    .filter((a) => a.channel === "instagram")
    .map((a) => mapAccount(a, "instagram_page_id"))

  const messengerAccounts = accountsRaw
    .filter((a) => a.channel === "messenger")
    .map((a) => mapAccount(a, "page_id"))

  // Telegram shows the bot's @handle where Meta shows a page id — same row,
  // different identifier, so it carries its own label key.
  const telegramAccounts: ConnectedAccount[] = accountsRaw
    .filter((a) => a.channel === "telegram")
    .map((a) => {
      const meta = metaJsonRecord(a.meta_json)
      const username = meta.bot_username != null ? String(meta.bot_username) : null
      return {
        id: a.id,
        display_name: a.display_name,
        status: a.status,
        page_id: username ? `@${username}` : (a.business_account_id ?? null),
        identifier_label_key: username ? "inbox.telegram_bot_label" : "inbox.telegram_bot_id_label",
        ai_chatbot_id: aiChatbotId(meta),
      }
    })

  /**
   * WeChat needs its callback URL and console Token on the card, and the Token
   * is a credential — so these rows are loaded separately, with `credentials`,
   * rather than widening the select every other channel shares.
   *
   * Handing the Token to the browser is deliberate and matches the manual-WABA
   * card: a workspace admin cannot finish the WeChat setup without pasting it
   * into the Official Account console themselves.
   */
  const wechatAccounts: ConnectedAccount[] = workspaceId
    ? (
        await prisma.channelAccount.findMany({
          where: { workspace_id: workspaceId, channel: "wechat" },
          orderBy: { id: "asc" },
        })
      ).map((a) => {
        const meta = wechatMeta(a)
        return {
          id: a.id,
          display_name: a.display_name,
          status: a.status,
          page_id: a.business_account_id,
          identifier_label_key: "inbox.wechat_app_id_label",
          webhook_url: typeof meta.webhook_url === "string" ? meta.webhook_url : null,
          verify_token: wechatCreds(a).verify_token ?? null,
          ai_chatbot_id: aiChatbotId(meta),
        }
      })
    : []

  const webhookGlobalUrl = whatsappGlobalWebhookUrl()

  // Meta App settings come from Admin → Integrations → Meta App (never env) —
  // mirrors InboxSetupController@index. The Instagram / Messenger callback URL
  // carries the verify token as its last segment: /api/webhooks/meta/{token}.
  const qrAccounts = await loadQrAccounts(workspaceId)

  const meta = await resolveMetaLoose()
  const metaWebhookUrl = meta?.verifyToken ? buildMetaWebhookUrl(meta.verifyToken) : null
  const metaAppId = meta?.appId || null
  const metaConfigIdWhatsapp = meta?.configIdWhatsapp || null
  const metaConfigIdSocial = meta?.configIdSocial || null

  return (
    <SetupPageClient
      wabas={wabas}
      channelAccountsByWaba={channelAccountsByWaba}
      instagramAccounts={instagramAccounts}
      messengerAccounts={messengerAccounts}
      telegramAccounts={telegramAccounts}
      wechatAccounts={wechatAccounts}
      chatbots={chatbots}
      webhookGlobalUrl={webhookGlobalUrl}
      metaWebhookUrl={metaWebhookUrl}
      metaAppId={metaAppId}
      metaConfigIdWhatsapp={metaConfigIdWhatsapp}
      metaConfigIdSocial={metaConfigIdSocial}
      qrAccounts={qrAccounts}
      workspaceId={workspaceId ?? 0}
    />
  )
}
