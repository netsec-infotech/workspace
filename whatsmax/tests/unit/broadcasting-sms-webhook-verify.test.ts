import { describe, it, expect } from "vitest"
import { createHash, createHmac } from "crypto"
import {
  messageBirdSignatures,
  nexmoSignature,
  secretsFromEnv,
  twilioSignature,
  verifySmsWebhook,
  type SmsWebhookRequest,
} from "@/modules/broadcasting/services/sms-webhook-verify"

/** Port of SmsStatusWebhookController::verify* — forged DLRs must be rejected. */

function req(partial: Partial<SmsWebhookRequest>): SmsWebhookRequest {
  return {
    provider: "twilio",
    urls: ["https://app.example.com/api/webhooks/sms/twilio"],
    queryString: "",
    rawBody: "",
    bodyParams: {},
    allParams: {},
    headers: {},
    production: true,
    ...partial,
  }
}

describe("secretsFromEnv", () => {
  it("reads the Laravel services.* env names", () => {
    const s = secretsFromEnv({
      TWILIO_AUTH_TOKEN: "t",
      VONAGE_API_SECRET: "v",
      MESSAGEBIRD_SIGNING_KEY: "m",
      PLIVO_WEBHOOK_SECRET: "p",
      SMS_WEBHOOK_SECRET: "shared",
    } as unknown as NodeJS.ProcessEnv)
    expect(s.twilioAuthToken).toBe("t")
    expect(s.nexmoApiSecret).toBe("v")
    expect(s.messagebirdSigningKey).toBe("m")
    expect(s.generic?.plivo).toBe("p")
    expect(s.generic?.telnyx).toBeUndefined()
    expect(s.shared).toBe("shared")
  })
})

describe("no-op without a secret (Laravel parity)", () => {
  it("accepts anything when no secret is configured", () => {
    for (const provider of ["twilio", "nexmo", "messagebird", "plivo", "smsbd", "reve", "sms_dot_bd"]) {
      expect(verifySmsWebhook(req({ provider }), {}).ok).toBe(true)
    }
  })
})

describe("Twilio", () => {
  const token = "twilio-auth-token"
  const url = "https://app.example.com/api/webhooks/sms/twilio"
  const params = { MessageSid: "SM1", MessageStatus: "delivered" }

  it("computes base64(HMAC-SHA1(url + sorted k+v))", () => {
    const expected = createHmac("sha1", token)
      .update(url + "MessageSidSM1" + "MessageStatusdelivered")
      .digest("base64")
    expect(twilioSignature(url, params, token)).toBe(expected)
  })

  it("accepts a valid X-Twilio-Signature and rejects a forged one", () => {
    const sig = twilioSignature(url, params, token)
    const good = req({ urls: [url], bodyParams: params, allParams: params, headers: { "x-twilio-signature": sig } })
    expect(verifySmsWebhook(good, { twilioAuthToken: token }).ok).toBe(true)

    const bad = req({ urls: [url], bodyParams: params, allParams: params, headers: { "x-twilio-signature": "nope" } })
    expect(verifySmsWebhook(bad, { twilioAuthToken: token })).toEqual({ ok: false, reason: "Invalid Twilio signature" })

    const missing = req({ urls: [url], bodyParams: params, allParams: params })
    expect(verifySmsWebhook(missing, { twilioAuthToken: token }).ok).toBe(false)
  })

  it("validates against the public URL when the proxy rewrote the request URL", () => {
    const sig = twilioSignature(url, params, token)
    const r = req({
      urls: [url, "http://127.0.0.1:3000/api/webhooks/sms/twilio"],
      bodyParams: params,
      allParams: params,
      headers: { "x-twilio-signature": sig },
    })
    expect(verifySmsWebhook(r, { twilioAuthToken: token }).ok).toBe(true)
  })
})

describe("Vonage / Nexmo", () => {
  const secret = "vonage-secret"
  const params = { messageId: "m1", status: "delivered", "to": "15550001111" }

  it("computes md5('&k=v&k=v' + secret) over the sorted params minus sig", () => {
    const expected = createHash("md5").update("&messageId=m1&status=delivered&to=15550001111" + secret).digest("hex")
    expect(nexmoSignature({ ...params, sig: "ignored" }, secret)).toBe(expected)
  })

  it("accepts a valid sig (case-insensitive) and rejects a forged one", () => {
    const sig = nexmoSignature(params, secret)
    expect(verifySmsWebhook(req({ provider: "nexmo", allParams: { ...params, sig: sig.toUpperCase() } }), { nexmoApiSecret: secret }).ok).toBe(true)
    expect(verifySmsWebhook(req({ provider: "nexmo", allParams: { ...params, sig: "deadbeef" } }), { nexmoApiSecret: secret }).ok).toBe(false)
  })

  it("requires the sig only in production", () => {
    expect(verifySmsWebhook(req({ provider: "nexmo", allParams: params, production: true }), { nexmoApiSecret: secret })).toEqual({
      ok: false,
      reason: "Missing Vonage signature",
    })
    expect(verifySmsWebhook(req({ provider: "nexmo", allParams: params, production: false }), { nexmoApiSecret: secret }).ok).toBe(true)
  })
})

describe("MessageBird", () => {
  const key = "mb-signing-key"
  const body = '{"id":"x","status":"delivered"}'

  it("accepts both the Laravel (hex body hash) and spec (raw digest) encodings", () => {
    const [laravel, spec] = messageBirdSignatures("1700000000", "a=1", body, key)
    expect(laravel).not.toBe(spec)
    for (const signature of [laravel, spec]) {
      const r = req({
        provider: "messagebird",
        queryString: "a=1",
        rawBody: body,
        headers: { "messagebird-signature": signature, "messagebird-request-timestamp": "1700000000" },
      })
      expect(verifySmsWebhook(r, { messagebirdSigningKey: key }).ok).toBe(true)
    }
  })

  it("rejects a tampered body", () => {
    const [sig] = messageBirdSignatures("1", "", body, key)
    const r = req({
      provider: "messagebird",
      rawBody: body.replace("delivered", "failed"),
      headers: { "messagebird-signature": sig, "messagebird-request-timestamp": "1" },
    })
    expect(verifySmsWebhook(r, { messagebirdSigningKey: key })).toEqual({ ok: false, reason: "Invalid MessageBird signature" })
  })
})

describe("token gateways", () => {
  it("smsbd: token param or X-Smsbd-Token header", () => {
    const secrets = { smsbdSecret: "s3" }
    expect(verifySmsWebhook(req({ provider: "smsbd", allParams: { token: "s3" } }), secrets).ok).toBe(true)
    expect(verifySmsWebhook(req({ provider: "smsbd", headers: { "x-smsbd-token": "s3" } }), secrets).ok).toBe(true)
    expect(verifySmsWebhook(req({ provider: "smsbd", allParams: { token: "bad" } }), secrets)).toEqual({
      ok: false,
      reason: "Invalid SMSBD webhook token",
    })
  })

  it("reve: X-Reve-Token header first, then token param", () => {
    const secrets = { reveSecret: "r" }
    expect(verifySmsWebhook(req({ provider: "reve", headers: { "x-reve-token": "r" } }), secrets).ok).toBe(true)
    expect(verifySmsWebhook(req({ provider: "reve", allParams: { token: "r" } }), secrets).ok).toBe(true)
    expect(verifySmsWebhook(req({ provider: "reve" }), secrets).ok).toBe(false)
  })

  it("generic providers use <provider>.webhook_secret with token / X-Webhook-Token", () => {
    const secrets = { generic: { plivo: "p", fast2sms: "f" } }
    expect(verifySmsWebhook(req({ provider: "plivo", headers: { "x-webhook-token": "p" } }), secrets).ok).toBe(true)
    expect(verifySmsWebhook(req({ provider: "fast2sms", allParams: { token: "f" } }), secrets).ok).toBe(true)
    expect(verifySmsWebhook(req({ provider: "plivo", allParams: { token: "f" } }), secrets).ok).toBe(false)
    // telnyx has no secret configured → passes
    expect(verifySmsWebhook(req({ provider: "telnyx" }), secrets).ok).toBe(true)
  })

  it("sms.net.bd never signs — always accepted", () => {
    expect(verifySmsWebhook(req({ provider: "sms_dot_bd" }), { shared: undefined, generic: {} }).ok).toBe(true)
  })

  it("the shared SMS_WEBHOOK_SECRET locks down every provider", () => {
    const secrets = { shared: "shared" }
    expect(verifySmsWebhook(req({ provider: "sms_dot_bd" }), secrets).ok).toBe(false)
    expect(verifySmsWebhook(req({ provider: "sms_dot_bd", allParams: { token: "shared" } }), secrets).ok).toBe(true)
  })
})
