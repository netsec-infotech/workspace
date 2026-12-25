/**
 * Minimal Amazon SNS `Publish` client for SMS — implements AWS Signature V4
 * over the SNS Query API so we don't need the (uninstalled) @aws-sdk/client-sns.
 * Port of app/Modules/Broadcasting/Services/Sms/AmazonSnsDriver.php.
 */

import crypto from "crypto"

export interface SnsPublishArgs {
  accessKey: string
  secretKey: string
  region: string
  phoneNumber: string
  message: string
  senderId?: string
  smsType?: string
}

function hmac(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest()
}

function sha256Hex(data: string): string {
  return crypto.createHash("sha256").update(data, "utf8").digest("hex")
}

function signingKey(secret: string, date: string, region: string, service: string): Buffer {
  const kDate = hmac(`AWS4${secret}`, date)
  const kRegion = hmac(kDate, region)
  const kService = hmac(kRegion, service)
  return hmac(kService, "aws4_request")
}

/** Publish an SMS via SNS and return the MessageId. Throws on error. */
export async function snsPublish(args: SnsPublishArgs): Promise<string> {
  const { accessKey, secretKey, phoneNumber, message } = args
  const region = args.region || "us-east-1"
  const service = "sns"
  const host = `sns.${region}.amazonaws.com`
  const endpoint = `https://${host}/`

  if (!accessKey || !secretKey) throw new Error("Amazon SNS is not fully configured.")

  // Build the Query-API form body.
  const params: Record<string, string> = {
    Action: "Publish",
    Version: "2010-03-31",
    PhoneNumber: phoneNumber,
    Message: message,
  }
  let attrIndex = 1
  const addAttr = (name: string, value: string) => {
    params[`MessageAttributes.entry.${attrIndex}.Name`] = name
    params[`MessageAttributes.entry.${attrIndex}.Value.DataType`] = "String"
    params[`MessageAttributes.entry.${attrIndex}.Value.StringValue`] = value
    attrIndex++
  }
  addAttr("AWS.SNS.SMS.SMSType", args.smsType || "Transactional")
  if (args.senderId) addAttr("AWS.SNS.SMS.SenderID", args.senderId)

  const body = new URLSearchParams(params).toString()

  // SigV4.
  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "") // YYYYMMDDTHHMMSSZ
  const dateStamp = amzDate.slice(0, 8)

  const canonicalHeaders =
    `content-type:application/x-www-form-urlencoded; charset=utf-8\n` +
    `host:${host}\n` +
    `x-amz-date:${amzDate}\n`
  const signedHeaders = "content-type;host;x-amz-date"
  const payloadHash = sha256Hex(body)

  const canonicalRequest = [
    "POST",
    "/",
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n")

  const algorithm = "AWS4-HMAC-SHA256"
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`
  const stringToSign = [
    algorithm,
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n")

  const signature = crypto
    .createHmac("sha256", signingKey(secretKey, dateStamp, region, service))
    .update(stringToSign, "utf8")
    .digest("hex")

  const authorization =
    `${algorithm} Credential=${accessKey}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=utf-8",
      "X-Amz-Date": amzDate,
      Authorization: authorization,
    },
    body,
  })

  const text = await res.text()
  if (!res.ok) {
    const m = text.match(/<Message>([^<]+)<\/Message>/)
    throw new Error(m ? m[1] : `Amazon SNS error: HTTP ${res.status}`)
  }
  const idMatch = text.match(/<MessageId>([^<]+)<\/MessageId>/)
  return idMatch ? idMatch[1] : ""
}
