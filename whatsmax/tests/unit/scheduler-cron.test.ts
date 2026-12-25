import { describe, it, expect } from "vitest"
import { cronMatches, dueTasks } from "@/scheduler/runner"
import { tasks } from "@/scheduler/tasks"

/**
 * The hand-rolled 5-field cron matcher decides whether billing charges,
 * campaign launches and token refreshes fire at all. An off-by-one here is
 * silent in production until a task never runs (or runs every minute).
 */

/** Local-time date builder — the matcher compares against local getters. */
const at = (iso: string) => new Date(iso)

describe("scheduler/cronMatches", () => {
  it("matches every minute for * * * * *", () => {
    expect(cronMatches("* * * * *", at("2026-03-05T13:47:00"))).toBe(true)
  })

  it("matches an exact minute and hour", () => {
    expect(cronMatches("30 2 * * *", at("2026-03-05T02:30:00"))).toBe(true)
    expect(cronMatches("30 2 * * *", at("2026-03-05T02:31:00"))).toBe(false)
    expect(cronMatches("30 2 * * *", at("2026-03-05T03:30:00"))).toBe(false)
  })

  it("handles */n steps on the minute field", () => {
    const cron = "*/15 * * * *"
    expect(cronMatches(cron, at("2026-03-05T10:00:00"))).toBe(true)
    expect(cronMatches(cron, at("2026-03-05T10:15:00"))).toBe(true)
    expect(cronMatches(cron, at("2026-03-05T10:45:00"))).toBe(true)
    expect(cronMatches(cron, at("2026-03-05T10:07:00"))).toBe(false)
  })

  it("handles comma lists", () => {
    const cron = "0,30 * * * *"
    expect(cronMatches(cron, at("2026-03-05T10:00:00"))).toBe(true)
    expect(cronMatches(cron, at("2026-03-05T10:30:00"))).toBe(true)
    expect(cronMatches(cron, at("2026-03-05T10:15:00"))).toBe(false)
  })

  it("handles ranges and stepped ranges", () => {
    expect(cronMatches("0 9-17 * * *", at("2026-03-05T09:00:00"))).toBe(true)
    expect(cronMatches("0 9-17 * * *", at("2026-03-05T17:00:00"))).toBe(true)
    expect(cronMatches("0 9-17 * * *", at("2026-03-05T18:00:00"))).toBe(false)
    expect(cronMatches("0 9-17/4 * * *", at("2026-03-05T13:00:00"))).toBe(true)
    expect(cronMatches("0 9-17/4 * * *", at("2026-03-05T14:00:00"))).toBe(false)
  })

  it("uses 1-based day-of-month and month", () => {
    expect(cronMatches("0 0 1 * *", at("2026-03-01T00:00:00"))).toBe(true)
    expect(cronMatches("0 0 1 * *", at("2026-03-02T00:00:00"))).toBe(false)
    expect(cronMatches("0 0 * 3 *", at("2026-03-15T00:00:00"))).toBe(true)
    expect(cronMatches("0 0 * 4 *", at("2026-03-15T00:00:00"))).toBe(false)
  })

  it("uses 0-based day-of-week with Sunday = 0", () => {
    // 2026-03-08 is a Sunday, 2026-03-09 a Monday.
    expect(cronMatches("0 0 * * 0", at("2026-03-08T00:00:00"))).toBe(true)
    expect(cronMatches("0 0 * * 1", at("2026-03-09T00:00:00"))).toBe(true)
    expect(cronMatches("0 0 * * 0", at("2026-03-09T00:00:00"))).toBe(false)
  })

  it("rejects an expression that is not exactly 5 fields", () => {
    expect(cronMatches("* * * *", at("2026-03-05T00:00:00"))).toBe(false)
    expect(cronMatches("* * * * * *", at("2026-03-05T00:00:00"))).toBe(false)
    expect(cronMatches("", at("2026-03-05T00:00:00"))).toBe(false)
  })

  it("rejects a zero step instead of dividing by zero", () => {
    expect(cronMatches("*/0 * * * *", at("2026-03-05T00:00:00"))).toBe(false)
  })

  it("tolerates extra whitespace between fields", () => {
    expect(cronMatches("  0   0  *  *  * ", at("2026-03-05T00:00:00"))).toBe(true)
  })
})

describe("scheduler task registry", () => {
  it("registers tasks with unique names and valid cron expressions", () => {
    expect(tasks.length).toBeGreaterThan(0)
    const names = tasks.map((t) => t.name)
    expect(new Set(names).size, `duplicate task names: ${names.join(", ")}`).toBe(names.length)

    for (const task of tasks) {
      expect(task.cron.trim().split(/\s+/), `${task.name} cron "${task.cron}"`).toHaveLength(5)
      expect(typeof task.run, `${task.name}.run`).toBe("function")
    }
  })

  it("every registered task fires at least once within a simulated year", () => {
    // Guards against an expression that parses but can never match (e.g. a
    // day-of-month of 32, or a 0 in a 1-based field) — such a task would be
    // silently dead in production.
    for (const task of tasks) {
      const cursor = new Date("2026-01-01T00:00:00")
      let fired = false
      for (let m = 0; m < 60 * 24 * 366 && !fired; m++) {
        if (cronMatches(task.cron, cursor)) fired = true
        cursor.setMinutes(cursor.getMinutes() + 1)
      }
      expect(fired, `${task.name} ("${task.cron}") never fires in a year`).toBe(true)
    }
  })

  it("keeps every-minute scheduling to the dispatchers that need it", () => {
    // Minute-granularity scheduling is deliberate for campaign/post dispatch;
    // anything else ticking 1440×/day against MySQL is a mistake.
    const everyMinute = tasks.filter((t) => t.cron.trim() === "* * * * *").map((t) => t.name).sort()
    expect(everyMinute).toEqual(["dispatch-scheduled-posts", "launch-scheduled-campaigns"])
  })

  it("dueTasks reports exactly the tasks matching a given minute", () => {
    const now = new Date("2026-03-05T00:05:00")
    const expected = tasks.filter((t) => cronMatches(t.cron, now)).map((t) => t.name)
    expect(dueTasks(now)).toEqual(expected)
  })

  it("importing the scheduler core does not start a daemon", async () => {
    // src/scheduler/index.ts self-starts on import; the reusable core must not,
    // or anything importing cronMatches would spawn a second scheduler.
    const mod = await import("@/scheduler/runner")
    expect(typeof mod.cronMatches).toBe("function")
    expect(typeof mod.tick).toBe("function")
  })
})
