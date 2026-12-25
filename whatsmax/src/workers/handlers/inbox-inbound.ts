import { QUEUES } from "@/lib/queue"
import {
  META_INBOUND_JOB,
  processMetaPayload,
  type MetaPayload,
} from "@/modules/inbox/services/meta-inbound"
import {
  TELEGRAM_INBOUND_JOB,
  processTelegramUpdate,
  type TelegramJobData,
} from "@/modules/telegram/services/telegram-inbound"
import {
  WECHAT_INBOUND_JOB,
  processWechatMessage,
  type WechatInboundJob,
} from "@/modules/wechat/services/wechat-inbound"
import { registerFailedHandler, registerHandler } from "../registry"

/**
 * Messenger / Instagram / Telegram / WeChat inbound webhook handlers — port of
 * ProcessInboundInboxMessageJob.
 *  - inbound/meta-webhook     → { payload, object } runs the Meta inbound processor.
 *  - inbound/telegram-webhook → { channelAccountId, update } runs the Telegram one.
 *  - inbound/wechat-webhook   → { channelAccountId, message } runs the WeChat one.
 *
 * Dispatched by /api/webhooks/{meta,telegram,wechat}/[token] with attempts=5 +
 * exponential back-off. Each processor re-throws after releasing the dedup rows
 * of the events that failed, which is what makes BullMQ retry the job.
 */
export function register(): void {
  registerHandler(QUEUES.inbound, META_INBOUND_JOB, async (data) => {
    if (!data?.payload || typeof data.payload !== "object") return
    await processMetaPayload(data.payload as MetaPayload)
  })

  registerHandler(QUEUES.inbound, TELEGRAM_INBOUND_JOB, async (data) => {
    const job = data as TelegramJobData | undefined
    if (!job?.update || typeof job.channelAccountId !== "number") return
    await processTelegramUpdate(job.channelAccountId, job.update)
  })

  registerHandler(QUEUES.inbound, WECHAT_INBOUND_JOB, async (data) => {
    const job = data as WechatInboundJob | undefined
    if (!job?.message || typeof job.channelAccountId !== "number") return
    await processWechatMessage(job)
  })

  registerFailedHandler(QUEUES.inbound, WECHAT_INBOUND_JOB, async (data, error) => {
    console.error("[wechat-inbound] job failed permanently", {
      error: error.message,
      channel_account_id: data?.channelAccountId ?? null,
      msg_id: data?.message?.MsgId ?? null,
      msg_type: data?.message?.MsgType ?? null,
    })
  })

  registerFailedHandler(QUEUES.inbound, TELEGRAM_INBOUND_JOB, async (data, error) => {
    console.error("[telegram-inbound] job failed permanently", {
      error: error.message,
      channel_account_id: data?.channelAccountId ?? null,
      update_id: data?.update?.update_id ?? null,
    })
  })

  // ProcessInboundInboxMessageJob exhausted its tries.
  registerFailedHandler(QUEUES.inbound, META_INBOUND_JOB, async (data, error) => {
    const entries = Array.isArray(data?.payload?.entry) ? data.payload.entry : []
    console.error("[meta-inbound] job failed permanently", {
      error: error.message,
      object: data?.object ?? null,
      entry_ids: entries.map((e: { id?: string }) => e?.id ?? null),
    })
  })
}
