/**
 * Shared launcher for the CommonJS shims in this directory.
 *
 * The admin panel documents plain `node scripts/<name>` commands for the two
 * background processes, so the shims must work on a bare install with no PATH
 * or package-manager assumptions. Each one resolves the project's bundled
 * TypeScript loader and execs the real entrypoint under it.
 */
const { spawn } = require("node:child_process")
const path = require("node:path")
const fs = require("node:fs")

const ROOT = path.resolve(__dirname, "..")

/** @param {string} relativeEntry path to a .ts entrypoint, relative to the repo root */
function runTsEntrypoint(relativeEntry, label) {
  const entry = path.join(ROOT, relativeEntry)
  const binName = process.platform === "win32" ? "tsx.cmd" : "tsx"
  const tsx = path.join(ROOT, "node_modules", ".bin", binName)

  if (!fs.existsSync(tsx)) {
    console.error(
      `[${label}] TypeScript loader not found at node_modules/.bin/tsx.\n` +
        "Install dependencies in the project root first (npm install), then retry."
    )
    process.exit(1)
  }
  if (!fs.existsSync(entry)) {
    console.error(`[${label}] entrypoint missing: ${entry}`)
    process.exit(1)
  }

  const child = spawn(tsx, [entry], { cwd: ROOT, stdio: "inherit" })

  // Forward termination signals so supervisors can stop the real process.
  for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => child.kill(sig))
  }

  child.on("exit", (code, signal) => {
    if (signal) process.kill(process.pid, signal)
    else process.exit(code === null ? 1 : code)
  })
  child.on("error", (err) => {
    console.error(`[${label}] failed to start:`, err.message)
    process.exit(1)
  })
}

module.exports = { runTsEntrypoint, ROOT }
