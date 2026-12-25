import crypto from "crypto"

/**
 * WeChat Official Account callback verification + message decryption.
 *
 * The WeChat OA platform has no shared app secret signature like Meta's
 * `X-Hub-Signature-256`. Instead every callback carries `timestamp`, `nonce` and
 * a SHA-1 signature over those two plus the **Token** the workspace typed into
 * the OA console, which is why that token is a credential and not just a routing
 * key. Two modes exist and a workspace can switch between them in the console at
 * any time, so the receiver has to support both on the same endpoint:
 *
 *  - plain (明文模式): the POST body is the message XML. `signature` =
 *    SHA1(sort(token, timestamp, nonce).join("")).
 *  - safe (安全模式): the POST body is `<xml><Encrypt>…</Encrypt></xml>` and the
 *    query carries `msg_signature` = SHA1(sort(token, timestamp, nonce,
 *    encrypt).join("")). The ciphertext decrypts to
 *    `random(16) | msgLen(4, big-endian) | xml | appId`.
 *
 * Two details bite anyone porting this from the Meta code:
 *  1. WeChat's padding is PKCS#7 with a **32-byte** block, while AES-256-CBC in
 *     Node unpads on a 16-byte block. Auto-padding is therefore switched off and
 *     the pad byte is stripped by hand, otherwise valid messages fail to decrypt.
 *  2. The trailing appId must be checked. Without it, anyone who learns a
 *     workspace's callback URL and AES key could replay another account's
 *     traffic into this one.
 */

/** Errors that mean "reject the delivery", separated from unexpected failures. */
export class WechatCryptoError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "WechatCryptoError"
  }
}

/** SHA1 over the sorted parts — the signature scheme both modes share. */
export function wechatSignature(parts: string[]): string {
  return crypto.createHash("sha1").update([...parts].sort().join("")).digest("hex")
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return crypto.timingSafeEqual(ab, bb)
}

/**
 * Verify a callback signature. `encrypt` is the `<Encrypt>` payload in safe
 * mode and omitted in plain mode.
 */
export function verifySignature(args: {
  token: string
  timestamp: string
  nonce: string
  signature: string
  encrypt?: string
}): boolean {
  if (!args.token || !args.signature) return false
  const parts = [args.token, args.timestamp ?? "", args.nonce ?? ""]
  if (args.encrypt) parts.push(args.encrypt)
  return timingSafeEqualHex(wechatSignature(parts), args.signature)
}

/** The 32-byte AES key a 43-character `EncodingAESKey` stands for. */
export function aesKeyBuffer(encodingAesKey: string): Buffer {
  const key = Buffer.from(`${(encodingAesKey ?? "").trim()}=`, "base64")
  if (key.length !== 32) {
    throw new WechatCryptoError(
      "The EncodingAESKey is not valid — it must be the 43-character key shown in the Official Account console."
    )
  }
  return key
}

/** Strip WeChat's PKCS#7 padding (block size 32, not 16). */
function unpad(buf: Buffer): Buffer {
  const pad = buf[buf.length - 1]
  if (pad < 1 || pad > 32 || pad > buf.length) return buf
  return buf.subarray(0, buf.length - pad)
}

/**
 * Decrypt a safe-mode `<Encrypt>` payload to its message XML, checking that the
 * appId baked into the ciphertext is this account's.
 */
export function decryptMessage(
  encrypted: string,
  encodingAesKey: string,
  expectedAppId: string
): string {
  const key = aesKeyBuffer(encodingAesKey)
  const iv = key.subarray(0, 16)

  let decrypted: Buffer
  try {
    const decipher = crypto.createDecipheriv("aes-256-cbc", key, iv)
    decipher.setAutoPadding(false) // WeChat pads on a 32-byte block; unpad by hand.
    decrypted = unpad(
      Buffer.concat([decipher.update(Buffer.from(encrypted, "base64")), decipher.final()])
    )
  } catch (err) {
    throw new WechatCryptoError(`Could not decrypt the message: ${(err as Error).message}`)
  }

  if (decrypted.length < 20) {
    throw new WechatCryptoError("Decrypted payload is too short to be a WeChat message.")
  }

  // random(16) | msgLen(4, big-endian) | xml | appId
  const msgLen = decrypted.readUInt32BE(16)
  if (msgLen <= 0 || 20 + msgLen > decrypted.length) {
    throw new WechatCryptoError("Decrypted payload declares an impossible message length.")
  }
  const xml = decrypted.subarray(20, 20 + msgLen).toString("utf8")
  const appId = decrypted.subarray(20 + msgLen).toString("utf8")

  if (expectedAppId && appId && appId !== expectedAppId) {
    throw new WechatCryptoError(
      `This message was encrypted for a different Official Account (${appId}).`
    )
  }
  return xml
}

/**
 * Encrypt a reply the way safe mode expects. Unused by the inbound path — we ack
 * with `success` and answer through the customer-service API — but the URL
 * verification handshake and any future passive reply need the same framing, and
 * having the inverse here is what makes the decrypt path testable end to end.
 */
export function encryptMessage(
  xml: string,
  encodingAesKey: string,
  appId: string,
  random16: Buffer = crypto.randomBytes(16)
): string {
  const key = aesKeyBuffer(encodingAesKey)
  const iv = key.subarray(0, 16)
  const msg = Buffer.from(xml, "utf8")
  const len = Buffer.alloc(4)
  len.writeUInt32BE(msg.length, 0)

  const body = Buffer.concat([random16, len, msg, Buffer.from(appId, "utf8")])
  const padLen = 32 - (body.length % 32) || 32
  const padded = Buffer.concat([body, Buffer.alloc(padLen, padLen)])

  const cipher = crypto.createCipheriv("aes-256-cbc", key, iv)
  cipher.setAutoPadding(false)
  return Buffer.concat([cipher.update(padded), cipher.final()]).toString("base64")
}

/**
 * Parse a WeChat callback XML into a flat string map.
 *
 * WeChat messages are one level deep with CDATA-wrapped strings, so a real XML
 * parser would be a dependency for nothing. Nested blocks a few event types
 * carry (`ScanCodeInfo`, `SendPicsInfo`) are NOT flattened — their outer tag
 * lands in the map as raw inner XML, which is enough for the payload we persist
 * and never used for routing.
 */
export function parseWechatXml(xml: string): Record<string, string> {
  const out: Record<string, string> = {}
  const tag = /<(\w+)>([\s\S]*?)<\/\1>/g
  const root = /<xml>([\s\S]*)<\/xml>/i.exec(xml)
  const body = root ? root[1] : xml
  let m: RegExpExecArray | null
  while ((m = tag.exec(body)) !== null) {
    const [, name, raw] = m
    const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(raw)
    out[name] = (cdata ? cdata[1] : raw).trim()
  }
  return out
}
