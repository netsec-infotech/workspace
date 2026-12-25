import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { HttpError } from "@/lib/api"
import { decryptJson } from "@/lib/crypto"
import { getCurrentUser } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { normalizeDomain, connectStore } from "@/modules/ecommerce/services/store-connector"
import { validateStoreUrl } from "@/modules/ecommerce/services/url-guard"
import { shopifyStateValid } from "@/modules/ecommerce/services/oauth-signature"
import {
  shopifyVerifyHmac,
  shopifyExchange,
  bigcommerceExchange,
} from "@/modules/ecommerce/services/oauth"

/**
 * OAuth callbacks — TS port of EcommerceOAuthController callbacks.
 *  - GET  shopify      : verify state (cookie) + HMAC, exchange, connect.
 *  - GET  bigcommerce  : exchange (code/scope/context), connect.
 *  - GET  woocommerce  : browser return landing (redirect to stores).
 *  - POST woocommerce  : server-to-server key exchange (public; no session) —
 *                        the pending store is identified by its uuid (user_id).
 */

type Ctx = { params: Promise<{ platform: string }> }

function storesRedirect(status: string, message: string): NextResponse {
  const u = new URL(`${env.appUrl.replace(/\/$/, "")}/app/ecommerce/stores`)
  u.searchParams.set(status, message)
  return NextResponse.redirect(u.toString())
}

/**
 * Every exit is a redirect back to the stores page with a flash-style query
 * param — including unexpected failures (connectStore throws HttpError(422) when
 * the SSRF guard rejects the store; a token exchange can time out). Laravel's
 * StoreConnector returns `{ok:false}` there, so the merchant sees a message,
 * never a raw 500.
 */
export async function GET(req: Request, ctx: Ctx) {
  const { platform } = await ctx.params
  try {
    return await handleCallback(req, platform)
  } catch (e) {
    console.warn("[ecommerce] oauth.callback_failed", { platform, error: (e as Error).message })
    const message = e instanceof HttpError ? e.message : "Something went wrong while connecting the store. Please try again."
    return storesRedirect("error", `Could not connect: ${message}`)
  }
}

async function handleCallback(req: Request, platform: string): Promise<NextResponse> {
  const url = new URL(req.url)

  if (platform === "shopify") {
    const jar = await cookies()
    const cookieVal = jar.get("ecom_oauth")?.value
    const stored = cookieVal ? decryptJson<{ state: string; shop: string; workspace: number }>(cookieVal) : null

    const shop = normalizeDomain("shopify", url.searchParams.get("shop") ?? "")
    const state = url.searchParams.get("state") ?? ""
    const code = url.searchParams.get("code") ?? ""

    if (!shopifyStateValid(stored, state, shop)) {
      return storesRedirect("error", "Invalid OAuth state. Please try connecting again.")
    }
    const ssrf = await validateStoreUrl("shopify", shop)
    if (ssrf) return storesRedirect("error", ssrf)

    const query = Object.fromEntries(url.searchParams.entries())
    if (!(await shopifyVerifyHmac(query))) {
      return storesRedirect("error", "Shopify request signature could not be verified.")
    }

    const token = code ? await shopifyExchange(shop, code) : null
    if (!token) return storesRedirect("error", "Failed to obtain Shopify access token.")

    const result = await connectStore(stored.workspace, {
      platform: "shopify",
      domain: shop,
      credentials: { access_token: token },
    })

    const res = storesRedirect(
      result.ok ? "success" : "error",
      result.ok ? "Shopify store connected." : `Connected but: ${result.message}`
    )
    res.cookies.delete("ecom_oauth")
    return res
  }

  if (platform === "bigcommerce") {
    const user = await getCurrentUser()
    const workspaceId = user ? await getWorkspaceId() : null
    if (!workspaceId) return storesRedirect("error", "You must be signed in to complete the BigCommerce connection.")

    const code = url.searchParams.get("code") ?? ""
    const scope = url.searchParams.get("scope") ?? ""
    const context = url.searchParams.get("context") ?? "" // stores/{hash}

    if (code === "" || context === "") {
      return storesRedirect("error", "BigCommerce did not return an authorization code.")
    }

    const exchanged = await bigcommerceExchange(code, scope, context)
    if (!exchanged) return storesRedirect("error", "Failed to obtain BigCommerce access token.")

    const result = await connectStore(workspaceId, {
      platform: "bigcommerce",
      domain: exchanged.store_hash,
      credentials: { access_token: exchanged.access_token },
    })

    return storesRedirect(
      result.ok ? "success" : "error",
      result.ok ? "BigCommerce store connected." : `Connected but: ${result.message}`
    )
  }

  if (platform === "woocommerce") {
    // Browser return after the merchant approves in WooCommerce.
    return storesRedirect("success", "WooCommerce authorization complete. Finishing connection…")
  }

  return storesRedirect("error", "Unsupported platform.")
}

/**
 * WooCommerce server-to-server callback: Woo POSTs the API keys here. Public
 * (no session); the pending store is identified by its uuid (our user_id).
 */
export async function POST(req: Request, ctx: Ctx) {
  const { platform } = await ctx.params
  if (platform !== "woocommerce") {
    return Response.json({ status: "error" }, { status: 405 })
  }

  let body: Record<string, unknown> = {}
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    body = {}
  }

  const userId = String(body.user_id ?? "")
  const key = String(body.consumer_key ?? "")
  const secret = String(body.consumer_secret ?? "")

  const store = userId
    ? await prisma.ecommerceStore.findFirst({ where: { uuid: userId, platform: "woocommerce" } })
    : null

  if (!store || key === "" || secret === "") {
    console.warn("[ecommerce] oauth.woo.invalid_callback", { user_id: userId })
    return Response.json({ status: "error" }, { status: 400 })
  }

  try {
    const result = await connectStore(store.workspace_id, {
      platform: "woocommerce",
      domain: store.domain,
      credentials: { consumer_key: key, consumer_secret: secret },
    })
    if (!result.ok) {
      console.warn("[ecommerce] oauth.woo.connect_failed", { store: store.id, message: result.message })
    }
  } catch (e) {
    console.warn("[ecommerce] oauth.woo.connect_error", { store: store.id, error: (e as Error).message })
  }

  return Response.json({ status: "ok" })
}
