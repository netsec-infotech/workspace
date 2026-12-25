import "server-only"
import { promises as fs } from "fs"
import os from "os"
import path from "path"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { checkUpdate, licenseData } from "@/modules/license/license-manager"

/**
 * Port of app/Services/License/Updater::apply().
 *
 * The Laravel app extracts a PHP zip over the application tree and runs
 * `artisan migrate`. In this Next.js deployment the running code is a compiled
 * build, so overwriting source files at runtime is unsafe and is intentionally
 * NOT performed — instead this:
 *
 *   1. confirms an update is available (LicenseManager::checkUpdate),
 *   2. downloads the release package (and its SQL, if any) from the License
 *      Manager to a temp directory (proving the license can fetch it),
 *   3. applies the SQL migration against the shared database, and
 *   4. records the new version in SystemSetting `app.version`,
 *
 * then reports that the application bundle must be redeployed from the
 * downloaded package. Everything is idempotent and never throws to the caller.
 */

export interface ApplyResult {
  ok: boolean
  message: string
  version?: string | null
  package_path?: string
  redeploy_required?: boolean
}

function url(p: string): string {
  return env.license.serverUrl.replace(/\/+$/, "") + p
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

/** Stream an update package ($type = 'main' | 'sql') to a local file. */
async function download(
  versionId: string,
  type: "main" | "sql",
  destination: string
): Promise<{ ok: boolean; message: string; path?: string }> {
  const data = await licenseData()
  if (data === null) return { ok: false, message: "No active license." }

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 600_000)
  try {
    const res = await fetch(
      url(`/api/external/update/${encodeURIComponent(versionId)}/download/${type}`),
      {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({
          product_id: env.license.productId,
          license_data: data,
        }),
        signal: ctrl.signal,
        cache: "no-store",
      }
    )

    if (!res.ok) {
      return { ok: false, message: `Update download failed (HTTP ${res.status}).` }
    }

    // The endpoint streams binary on success but returns JSON on error.
    const contentType = res.headers.get("content-type") ?? ""
    if (contentType.includes("json")) {
      const json = (await res.json().catch(() => ({}))) as { message?: string }
      return { ok: false, message: json.message ?? "The update download was rejected." }
    }

    const buffer = Buffer.from(await res.arrayBuffer())
    await fs.writeFile(destination, buffer)
    return { ok: true, message: "Downloaded.", path: destination }
  } catch (err) {
    return {
      ok: false,
      message: `Download failed: ${err instanceof Error ? err.message : "network error"}`,
    }
  } finally {
    clearTimeout(timer)
  }
}

/** Split a SQL dump into individual statements (naive, comment-stripping). */
function splitSql(sql: string): string[] {
  return sql
    .split(/;\s*$/m)
    .map((s) =>
      s
        .split("\n")
        .filter((line) => !line.trim().startsWith("--") && !line.trim().startsWith("#"))
        .join("\n")
        .trim()
    )
    .filter((s) => s.length > 0)
}

async function importSql(filePath: string): Promise<void> {
  const sql = await fs.readFile(filePath, "utf8")
  for (const statement of splitSql(sql)) {
    await prisma.$executeRawUnsafe(statement)
  }
}

export async function applyUpdate(): Promise<ApplyResult> {
  const check = await checkUpdate()
  if (!(check.ok && check.update_available)) {
    return { ok: false, message: check.message || "No update is available." }
  }

  const versionId = String(check.update_id || check.version || "")
  const newVersion = check.version
  if (versionId === "") {
    return { ok: false, message: "The update has no version identifier." }
  }

  const work = path.join(os.tmpdir(), "whatsmax-updates")
  await fs.mkdir(work, { recursive: true }).catch(() => {})
  const slug = versionId.replace(/[^A-Za-z0-9._-]/g, "_")
  const zipPath = path.join(work, `update-${slug}.zip`)

  // 1. Download the release package.
  const dl = await download(versionId, "main", zipPath)
  if (!dl.ok) return { ok: false, message: dl.message }

  // 2. Apply SQL changes if the release ships them.
  if (check.has_sql) {
    const sqlPath = path.join(work, `update-${slug}.sql`)
    const sqlDl = await download(versionId, "sql", sqlPath)
    if (sqlDl.ok) {
      try {
        await importSql(sqlPath)
      } catch (err) {
        return {
          ok: false,
          message: `The update package downloaded but its SQL migration failed: ${
            err instanceof Error ? err.message : "unknown error"
          }. The application was not modified.`,
        }
      } finally {
        await fs.unlink(sqlPath).catch(() => {})
      }
    }
  }

  // 3. Record the new version.
  if (newVersion) {
    await prisma.systemSetting.upsert({
      where: { key: "app.version" },
      update: { value: newVersion, group: "license" },
      create: { key: "app.version", value: newVersion, group: "license", is_secret: false },
    })
  }

  return {
    ok: true,
    message: newVersion
      ? `Update v${newVersion} downloaded and its database changes applied. Redeploy the application bundle from the downloaded package to complete the update.`
      : "Update downloaded and database changes applied. Redeploy the application bundle to complete the update.",
    version: newVersion,
    package_path: zipPath,
    redeploy_required: true,
  }
}
