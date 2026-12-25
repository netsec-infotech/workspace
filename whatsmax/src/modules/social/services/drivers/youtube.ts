import dns from "dns/promises"
import fs from "fs"
import https from "https"
import net from "net"
import path from "path"
import crypto from "crypto"
import { Readable } from "stream"
import { pipeline } from "stream/promises"
import type { AccountInfo, PublishAccount, PublishPostData, SocialDriver } from "./types"
import { PermanentPublishError } from "../errors"
import { timedFetch } from "../http"

/**
 * Both roots are spelled out from process.cwd() with literal subfolders, and
 * every fs call below resolves against one of them in its own scope. The
 * build-time file tracer cannot see through os.tmpdir() or through a path that
 * arrives as a function argument, and an fs call on a path it cannot resolve
 * makes it assume the whole project is read at runtime — which copies every
 * project file into the route's NFT list.
 */
/** Scratch space for downloaded videos; unlinked as soon as the upload ends. */
const TMP_DIR = path.resolve(process.cwd(), "storage", "tmp")
/** `video_path` is a key under the public disk, like every other stored file. */
const MEDIA_ROOT = path.resolve(process.cwd(), "public")

const UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos"

/** True for RFC-1918 / loopback / link-local / unique-local / reserved ranges. */
function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number)
    if (a === 10) return true
    if (a === 127) return true
    if (a === 0) return true
    if (a === 169 && b === 254) return true // link-local
    if (a === 172 && b >= 16 && b <= 31) return true
    if (a === 192 && b === 168) return true
    if (a === 100 && b >= 64 && b <= 127) return true // CGNAT
    if (a >= 224) return true // multicast / reserved
    return false
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase()
    if (lower === "::1" || lower === "::") return true
    if (lower.startsWith("fc") || lower.startsWith("fd")) return true // unique local
    if (lower.startsWith("fe80")) return true // link local
    // IPv4-mapped IPv6 → validate the embedded v4 address.
    const mapped = lower.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/)
    if (mapped) return isPrivateIp(mapped[1])
    return false
  }
  return true
}

/**
 * Block non-HTTPS schemes and RFC-1918 / link-local addresses to prevent SSRF —
 * mirrors YoutubeDriver::assertSafeVideoUrl().
 */
async function assertSafeVideoUrl(url: string): Promise<void> {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error("Video URL is invalid.")
  }
  if (parsed.protocol !== "https:") throw new Error("Video URL must use HTTPS.")

  const host = parsed.hostname.toLowerCase()
  if (host === "" || host === "localhost") {
    throw new Error("Video URL points to a disallowed host.")
  }

  // Resolve all A/AAAA records and reject if any is private.
  let addresses: { address: string }[]
  try {
    addresses = await dns.lookup(host, { all: true })
  } catch {
    throw new Error("Video URL host could not be resolved.")
  }
  if (addresses.length === 0 || addresses.some((a) => isPrivateIp(a.address))) {
    throw new Error("Video URL resolves to a disallowed network address.")
  }
}

/**
 * Stream the remote video to a temp file (never buffered in RAM) — mirrors the
 * tempnam()/file_put_contents download in YoutubeDriver::publish (120s timeout).
 */
async function downloadToTemp(videoUrl: string): Promise<{ name: string; mimeType: string }> {
  const name = `yt_${crypto.randomBytes(8).toString("hex")}`
  const file = path.resolve(TMP_DIR, name)
  try {
    await fs.promises.mkdir(TMP_DIR, { recursive: true })
    const dl = await timedFetch(videoUrl, {}, 120_000)
    if (!dl.ok || !dl.body) throw new Error(`HTTP ${dl.status}`)
    await pipeline(
      Readable.fromWeb(dl.body as unknown as import("stream/web").ReadableStream),
      fs.createWriteStream(file)
    )
    return { name, mimeType: dl.headers.get("content-type")?.split(";")[0]?.trim() || "video/mp4" }
  } catch (err) {
    await fs.promises.unlink(file).catch(() => undefined)
    throw new Error(`Failed to download video: ${err instanceof Error ? err.message : String(err)}`)
  }
}

/**
 * PUT the file to the resumable session URI as a stream with an explicit
 * Content-Length (YoutubeDriver: withBody($stream), timeout 240s).
 */
function streamUpload(
  uploadUri: string,
  body: NodeJS.ReadableStream,
  size: number,
  mimeType: string,
  accessToken: string
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      uploadUri,
      {
        method: "PUT",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": mimeType,
          "content-length": String(size),
        },
        timeout: 240_000,
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on("data", (c: Buffer) => chunks.push(c))
        res.on("end", () =>
          resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") })
        )
        res.on("error", reject)
      }
    )
    req.on("timeout", () => req.destroy(new Error("YouTube video upload timed out.")))
    req.on("error", reject)
    pipeline(body, req).catch(reject)
  })
}

export const youtubeDriver: SocialDriver = {
  network() {
    return "youtube"
  },

  async fetchAccountInfo(accessToken: string): Promise<AccountInfo> {
    const res = await timedFetch(
      "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
      { headers: { authorization: `Bearer ${accessToken}` } }
    )
    const json = (await res.json().catch(() => ({}))) as {
      items?: Array<{ id?: string; snippet?: { title?: string; thumbnails?: { default?: { url?: string } } } }>
    }
    const item = json.items?.[0]
    return {
      account_id: String(item?.id ?? ""),
      name: String(item?.snippet?.title ?? ""),
      picture_url: item?.snippet?.thumbnails?.default?.url ?? null,
    }
  },

  async publish(account: PublishAccount, post: PublishPostData): Promise<string> {
    const videoPath = post.video_path ?? null
    const videoUrl = ((post.media_urls ?? [])[0] ?? "").trim() || null
    if (!videoPath && !videoUrl) {
      throw new PermanentPublishError("YouTube publish requires a video_path or media_urls[0].")
    }

    // SSRF guard, then stream the remote video into a temp file.
    let mimeType = "video/mp4"
    let tmpName: string | null = null
    if (!videoPath && videoUrl) {
      await assertSafeVideoUrl(videoUrl)
      const dl = await downloadToTemp(videoUrl)
      tmpName = dl.name
      mimeType = dl.mimeType
    }
    // Resolved here, from a literal root, so the file tracer can scope it — and
    // so a stored `video_path` cannot climb out of the public disk.
    const file = tmpName
      ? path.resolve(TMP_DIR, tmpName)
      : path.resolve(MEDIA_ROOT, (videoPath as string).replace(/^\/+/, ""))
    if (!tmpName && !file.startsWith(MEDIA_ROOT + path.sep)) {
      throw new PermanentPublishError("YouTube publish got a video_path outside the media root.")
    }

    try {
      const size = (await fs.promises.stat(file)).size

      const metadata = {
        snippet: {
          title: post.title ?? post.body ?? "New Video",
          description: post.description ?? post.body ?? "",
          tags: post.tags ?? [],
        },
        status: {
          privacyStatus: post.privacy ?? "private",
        },
      }

      // 1. Initiate resumable upload
      const initResp = await timedFetch(`${UPLOAD_URL}?uploadType=resumable&part=snippet,status`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${account.accessToken}`,
          "content-type": "application/json",
          "X-Upload-Content-Type": mimeType,
          "X-Upload-Content-Length": String(size),
        },
        body: JSON.stringify(metadata),
      })
      if (!initResp.ok) throw new Error(`YouTube upload init failed (HTTP ${initResp.status}).`)

      const uploadUri = initResp.headers.get("location")
      if (!uploadUri) throw new Error("YouTube upload init returned no Location header.")

      // 2. Stream the file body instead of loading it all into RAM.
      const uploadResp = await streamUpload(
        uploadUri,
        fs.createReadStream(file),
        size,
        mimeType,
        account.accessToken
      )
      if (uploadResp.status < 200 || uploadResp.status >= 300) {
        throw new Error(`YouTube video upload failed (HTTP ${uploadResp.status}).`)
      }

      let videoId = ""
      try {
        videoId = String((JSON.parse(uploadResp.body) as { id?: string }).id ?? "")
      } catch {
        /* non-JSON body — keep empty id */
      }
      console.info("[social] YouTube video uploaded", { video_id: videoId, account_id: account.id })
      return videoId
    } finally {
      // Always clean up the temporary download.
      if (tmpName) await fs.promises.unlink(path.resolve(TMP_DIR, tmpName)).catch(() => undefined)
    }
  },
}
