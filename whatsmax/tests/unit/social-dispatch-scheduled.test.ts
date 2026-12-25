import { describe, it, expect } from "vitest"
import {
  runDispatchScheduledPosts,
  STUCK_AFTER_MINUTES,
  type DispatchStore,
} from "@/scheduler/tasks/dispatch-scheduled-posts"

/** DispatchScheduledPostsJob: due posts + the stuck-in-publishing safety net. */

function memoryStore(opts: { due?: number[]; stuck?: number[]; claimFails?: number[] }) {
  const claimed: number[] = []
  const touched: number[] = []
  let cutoffSeen: Date | null = null
  const store: DispatchStore = {
    async dueScheduledIds() {
      return opts.due ?? []
    },
    async claimScheduled(id) {
      if ((opts.claimFails ?? []).includes(id)) return false
      claimed.push(id)
      return true
    },
    async stuckPublishingIds(olderThan) {
      cutoffSeen = olderThan
      return opts.stuck ?? []
    },
    async touch(id) {
      touched.push(id)
    },
  }
  return { store, claimed, touched, cutoff: () => cutoffSeen }
}

describe("runDispatchScheduledPosts", () => {
  it("enqueues only the posts it managed to flip to publishing", async () => {
    const m = memoryStore({ due: [1, 2, 3], claimFails: [2] })
    const enqueued: number[] = []
    const out = await runDispatchScheduledPosts({
      store: m.store,
      enqueue: async (id) => {
        enqueued.push(id)
      },
    })
    expect(out.dispatched).toEqual([1, 3])
    expect(enqueued).toEqual([1, 3])
  })

  it("requeues posts stuck in publishing for more than 30 minutes and touches them", async () => {
    const now = new Date("2026-09-18T12:00:00Z")
    const m = memoryStore({ stuck: [9] })
    const enqueued: number[] = []
    const out = await runDispatchScheduledPosts({
      store: m.store,
      now: () => now,
      enqueue: async (id) => {
        enqueued.push(id)
      },
    })
    expect(STUCK_AFTER_MINUTES).toBe(30)
    expect(m.cutoff()!.toISOString()).toBe("2026-09-18T11:30:00.000Z")
    expect(out.requeued).toEqual([9])
    expect(m.touched).toEqual([9])
    expect(enqueued).toEqual([9])
  })
})
