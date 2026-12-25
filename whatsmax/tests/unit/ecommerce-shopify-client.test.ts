import { describe, it, expect, afterEach, vi } from "vitest"
import { ShopifyClient } from "@/modules/ecommerce/services/clients/shopify"
import { StoreCredentials } from "@/modules/ecommerce/services/credentials"
import { mapProduct } from "@/modules/ecommerce/services/normalizer"
import { stubFetch } from "./ecommerce-fetch-stub"

/** Port of Laravel tests/Unit/ShopifyClientProductsTest.php — stubbed fetch, no network. */

function client(): ShopifyClient {
  return new ShopifyClient("demo-shop.myshopify.com", new StoreCredentials({ access_token: "shpat_x" }))
}

function gqlBody(edges: unknown[], hasNext: boolean, endCursor: string | null) {
  return { data: { products: { edges, pageInfo: { hasNextPage: hasNext, endCursor } } } }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("shopify client — products", () => {
  it("uses GraphQL, paginates by endCursor and reshapes for the normalizer", async () => {
    const node1 = {
      node: {
        id: "gid://shopify/Product/111",
        title: "Widget",
        status: "ACTIVE",
        totalInventory: 4,
        featuredImage: { url: "https://cdn/widget.png" },
        variants: { edges: [{ node: { sku: "W-1", price: "9.99" } }] },
      },
    }
    const node2 = {
      node: {
        id: "gid://shopify/Product/222",
        title: "Gadget",
        status: "DRAFT",
        totalInventory: 0,
        featuredImage: null,
        variants: { edges: [{ node: { sku: "G-1", price: "19.99" } }] },
      },
    }

    const { requests } = stubFetch([
      [
        /demo-shop\.myshopify\.com\/admin\/api\/[^/]+\/graphql\.json/,
        [{ body: gqlBody([node1], true, "CURSOR_1") }, { body: gqlBody([node2], false, null) }],
      ],
    ])

    const shopify = client()

    const p1 = await shopify.fetchProducts()
    expect(p1.products).toHaveLength(1)
    expect(p1.next, "should surface the GraphQL endCursor when hasNextPage").toBe("CURSOR_1")

    const p2 = await shopify.fetchProducts(p1.next)
    expect(p2.products).toHaveLength(1)
    expect(p2.next, "should terminate when hasNextPage is false").toBeNull()

    // The cursor is passed as a GraphQL variable; the token as the Shopify header.
    expect((requests[0].body as { variables: { cursor: unknown } }).variables.cursor).toBeNull()
    expect((requests[1].body as { variables: { cursor: unknown } }).variables.cursor).toBe("CURSOR_1")
    expect(requests[0].method).toBe("POST")
    expect(requests[0].headers["X-Shopify-Access-Token"]).toBe("shpat_x")

    // Reshaped payload must satisfy the existing normalizer (shared with webhooks).
    const mapped = mapProduct("shopify", p1.products[0])!
    expect(mapped.external_id, "GID must reduce to the numeric id the webhook also uses").toBe("111")
    expect(mapped.name).toBe("Widget")
    expect(mapped.sku).toBe("W-1")
    expect(mapped.price).toBe(9.99)
    expect(mapped.inventory_quantity, "totalInventory must flow through as inventory").toBe(4)
    expect(mapped.status, "status must be lowercased to match REST/webhook shape").toBe("active")
    expect(mapped.image_url).toBe("https://cdn/widget.png")

    const draft = mapProduct("shopify", p2.products[0])!
    expect(draft.inventory_quantity, "a real 0 must stay 0, not become null").toBe(0)
    expect(draft.image_url).toBeNull()
  })

  it("throws on GraphQL errors (HTTP 200) so the job retries", async () => {
    stubFetch([["/graphql.json", { body: { errors: [{ message: "Access denied for products field" }] } }]])

    await expect(client().fetchProducts()).rejects.toThrow(/Access denied for products field/)
  })

  it("throws on a non-2xx response", async () => {
    stubFetch([["/graphql.json", { status: 429, body: {} }]])

    await expect(client().fetchProducts()).rejects.toThrow(/HTTP 429/)
  })
})
