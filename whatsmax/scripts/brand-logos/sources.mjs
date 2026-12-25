/**
 * Brand-logo source table — one entry per brand the UI identifies by logo
 * (SMS gateways, payment gateways, integrations, channels, marketing chips).
 *
 * `fetch.mjs` walks this table, downloads the best available artwork into
 * `public/brand/logos/` and writes `src/lib/brand-logos.generated.ts`. Sources
 * are tried in this order, first hit wins:
 *
 *   1. `logos`  — gilbarbara/logos (MIT), trying `<slug>-icon` before `<slug>`
 *                 so a square mark wins over a horizontal lockup
 *   2. `si`     — simple-icons (CC0-1.0), monochrome official path painted with `hex`
 *
 * Both sources license their artwork for redistribution, which is why nothing
 * else is used: vendor websites and favicon services publish marks under
 * trademark with no such grant, so a brand present in neither source carries
 * only `label` + `hex` and renders as an initials chip at runtime.
 */

/** @typedef {{ label: string, hex: string, logos?: string, si?: string }} BrandSource */

/** @type {Record<string, BrandSource>} */
export const BRAND_SOURCES = {
  // ── SMS gateways ────────────────────────────────────────────────────────
  twilio: { label: "Twilio", hex: "#F22F46", logos: "twilio" },
  nexmo: { label: "Vonage / Nexmo", hex: "#6E3697", si: "vonage" },
  messagebird: { label: "MessageBird", hex: "#2481CC" },
  plivo: { label: "Plivo", hex: "#1B75BB" },
  telnyx: { label: "Telnyx", hex: "#00C08B" },
  infobip: { label: "Infobip", hex: "#FF6B00" },
  clicksend: { label: "ClickSend", hex: "#00AEEF" },
  msg91: { label: "MSG91", hex: "#008ADF" },
  fast2sms: { label: "Fast2SMS", hex: "#E65C00" },
  amazon_sns: { label: "Amazon SNS", hex: "#FF9900", logos: "aws" },
  mimsms: { label: "MIM SMS", hex: "#7C3AED" },
  bulksmsbd: { label: "BulkSMSBD", hex: "#16A34A" },
  sms_dot_bd: { label: "SMS.bd", hex: "#0284C7" },
  smsbd: { label: "SMS in BD", hex: "#0D9488" },
  reve: { label: "REVE Systems", hex: "#4F46E5" },

  // ── Payment gateways ────────────────────────────────────────────────────
  stripe: { label: "Stripe", hex: "#635BFF", si: "stripe" },
  paypal: { label: "PayPal", hex: "#002991", si: "paypal" },
  paddle: { label: "Paddle", hex: "#FDDD35", si: "paddle" },
  razorpay: { label: "Razorpay", hex: "#0C2451", si: "razorpay" },
  cashfree: { label: "Cashfree", hex: "#3B82F6" },
  tap: { label: "Tap", hex: "#2ACE9E" },
  paystack: { label: "Paystack", hex: "#00C3F7" },
  xendit: { label: "Xendit", hex: "#4573FF", si: "xendit" },
  paymob: { label: "Paymob", hex: "#F04E23" },
  myfatoorah: { label: "MyFatoorah", hex: "#0E3E6E" },
  mollie: { label: "Mollie", hex: "#000000" },
  square: { label: "Square", hex: "#3E4348", logos: "square" },
  mercadopago: { label: "Mercado Pago", hex: "#00B1EA", si: "mercadopago" },
  iyzico: { label: "iyzico", hex: "#1E64FF" },

  // ── Integrations / platforms ────────────────────────────────────────────
  meta: { label: "Meta", hex: "#0467DF", logos: "meta" },
  openai: { label: "OpenAI", hex: "#412991", logos: "openai" },
  anthropic: { label: "Anthropic", hex: "#191919", logos: "anthropic" },
  gemini: { label: "Google Gemini", hex: "#8E75B2", logos: "google-gemini" },
  google: { label: "Google", hex: "#4285F4", logos: "google" },
  google_maps: { label: "Google Maps", hex: "#4285F4", logos: "google-maps" },
  qdrant: { label: "Qdrant", hex: "#DC244C", logos: "qdrant" },
  linkedin: { label: "LinkedIn", hex: "#0A66C2", logos: "linkedin" },
  x: { label: "X", hex: "#000000", logos: "x" },
  youtube: { label: "YouTube", hex: "#FF0000", logos: "youtube" },
  tiktok: { label: "TikTok", hex: "#000000", logos: "tiktok" },
  shopify: { label: "Shopify", hex: "#7AB55C", logos: "shopify" },
  bigcommerce: { label: "BigCommerce", hex: "#121118", si: "bigcommerce" },
  woocommerce: { label: "WooCommerce", hex: "#96588A", logos: "woocommerce" },
  amazon_s3: { label: "Amazon S3", hex: "#569A31", logos: "aws-s3" },
  digitalocean: { label: "DigitalOcean", hex: "#0080FF", si: "digitalocean" },
  wasabi: { label: "Wasabi", hex: "#01CD3E", si: "wasabi" },
  telegram: { label: "Telegram", hex: "#26A5E4", logos: "telegram" },
  slack: { label: "Slack", hex: "#4A154B", logos: "slack" },
  zapier: { label: "Zapier", hex: "#FF4F00", si: "zapier" },
  hubspot: { label: "HubSpot", hex: "#FF7A59", si: "hubspot" },
  salesforce: { label: "Salesforce", hex: "#00A1E0", logos: "salesforce" },
  mailchimp: { label: "Mailchimp", hex: "#FFE01B", si: "mailchimp" },
  sendgrid: { label: "SendGrid", hex: "#51A9E3", logos: "sendgrid" },
  pusher: { label: "Pusher", hex: "#300D4F", si: "pusher" },
  wordpress: { label: "WordPress", hex: "#21759B", logos: "wordpress" },

  // ── Channels ────────────────────────────────────────────────────────────
  whatsapp: { label: "WhatsApp", hex: "#25D366", logos: "whatsapp" },
  instagram: { label: "Instagram", hex: "#FF0069", logos: "instagram" },
  messenger: { label: "Messenger", hex: "#0866FF", logos: "messenger" },
  wechat: { label: "WeChat", hex: "#07C160", si: "wechat" },
}
