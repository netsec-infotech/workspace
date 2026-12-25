import { defineConfig } from "vitest/config"
import path from "node:path"

/**
 * Test runner for WhatsMax.
 *
 * Three suites, selected by directory:
 *  - tests/unit        pure logic, no I/O (fast, always runnable)
 *  - tests/integration real MySQL through Prisma (needs DATABASE_URL + migrations)
 *  - tests/smoke       HTTP sweep against a running server (TEST_BASE_URL)
 *
 * Everything shares one worker so DB fixtures never race each other.
 */
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    environment: "node",
    globals: false,
    setupFiles: ["tests/setup/env.ts"],
    include: ["tests/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    pool: "forks",
    // One file at a time: the integration suites share a single MySQL database.
    fileParallelism: false,
    reporters: ["default"],
    coverage: {
      provider: "v8",
      include: ["src/lib/**", "src/modules/**", "src/scheduler/**", "src/workers/**"],
      reporter: ["text-summary", "html"],
    },
  },
})
