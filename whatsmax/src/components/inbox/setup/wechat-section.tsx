"use client"

import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChannelBrandIcon } from "@/components/inbox/channel-icon"
import { AccountCard } from "./account-card"
import { CodeField } from "./shared"
import type { ChatbotOption, ConnectedAccount } from "./types"

/**
 * Connected WeChat Official Accounts. Structurally the Instagram / Messenger /
 * Telegram sections — the connected-account row is the shared `AccountCard`,
 * because every one of these channels exposes the same actions through the same
 * endpoints.
 *
 * The one thing WeChat adds is the callback pair under each account. WeChat has
 * no API to register a server URL: an admin pastes it into the Official Account
 * console by hand, and until they do the account stays `inactive` and no message
 * arrives. Showing the URL and Token on the card means they never have to
 * disconnect and reconnect just to read them again.
 */
export function WechatSection({
  accounts,
  chatbots,
  onConnect,
}: {
  accounts: ConnectedAccount[]
  chatbots: ChatbotOption[]
  onConnect: () => void
}) {
  const { t } = useTranslation()
  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-3 space-y-0">
        <div className="bg-background rounded-md border p-2 shadow-sm">
          <ChannelBrandIcon channel="wechat" className="h-4 w-4" />
        </div>
        <CardTitle className="text-sm">{t("channels.wechat")}</CardTitle>
        <span className="bg-muted text-muted-foreground ml-auto rounded-full px-2 py-0.5 text-xs font-medium">
          {t("inbox.count_connected", { count: accounts.length })}
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        {accounts.length > 0 ? (
          accounts.map((a) => (
            <div key={a.id} className="space-y-2">
              <AccountCard account={a} chatbots={chatbots} />
              {a.webhook_url && (
                <div className="space-y-2 rounded-lg border border-dashed px-3 py-2.5">
                  <p className="text-muted-foreground text-[10px] leading-relaxed">
                    {t("inbox.wechat_server_config_help")}
                  </p>
                  <CodeField label={t("inbox.webhook_url")} value={a.webhook_url} />
                  {a.verify_token && (
                    <CodeField label={t("inbox.wechat_token")} value={a.verify_token} />
                  )}
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="py-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 opacity-60 dark:bg-emerald-900/30">
              <ChannelBrandIcon channel="wechat" className="h-6 w-6" />
            </div>
            <p className="text-muted-foreground mb-3 text-sm">{t("inbox.no_wechat_accounts")}</p>
            <Button variant="outline" size="sm" onClick={onConnect}>
              {t("inbox.connect_wechat")}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
