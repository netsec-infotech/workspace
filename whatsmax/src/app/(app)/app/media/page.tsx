import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { publicUrlOnDisk } from "@/lib/storage-manager"
import {
  mediaScopeWhere,
  mediaUsedBytes,
  mediaQuotaBytes,
} from "@/modules/shared/services/media-service"
import { MediaClient, type MediaRow } from "@/components/developer/media-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("media.title") }
}

export default async function MediaPage() {
  const user = await requireUserPage()
  const workspaceId = await getWorkspaceId()

  if (!workspaceId) {
    return <MediaClient files={[]} usedBytes={0} quotaBytes={0} />
  }

  // Mirrors Client/MediaController::index — files + usedBytes/quotaBytes.
  const [media, usedBytes, quotaBytes] = await Promise.all([
    prisma.media.findMany({
      where: mediaScopeWhere(workspaceId, user.id),
      orderBy: { id: "desc" },
    }),
    mediaUsedBytes(workspaceId, user.id),
    mediaQuotaBytes(workspaceId),
  ])

  // URLs come from the admin-configured storage backend, resolved per record
  // disk (Media::url()), NOT the env-only @/lib/storage.
  const files: MediaRow[] = await Promise.all(
    media.map(async (m) => ({
      id: m.id,
      filename: m.filename,
      mime_type: m.mime_type,
      size_bytes: m.size_bytes,
      url: await publicUrlOnDisk(m.disk, m.path),
      created_at: m.created_at.toISOString(),
    }))
  )

  return <MediaClient files={files} usedBytes={usedBytes} quotaBytes={quotaBytes} />
}
