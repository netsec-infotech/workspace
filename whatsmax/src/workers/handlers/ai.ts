import { QUEUES } from "@/lib/queue"
import { runAutoReply } from "@/modules/ai/services/auto-reply"
import { ingestDocument } from "@/modules/ai/services/rag"
import { registerHandler } from "../registry"

/**
 * AI queue handlers:
 *  - auto-reply      → inbound keyword/welcome/away rules + handover detection +
 *                      linked-chatbot RAG reply (port of AutoReplyListener).
 *                      Dispatched by the inbound pipeline once per inbound msg.
 *  - index-document  → knowledge-base document extraction + chunking + embedding,
 *                      with sitemap fan-out (port of IndexDocumentJob).
 */
export function register(): void {
  registerHandler(QUEUES.ai, "auto-reply", async (data) => {
    await runAutoReply({
      workspaceId: Number(data.workspaceId),
      channelAccountId: Number(data.channelAccountId),
      conversationId: Number(data.conversationId),
      contactId: Number(data.contactId),
      messageId: Number(data.messageId),
      text: typeof data.text === "string" ? data.text : "",
    })
  })

  registerHandler(QUEUES.ai, "index-document", async (data) => {
    await ingestDocument(
      Number(data.documentId),
      typeof data.text === "string" ? data.text : undefined
    )
  })
}
