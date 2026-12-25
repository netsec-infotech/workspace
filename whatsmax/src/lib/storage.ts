import { promises as fs } from "fs"
import path from "path"
import { env } from "@/lib/env"

/**
 * File storage abstraction. Local disk (public/uploads) by default; S3-compatible
 * when STORAGE_DRIVER=s3. Mirrors Laravel's filesystem disks.
 */

export interface StoredFile {
  path: string // storage key, e.g. "uploads/contacts/abc.png"
  url: string // public URL
}

const PUBLIC_DIR = path.join(process.cwd(), "public")

export async function put(
  key: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream"
): Promise<StoredFile> {
  const normalized = key.replace(/^\/+/, "")

  if (env.storage.driver === "s3" && env.storage.awsBucket) {
    const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3")
    const s3 = new S3Client({
      region: env.storage.awsRegion,
      endpoint: env.storage.awsEndpoint || undefined,
      forcePathStyle: Boolean(env.storage.awsEndpoint),
      credentials: {
        accessKeyId: env.storage.awsAccessKeyId,
        secretAccessKey: env.storage.awsSecretAccessKey,
      },
    })
    await s3.send(
      new PutObjectCommand({
        Bucket: env.storage.awsBucket,
        Key: normalized,
        Body: typeof data === "string" ? Buffer.from(data) : Buffer.from(data),
        ContentType: contentType,
      })
    )
    return { path: normalized, url: publicUrl(normalized) }
  }

  // local
  const full = path.join(PUBLIC_DIR, normalized)
  await fs.mkdir(path.dirname(full), { recursive: true })
  await fs.writeFile(full, typeof data === "string" ? Buffer.from(data) : Buffer.from(data))
  return { path: normalized, url: publicUrl(normalized) }
}

export async function remove(key: string): Promise<void> {
  const normalized = key.replace(/^\/+/, "")
  if (env.storage.driver === "s3" && env.storage.awsBucket) {
    const { S3Client, DeleteObjectCommand } = await import("@aws-sdk/client-s3")
    const s3 = new S3Client({
      region: env.storage.awsRegion,
      endpoint: env.storage.awsEndpoint || undefined,
      forcePathStyle: Boolean(env.storage.awsEndpoint),
      credentials: {
        accessKeyId: env.storage.awsAccessKeyId,
        secretAccessKey: env.storage.awsSecretAccessKey,
      },
    })
    await s3.send(
      new DeleteObjectCommand({ Bucket: env.storage.awsBucket, Key: normalized })
    )
    return
  }
  try {
    await fs.unlink(path.join(PUBLIC_DIR, normalized))
  } catch {
    /* ignore missing */
  }
}

export function publicUrl(key: string): string {
  const normalized = key.replace(/^\/+/, "")
  if (env.storage.driver === "s3" && env.storage.awsBucket) {
    if (env.storage.awsEndpoint) {
      return `${env.storage.awsEndpoint.replace(/\/$/, "")}/${env.storage.awsBucket}/${normalized}`
    }
    return `https://${env.storage.awsBucket}.s3.${env.storage.awsRegion}.amazonaws.com/${normalized}`
  }
  return `/${normalized}`
}
