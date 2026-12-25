import { prisma } from "@/lib/db"
import { dispatch, QUEUES } from "@/lib/queue"
import type { ScheduledTask } from "./index"

/** A post in `publishing` longer than this is considered stranded. */
export const STUCK_AFTER_MINUTES = 30

export interface DispatchStore {
  dueScheduledIds(now: Date): Promise<number[]>
  /** Conditional scheduled→publishing flip; true only for the tick that won. */
  claimScheduled(id: number): Promise<boolean>
  stuckPublishingIds(olderThan: Date): Promise<number[]>
  /** Reset the staleness clock (Eloquent `touch()`). */
  touch(id: number, now: Date): Promise<void>
}

export const prismaDispatchStore: DispatchStore = {
  async dueScheduledIds(now) {
    const rows = await prisma.socialMediaPost.findMany({
      where: { status: "scheduled", scheduled_at: { lte: now } },
      select: { id: true },
    })
    return rows.map((r) => r.id)
  },
  async claimScheduled(id) {
    const updated = await prisma.socialMediaPost.updateMany({
      where: { id, status: "scheduled" },
      data: { status: "publishing" },
    })
    return updated.count > 0
  },
  async stuckPublishingIds(olderThan) {
    const rows = await prisma.socialMediaPost.findMany({
      where: { status: "publishing", updated_at: { lt: olderThan } },
      select: { id: true },
    })
    return rows.map((r) => r.id)
  },
  async touch(id, now) {
    await prisma.socialMediaPost.updateMany({
      where: { id, status: "publishing" },
      data: { updated_at: now },
    })
  },
}

export interface DispatchDeps {
  store?: DispatchStore
  enqueue?: (postId: number) => Promise<unknown>
  now?: () => Date
}

/**
 * Port of DispatchScheduledPostsJob::handle — dispatch due posts, then requeue
 * posts stranded in `publishing`. Returns what was enqueued (for tests/logs).
 */
export async function runDispatchScheduledPosts(
  deps: DispatchDeps = {}
): Promise<{ dispatched: number[]; requeued: number[] }> {
  const store = deps.store ?? prismaDispatchStore
  const enqueue =
    deps.enqueue ?? ((postId: number) => dispatch(QUEUES.social, "publish", { postId }))
  const now = (deps.now ?? (() => new Date()))()

  const dispatched: number[] = []
  for (const id of await store.dueScheduledIds(now)) {
    // Only dispatch if we are the tick that flipped the status.
    if (await store.claimScheduled(id)) {
      await enqueue(id)
      dispatched.push(id)
    }
  }

  // Safety net: a post stays in `publishing` forever if the worker died hard
  // (SIGKILL, reboot) before the publish job's failed hook could run. The
  // per-account link statuses make re-publishing idempotent, so re-dispatch.
  const requeued: number[] = []
  const cutoff = new Date(now.getTime() - STUCK_AFTER_MINUTES * 60_000)
  for (const id of await store.stuckPublishingIds(cutoff)) {
    console.warn("[scheduler] requeueing social post stuck in publishing", { post_id: id })
    // Reset the staleness clock so the next ticks don't re-dispatch the same
    // post every minute while it waits in the queue.
    await store.touch(id, now)
    await enqueue(id)
    requeued.push(id)
  }

  return { dispatched, requeued }
}

/**
 * Flip due scheduled social posts to `publishing` and enqueue the publish job —
 * port of DispatchScheduledPostsJob + routes/console.php (every minute).
 *
 * The status flip is done with a conditional updateMany so two overlapping
 * ticks cannot dispatch the same post twice (only the tick that actually flips
 * scheduled→publishing enqueues the job).
 */
export const dispatchScheduledPosts: ScheduledTask = {
  name: "dispatch-scheduled-posts",
  cron: "* * * * *",
  async run() {
    await runDispatchScheduledPosts()
  },
}
