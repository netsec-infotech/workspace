import { config } from "dotenv"
import path from "node:path"

/**
 * Loads the project's .env into the test process before any module reads
 * `src/lib/env.ts`. Vitest does not read .env files on its own.
 */
config({ path: path.resolve(process.cwd(), ".env"), quiet: true })

// Deterministic key so crypto round-trips are reproducible even if the dev
// machine has no APP_ENCRYPTION_KEY configured.
process.env.APP_ENCRYPTION_KEY ??= "0".repeat(64)
process.env.AUTH_SECRET ??= "test-auth-secret-do-not-use-in-production"
process.env.NEXTAUTH_URL ??= "http://127.0.0.1:3000"

// Tests must never be blocked by demo mode. This only covers the test process —
// the integration and smoke suites talk to a separately started server that reads
// the same .env, so warn loudly when that server will 403 every write.
if (process.env.APP_DEMO_MODE === "true") {
  console.warn(
    "[tests] APP_DEMO_MODE=true in .env — the server under test rejects every write " +
      "with 403 demo_mode. Set it to false and restart the server before running the " +
      "integration or smoke suites."
  )
}
process.env.APP_DEMO_MODE = "false"

export const BASE_URL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000"
