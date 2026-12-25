import { handler, ok, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { isDemo, demoPhone, demoName } from "@/lib/demo"
import { QR_MAX_ATTEMPTS } from "@/modules/whatsapp-qr/constants"
import { gatewayAlive, getQrAccount } from "@/modules/whatsapp-qr/services/session-service"

type Ctx = { params: Promise<{ id: string }> }

/**
 * Connect-dialog state.
 *
 * This is the source of truth for the linking UI; the Pusher events are only a
 * latency optimisation. Realtime is optional in this app (`useRealtimeEnabled`),
 * so the dialog polls this every couple of seconds and must work with no
 * websocket at all.
 */
export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const accountId = numericParam(id, "WhatsApp QR account")

  const { account, session } = await getQrAccount(workspaceId, accountId)
  const demo = isDemo()

  return ok({
    id: account.id,
    display_name: account.display_name,
    account_status: account.status,
    status: session?.status ?? "closed",
    // The QR is a live credential that links a real WhatsApp account. It must
    // never leave the server in demo mode, where the screen is shared publicly.
    qr: demo ? null : (session?.qr ?? null),
    qr_expires_at: session?.qr_expires_at ?? null,
    qr_attempts: session?.qr_attempts ?? 0,
    qr_max_attempts: QR_MAX_ATTEMPTS,
    pairing_code: demo ? null : (session?.pairing_code ?? null),
    phone_e164: demoPhone(session?.phone_e164) || null,
    push_name: demoName(session?.push_name) || null,
    platform: session?.platform ?? null,
    connected_at: session?.connected_at ?? null,
    last_seen_at: session?.last_seen_at ?? null,
    disconnect_reason: session?.disconnect_reason ?? null,
    last_error: session?.last_error ?? null,
    consented_at: session?.consented_at ?? null,
    // Distinguishes "the number is offline" from "nothing is running the
    // gateway", which are very different support problems.
    gateway_alive: gatewayAlive(session),
    demo,
  })
})
