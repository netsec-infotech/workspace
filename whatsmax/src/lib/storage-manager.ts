import { resolveStorageConfigs } from "@/modules/integrations/credential-resolver"
import * as localDisk from "@/lib/storage"
import type { StoredFile } from "@/lib/storage"

/**
 * Single source of truth for file storage configuration — the Next.js port of
 * app/Services/StorageManager.php.
 *
 * ALL credentials live encrypted in the `integration_configs` table. Admins
 * configure a storage provider via Admin › Integrations › Storage. The
 * resolved backend is cached for 60 s so there is at most one DB read per
 * minute per process instead of one per upload.
 *
 * Providers: storage_local (server disk via @/lib/storage), storage_s3,
 * storage_do (DigitalOcean Spaces) and storage_wasabi — the three cloud
 * providers share one S3-compatible client with a custom endpoint.
 */

export const STORAGE_PROVIDERS = [
  "storage_local",
  "storage_s3",
  "storage_do",
  "storage_wasabi",
] as const

export type StorageProvider = (typeof STORAGE_PROVIDERS)[number]

/** Accepted provider slugs, including the legacy "s3" alias used by early rows. */
export const STORAGE_PROVIDER_SLUGS: string[] = [...STORAGE_PROVIDERS, "s3"]

/** Maps provider slug → Laravel-style disk name (stored on media rows). */
export const STORAGE_DISK_MAP: Record<StorageProvider, string> = {
  storage_local: "public",
  storage_s3: "s3",
  storage_do: "do_spaces",
  storage_wasabi: "wasabi",
}

export interface S3StorageCreds {
  key: string
  secret: string
  region: string
  bucket: string
  endpoint: string | null
  url: string | null
}

interface ResolvedStorage {
  /** Active provider slug, or null when nothing is enabled (→ local). */
  provider: StorageProvider | null
  /** Laravel-style disk name for the active provider. */
  disk: string
  /** Ready-to-use S3 credentials for cloud providers, null for local. */
  creds: S3StorageCreds | null
  /** Directory prefix WITH trailing slash, or "". */
  directoryPrefix: string
}

const CACHE_TTL_MS = 60_000
const LOCAL_RESOLVED: ResolvedStorage = {
  provider: null,
  disk: "public",
  creds: null,
  directoryPrefix: "",
}

let cache: {
  value: ResolvedStorage
  /** Every enabled backend keyed by disk name — lets a record resolve ITS disk. */
  byDisk: Map<string, ResolvedStorage>
  expiresAt: number
} | null = null
let s3ClientKey: string | null = null
let s3ClientInstance: import("@aws-sdk/client-s3").S3Client | null = null

/**
 * Clears the resolved-config cache. Must be called whenever the admin saves,
 * toggles or re-defaults a storage integration.
 */
export function clearStorageCache(): void {
  cache = null
  s3ClientKey = null
  s3ClientInstance = null
}

function normalizeProvider(slug: string): StorageProvider | null {
  if (slug === "s3") return "storage_s3"
  return (STORAGE_PROVIDERS as readonly string[]).includes(slug)
    ? (slug as StorageProvider)
    : null
}

function readCreds(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (v === null || v === undefined) continue
    out[k] = String(v)
  }
  return out
}

/** Build ready-to-use S3 creds with per-provider defaults (mirrors buildDiskConfig). */
export function buildS3Creds(
  provider: StorageProvider,
  creds: Record<string, string>
): S3StorageCreds {
  const defaults: Record<string, { region: string; endpoint: string | null }> = {
    storage_s3: { region: "us-east-1", endpoint: null },
    storage_do: { region: "nyc3", endpoint: "https://nyc3.digitaloceanspaces.com" },
    storage_wasabi: { region: "us-east-1", endpoint: "https://s3.wasabisys.com" },
  }
  const d = defaults[provider] ?? defaults.storage_s3
  return {
    key: creds.key ?? "",
    secret: creds.secret ?? "",
    region: creds.region || d.region,
    bucket: creds.bucket ?? "",
    endpoint: creds.endpoint || d.endpoint,
    url: creds.url || null,
  }
}

/**
 * Resolves the active storage backend from integration_configs:
 * the enabled `is_default` storage provider wins; otherwise the first enabled
 * one in STORAGE_PROVIDERS order; otherwise local.
 */
async function resolved(): Promise<ResolvedStorage> {
  return (await resolvedAll()).value
}

async function resolvedAll(): Promise<NonNullable<typeof cache>> {
  if (cache && cache.expiresAt > Date.now()) return cache

  let value = LOCAL_RESOLVED
  const byDisk = new Map<string, ResolvedStorage>([["public", LOCAL_RESOLVED]])
  try {
    // Central resolver: one row per canonical provider, legacy "s3" honoured.
    const rows = await resolveStorageConfigs()

    const byProvider = new Map<StorageProvider, (typeof rows)[number]>()
    let defaultProvider: StorageProvider | null = null
    for (const row of rows) {
      byProvider.set(row.provider, row)
      if (row.isDefault && !defaultProvider) defaultProvider = row.provider
    }

    const ordered: StorageProvider[] = defaultProvider
      ? [defaultProvider, ...STORAGE_PROVIDERS.filter((p) => p !== defaultProvider)]
      : [...STORAGE_PROVIDERS]

    let picked = false
    for (const provider of ordered) {
      const row = byProvider.get(provider)
      if (!row) continue

      let entry: ResolvedStorage
      if (provider === "storage_local") {
        entry = { provider, disk: "public", creds: null, directoryPrefix: "" }
      } else {
        const creds = readCreds(row.credentials)
        const prefix = (creds.directory_prefix ?? "").replace(/^\/+|\/+$/g, "")
        entry = {
          provider,
          disk: STORAGE_DISK_MAP[provider],
          creds: buildS3Creds(provider, creds),
          directoryPrefix: prefix !== "" ? `${prefix}/` : "",
        }
      }
      byDisk.set(entry.disk, entry)
      // First in priority order is the ACTIVE backend; the rest stay reachable
      // per disk (mirrors StorageManager::ensureDiskReady()).
      if (!picked) {
        value = entry
        picked = true
      }
    }
  } catch (err) {
    console.warn("[storage-manager] resolve failed, falling back to local:", err)
    value = LOCAL_RESOLVED
  }

  cache = { value, byDisk, expiresAt: Date.now() + CACHE_TTL_MS }
  return cache
}

/**
 * Backend for a record's own `disk` column (media.disk). Files uploaded before
 * a provider switch keep resolving against the disk they were written to —
 * mirrors Media::url()/delete() → StorageManager::ensureDiskReady($this->disk).
 * Unknown / no-longer-enabled disks fall back to the active backend.
 */
async function resolvedForDisk(disk: string | null | undefined): Promise<ResolvedStorage> {
  const all = await resolvedAll()
  if (!disk) return all.value
  return all.byDisk.get(disk) ?? all.value
}

async function s3Client(creds: S3StorageCreds) {
  const { S3Client } = await import("@aws-sdk/client-s3")
  const key = JSON.stringify(creds)
  if (s3ClientInstance && s3ClientKey === key) return s3ClientInstance
  s3ClientInstance = new S3Client({
    region: creds.region,
    endpoint: creds.endpoint || undefined,
    credentials: { accessKeyId: creds.key, secretAccessKey: creds.secret },
  })
  s3ClientKey = key
  return s3ClientInstance
}

function s3PublicUrl(creds: S3StorageCreds, key: string): string {
  const normalized = key.replace(/^\/+/, "")
  if (creds.url) return `${creds.url.replace(/\/+$/, "")}/${normalized}`
  if (creds.endpoint) {
    try {
      const u = new URL(creds.endpoint)
      // Virtual-hosted style, matching Laravel's flysystem-s3 URL generation.
      return `${u.protocol}//${creds.bucket}.${u.host}/${normalized}`
    } catch {
      return `${creds.endpoint.replace(/\/+$/, "")}/${creds.bucket}/${normalized}`
    }
  }
  return `https://${creds.bucket}.s3.${creds.region}.amazonaws.com/${normalized}`
}

// ── Public surface (same shape as @/lib/storage) ─────────────────────────────

/** Active provider slug, or null when nothing is enabled (local fallback). */
export async function activeProvider(): Promise<StorageProvider | null> {
  return (await resolved()).provider
}

/** Laravel-style disk name for the active provider ("public", "s3", "do_spaces", "wasabi"). */
export async function diskName(): Promise<string> {
  return (await resolved()).disk
}

/** Prepend the active directory prefix to an arbitrary storage path. */
export async function prefixedPath(path: string): Promise<string> {
  const { directoryPrefix } = await resolved()
  const normalized = path.replace(/^\/+/, "")
  return directoryPrefix !== "" ? `${directoryPrefix}${normalized}` : normalized
}

/**
 * Store a file on the active backend. The active directory prefix is applied
 * automatically; the returned `path` is the full storage key to persist.
 */
export async function put(
  key: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream"
): Promise<StoredFile> {
  const config = await resolved()
  const fullKey = await prefixedPath(key)

  if (!config.creds) {
    return localDisk.put(fullKey, data, contentType)
  }

  const { PutObjectCommand } = await import("@aws-sdk/client-s3")
  const client = await s3Client(config.creds)
  await client.send(
    new PutObjectCommand({
      Bucket: config.creds.bucket,
      Key: fullKey,
      Body: typeof data === "string" ? Buffer.from(data) : Buffer.from(data),
      ContentType: contentType,
      // DigitalOcean Spaces objects must be public-read to be served directly.
      ...(config.provider === "storage_do" ? { ACL: "public-read" as const } : {}),
    })
  )
  return { path: fullKey, url: s3PublicUrl(config.creds, fullKey) }
}

/** Delete a stored file (key as persisted, i.e. already prefixed). */
export async function remove(key: string): Promise<void> {
  const config = await resolved()
  const normalized = key.replace(/^\/+/, "")

  if (!config.creds) {
    return localDisk.remove(normalized)
  }

  const { DeleteObjectCommand } = await import("@aws-sdk/client-s3")
  const client = await s3Client(config.creds)
  await client
    .send(new DeleteObjectCommand({ Bucket: config.creds.bucket, Key: normalized }))
    .catch(() => {
      /* ignore missing */
    })
}

/** Public URL for a stored key on the active backend. */
export async function publicUrl(key: string): Promise<string> {
  const config = await resolved()
  const normalized = key.replace(/^\/+/, "")
  if (!config.creds) return localDisk.publicUrl(normalized)
  return s3PublicUrl(config.creds, normalized)
}

/** Public URL for a key stored on a specific disk (media.disk), not the active one. */
export async function publicUrlOnDisk(
  disk: string | null | undefined,
  key: string
): Promise<string> {
  const config = await resolvedForDisk(disk)
  const normalized = key.replace(/^\/+/, "")
  if (!config.creds) return localDisk.publicUrl(normalized)
  return s3PublicUrl(config.creds, normalized)
}

/** Delete a key from the specific disk it was written to (media.disk). */
export async function removeFromDisk(
  disk: string | null | undefined,
  key: string
): Promise<void> {
  const config = await resolvedForDisk(disk)
  const normalized = key.replace(/^\/+/, "")
  if (!config.creds) return localDisk.remove(normalized)

  const { DeleteObjectCommand } = await import("@aws-sdk/client-s3")
  const client = await s3Client(config.creds)
  await client
    .send(new DeleteObjectCommand({ Bucket: config.creds.bucket, Key: normalized }))
    .catch(() => {
      /* ignore missing */
    })
}

/**
 * Read a stored object's bytes back from the active backend (key as persisted,
 * i.e. already prefixed). Returns null when the object does not exist. Mirrors
 * `$storage->disk()->get($path)` — used by the KB indexer to read uploads from
 * local disk and private cloud buckets alike.
 */
export async function read(key: string): Promise<Buffer | null> {
  const config = await resolved()
  const normalized = key.replace(/^\/+/, "")

  if (!config.creds) {
    const { promises: fs } = await import("fs")
    const nodePath = await import("path")
    const root = nodePath.join(process.cwd(), "public")
    const full = nodePath.join(root, normalized)
    if (full.startsWith(root + nodePath.sep)) {
      try {
        return await fs.readFile(full)
      } catch {
        /* fall through to the env-driven S3 URL below */
      }
    }
    const url = localDisk.publicUrl(normalized)
    if (!/^https?:\/\//i.test(url)) return null
    try {
      const res = await fetch(url)
      return res.ok ? Buffer.from(await res.arrayBuffer()) : null
    } catch {
      return null
    }
  }

  try {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3")
    const client = await s3Client(config.creds)
    const res = await client.send(
      new GetObjectCommand({ Bucket: config.creds.bucket, Key: normalized })
    )
    if (!res.Body) return null
    return Buffer.from(await res.Body.transformToByteArray())
  } catch {
    return null
  }
}

// ── Connection testing (used by the admin integrations test probe) ───────────

/**
 * Write-test a storage provider using the supplied (candidate) credentials —
 * put + delete of a tiny file, without touching the resolved-config cache.
 * Mirrors ConnectionTester::testStorage().
 */
export async function writeTest(
  providerSlug: string,
  creds: Record<string, string>
): Promise<{ ok: boolean; message: string }> {
  const testPath = ".storage-test/ping.txt"

  if (providerSlug === "storage_local") {
    try {
      await localDisk.put(testPath, "ok", "text/plain")
      await localDisk.remove(testPath)
      return { ok: true, message: "Local (public) disk is writable." }
    } catch (err) {
      return {
        ok: false,
        message: `Could not write to local public disk: ${(err as Error).message}`,
      }
    }
  }

  const provider = normalizeProvider(providerSlug)
  if (!provider || provider === "storage_local") {
    return { ok: false, message: "Unknown storage provider." }
  }

  if (!creds.key || !creds.secret || !creds.bucket) {
    return { ok: false, message: "Access key, secret, and bucket are required." }
  }

  const s3Creds = buildS3Creds(provider, creds)
  try {
    const { S3Client, PutObjectCommand, DeleteObjectCommand } = await import(
      "@aws-sdk/client-s3"
    )
    const client = new S3Client({
      region: s3Creds.region,
      endpoint: s3Creds.endpoint || undefined,
      credentials: { accessKeyId: s3Creds.key, secretAccessKey: s3Creds.secret },
    })
    await client.send(
      new PutObjectCommand({
        Bucket: s3Creds.bucket,
        Key: testPath,
        Body: Buffer.from("ok"),
        ContentType: "text/plain",
      })
    )
    await client.send(
      new DeleteObjectCommand({ Bucket: s3Creds.bucket, Key: testPath })
    )
    const prefix = (creds.directory_prefix ?? "").replace(/^\/+|\/+$/g, "")
    return {
      ok: true,
      message: `Connected to bucket "${s3Creds.bucket}"${prefix ? ` (prefix: ${prefix})` : ""}.`,
    }
  } catch (err) {
    return { ok: false, message: `Connection error: ${(err as Error).message}` }
  }
}
