import type { Prisma } from "@prisma/client"
import { headers } from "next/headers"
import { prisma } from "@/lib/db"

/**
 * Admin audit trail — port of `AuditLogService::logAdmin()`.
 *
 *   await logAdmin(admin, "client.created", { type: "Client", id: client.id, meta: { name } }, req)
 *
 * Writes `actor_admin_id`, `action`, `auditable_type/id`, `meta`, plus the
 * request's ip / user agent / url. Never throws: an audit failure must not undo
 * (or 500) the action it describes.
 */

export interface AdminAuditTarget {
  /** Model name, e.g. "Client", "Plan" (Laravel stores the morph class). */
  type?: string | null
  id?: number | null
  meta?: Record<string, unknown> | null
  /** Optional tenant linkage so client-scoped views can include the row. */
  user_id?: number | null
  client_id?: number | null
}

async function requestContext(req?: Request) {
  try {
    const h = req?.headers ?? (await headers())
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null
    return {
      ip: ip ? ip.slice(0, 45) : null,
      user_agent: h.get("user-agent"),
      url: req?.url ? req.url.slice(0, 512) : null,
    }
  } catch {
    return { ip: null, user_agent: null, url: null }
  }
}

export async function logAdmin(
  admin: { id: number } | number | null,
  action: string,
  target: AdminAuditTarget = {},
  req?: Request
): Promise<void> {
  try {
    const ctx = await requestContext(req)
    await prisma.auditLog.create({
      data: {
        actor_admin_id: typeof admin === "number" ? admin : (admin?.id ?? null),
        user_id: target.user_id ?? null,
        client_id: target.client_id ?? null,
        action: action.slice(0, 64),
        auditable_type: target.type ?? null,
        auditable_id: target.id ?? null,
        meta: (target.meta ?? undefined) as Prisma.InputJsonValue | undefined,
        ...ctx,
      },
    })
  } catch (err) {
    console.error(`[audit] failed to write ${action}:`, err)
  }
}
