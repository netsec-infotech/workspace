import { QUEUES } from "@/lib/queue"
import { registerHandler } from "../registry"
import { runPublishJob } from "@/modules/social/services/publisher"

/**
 * Social publishing worker — consumes `social:publish` jobs and runs the real
 * multi-network publisher (port of PublishSocialPostJob → SocialPublisher).
 *
 * `runPublishJob` owns the Laravel retry contract (3 tries, 60/180s backoff,
 * 300s timeout, failed() hook) and never throws, so BullMQ's default retry
 * does not stack on top of it. Payload: `{ postId, attempt? }`.
 */
export function register(): void {
  registerHandler(QUEUES.social, "publish", async (data) => {
    await runPublishJob(data ?? {})
  })
}
