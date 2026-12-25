"use client"

import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChannelBrandIcon } from "@/components/inbox/channel-icon"
import { AccountCard } from "./account-card"
import type { ChatbotOption, ConnectedAccount } from "./types"

export function InstagramSection({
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
          <ChannelBrandIcon channel="instagram" className="h-4 w-4" />
        </div>
        <CardTitle className="text-sm">{t("inbox.instagram_business")}</CardTitle>
        <span className="bg-muted text-muted-foreground ml-auto rounded-full px-2 py-0.5 text-xs font-medium">
          {t("inbox.count_connected", { count: accounts.length })}
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        {accounts.length > 0 ? (
          accounts.map((a) => (
            <AccountCard key={a.id} account={a} chatbots={chatbots} />
          ))
        ) : (
          <div className="py-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-100 to-purple-100 opacity-60 dark:from-pink-900/30 dark:to-purple-900/30">
              <ChannelBrandIcon channel="instagram" className="h-6 w-6" />
            </div>
            <p className="text-muted-foreground mb-3 text-sm">{t("inbox.no_instagram_accounts")}</p>
            <Button variant="outline" size="sm" onClick={onConnect}>
              {t("inbox.connect_instagram")}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
