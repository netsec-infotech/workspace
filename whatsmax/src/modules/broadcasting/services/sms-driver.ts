/**
 * SMS driver registry — port of app/Modules/Broadcasting/Services/Sms/*.
 *
 * Each driver sends one message and returns a provider message id. Drivers are
 * keyed by the SmsProvider enum value (all 15 of SmsProviderController::PROVIDERS).
 * Credentials are passed in already-decrypted (see sms-manager.ts); the keys
 * each driver reads are the ones declared in sms-fields.ts.
 */

import { snsPublish } from "./aws-sns"

export interface SmsSendResult {
  id: string
  status: "sent" | "failed"
}

export interface SmsDriver {
  send(
    to: string,
    body: string,
    creds: Record<string, string>,
    senderId?: string
  ): Promise<SmsSendResult>
}

const strip = (to: string) => to.replace(/^\+/, "")

async function json(res: Response): Promise<Record<string, unknown>> {
  return (await res.json().catch(() => ({}))) as Record<string, unknown>
}

// ── Twilio ──────────────────────────────────────────────────────────────────
const twilio: SmsDriver = {
  async send(to, body, creds, senderId) {
    const sid = creds.account_sid || creds.sid
    const token = creds.auth_token || creds.token
    const from = senderId || creds.from_number || creds.from
    if (!sid || !token || !from) throw new Error("Twilio is not fully configured.")
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ To: to, From: from, Body: body }),
      }
    )
    const j = await json(res)
    if (!res.ok) throw new Error((j.message as string) || "Twilio error")
    return { id: (j.sid as string) || "", status: "sent" }
  },
}

// ── Vonage / Nexmo ──────────────────────────────────────────────────────────
const nexmo: SmsDriver = {
  async send(to, body, creds, senderId) {
    const key = creds.api_key
    const secret = creds.api_secret
    const from = senderId || creds.from || "WhatsMax"
    if (!key || !secret) throw new Error("Vonage is not fully configured.")
    const res = await fetch("https://rest.nexmo.com/sms/json", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        api_key: key,
        api_secret: secret,
        to: strip(to),
        from,
        text: body,
      }),
    })
    const j = await json(res)
    const msg = (j.messages as { status?: string; "message-id"?: string; "error-text"?: string }[])?.[0]
    if (msg?.status !== "0") throw new Error(msg?.["error-text"] || "Vonage error")
    return { id: msg["message-id"] || "", status: "sent" }
  },
}

// ── MessageBird ─────────────────────────────────────────────────────────────
const messagebird: SmsDriver = {
  async send(to, body, creds, senderId) {
    const res = await fetch("https://rest.messagebird.com/messages", {
      method: "POST",
      headers: {
        Authorization: `AccessKey ${creds.api_key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        originator: senderId || creds.originator,
        recipients: strip(to),
        body,
      }),
    })
    const j = await json(res)
    if (!res.ok) {
      const err = (j.errors as { description?: string }[])?.[0]?.description
      throw new Error(err || "MessageBird error")
    }
    return { id: (j.id as string) || "", status: "sent" }
  },
}

// ── Plivo ───────────────────────────────────────────────────────────────────
const plivo: SmsDriver = {
  async send(to, body, creds, senderId) {
    const authId = creds.auth_id
    const authToken = creds.auth_token
    const res = await fetch(
      `https://api.plivo.com/v1/Account/${authId}/Message/`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${authId}:${authToken}`).toString("base64")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ src: senderId || creds.from, dst: strip(to), text: body }),
      }
    )
    const j = await json(res)
    if (!res.ok) throw new Error((j.error as string) || "Plivo error")
    return { id: ((j.message_uuid as string[]) ?? [])[0] || "", status: "sent" }
  },
}

// ── Telnyx ──────────────────────────────────────────────────────────────────
const telnyx: SmsDriver = {
  async send(to, body, creds, senderId) {
    const payload: Record<string, string> = {
      from: senderId || creds.from,
      to,
      text: body,
    }
    if (creds.messaging_profile_id) payload.messaging_profile_id = creds.messaging_profile_id
    const res = await fetch("https://api.telnyx.com/v2/messages", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.api_key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    })
    const j = await json(res)
    if (!res.ok) {
      const err = (j.errors as { detail?: string }[])?.[0]?.detail
      throw new Error(err || "Telnyx error")
    }
    return { id: ((j.data as { id?: string })?.id) || "", status: "sent" }
  },
}

// ── Infobip ─────────────────────────────────────────────────────────────────
const infobip: SmsDriver = {
  async send(to, body, creds, senderId) {
    const host = (creds.base_url || "").replace(/^https?:\/\//, "").replace(/\/$/, "")
    const res = await fetch(`https://${host}/sms/2/text/advanced`, {
      method: "POST",
      headers: {
        Authorization: `App ${creds.api_key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        messages: [
          {
            from: senderId || creds.from,
            destinations: [{ to: strip(to) }],
            text: body,
          },
        ],
      }),
    })
    const j = await json(res)
    if (!res.ok) {
      const err = (j.requestError as { serviceException?: { text?: string } })?.serviceException?.text
      throw new Error(err || "Infobip error")
    }
    return {
      id: ((j.messages as { messageId?: string }[]) ?? [])[0]?.messageId || "",
      status: "sent",
    }
  },
}

// ── ClickSend ───────────────────────────────────────────────────────────────
const clicksend: SmsDriver = {
  async send(to, body, creds, senderId) {
    const res = await fetch("https://rest.clicksend.com/v3/sms/send", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${creds.username}:${creds.api_key}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ source: "nextjs", from: senderId || creds.from, to, body }],
      }),
    })
    const j = await json(res)
    const message = ((j.data as { messages?: { status?: string; message_id?: string }[] })
      ?.messages ?? [])[0]
    if (res.ok && message?.status === "SUCCESS") {
      return { id: String(message.message_id ?? ""), status: "sent" }
    }
    throw new Error(message?.status || (j.response_msg as string) || "ClickSend error")
  },
}

// ── SMSBD (smsbd.com) ───────────────────────────────────────────────────────
const smsbd: SmsDriver = {
  async send(to, body, creds, senderId) {
    const qs = new URLSearchParams({
      ApiKey: creds.api_key,
      sender: senderId || creds.sender || "",
      number: strip(to),
      message: body,
    })
    const res = await fetch(`https://api.smsbd.com/api/v2/SendSMS?${qs}`)
    const j = await json(res)
    const msgId = (j.Message_ID as string) ?? (j.msgid as string) ?? null
    if (res.ok && msgId) return { id: String(msgId), status: "sent" }
    throw new Error(`SMSBD error: ${res.status}`)
  },
}

// ── REVE ────────────────────────────────────────────────────────────────────
const reve: SmsDriver = {
  async send(to, body, creds, senderId) {
    const res = await fetch("https://smpp.revesoft.com/api/sms/", {
      method: "POST",
      headers: {
        apikey: creds.api_key,
        apisecret: creds.api_secret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ to: strip(to), mask: senderId || creds.mask, message: body }),
    })
    const j = await json(res)
    const msgId = (j.message_id as string) ?? (j.msg_id as string) ?? null
    if (res.ok && msgId) return { id: String(msgId), status: "sent" }
    throw new Error(`REVE SMS error: ${JSON.stringify(j)}`)
  },
}

// ── BulkSMSBD (bulksmsbd.net) ───────────────────────────────────────────────
const bulksmsbd: SmsDriver = {
  async send(to, body, creds, senderId) {
    const res = await fetch("https://bulksmsbd.net/api/smsapi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: creds.api_key,
        senderid: senderId || creds.sender_id,
        number: strip(to),
        message: body,
      }),
    })
    const j = await json(res)
    const code = j.response_code
    if (res.ok && Number(code) === 202) {
      const data = j.data as { message_id?: string }[] | undefined
      const id = String(data?.[0]?.message_id ?? j.success_message ?? `bsbd_${Date.now()}`)
      return { id, status: "sent" }
    }
    throw new Error(
      (j.error_message as string) || (j.success_message as string) || `BulkSMSBD error (code: ${code})`
    )
  },
}

// ── sms.net.bd ──────────────────────────────────────────────────────────────
const sms_dot_bd: SmsDriver = {
  async send(to, body, creds, senderId) {
    const qs = new URLSearchParams({
      api_key: creds.api_key,
      msg: body,
      to: strip(to),
    })
    const sid = senderId || creds.sender_id
    if (sid) qs.set("sender_id", sid)
    const res = await fetch(`https://api.sms.net.bd/sendsms?${qs}`)
    const j = await json(res)
    if (res.ok && Number(j.error ?? 1) === 0) {
      const batch = (j.data as { batch_id?: string })?.batch_id
      return { id: String(batch ?? `smsbd_${Date.now()}`), status: "sent" }
    }
    throw new Error((j.msg as string) || "sms.net.bd error")
  },
}

// ── MimSMS ──────────────────────────────────────────────────────────────────
const mimsms: SmsDriver = {
  async send(to, body, creds, senderId) {
    const res = await fetch("https://mimsms.com/smsapi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: creds.api_key,
        senderid: senderId || creds.sender_id,
        number: strip(to),
        message: body,
        type: "text",
        scheduledDateTime: "",
      }),
    })
    const j = await json(res)
    const code = Number(j.response_code)
    if (res.ok && (code === 200 || code === 202)) {
      const data = j.data as { message_id?: string }[] | undefined
      const id = String(j.message_id ?? data?.[0]?.message_id ?? `mim_${Date.now()}`)
      return { id, status: "sent" }
    }
    throw new Error(
      (j.success_message as string) || (j.error_message as string) || `MimSMS error (code: ${code})`
    )
  },
}

// ── Fast2SMS (India) ────────────────────────────────────────────────────────
const fast2sms: SmsDriver = {
  async send(to, body, creds, senderId) {
    const number = strip(to).replace(/^91/, "")
    const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        authorization: creds.api_key,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        sender_id: senderId || creds.sender_id || "FSTSMS",
        message: body,
        language: "english",
        route: creds.route || "q",
        numbers: number,
      }),
    })
    const j = await json(res)
    if (res.ok && j.return) {
      return { id: String(j.request_id ?? `f2s_${Date.now()}`), status: "sent" }
    }
    const msg = j.message
    throw new Error(Array.isArray(msg) ? msg.join(", ") : String(msg ?? `Fast2SMS HTTP ${res.status}`))
  },
}

// ── MSG91 (India-focused, global reach) — port of Msg91Driver ───────────────
const msg91: SmsDriver = {
  async send(to, body, creds, senderId) {
    if (!creds.auth_key) throw new Error("MSG91 is not fully configured.")
    // MSG91 expects numbers with country code, no leading +.
    const sms: Record<string, unknown> = { message: body, to: [strip(to)] }
    // DLT template id is mandatory for Indian traffic on transactional/promotional routes.
    if (creds.dlt_te_id) sms.DLT_TE_ID = creds.dlt_te_id

    let res: Response
    try {
      res = await fetch("https://api.msg91.com/api/v2/sendsms", {
        method: "POST",
        headers: { authkey: creds.auth_key, "content-type": "application/json" },
        body: JSON.stringify({
          sender: senderId || creds.sender_id || "",
          route: creds.route || "4",
          country: "0",
          sms: [sms],
        }),
        signal: AbortSignal.timeout(15_000),
      })
    } catch (e) {
      throw new Error(`MSG91 connection error: ${(e as Error).message}`)
    }
    const j = await json(res)
    if (res.ok && j.type === "success") {
      return { id: String(j.message ?? `msg91_${Date.now()}`), status: "sent" }
    }
    throw new Error(String(j.message ?? `MSG91 HTTP ${res.status}`))
  },
}

// ── Amazon SNS ──────────────────────────────────────────────────────────────
const amazon_sns: SmsDriver = {
  async send(to, body, creds, senderId) {
    const id = await snsPublish({
      accessKey: creds.access_key || creds.access_key_id,
      secretKey: creds.secret_key || creds.secret_access_key,
      region: creds.region || "us-east-1",
      phoneNumber: to,
      message: body,
      senderId: senderId || creds.sender_id || "",
      smsType: creds.sms_type || "Transactional",
    })
    return { id, status: "sent" }
  },
}

const registry: Record<string, SmsDriver> = {
  twilio,
  nexmo,
  messagebird,
  plivo,
  telnyx,
  infobip,
  clicksend,
  smsbd,
  reve,
  bulksmsbd,
  sms_dot_bd,
  mimsms,
  fast2sms,
  msg91,
  amazon_sns,
}

/** True when a real driver is registered for the provider (no stub). */
export function hasSmsDriver(provider: string): boolean {
  return provider in registry
}

export function getSmsDriver(provider: string): SmsDriver {
  const driver = registry[provider]
  if (!driver) {
    return {
      async send() {
        throw new Error(`Unknown SMS provider "${provider}".`)
      },
    }
  }
  return driver
}
