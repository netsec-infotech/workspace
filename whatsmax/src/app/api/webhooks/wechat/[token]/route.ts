import { webhookRateLimited } from "@/lib/rate-limit"
import {
  decryptMessage,
  parseWechatXml,
  verifySignature,
  WechatCryptoError,
} from "@/modules/wechat/services/wechat-crypto"
import {
  markVerified,
  resolveAccountByWebhookToken,
  wechatCreds,
} from "@/modules/wechat/services/wechat-connect"
import { intakeWechatWebhook } from "@/modules/wechat/services/wechat-inbound"

/**
 * WeChat Official Account callback endpoint.
 *
 * `token` in the path is the per-account routing key we generated at connect
 * time (only its SHA-256 is stored), so one endpoint serves every workspace
 * without a shared platform app — the WeChat equivalent of the per-WABA WhatsApp
 * callback rather than the shared Meta one.
 *
 *  - GET  is the console's URL verification (`echostr`): answer with the echostr
 *    in plain text, and take it as proof the workspace finished configuring the
 *    account, which flips it to `active`.
 *  - POST is a message. Signature is checked against the account's console
 *    Token; in safe mode (安全模式) the body is decrypted first. The message is
 *    then queued and we ack immediately.
 *
 * Two WeChat rules shape the responses below:
 *  1. The reply must arrive within 5 seconds or WeChat shows the user an error
 *     and retries (up to 3 times). So nothing is processed in the request —
 *     we queue and answer `success`, the body that means "nothing to say".
 *  2. A non-2xx answer makes WeChat redeliver, which is what we want ONLY when
 *     the message was genuinely not taken (the dedup row was released). An
 *     unparseable or unauthenticated delivery gets a terminal answer instead,
 *     because retrying it would change nothing.
 */

type Ctx = { params: Promise<{ token: string }> }

/** `success` is WeChat's "received, no passive reply" body. */
const ACK = new Response("success", {
  status: 200,
  headers: { "Content-Type": "text/plain; charset=utf-8" },
})

function textResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  })
}

/** URL verification handshake: GET ?signature=&timestamp=&nonce=&echostr= */
export async function GET(req: Request, ctx: Ctx) {
  const limited = await webhookRateLimited(req)
  if (limited) return limited

  const { token } = await ctx.params
  const url = new URL(req.url)
  const signature = url.searchParams.get("signature") ?? ""
  const timestamp = url.searchParams.get("timestamp") ?? ""
  const nonce = url.searchParams.get("nonce") ?? ""
  const echostr = url.searchParams.get("echostr") ?? ""

  const account = await resolveAccountByWebhookToken(token)
  if (!account) {
    console.warn("[wechat-webhook] verification for an unknown callback token")
    return textResponse("Forbidden", 403)
  }

  const verifyToken = wechatCreds(account).verify_token ?? ""
  if (!verifyToken || !verifySignature({ token: verifyToken, timestamp, nonce, signature })) {
    console.warn("[wechat-webhook] verification signature mismatch", { accountId: account.id })
    return textResponse("Forbidden", 403)
  }

  // WeChat only sends this when an admin presses Submit in the console, so it is
  // the one moment we know the account's server configuration is live.
  try {
    await markVerified(account)
  } catch (err) {
    console.error("[wechat-webhook] could not mark the account verified:", (err as Error).message)
  }

  // Echo verbatim — WeChat compares the body byte for byte.
  return textResponse(echostr)
}

export async function POST(req: Request, ctx: Ctx) {
  const limited = await webhookRateLimited(req)
  if (limited) return limited

  const { token } = await ctx.params
  const url = new URL(req.url)
  const timestamp = url.searchParams.get("timestamp") ?? ""
  const nonce = url.searchParams.get("nonce") ?? ""
  // Plain mode signs with `signature`, safe mode with `msg_signature`.
  const signature = url.searchParams.get("msg_signature") ?? url.searchParams.get("signature") ?? ""
  const raw = await req.text()

  const account = await resolveAccountByWebhookToken(token)
  if (!account) {
    console.warn("[wechat-webhook] delivery for an unknown callback token")
    return textResponse("Forbidden", 403)
  }

  const creds = wechatCreds(account)
  const verifyToken = creds.verify_token ?? ""
  if (!verifyToken) {
    console.error("[wechat-webhook] account has no verify token stored", { accountId: account.id })
    return textResponse("Forbidden", 403)
  }

  const outer = parseWechatXml(raw)
  const encrypt = outer.Encrypt ?? ""

  if (!verifySignature({ token: verifyToken, timestamp, nonce, signature, encrypt: encrypt || undefined })) {
    console.warn("[wechat-webhook] signature mismatch", { accountId: account.id })
    return textResponse("Invalid signature", 401)
  }

  // Safe mode: the real message is inside <Encrypt>. A workspace can switch
  // modes in the console at any time, so both shapes are accepted on this URL.
  let message = outer
  if (encrypt) {
    const aesKey = creds.encoding_aes_key ?? ""
    if (!aesKey) {
      console.error("[wechat-webhook] encrypted delivery but no EncodingAESKey stored", {
        accountId: account.id,
      })
      return textResponse("Encryption key not configured", 401)
    }
    try {
      message = parseWechatXml(decryptMessage(encrypt, aesKey, creds.app_id ?? ""))
    } catch (err) {
      const detail = err instanceof WechatCryptoError ? err.message : (err as Error).message
      console.error("[wechat-webhook] decryption failed:", detail)
      // Terminal: a redelivery of the same ciphertext would fail identically.
      return textResponse("Could not decrypt", 401)
    }
  }

  if (!message.FromUserName || !message.MsgType) {
    // Nothing actionable (e.g. a mode-probe delivery) — ack rather than retry.
    return ACK
  }

  const result = await intakeWechatWebhook({
    channelAccountId: account.id,
    message,
  })
  if (result === "failed") {
    // Both the queue and the inline fallback failed, and the processor released
    // its dedup row — WeChat's redelivery should be processed, not discarded.
    return textResponse("error", 500)
  }

  return ACK
}
