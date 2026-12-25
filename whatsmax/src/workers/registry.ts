/**
 * Job handler registry. Handler modules (src/workers/handlers/*) register
 * their (queue, jobName) → handler mappings here; the worker entrypoint
 * dispatches BullMQ jobs by name through this map.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type JobHandler = (data: any) => Promise<void>

const registry = new Map<string, Map<string, JobHandler>>()

export function registerHandler(
  queue: string,
  jobName: string,
  handler: JobHandler
): void {
  let queueHandlers = registry.get(queue)
  if (!queueHandlers) {
    queueHandlers = new Map()
    registry.set(queue, queueHandlers)
  }
  queueHandlers.set(jobName, handler)
}

export function getHandlers(): ReadonlyMap<string, ReadonlyMap<string, JobHandler>> {
  return registry
}

/**
 * Optional "job gave up" hooks — the equivalent of a Laravel job's failed()
 * method. Called by the worker entrypoint once a job has exhausted its attempts
 * (including BullMQ stall failures, where the handler itself never got to catch
 * anything). Must never throw.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type JobFailedHandler = (data: any, error: Error) => Promise<void>

const failedRegistry = new Map<string, JobFailedHandler>()

export function registerFailedHandler(
  queue: string,
  jobName: string,
  handler: JobFailedHandler
): void {
  failedRegistry.set(`${queue}/${jobName}`, handler)
}

export function getFailedHandler(queue: string, jobName: string): JobFailedHandler | undefined {
  return failedRegistry.get(`${queue}/${jobName}`)
}
