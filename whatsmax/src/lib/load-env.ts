/**
 * Loads `.env` files for the standalone Node processes (worker, scheduler,
 * gateway).
 *
 * Next.js does this for the web process; nothing does it for the others, so
 * they used to run on whatever the launching shell happened to export. That
 * silently drifts: a stale `WHATSAPP_QR_TRANSPORT=scripted` left in a terminal
 * outlives the `.env` that says otherwise.
 *
 * Precedence matches Next.js: real environment variables win over the files,
 * and `.env.local` wins over `.env`. Import this FIRST in an entrypoint —
 * modules like `@/lib/env` and `@/gateway/config` read `process.env` at import
 * time, so anything imported before this sees an unloaded environment.
 */

import { config } from "dotenv"
import path from "node:path"

const ROOT = process.cwd()

// Later calls never clobber earlier ones (dotenv skips keys already set), so
// the most specific file goes first.
for (const file of [".env.local", ".env"]) {
  config({ path: path.join(ROOT, file), quiet: true })
}
