import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { enforceLimit } from "@/lib/usage"
import { getConversation, sendReply } from "@/modules/inbox/services/inbox-service"
import { channelCap } from "@/modules/inbox/services/channel-registry"

/**
 * Share a connected-store product into a conversation as a rich image card
 * (product photo + caption) — port of InboxController@shareProduct.
 *
 * Products without a photo fall back to a plain text card. The actual send,
 * WhatsApp 24-hour window check and broadcast all go through sendReply, which is
 * the same path a manual reply takes.
 */

type Ctx = { params: Promise<{ uuid: string }> }

const schema = z.object({ product_id: z.coerce.number().int().positive() })

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
  INR: "₹",
  AUD: "A$",
  CAD: "C$",
  NZD: "NZ$",
  BRL: "R$",
}

/** "USD" → "$", otherwise the ISO code with a trailing space, or "" when unset. */
function currencyPrefix(currency: string): string {
  const code = currency.trim().toUpperCase()
  if (!code) return ""
  return CURRENCY_SYMBOLS[code] ?? `${code} `
}

/**
 * Best-effort public storefront URL, derived from the raw platform payload.
 * Shopify uses its published URL (or domain + handle); Woo uses the product
 * permalink. Returns null when none can be built.
 */
function productShareUrl(
  platform: string,
  raw: unknown,
  storeDomain: string | null
): string | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>

  if (platform === "shopify") {
    const url = r.online_store_url
    if (typeof url === "string" && url) return url
    const handle = r.handle
    if (typeof handle === "string" && handle && storeDomain) {
      return `https://${storeDomain}/products/${handle}`
    }
    return null
  }

  if (platform === "woocommerce") {
    const permalink = r.permalink
    if (typeof permalink === "string") {
      try {
        return new URL(permalink).toString()
      } catch {
        return null
      }
    }
  }

  return null
}

/** Trim trailing zeros so "9.99" stays but "10.00" shows as "10". */
function formatPrice(price: unknown): string | null {
  const n = Number(price)
  if (!Number.isFinite(n)) return null
  return n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")
}

function formatProductMessage(
  product: { name: string; sku: string | null; price: unknown },
  currency: string,
  url: string | null,
  bold: boolean
): string {
  const name = product.name.trim()
  const lines = [bold ? `🛍️ *${name}*` : `🛍️ ${name}`]

  const price = formatPrice(product.price)
  if (price !== null) lines.push(`Price: ${currencyPrefix(currency)}${price}`)
  if (product.sku) lines.push(`SKU: ${product.sku}`)
  if (url) lines.push(url)

  return lines.join("\n")
}

export const POST = handler(async (req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const { product_id } = await parseBody(req, schema)
  // routes/web.php: ->middleware('limit:whatsapp_messages_per_month,whatsapp_messages')
  await enforceLimit(workspaceId, "whatsapp_messages_per_month", "whatsapp_messages")

  const conversation = await getConversation(workspaceId, uuid)

  const product = await prisma.ecommerceProduct.findFirst({
    where: { id: product_id, workspace_id: workspaceId },
    include: { store: { select: { domain: true, external_meta: true } } },
  })
  if (!product) throw notFound("Product not found.")

  const channel = conversation.channelAccount?.channel ?? "whatsapp"
  const storeMeta = (product.store?.external_meta as Record<string, unknown> | null) ?? {}
  const currency = String(storeMeta.currency ?? "")
  const url = productShareUrl(product.platform, product.raw, product.store?.domain ?? null)

  // WhatsApp renders bold (*…*); other channels show it literally, so only bold there.
  const caption = formatProductMessage(product, currency, url, channelCap(channel)?.supportsTextFormatting ?? false)
  const image = product.image_url || null

  // Send the photo as a real image on every channel (drivers handle the
  // per-channel rendering); fall back to text only when there is no photo.
  const result = await sendReply(workspaceId, uuid, user.id, {
    type: image ? "image" : "text",
    body: caption,
    ...(image ? { payload: { link: image, preview_url: image, caption } } : {}),
  })

  return ok(result)
})
