import type { Prisma, PrismaClient } from "@prisma/client"
import { randomUUID } from "crypto"
import { encryptJson } from "../../lib/crypto"
import type { Rgb } from "./png"
import { slug, writeDemoImages, type DemoImageSpec } from "./seed-images"
import { activityAt, dayStart, fakeId, fakeToken, recentDayOffset, type Rand } from "./support"
import type { DemoContact } from "./seed-contacts"

/**
 * Two connected stores — the Shopify retail shop and the WooCommerce gift-card
 * site — with their catalogue, 128 orders across the window and the abandoned
 * carts the recovery automation works from.
 *
 * Money is computed, never typed: an order's `total` is the sum of
 * `quantity × price` over its own line items, so an order detail page adds up,
 * and the revenue figures in reports are the sum of real baskets.
 */

interface ProductSpec {
  name: string
  sku: string
  price: number
  stock: number
  /** Packshot gradient. Generated to the public disk so thumbnails render. */
  tones: [Rgb, Rgb]
}

const SHOPIFY_PRODUCTS: ProductSpec[] = [
  { name: "Lavender Calm Body Oil 100ml", sku: "SG-OIL-LAV-100", price: 32, stock: 148, tones: [[234, 228, 246], [122, 104, 168]] },
  { name: "Detox Clay Mask 75ml", sku: "SG-MSK-CLY-075", price: 28, stock: 96, tones: [[240, 233, 222], [148, 124, 96]] },
  { name: "Soy Wellness Candle — Cedar & Sage", sku: "SG-CND-CED-220", price: 24, stock: 210, tones: [[232, 236, 226], [96, 120, 88]] },
  { name: "Rose Quartz Gua Sha", sku: "SG-TOOL-GS-RQ", price: 38, stock: 64, tones: [[250, 234, 238], [198, 132, 148]] },
  { name: "Hydrating Overnight Balm 50ml", sku: "SG-BLM-HYD-050", price: 46, stock: 72, tones: [[247, 240, 230], [186, 154, 112]] },
  { name: "Magnesium Bath Soak 500g", sku: "SG-SOAK-MG-500", price: 34, stock: 130, tones: [[228, 238, 244], [86, 132, 160]] },
  { name: "Signature Glow Serum 30ml", sku: "SG-SER-GLW-030", price: 68, stock: 41, tones: [[252, 239, 226], [214, 150, 108]] },
  { name: "Bamboo Robe — Sand", sku: "SG-ROB-BAM-SND", price: 120, stock: 18, tones: [[243, 236, 224], [176, 152, 118]] },
  { name: "Cooling Eye Gel 15ml", sku: "SG-EYE-CLG-015", price: 29, stock: 88, tones: [[228, 244, 242], [80, 154, 148]] },
  { name: "Weighted Eye Pillow", sku: "SG-PIL-WGT-001", price: 26, stock: 0, tones: [[236, 234, 240], [118, 112, 136]] },
  { name: "Post-Treatment Recovery Tea 40g", sku: "SG-TEA-REC-040", price: 18, stock: 240, tones: [[240, 238, 220], [140, 142, 88]] },
  { name: "Dry Body Brush", sku: "SG-BRS-DRY-001", price: 22, stock: 115, tones: [[242, 234, 222], [166, 136, 100]] },
]

const WOO_PRODUCTS: ProductSpec[] = [
  { name: "Gift Card — $50", sku: "SG-GC-050", price: 50, stock: 999, tones: [[235, 245, 240], [46, 120, 98]] },
  { name: "Gift Card — $100", sku: "SG-GC-100", price: 100, stock: 999, tones: [[233, 243, 244], [40, 112, 120]] },
  { name: "Gift Card — $150", sku: "SG-GC-150", price: 150, stock: 999, tones: [[236, 242, 236], [52, 128, 92]] },
  { name: "Bridal Glow Package (per person)", sku: "SG-PKG-BRD-001", price: 290, stock: 25, tones: [[250, 233, 240], [176, 92, 132]] },
  { name: "Couples Aromatherapy Ritual", sku: "SG-PKG-CPL-090", price: 300, stock: 30, tones: [[245, 238, 248], [138, 104, 176]] },
  { name: "Three-Treatment Bundle", sku: "SG-PKG-TRI-003", price: 320, stock: 40, tones: [[226, 238, 236], [92, 138, 132]] },
]

/** Fulfilment mix of a healthy shop: most complete, a few in flight, some refunded. */
const ORDER_OUTCOMES = [
  ["fulfilled", 68],
  ["in_transit", 14],
  ["unfulfilled", 9],
  ["refunded", 5],
  ["cancelled", 4],
] as const

function productImageKey(sku: string): string {
  return `product-${slug(sku)}`
}

export async function seedEcommerce(
  prisma: PrismaClient,
  workspaceId: number,
  contacts: DemoContact[],
  rand: Rand
): Promise<void> {
  const packshots = await writeDemoImages(
    workspaceId,
    [...SHOPIFY_PRODUCTS, ...WOO_PRODUCTS].map<DemoImageSpec>((spec) => ({
      key: productImageKey(spec.sku),
      top: spec.tones[0],
      bottom: spec.tones[1],
      width: 800,
      height: 800,
    }))
  )

  if ((await prisma.ecommerceStore.count({ where: { workspace_id: workspaceId } })) > 0) {
    // Packshots live on the public disk, which is not checked in, so a
    // workspace seeded earlier gets its catalogue repointed at the new files.
    for (const spec of [...SHOPIFY_PRODUCTS, ...WOO_PRODUCTS]) {
      await prisma.ecommerceProduct.updateMany({
        where: { workspace_id: workspaceId, sku: spec.sku },
        data: { image_url: packshots[productImageKey(spec.sku)] },
      })
    }
    return
  }

  const shopify = await prisma.ecommerceStore.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      platform: "shopify",
      name: "SpaGreen Shop",
      domain: "spagreen-shop.myshopify.com",
      credentials: encryptJson({
        access_token: `shpat_${fakeId(rand, 32)}`,
        api_secret_key: `shpss_${fakeId(rand, 32)}`,
      }),
      status: "connected",
      external_meta: {
        shop_name: "SpaGreen Shop",
        plan_name: "Shopify",
        currency: "USD",
        webhooks_registered: true,
      },
      webhook_secret: fakeToken(rand, 40),
      last_tested_at: new Date(Date.now() - 3 * 60 * 60 * 1000),
      last_test_status: "ok",
      last_test_message: "Connected as SpaGreen Shop (12 products, 3 webhooks registered).",
      customers_synced_at: new Date(Date.now() - 55 * 60 * 1000),
      orders_synced_at: new Date(Date.now() - 12 * 60 * 1000),
      products_synced_at: new Date(Date.now() - 47 * 60 * 1000),
      created_at: dayStart(104),
    },
  })

  const woo = await prisma.ecommerceStore.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      platform: "woocommerce",
      name: "SpaGreen Gift Cards",
      domain: "gifts.spagreen.net",
      credentials: encryptJson({
        consumer_key: `ck_${fakeId(rand, 40)}`,
        consumer_secret: `cs_${fakeId(rand, 40)}`,
      }),
      status: "connected",
      external_meta: { wc_version: "9.4.2", wp_version: "6.7", webhooks_registered: true },
      webhook_secret: fakeToken(rand, 40),
      last_tested_at: new Date(Date.now() - 26 * 60 * 60 * 1000),
      last_test_status: "ok",
      last_test_message: "Connected to gifts.spagreen.net (WooCommerce 9.4.2).",
      customers_synced_at: new Date(Date.now() - 6 * 60 * 60 * 1000),
      orders_synced_at: new Date(Date.now() - 34 * 60 * 1000),
      products_synced_at: new Date(Date.now() - 6 * 60 * 60 * 1000),
      created_at: dayStart(71),
    },
  })

  // ── Catalogue ─────────────────────────────────────────────────────────────
  const catalogue: { store: number; platform: string; spec: ProductSpec; externalId: string }[] = []
  for (const [store, platform, specs] of [
    [shopify, "shopify", SHOPIFY_PRODUCTS],
    [woo, "woocommerce", WOO_PRODUCTS],
  ] as const) {
    for (const [i, spec] of specs.entries()) {
      const externalId = platform === "shopify" ? String(7400000000000 + i) : String(1200 + i)
      await prisma.ecommerceProduct.create({
        data: {
          workspace_id: workspaceId,
          store_id: store.id,
          external_id: externalId,
          platform,
          name: spec.name,
          sku: spec.sku,
          price: spec.price.toFixed(2),
          inventory_quantity: spec.stock,
          status: spec.stock === 0 ? "out_of_stock" : "active",
          image_url: packshots[productImageKey(spec.sku)],
          raw: { id: externalId, title: spec.name, sku: spec.sku, price: spec.price } as never,
          last_seen_at: store.products_synced_at,
          created_at: dayStart(platform === "shopify" ? 104 : 71),
        },
      })
      catalogue.push({ store: store.id, platform, spec, externalId })
    }
  }

  // ── Orders ────────────────────────────────────────────────────────────────
  const buyers = rand.shuffle(contacts).slice(0, 190)
  let shopifyOrderNo = 1041
  let wooOrderNo = 3180

  for (let i = 0; i < 224; i++) {
    const useWoo = rand.bool(0.28)
    const store = useWoo ? woo : shopify
    const platform = useWoo ? "woocommerce" : "shopify"
    const items = catalogue.filter((c) => c.store === store.id)
    const contact = buyers[i % buyers.length]

    const lineCount = useWoo ? rand.weighted([[1, 8], [2, 2]]) : rand.weighted([[1, 5], [2, 4], [3, 2], [4, 1]])
    const chosen = rand.picks(items, lineCount)
    const lineItems = chosen.map((c) => ({
      title: c.spec.name,
      quantity: useWoo ? 1 : rand.weighted([[1, 8], [2, 3], [3, 1]]),
      price: c.spec.price.toFixed(2),
    }))
    // The order total is the basket, to the cent.
    const totalCents = lineItems.reduce(
      (sum, li) => sum + Math.round(Number(li.price) * 100) * li.quantity,
      0
    )

    const outcome = rand.weighted(ORDER_OUTCOMES)
    const placedAt = activityAt(rand, recentDayOffset(rand, 118))
    const number = useWoo ? String(wooOrderNo++) : `#${shopifyOrderNo++}`
    const externalOrderId = useWoo ? String(48000 + i) : String(5200000000000 + i)

    const financial =
      outcome === "refunded" ? "refunded" : outcome === "cancelled" ? "voided" : "paid"
    const fulfillment =
      outcome === "fulfilled"
        ? "fulfilled"
        : outcome === "in_transit"
          ? "partial"
          : outcome === "cancelled"
            ? null
            : null
    const tracked = outcome === "fulfilled" || outcome === "in_transit"
    const trackingNumber = tracked ? `1Z${fakeId(rand, 16).toUpperCase()}` : null

    await prisma.ecommerceOrder.create({
      data: {
        workspace_id: workspaceId,
        store_id: store.id,
        contact_id: contact.id,
        external_order_id: externalOrderId,
        platform,
        number,
        status: outcome === "cancelled" ? "cancelled" : outcome === "refunded" ? "refunded" : "completed",
        financial_status: financial,
        fulfillment_status: fulfillment,
        currency: "USD",
        total: (totalCents / 100).toFixed(2),
        line_items: lineItems as unknown as Prisma.InputJsonValue,
        tracking_number: trackingNumber,
        tracking_url: trackingNumber ? `https://www.ups.com/track?tracknum=${trackingNumber}` : null,
        placed_at: placedAt,
        raw: {
          id: externalOrderId,
          email: contact.email,
          phone: contact.phone,
          total_price: (totalCents / 100).toFixed(2),
          line_items: lineItems,
        } as never,
        created_at: placedAt,
      },
    })
  }

  // ── Abandoned carts ───────────────────────────────────────────────────────
  const cartShoppers = rand.shuffle(contacts).slice(0, 62)
  for (const [i, contact] of cartShoppers.entries()) {
    const items = catalogue.filter((c) => c.store === shopify.id)
    const chosen = rand.picks(items, rand.int(1, 3))
    const lineItems = chosen.map((c) => ({
      title: c.spec.name,
      quantity: rand.weighted([[1, 7], [2, 2]]),
      price: c.spec.price.toFixed(2),
    }))
    const totalCents = lineItems.reduce(
      (sum, li) => sum + Math.round(Number(li.price) * 100) * li.quantity,
      0
    )

    const abandonedAt = activityAt(rand, recentDayOffset(rand, 60))
    // A third of the carts the recovery flow chased came back.
    const recovered = rand.bool(0.33)
    const triggered = abandonedAt.getTime() < Date.now() - 60 * 60 * 1000

    await prisma.ecommerceCart.create({
      data: {
        workspace_id: workspaceId,
        store_id: shopify.id,
        contact_id: contact.id,
        external_id: `cart_${fakeId(rand, 20)}_${i}`,
        total: (totalCents / 100).toFixed(2),
        currency: "USD",
        line_items: lineItems as unknown as Prisma.InputJsonValue,
        recovery_url: `https://spagreen-shop.myshopify.com/cart/c/${fakeId(rand, 24)}`,
        abandoned_at: abandonedAt,
        recovery_triggered_at: triggered ? new Date(abandonedAt.getTime() + 60 * 60 * 1000) : null,
        recovered_at:
          triggered && recovered
            ? new Date(abandonedAt.getTime() + rand.int(70, 2400) * 60_000)
            : null,
        created_at: abandonedAt,
      },
    })
  }
}
