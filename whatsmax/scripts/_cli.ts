import { parseArgs, type ParseArgsConfig } from "node:util"
import { prisma } from "@/lib/db"

/**
 * Shared plumbing for the ops CLI scripts in this directory (ports of the
 * non-scheduled artisan commands: db:backup, meta:resubscribe, …).
 *
 *   npm run <name> -- --flag=value
 *
 * `run()` awaits the command, maps its numeric result to the exit code, closes
 * Prisma and then exits explicitly — an open ioredis handle (queue dispatch,
 * scheduler lock) would otherwise keep the process alive.
 */

export const SUCCESS = 0
export const FAILURE = 1

export function flags<const T extends NonNullable<ParseArgsConfig["options"]>>(options: T) {
  return parseArgs({ args: process.argv.slice(2), options, allowPositionals: true, strict: true }).values
}

/** Console helpers mirroring Illuminate\Console\Command's info/warn/error/line. */
export const out = {
  info: (msg = "") => console.log(msg ? `\x1b[32m${msg}\x1b[0m` : ""),
  warn: (msg: string) => console.log(`\x1b[33m${msg}\x1b[0m`),
  error: (msg: string) => console.error(`\x1b[31m${msg}\x1b[0m`),
  line: (msg = "") => console.log(msg),
  label: (label: string, value: string) => console.log(`  \x1b[36m${label}\x1b[0m ${value}`),
}

export function run(main: () => Promise<number>): void {
  main()
    .then((code) => {
      process.exitCode = code
    })
    .catch((err) => {
      out.error(err instanceof Error ? err.message : String(err))
      process.exitCode = FAILURE
    })
    .finally(async () => {
      await prisma.$disconnect().catch(() => {})
      try {
        const { getRedis } = await import("@/lib/redis")
        getRedis().disconnect()
      } catch {
        // never connected
      }
      process.exit(process.exitCode ?? SUCCESS)
    })
}
