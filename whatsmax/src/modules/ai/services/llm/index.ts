/**
 * Public surface of the AI/LLM layer (port of app/Modules/AI/Services/Llm + LlmGateway).
 *
 *   llmChat(workspaceId, messages, opts?)  → { text, promptTokens, completionTokens, model, provider, latencyMs }
 *   llmEmbed(workspaceId, texts)           → number[][]
 *   runChatbot(chatbot, opts)              → string | null   (fallback-aware chatbot reply)
 */

export { llmChat, llmEmbed, type LlmChatCallOpts } from "./gateway"
export { forWorkspace, forWorkspaceEmbed, buildProvider } from "./manager"
export type {
  LlmChatOpts,
  LlmChatResult,
  LlmMessage,
  LlmProvider,
  LlmProviderName,
  LlmRole,
} from "./providers"
export {
  runChatbot,
  runChatbotForApi,
  runChatbotForApi as runForApi,
  type RunChatbotOptions,
  type ChatbotApiResult,
} from "../chatbot-runner"
