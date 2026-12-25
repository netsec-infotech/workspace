import { randomUUID } from "crypto"
import { NextResponse } from "next/server"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { encryptJson, randomToken } from "@/lib/crypto"
import { getCurrentUser } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { normalizeDomain } from "@/modules/ecommerce/services/store-connector"
import { validateStoreUrl } from "@/modules/ecommerce/services/url-guard"
import { shopifyAuthUrl, wooAuthUrl } from "@/modules/ecommerce/services/oauth"

/**
 * Begin an OAuth connect. Shopify/Woo are initiated here; BigCommerce is
 * installed from the merchant's control panel (its callback does the work).
 * TS port of EcommerceOAuthController::connect.
 */

type Ctx = { params: Promise<{ platform: string }> }

function storesUrl(status?: string, message?: string): string {
  const u = new URL(`${env.appUrl.replace(/\/$/, "")}/app/ecommerce/stores`)
  if (status) u.searchParams.set(status, message ?? "1")
  return u.toString()
}

export async function GET(req: Request, ctx: Ctx) {
  const { platform } = await ctx.params
  const url = new URL(req.url)

  const user = await getCurrentUser()
  if (!user) return NextResponse.redirect(`${env.appUrl.replace(/\/$/, "")}/login`)
  const workspaceId = await getWorkspaceId()
  if (!workspaceId) return NextResponse.redirect(storesUrl("error", "No active workspace."))

  if (platform === "shopify") {
    const shop = normalizeDomain("shopify", url.searchParams.get("shop") ?? "")
    const err = await validateStoreUrl("shopify", shop)
    if (err) return NextResponse.redirect(storesUrl("error", err))

    const state = randomToken(24)
    let authUrl: string
    try {
      authUrl = await shopifyAuthUrl(shop, state)
    } catch {
      return NextResponse.redirect(storesUrl("error", "Shopify OAuth is not configured by the administrator."))
    }

    const res = NextResponse.redirect(authUrl)
    res.cookies.set("ecom_oauth", encryptJson({ state, shop, workspace: workspaceId }), {
      httpOnly: true,
      secure: env.appUrl.startsWith("https"),
      sameSite: "lax",
      path: "/",
      maxAge: 600,
    })
    return res
  }

  if (platform === "woocommerce") {
    const storeUrl = normalizeDomain("woocommerce", url.searchParams.get("store_url") ?? "")
    const err = await validateStoreUrl("woocommerce", storeUrl)
    if (err) return NextResponse.redirect(storesUrl("error", err))

    // Reserve a pending store; its uuid is the Woo `user_id` round-tripped back
    // to our server-to-server callback (no session there).
    let store = await prisma.ecommerceStore.findFirst({
      where: { workspace_id: workspaceId, platform: "woocommerce", domain: storeUrl },
    })
    if (!store) {
      store = await prisma.ecommerceStore.create({
        data: {
          uuid: randomUUID(),
          workspace_id: workspaceId,
          platform: "woocommerce",
          domain: storeUrl,
          name: "WooCommerce Store",
          status: "pending",
          webhook_secret: randomToken(24),
        } as Prisma.EcommerceStoreUncheckedCreateInput,
      })
    }

    return NextResponse.redirect(wooAuthUrl(storeUrl, store.uuid ?? ""))
  }

  return NextResponse.redirect(
    storesUrl("error", "BigCommerce connects by installing the app from your BigCommerce control panel.")
  )
}
