import { NextResponse } from "next/server"
import { getGateway } from "@/modules/billing/registry"
import { SUCCESS_URL, CANCEL_URL } from "@/modules/billing/config"

/**
 * iyzico posts the result token here from the customer's browser — port of
 * IyzicoCheckoutController@callback.
 *
 * This is a cross-site POST, so it arrives without a session cookie: the
 * unguessable token is what ties the result back to a user, and the redirect
 * below lands on an authenticated page.
 */

export const dynamic = "force-dynamic"

function cancelWith(error: string): Response {
  const url = new URL(CANCEL_URL)
  url.searchParams.set("error", error)
  // 303 so the browser follows with GET after this POST.
  return NextResponse.redirect(url, 303)
}

export async function POST(req: Request): Promise<Response> {
  let token = ""
  try {
    const form = await req.formData()
    token = String(form.get("token") ?? "")
  } catch {
    token = ""
  }

  // Some iyzico integrations post JSON instead of a form body.
  if (!token) {
    token = new URL(req.url).searchParams.get("token") ?? ""
  }

  const gateway = await getGateway("iyzico")
  if (!token || !gateway) return cancelWith("Checkout could not be completed.")

  try {
    const result = await gateway.fulfillCheckoutSession(token)
    if (!result.ok) {
      return cancelWith(result.error || "Checkout could not be completed.")
    }
  } catch (e) {
    console.error("[iyzico] callback fulfilment failed:", e)
    return cancelWith("Checkout could not be completed.")
  }

  return NextResponse.redirect(new URL(SUCCESS_URL), 303)
}
