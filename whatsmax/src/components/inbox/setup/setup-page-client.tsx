"use client"

import { useState } from "react"
import Link from "next/link"
import { Bot, ExternalLink, Webhook } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { ChannelBrandIcon } from "@/components/inbox/channel-icon"
import { channelBrand, setupChannels } from "@/modules/inbox/services/channel-registry"
import { WhatsAppSection } from "./whatsapp-section"
import { InstagramSection } from "./instagram-section"
import { MessengerSection } from "./messenger-section"
import { TelegramSection } from "./telegram-section"
import { TelegramConnectDialog } from "./telegram-connect-dialog"
import { WechatSection } from "./wechat-section"
import { WechatConnectDialog } from "./wechat-connect-dialog"
import { WhatsappQrSection } from "./whatsapp-qr-section"
import { WhatsappQrConnectDialog } from "./whatsapp-qr-connect-dialog"
import type { QrAccountView } from "./whatsapp-qr-types"
import { ConnectDialog } from "./connect-dialog"
import { CodeField } from "./shared"
import type {
  ChannelKey,
  ChatbotOption,
  ConnectedAccount,
  MetaConfig,
  WabaView,
} from "./types"

// i18n keys (Setup.jsx "Getting Started" card)
const STEPS = [
  { title: "inbox.step1_title", desc: "inbox.step1_desc" },
  { title: "inbox.step2_title", desc: "inbox.step2_desc" },
  { title: "inbox.step3_title", desc: "inbox.step3_desc" },
]

const RESOURCES = [
  { label: "inbox.resource_whatsapp_api", href: "https://developers.facebook.com/docs/whatsapp" },
  { label: "inbox.resource_meta_webhooks", href: "https://developers.facebook.com/docs/graph-api/webhooks" },
  {
    label: "inbox.resource_instagram_api",
    href: "https://developers.facebook.com/docs/messenger-platform/instagram",
  },
]

export function SetupPageClient({
  wabas,
  channelAccountsByWaba,
  instagramAccounts,
  messengerAccounts,
  telegramAccounts,
  wechatAccounts,
  chatbots,
  webhookGlobalUrl,
  metaWebhookUrl,
  metaAppId,
  metaConfigIdWhatsapp,
  metaConfigIdSocial,
  qrAccounts,
  workspaceId,
}: {
  wabas: WabaView[]
  channelAccountsByWaba: Record<number, ConnectedAccount[]>
  instagramAccounts: ConnectedAccount[]
  messengerAccounts: ConnectedAccount[]
  telegramAccounts: ConnectedAccount[]
  wechatAccounts: ConnectedAccount[]
  chatbots: ChatbotOption[]
  webhookGlobalUrl: string
  metaWebhookUrl: string | null
  metaAppId: string | null
  metaConfigIdWhatsapp: string | null
  metaConfigIdSocial: string | null
  /** null when WHATSAPP_QR_ENABLED is off — the card is hidden entirely. */
  qrAccounts: QrAccountView[] | null
  workspaceId: number
}) {
  const { t } = useTranslation()
  const [connect, setConnect] = useState<ChannelKey | null>(null)
  // whatsapp_qr skips ConnectDialog: it needs its own consent + QR flow.
  const [qrConnect, setQrConnect] = useState(false)
  // telegram skips it too: a @BotFather token, no Meta app and no method tabs.
  const [telegramConnect, setTelegramConnect] = useState(false)
  // wechat likewise: AppID + AppSecret, and a callback pair to paste back into
  // the Official Account console afterwards.
  const [wechatConnect, setWechatConnect] = useState(false)

  const meta: MetaConfig = { metaAppId, metaConfigIdWhatsapp, metaConfigIdSocial }
  const nothingConnected =
    wabas.length === 0 &&
    instagramAccounts.length === 0 &&
    messengerAccounts.length === 0 &&
    telegramAccounts.length === 0 &&
    wechatAccounts.length === 0

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("inbox.channel_setup")}
        description={t("inbox.channel_setup_subtitle")}
      >
        {qrAccounts && (
          <Button variant="outline" size="sm" onClick={() => setQrConnect(true)}>
            <ChannelBrandIcon channel="whatsapp_qr" className="mr-1.5 h-3.5 w-3.5" />
            {channelBrand("whatsapp_qr")}
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => setTelegramConnect(true)}>
          <ChannelBrandIcon channel="telegram" className="mr-1.5 h-3.5 w-3.5" />
          {channelBrand("telegram")}
        </Button>
        <Button variant="outline" size="sm" onClick={() => setWechatConnect(true)}>
          <ChannelBrandIcon channel="wechat" className="mr-1.5 h-3.5 w-3.5" />
          {channelBrand("wechat")}
        </Button>
        {setupChannels()
          // whatsapp_qr, telegram and wechat are above: each opens its own dialog
          // rather than the Meta-shaped ConnectDialog.
          .filter((c) => !c.unofficial && c.key !== "telegram" && c.key !== "wechat")
          .map((c) => (
          <Button
            key={c.key}
            variant="outline"
            size="sm"
            onClick={() => setConnect(c.key as ChannelKey)}
          >
            <ChannelBrandIcon channel={c.key} className="mr-1.5 h-3.5 w-3.5" />
            {c.brand}
          </Button>
        ))}
      </PageHeader>

      <PageOverview feature="inbox-setup" />

      {chatbots.length === 0 && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
          <Bot className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {t("inbox.no_enabled_chatbots")}{" "}
            <Link href="/app/ai/chatbots" className="font-semibold underline">
              {t("inbox.create_one")}
            </Link>{" "}
            {t("inbox.to_enable_ai_replies_channels")}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        <WhatsAppSection
          wabas={wabas}
          channelAccountsByWaba={channelAccountsByWaba}
          chatbots={chatbots}
          webhookGlobalUrl={webhookGlobalUrl}
          onConnect={() => setConnect("whatsapp")}
        />
        <InstagramSection
          accounts={instagramAccounts}
          chatbots={chatbots}
          onConnect={() => setConnect("instagram")}
        />
        <MessengerSection
          accounts={messengerAccounts}
          chatbots={chatbots}
          onConnect={() => setConnect("messenger")}
        />
        <TelegramSection
          accounts={telegramAccounts}
          chatbots={chatbots}
          onConnect={() => setTelegramConnect(true)}
        />
        <WechatSection
          accounts={wechatAccounts}
          chatbots={chatbots}
          onConnect={() => setWechatConnect(true)}
        />
        {qrAccounts && <WhatsappQrSection accounts={qrAccounts} workspaceId={workspaceId} />}
      </div>

      <TelegramConnectDialog open={telegramConnect} onOpenChange={setTelegramConnect} />

      <WechatConnectDialog open={wechatConnect} onOpenChange={setWechatConnect} />

      {qrAccounts && (
        <WhatsappQrConnectDialog
          open={qrConnect}
          onOpenChange={setQrConnect}
          workspaceId={workspaceId}
        />
      )}

      {nothingConnected && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle className="text-sm">{t("inbox.getting_started")}</CardTitle>
              <p className="text-muted-foreground text-xs">
                {t("inbox.getting_started_three_steps")}
              </p>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {STEPS.map((step, i) => (
                <div key={step.title} className="flex flex-col gap-2">
                  <div className="bg-primary text-primary-foreground flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold">
                    {i + 1}
                  </div>
                  <p className="text-sm font-semibold">{t(step.title)}</p>
                  <p className="text-muted-foreground text-xs leading-relaxed">{t(step.desc)}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="space-y-4">
            {metaWebhookUrl && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase">
                    <Webhook className="h-3 w-3" /> {t("inbox.meta_webhook")}
                  </CardTitle>
                  <p className="text-muted-foreground text-xs">
                    {t("inbox.meta_webhook_callback_help")}
                  </p>
                </CardHeader>
                <CardContent>
                  <CodeField label={t("inbox.webhook_url")} value={metaWebhookUrl} />
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader>
                <CardTitle className="text-xs font-semibold tracking-wider uppercase">
                  {t("inbox.resources")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {RESOURCES.map((r) => (
                  <a
                    key={r.label}
                    href={r.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brand flex items-center gap-2 text-xs hover:underline"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" /> {t(r.label)}
                  </a>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {connect && (
        <ConnectDialog
          key={connect}
          channel={connect}
          open={connect !== null}
          onOpenChange={(v) => !v && setConnect(null)}
          meta={meta}
        />
      )}
    </div>
  )
}
