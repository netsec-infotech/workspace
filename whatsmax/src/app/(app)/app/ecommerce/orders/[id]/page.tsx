import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, User, MessageCircle } from "lucide-react"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { getT } from "@/lib/t"
import { demoName, demoEmail, demoPhone } from "@/lib/demo"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { OrderActions } from "@/components/ecommerce/order-actions"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("ecommerce.order") }
}

interface LineItem {
  title?: string
  quantity?: number
  price?: string | number
  sku?: string
}

export default async function EcommerceOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const { id } = await params
  const { t } = await getT()
  if (!workspaceId) notFound()

  const order = await prisma.ecommerceOrder.findFirst({
    where: { id: Number(id), workspace_id: workspaceId },
  })
  if (!order) notFound()

  const [store, contact] = await Promise.all([
    prisma.ecommerceStore.findUnique({
      where: { id: order.store_id },
      select: { name: true },
    }),
    order.contact_id != null
      ? prisma.contact.findUnique({
          where: { id: order.contact_id },
          select: { uuid: true, first_name: true, last_name: true, email: true, phone_e164: true },
        })
      : Promise.resolve(null),
  ])

  const lineItems = (order.line_items as LineItem[] | null) ?? []
  const total = order.total.toString()
  const isFulfilled = order.fulfillment_status === "fulfilled"

  const contactName = contact
    ? demoName([contact.first_name, contact.last_name].filter(Boolean).join(" ") || contact.email || "")
    : ""

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild>
          <Link href="/app/ecommerce/orders" aria-label={t("ecommerce.back_to_orders")}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">{order.number ?? t("ecommerce.order_number", { id: order.id })}</h1>
          <p className="text-muted-foreground text-sm">
            {store?.name ?? "—"}
            {order.placed_at ? ` · ${new Date(order.placed_at).toLocaleString()}` : ""}
          </p>
        </div>
        <OrderActions
          orderId={order.id}
          isFulfilled={isFulfilled}
          trackingNumber={order.tracking_number}
          trackingUrl={order.tracking_url}
        />
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardContent className="px-0 py-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("ecommerce.item")}</TableHead>
                  <TableHead className="text-center">{t("ecommerce.qty")}</TableHead>
                  <TableHead className="text-right">{t("ecommerce.price")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lineItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-muted-foreground py-6 text-center">
                      {t("ecommerce.no_items")}
                    </TableCell>
                  </TableRow>
                ) : (
                  lineItems.map((it, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{it.title ?? "—"}</TableCell>
                      <TableCell className="text-muted-foreground text-center">{it.quantity ?? 1}</TableCell>
                      <TableCell className="text-right">{it.price ?? "—"}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between border-t px-4 py-3">
              <span className="text-muted-foreground font-medium">{t("ecommerce.total")}</span>
              <span className="text-lg font-semibold">
                {order.currency} {total}
              </span>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-xs font-medium uppercase">{t("ecommerce.status")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("ecommerce.payment")}</span>
                <span className="capitalize">{order.financial_status || "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("ecommerce.fulfillment")}</span>
                <span className="capitalize">
                  {order.fulfillment_status || t("ecommerce.unfulfilled")}
                </span>
              </div>
              {order.tracking_number && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("ecommerce.tracking")}</span>
                  <span className="font-mono text-xs">{order.tracking_number}</span>
                </div>
              )}
              {order.tracking_url && (
                <a
                  href={order.tracking_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand block pt-1 text-xs hover:underline"
                >
                  {t("ecommerce.track")} →
                </a>
              )}
              {isFulfilled && !order.tracking_url && (
                <p className="text-muted-foreground pt-1 text-xs">{t("ecommerce.fulfilled_note")}</p>
              )}
            </CardContent>
          </Card>

          {contact && (
            <Card>
              <CardHeader>
                <CardTitle className="text-xs font-medium uppercase">{t("ecommerce.customer")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p className="font-medium">{contactName}</p>
                <p className="text-muted-foreground text-xs">{demoEmail(contact.email)}</p>
                {contact.phone_e164 && (
                  <p className="text-muted-foreground text-xs">{demoPhone(contact.phone_e164)}</p>
                )}
                <div className="flex gap-3 pt-1">
                  <Link
                    href={`/app/contacts/${contact.uuid}`}
                    className="text-brand flex items-center gap-1 text-xs hover:underline"
                  >
                    <User className="h-3.5 w-3.5" /> {t("ecommerce.view_contact")}
                  </Link>
                  <Link
                    href="/app/inbox"
                    className="text-brand flex items-center gap-1 text-xs hover:underline"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> {t("ecommerce.message")}
                  </Link>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
