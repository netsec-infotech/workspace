import { registerHandler } from "../registry"
import { QUEUES } from "@/lib/queue"
import { executeRunJob, triggerAutomationsForEvent } from "@/modules/automation/services/engine"

/**
 * Automation queue handlers — the Next.js port of AutomationTriggerListener
 * (the "trigger" job, enqueued by src/lib/bus.ts) and ExecuteAutomationRunJob
 * (the "execute" job, enqueued by the engine/service on run creation, waits and
 * ask-question resumes).
 *
 * Wired into the worker entrypoint by the orchestrator (src/workers/index.ts).
 */
export function register(): void {
  registerHandler(QUEUES.automation, "trigger", async (d: { event: string; payload: Record<string, unknown> }) => {
    await triggerAutomationsForEvent(d.event, d.payload ?? {})
  })

  registerHandler(QUEUES.automation, "execute", async (d: { runId: number }) => {
    // executeRunJob marks a crashed run failed + raises automation_failed; a
    // failed run is terminal, so queue retries never replay the flow.
    await executeRunJob(Number(d.runId))
  })
}
