/**
 * Builds the CodeCanyon upload: `dist/whatsmax-<version>.zip`, containing the
 * buyer's `whatsmax/` source tree plus `documentation/` (the offline HTML docs).
 *
 *   node scripts/package-release.mjs
 *
 * Everything that must never reach a buyer is excluded by construction: this
 * script copies an allow-list of paths rather than deleting from a full copy, so
 * a new secret or build artefact in the repo root cannot leak by omission.
 * `.env`, `node_modules/`, `.next/`, `.git/`, the Redis dump, tsbuildinfo files,
 * runtime uploads and the CodeCanyon marketing assets are all outside it.
 */
import { cp, mkdir, rm, readdir, stat, writeFile, readFile } from "node:fs/promises"
import { existsSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createWriteStream } from "node:fs"
import { ZipArchive } from "archiver"

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const OUT = path.join(ROOT, "dist")
const STAGE = path.join(OUT, "stage")

/** Paths copied into the buyer's source tree, relative to the repo root. */
const INCLUDE = [
  "src",
  "prisma",
  "public",
  "scripts",
  "tests",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "tsconfig.gateway.json",
  "next.config.ts",
  "next-env.d.ts",
  "postcss.config.mjs",
  "eslint.config.mjs",
  "components.json",
  "vitest.config.mts",
  ".npmrc",
  ".env.example",
  "README.md",
  "LICENSE.md",
  "CHANGELOG.md",
  "THIRD-PARTY-NOTICES.md",
]

/** Never copied, even when nested inside an included directory. */
const DENY = new Set([
  ".DS_Store",
  "node_modules",
  ".next",
  ".git",
  "dump.rdb",
  "Thumbs.db",
])

/** Directories inside `public/` that hold runtime uploads, not shipped assets. */
const RUNTIME_DIRS = new Set([
  "avatars",
  "user-avatars",
  "contact-avatars",
  "uploads",
  "storage",
])

function denied(src) {
  const base = path.basename(src)
  if (DENY.has(base)) return true
  if (base.endsWith(".tsbuildinfo")) return true
  if (base.startsWith(".env") && base !== ".env.example") return true
  const rel = path.relative(ROOT, src)
  if (rel.startsWith("public" + path.sep)) {
    const parts = rel.split(path.sep)
    if (parts.length >= 2 && RUNTIME_DIRS.has(parts[1])) return true
  }
  return false
}

/**
 * Remove directories that ended up empty in the staged tree.
 *
 * Runtime upload folders are created on first use, so a dev checkout collects
 * empty `public/*` directories that carry no meaning for a buyer — and an empty
 * folder in the package is a review finding. Depth-first so a directory that
 * only held empty directories goes too.
 */
async function pruneEmptyDirs(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  let kept = 0
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      const removed = await pruneEmptyDirs(full)
      if (!removed) kept++
    } else {
      kept++
    }
  }
  if (kept === 0) {
    await rm(dir, { recursive: true, force: true })
    return true
  }
  return false
}

async function main() {
  const pkg = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8"))
  const version = pkg.version

  const docs = path.join(ROOT, "documentations", "offline")
  if (!existsSync(docs)) {
    console.error(
      "documentations/offline is missing — build it first:\n" +
        "  cd documentations && node offline-builder/build.cjs"
    )
    process.exit(1)
  }

  await rm(OUT, { recursive: true, force: true })
  await mkdir(STAGE, { recursive: true })

  const app = path.join(STAGE, "whatsmax")
  await mkdir(app, { recursive: true })
  for (const entry of INCLUDE) {
    const src = path.join(ROOT, entry)
    if (!existsSync(src)) {
      console.error(`missing: ${entry}`)
      process.exit(1)
    }
    await cp(src, path.join(app, entry), {
      recursive: true,
      filter: (from) => !denied(from),
    })
  }
  await cp(docs, path.join(STAGE, "documentation"), {
    recursive: true,
    filter: (from) => !denied(from),
  })

  await pruneEmptyDirs(app)

  // The buyer's tree must not contain a real .env, and must contain the template.
  for (const forbidden of [".env", ".env.local", ".env.production"]) {
    if (existsSync(path.join(app, forbidden))) {
      console.error(`refusing to package: ${forbidden} reached the staged tree`)
      process.exit(1)
    }
  }
  if (!existsSync(path.join(app, ".env.example"))) {
    console.error("refusing to package: .env.example is missing from the staged tree")
    process.exit(1)
  }

  await writeFile(
    path.join(STAGE, "README.txt"),
    [
      `WhatsMax ${version}`,
      "",
      "  whatsmax/        The application source. Upload this to your server.",
      "  documentation/   Open documentation/index.html in any browser.",
      "",
      "Start at documentation/guide/installation.html.",
      "",
    ].join("\n")
  )

  const zipPath = path.join(OUT, `whatsmax-${version}.zip`)
  await new Promise((resolve, reject) => {
    const out = createWriteStream(zipPath)
    const archive = new ZipArchive({ zlib: { level: 9 } })
    out.on("close", resolve)
    archive.on("warning", reject)
    archive.on("error", reject)
    archive.pipe(out)
    archive.directory(STAGE, false)
    archive.finalize()
  })
  const appFiles = await countFiles(app)
  const docFiles = await countFiles(path.join(STAGE, "documentation"))
  await rm(STAGE, { recursive: true, force: true })

  const { size } = await stat(zipPath)
  console.log(`${path.relative(ROOT, zipPath)}  ${(size / 1024 / 1024).toFixed(1)} MB`)
  console.log(`  whatsmax/       ${appFiles} files`)
  console.log(`  documentation/  ${docFiles} files`)
}

async function countFiles(dir) {
  let n = 0
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.isDirectory()) n += await countFiles(path.join(dir, e.name))
    else n += 1
  }
  return n
}

await main()
