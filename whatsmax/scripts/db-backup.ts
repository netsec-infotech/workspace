import { spawn } from "node:child_process"
import { createGzip } from "node:zlib"
import { createWriteStream, promises as fs } from "node:fs"
import { pipeline } from "node:stream/promises"
import os from "node:os"
import path from "node:path"
import { FAILURE, SUCCESS, flags, out, run } from "./_cli"

/**
 * `npm run db:backup -- [--disk=local] [--no-upload]` — mirrors DbBackupCommand.
 *
 * Dumps the MySQL database from DATABASE_URL with mysqldump (password passed
 * through MYSQL_PWD, never on the command line), gzips it to a temp file and
 * uploads it as backups/<db>_<timestamp>.sql.gz. `--disk=local` (the default,
 * as in Laravel) writes to storage/backups/ under the project — NOT the web
 * root; any other value uploads through the admin-configured storage backend.
 */
const opts = flags({
  disk: { type: "string", default: "local" },
  "no-upload": { type: "boolean", default: false },
})

function parseDatabaseUrl(url: string) {
  const u = new URL(url)
  if (u.protocol !== "mysql:") return null
  return {
    host: u.hostname,
    port: u.port || "3306",
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ""),
  }
}

function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}_${p(d.getMonth() + 1)}_${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

run(async () => {
  const cfg = process.env.DATABASE_URL ? parseDatabaseUrl(process.env.DATABASE_URL) : null
  if (!cfg) {
    out.error("db:backup currently only supports MySQL (DATABASE_URL must be a mysql:// URL).")
    return FAILURE
  }

  const filename = `${cfg.database}_${stamp()}.sql.gz`
  const tmpPath = path.join(os.tmpdir(), filename)
  out.info(`Backing up database \`${cfg.database}\` to ${filename}…`)

  const dump = spawn(
    "mysqldump",
    [`--host=${cfg.host}`, `--port=${cfg.port}`, `--user=${cfg.user}`, cfg.database],
    { env: { ...process.env, MYSQL_PWD: cfg.password }, stdio: ["ignore", "pipe", "pipe"] }
  )
  let stderr = ""
  dump.stderr.on("data", (chunk) => (stderr += String(chunk)))
  const exited = new Promise<number>((resolve) => {
    dump.on("error", () => resolve(-1))
    dump.on("close", (code) => resolve(code ?? -1))
  })

  try {
    await pipeline(dump.stdout, createGzip(), createWriteStream(tmpPath))
  } catch {
    // fall through to the exit-code check
  }
  const code = await exited
  const exists = await fs.stat(tmpPath).then((s) => s.size > 0).catch(() => false)
  if (code !== 0 || !exists) {
    out.error("mysqldump failed. Make sure mysqldump is in PATH and credentials are correct.")
    if (stderr.trim()) out.line(stderr.trim())
    await fs.unlink(tmpPath).catch(() => {})
    return FAILURE
  }

  const sizeMb = ((await fs.stat(tmpPath)).size / 1_048_576).toFixed(2)
  out.info(`Dump created: ${tmpPath} (${sizeMb} MB)`)

  if (!opts["no-upload"]) {
    const disk = opts.disk ?? "local"
    out.info(`Uploading to disk \`${disk}\`…`)
    if (disk === "local") {
      const dest = path.join(process.cwd(), "storage", "backups", filename)
      await fs.mkdir(path.dirname(dest), { recursive: true })
      await fs.copyFile(tmpPath, dest)
      out.info(`Upload complete: ${path.relative(process.cwd(), dest)}`)
    } else {
      const storage = await import("@/lib/storage-manager")
      const stored = await storage.put(`backups/${filename}`, await fs.readFile(tmpPath), "application/gzip")
      out.info(`Upload complete: ${stored.path}`)
    }
  }

  await fs.unlink(tmpPath).catch(() => {})
  out.info("Backup finished.")
  return SUCCESS
})
