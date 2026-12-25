/**
 * Centralized, typed access to environment configuration.
 * Critical vars are required; integration vars are optional (configured at runtime
 * via the admin UI / system_settings, mirroring the Laravel app).
 */

function required(key: string): string {
  const v = process.env[key]
  if (!v) {
    // During `next build` some routes are statically analyzed; avoid hard-crash there.
    if (process.env.NODE_ENV === "production") {
      console.warn(`[env] Missing required env var: ${key}`)
    }
    return ""
  }
  return v
}

function optional(key: string, fallback = ""): string {
  return process.env[key] ?? fallback
}

export const env = {
  appName: optional("APP_NAME", "WhatsMax"),
  appUrl: optional("APP_URL", "http://localhost:3000"),
  appEnv: optional("APP_ENV", "development"),
  demoMode: optional("APP_DEMO_MODE", "false") === "true",

  databaseUrl: required("DATABASE_URL"),
  authSecret: optional("AUTH_SECRET") || optional("NEXTAUTH_SECRET"),
  encryptionKey: required("APP_ENCRYPTION_KEY"),

  redisUrl: optional("REDIS_URL", "redis://127.0.0.1:6379"),

  /**
   * QR-linked WhatsApp (Baileys). Off unless the operator opts in: it links a
   * real WhatsApp account over a protocol Meta does not support, and the
   * number can be banned. Gates the Channel Setup card as well as the gateway
   * process itself.
   */
  whatsappQrEnabled: optional("WHATSAPP_QR_ENABLED", "false") === "true",

  pusher: {
    appId: optional("PUSHER_APP_ID"),
    key: optional("PUSHER_APP_KEY"),
    secret: optional("PUSHER_APP_SECRET"),
    cluster: optional("PUSHER_APP_CLUSTER", "mt1"),
    enabled: Boolean(
      process.env.PUSHER_APP_ID &&
        process.env.PUSHER_APP_KEY &&
        process.env.PUSHER_APP_SECRET
    ),
  },

  ai: {
    provider: optional("AI_PROVIDER", "openai"),
    openaiApiKey: optional("OPENAI_API_KEY"),
    openaiModel: optional("OPENAI_MODEL", "gpt-4o-mini"),
  },

  mail: {
    transport: optional("MAIL_TRANSPORT", "log"),
    host: optional("MAIL_HOST"),
    port: Number(optional("MAIL_PORT", "587")),
    username: optional("MAIL_USERNAME"),
    password: optional("MAIL_PASSWORD"),
    fromAddress: optional("MAIL_FROM_ADDRESS", "hello@whatsmax.app"),
    fromName: optional("MAIL_FROM_NAME", "WhatsMax"),
  },

  storage: {
    driver: optional("STORAGE_DRIVER", "local"),
    awsAccessKeyId: optional("AWS_ACCESS_KEY_ID"),
    awsSecretAccessKey: optional("AWS_SECRET_ACCESS_KEY"),
    awsRegion: optional("AWS_REGION", "us-east-1"),
    awsBucket: optional("AWS_BUCKET"),
    awsEndpoint: optional("AWS_ENDPOINT"),
  },

  license: {
    serverUrl: optional("LICENSE_SERVER_URL"),
    apiKey: optional("LICENSE_API_KEY"),
    productId: optional("LICENSE_PRODUCT_ID"),
  },
}

export type Env = typeof env
