import { describe, it, expect } from "vitest"
import { automationActivityMeta, type ExecRun } from "@/modules/automation/services/node-executors"

/**
 * Every conversation activity an automation writes (Conversation model hooks in
 * Laravel, explicit calls in the port) must say which flow made the change so
 * the inbox timeline can render "Assigned by automation 'Welcome flow'".
 */
describe("automationActivityMeta", () => {
  it("stamps source=automation plus the flow id and name", () => {
    expect(automationActivityMeta({ automationId: 42, automationName: "Welcome flow" })).toEqual({
      source: "automation",
      automation_id: 42,
      automation_name: "Welcome flow",
    })
  })

  it("does not leak run-scoped fields into the meta", () => {
    const run: ExecRun = {
      id: 99,
      contactId: 5,
      workspaceId: 3,
      automationId: 7,
      automationUuid: "u",
      automationName: "Handover",
      edges: [],
      currentNodeId: "n1",
    }
    const meta = automationActivityMeta(run)
    expect(Object.keys(meta).sort()).toEqual(["automation_id", "automation_name", "source"])
  })
})
