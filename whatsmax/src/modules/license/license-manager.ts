import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { encrypt, decrypt } from "@/lib/crypto"

/**
 * Integration with the Botble License Manager external API
 * (https://docs.botble.com/license-manager/) — a 1:1 port of the Laravel
 * App\Services\License\LicenseManager.
 *
 * Server URL, API key and product id come from env (env.license.*). The Laravel
 * app stored the activated license token in a private file (storage/app/.license);
 * here there is no filesystem .license, so we persist license state in
 * SystemSetting rows instead:
 *
 *   license.token       -> encrypted lic_response returned by /activate
 *   license.code         -> encrypted raw purchase code (for masked display)
 *   license.type         -> verify type used at activation (envato|non_envato|gumroad)
 *   license.verified_at  -> ISO timestamp of the last successful verify
 *   license.valid_until  -> ISO timestamp until which the last verdict is trusted
 *                           without re-asking the server (Laravel's
 *                           Cache::put('license.valid', …) — cacheHours, or a
 *                           ≤6h grace window when the server is unreachable)
 *
 * The Botble verify type values supported by the License Manager.
 */
export const LICENSE_TYPES = ["envato", "non_envato", "gumroad"] as const
export type LicenseType = (typeof LICENSE_TYPES)[number]

/** Default verification type, mirroring config/license.php `verify_type`. */
const DEFAULT_TYPE: LicenseType = "envato"
/** Code types offered in the activation UI, mirroring `verify_types`. */
const OFFERED_TYPES: LicenseType[] = ["envato", "non_envato"]

const KEY_TOKEN = "license.token"
const KEY_CODE = "license.code"
const KEY_TYPE = "license.type"
const KEY_VERIFIED_AT = "license.verified_at"
const KEY_VALID_UNTIL = "license.valid_until"

/** config/license.php `cache_hours` (LICENSE_CACHE_HOURS, default 12, min 1). */
function cacheHours(): number {
  const n = Math.floor(Number(process.env.LICENSE_CACHE_HOURS || 12))
  return Number.isFinite(n) ? Math.max(1, n) : 12
}

// Verify cache. The setting row makes it survive restarts and be shared between
// processes; the in-process copy keeps EnsureLicensed (every admin request) from
// costing a query.
let validUntilMemo = 0

/** Pure: is a cached "valid" verdict still fresh? */
export function cacheFresh(validUntil: string | number | null | undefined, now = Date.now()): boolean {
  if (validUntil === null || validUntil === undefined || validUntil === "") return false
  const t = typeof validUntil === "number" ? validUntil : Date.parse(validUntil)
  return Number.isFinite(t) && t > now
}

/** Pure: how long to trust a verdict — full cache window, or the outage grace (≤ 6h). */
export function cacheWindowMs(kind: "valid" | "grace", hours = cacheHours()): number {
  return (kind === "grace" ? Math.min(6, hours) : hours) * 60 * 60 * 1000
}

async function cacheValid(kind: "valid" | "grace" = "valid"): Promise<void> {
  const until = Date.now() + cacheWindowMs(kind)
  validUntilMemo = until
  await setSetting(KEY_VALID_UNTIL, new Date(until).toISOString(), "license", false)
}

async function forgetCache(): Promise<void> {
  validUntilMemo = 0
  await deleteSetting(KEY_VALID_UNTIL)
}

async function cachedValid(): Promise<boolean> {
  if (cacheFresh(validUntilMemo)) return true
  const stored = await getSetting(KEY_VALID_UNTIL)
  if (!cacheFresh(stored)) return false
  validUntilMemo = Date.parse(stored as string)
  return true
}

export interface LicenseStatus {
  enabled: boolean
  activated: boolean
  verify_type: LicenseType
  verify_types: LicenseType[]
  masked_code: string | null
  product_id: string
  current_version: string
  verified_at: string | null
}

export interface OpResult {
  ok: boolean
  message: string
  needs_activation?: boolean
}

export interface UpdateResult {
  ok: boolean
  update_available: boolean
  current_version: string
  version: string | null
  released_at: string | null
  summary: string | null
  changelog: string | null
  update_id: string | null
  has_sql: boolean
  message: string
}

/** Licensing is active only when fully configured (server url + api key + product id). */
export function enabled(): boolean {
  return (
    Boolean(env.license.serverUrl) &&
    Boolean(env.license.apiKey) &&
    Boolean(env.license.productId)
  )
}

function isType(v: unknown): v is LicenseType {
  return typeof v === "string" && (LICENSE_TYPES as readonly string[]).includes(v)
}

export function verifyTypes(): LicenseType[] {
  return OFFERED_TYPES.length ? OFFERED_TYPES : [DEFAULT_TYPE]
}

/** Default selected type — the configured one if offered, else the first offered. */
export function defaultVerifyType(): LicenseType {
  const types = verifyTypes()
  return types.includes(DEFAULT_TYPE) ? DEFAULT_TYPE : (types[0] ?? "non_envato")
}

// ── SystemSetting persistence ───────────────────────────────────────────────

async function getSetting(key: string): Promise<string | null> {
  const row = await prisma.systemSetting.findUnique({ where: { key } })
  return row?.value ?? null
}

async function setSetting(key: string, value: string, group = "license", isSecret = false) {
  await prisma.systemSetting.upsert({
    where: { key },
    update: { value, group, is_secret: isSecret },
    create: { key, value, group, is_secret: isSecret },
  })
}

async function deleteSetting(key: string) {
  await prisma.systemSetting.deleteMany({ where: { key } })
}

async function readEncrypted(key: string): Promise<string | null> {
  const raw = await getSetting(key)
  if (!raw) return null
  try {
    return decrypt(raw)
  } catch {
    return null
  }
}

/** The decrypted lic_response token (license data), or null. */
export async function licenseData(): Promise<string | null> {
  const data = await readEncrypted(KEY_TOKEN)
  return data && data.trim() !== "" ? data : null
}

export async function isActivated(): Promise<boolean> {
  return (await licenseData()) !== null
}

/** The verify type actually used at activation, falling back to the default. */
export async function activatedType(): Promise<LicenseType> {
  const stored = await getSetting(KEY_TYPE)
  return isType(stored) ? stored : defaultVerifyType()
}

async function rawCode(): Promise<string | null> {
  const code = await readEncrypted(KEY_CODE)
  return code && code.trim() !== "" ? code.trim() : null
}

/** Purchase/license code with the middle masked, for display. */
export async function maskedCode(): Promise<string | null> {
  const code = await rawCode()
  if (code === null) return null
  const len = code.length
  if (len <= 8) {
    return "•".repeat(Math.max(1, len - 2)) + code.slice(-2)
  }
  return code.slice(0, 4) + "•".repeat(8) + code.slice(-4)
}

export async function verifiedAt(): Promise<string | null> {
  return getSetting(KEY_VERIFIED_AT)
}

// ── HTTP helpers ────────────────────────────────────────────────────────────

function url(path: string): string {
  return env.license.serverUrl.replace(/\/+$/, "") + path
}

function headers(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    "X-API-KEY": env.license.apiKey,
    "X-API-URL": env.appUrl,
    "X-API-IP": "127.0.0.1",
    "X-API-LANGUAGE": "en",
  }
}

async function postJson(
  path: string,
  body: Record<string, unknown>,
  timeoutMs = 20000
): Promise<{ status: number; json: Record<string, unknown> } | null> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url(path), {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(body),
      signal: ctrl.signal,
      cache: "no-store",
    })
    let json: Record<string, unknown> = {}
    try {
      json = (await res.json()) as Record<string, unknown>
    } catch {
      json = {}
    }
    return { status: res.status, json }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const successful = (status: number) => status >= 200 && status < 300

// ── API operations ──────────────────────────────────────────────────────────

/** Activate a license code. POST /api/external/license/activate */
export async function activate(
  licenseCode: string,
  clientName = "",
  verifyType?: string | null
): Promise<OpResult> {
  const code = (licenseCode ?? "").trim()
  if (code === "") {
    return { ok: false, message: "Enter your license code." }
  }
  if (!enabled()) {
    return { ok: true, message: "License verification is disabled." }
  }

  const type: LicenseType = isType(verifyType) ? verifyType : defaultVerifyType()

  const res = await postJson("/api/external/license/activate", {
    product_id: env.license.productId,
    license_code: code,
    client_name: clientName,
    verify_type: type,
  })

  if (!res) {
    return {
      ok: false,
      message:
        "Couldn't reach the license server. Check the server's internet connection and try again.",
    }
  }

  const active = Boolean(res.json.is_active)
  if (!(successful(res.status) && active)) {
    return { ok: false, message: String(res.json.message ?? "License activation failed.") }
  }

  const dataObj = res.json.data as Record<string, unknown> | undefined
  const token =
    (typeof res.json.lic_response === "string" ? res.json.lic_response : null) ??
    (dataObj && typeof dataObj.license_data === "string" ? dataObj.license_data : null)

  if (!token || token.trim() === "") {
    return {
      ok: false,
      message: "The license server did not return license data. Please try again.",
    }
  }

  await setSetting(KEY_TOKEN, encrypt(token.trim()), "license", true)
  await setSetting(KEY_CODE, encrypt(code), "license", true)
  await setSetting(KEY_TYPE, type, "license", false)
  await setSetting(KEY_VERIFIED_AT, new Date().toISOString(), "license", false)
  await cacheValid()

  return { ok: true, message: String(res.json.message ?? "License activated.") }
}

/**
 * Verify the stored license. POST /api/external/license/verify
 *
 * Mirrors LicenseManager::verify(bool $useCache = true): a confirmed license is
 * trusted for `cacheHours`, so the admin-panel gate adds no per-request network
 * cost; pass `useCache: false` right after an activation to force a round-trip.
 */
export async function verify(options: { useCache?: boolean } = {}): Promise<OpResult> {
  const useCache = options.useCache !== false
  if (!enabled()) {
    return { ok: true, message: "License verification is disabled." }
  }

  const data = await licenseData()
  if (data === null) {
    return {
      ok: false,
      message: "No license found. Please activate your license.",
      needs_activation: true,
    }
  }

  if (useCache && (await cachedValid())) {
    return { ok: true, message: "License is valid." }
  }

  const res = await postJson("/api/external/license/verify", {
    product_id: env.license.productId,
    license_data: data,
  })

  if (!res) {
    // Fail OPEN with a grace window so a license-server outage doesn't take down
    // a legitimately licensed application (LicenseManager.php:195-210).
    console.warn("[license] verify: server unreachable, granting grace window.")
    await cacheValid("grace")
    return { ok: true, message: "License server unreachable; using cached grace." }
  }

  if (successful(res.status) && Boolean(res.json.is_active)) {
    await setSetting(KEY_VERIFIED_AT, new Date().toISOString(), "license", false)
    await cacheValid()
    return { ok: true, message: String(res.json.message ?? "License is valid.") }
  }

  // Definitive "invalid" from the server — drop the cache so access is
  // re-checked immediately.
  await forgetCache()

  return {
    ok: false,
    message: String(res.json.message ?? "License is invalid."),
    needs_activation: true,
  }
}

/** Deactivate + clear the local license. POST /api/external/license/deactivate */
export async function deactivate(): Promise<OpResult> {
  const data = await licenseData()

  const clearLocal = async () => {
    await deleteSetting(KEY_TOKEN)
    await deleteSetting(KEY_CODE)
    await deleteSetting(KEY_TYPE)
    await deleteSetting(KEY_VERIFIED_AT)
    await forgetCache()
  }

  if (!enabled() || data === null) {
    await clearLocal()
    return { ok: true, message: "License cleared." }
  }

  const res = await postJson("/api/external/license/deactivate", {
    product_id: env.license.productId,
    license_data: data,
  })

  // Always clear locally so the operator can re-activate cleanly.
  await clearLocal()

  if (!res) {
    return {
      ok: false,
      message: "Couldn't reach the license server, but the local license was cleared.",
    }
  }

  const ok = successful(res.status) && Boolean(res.json.is_active)
  return {
    ok,
    message: String(
      res.json.message ??
        (ok
          ? "License deactivated."
          : "Deactivation failed on the server, but the local license was cleared.")
    ),
  }
}

/** Check for an available update. POST /api/external/update/check */
export async function checkUpdate(): Promise<UpdateResult> {
  const currentVersion = env.appUrl ? optionalVersion() : "1.0.0"
  const base: UpdateResult = {
    ok: false,
    update_available: false,
    current_version: currentVersion,
    version: null,
    released_at: null,
    summary: null,
    changelog: null,
    update_id: null,
    has_sql: false,
    message: "",
  }

  if (!enabled()) {
    return { ...base, message: "Updates are not configured." }
  }

  const res = await postJson("/api/external/update/check", {
    product_id: env.license.productId,
    current_version: currentVersion,
  })

  if (!res) {
    return { ...base, message: "Couldn't reach the update server." }
  }

  if (!successful(res.status)) {
    return { ...base, message: String(res.json.message ?? "Update check failed.") }
  }

  const d = res.json
  return {
    ok: true,
    update_available: Boolean(d.update_available),
    current_version: currentVersion,
    version: (d.version as string | undefined) ?? null,
    released_at:
      ((d.release_date ?? d.released_at) as string | undefined) ?? null,
    summary: (d.summary as string | undefined) ?? null,
    changelog: (d.changelog as string | undefined) ?? null,
    update_id: (d.update_id as string | undefined) ?? null,
    has_sql: Boolean(d.has_sql),
    message: String(d.message ?? ""),
  }
}

/** Current product version (APP_VERSION) reported to the update server. */
function optionalVersion(): string {
  return process.env.APP_VERSION || "1.0.0"
}

/** Full status snapshot for the admin UI. */
export async function status(): Promise<LicenseStatus> {
  return {
    enabled: enabled(),
    activated: await isActivated(),
    verify_type: await activatedType(),
    verify_types: verifyTypes(),
    masked_code: await maskedCode(),
    product_id: env.license.productId,
    current_version: optionalVersion(),
    verified_at: await verifiedAt(),
  }
}
