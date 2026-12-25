"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Image as ImageIcon, Upload, Trash2, Copy, Check, FileText, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import { useTranslation } from "react-i18next"

export interface MediaRow {
  id: number
  filename: string
  mime_type: string
  size_bytes: number
  url: string
  created_at: string
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

/** Storage used vs plan quota — ports StorageBar in client/Media/Index.jsx. */
function StorageBar({ used, quota }: { used: number; quota: number }) {
  const { t } = useTranslation()
  const percent = quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0
  const tone = percent > 90 ? "bg-destructive" : percent > 70 ? "bg-amber-500" : "bg-primary"
  return (
    <div className="space-y-1" data-testid="media-storage-bar">
      <div className="text-muted-foreground flex justify-between text-xs">
        <span>{formatBytes(used)} {t("media.storage_used")}</span>
        <span>{formatBytes(quota)} {t("media.storage_quota")}</span>
      </div>
      <div
        className="bg-muted h-2 overflow-hidden rounded-full"
        role="progressbar"
        aria-label={t("media.storage_used_label")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

function MediaCard({ file, onDelete }: { file: MediaRow; onDelete: () => void }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const isImage = file.mime_type.startsWith("image/")

  function copyUrl() {
    navigator.clipboard.writeText(new URL(file.url, window.location.origin).toString())
    setCopied(true)
    toast.success(t("media.url_copied"))
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="group bg-card overflow-hidden rounded-lg border">
      <div className="bg-muted relative flex aspect-square items-center justify-center overflow-hidden">
        {isImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={file.url} alt={file.filename} className="h-full w-full object-cover" />
        ) : (
          <div className="text-muted-foreground flex flex-col items-center gap-2">
            <FileText className="h-8 w-8" />
            <span className="px-2 text-center text-xs">{file.mime_type}</span>
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
          <Button variant="secondary" size="icon" className="h-8 w-8" onClick={copyUrl}>
            {copied ? <Check className="h-4 w-4 text-green-700 dark:text-green-400" /> : <Copy className="h-4 w-4" />}
          </Button>
          <Button variant="secondary" size="icon" className="h-8 w-8" onClick={onDelete}>
            <Trash2 className="text-destructive h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="p-2">
        <p className="truncate text-xs font-medium">{file.filename}</p>
        <p className="text-muted-foreground text-xs">{formatBytes(file.size_bytes)}</p>
      </div>
    </div>
  )
}

export function MediaClient({
  files,
  usedBytes,
  quotaBytes,
}: {
  files: MediaRow[]
  usedBytes: number
  quotaBytes: number
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<MediaRow | null>(null)

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)

    const formData = new FormData()
    formData.append("file", file)
    const res = await fetch("/api/app/media", { method: "POST", body: formData })
    setUploading(false)
    if (fileRef.current) fileRef.current.value = ""

    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("media.upload_failed"))
      return
    }
    toast.success(t("media.uploaded"))
    router.refresh()
  }

  async function remove() {
    if (!deleteTarget) return
    const res = await fetch(`/api/app/media/${deleteTarget.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("media.deleted"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("media.delete_failed"))
    }
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("media.title")}
        description={t("media.subtitle")}
      >
        <input ref={fileRef} type="file" className="hidden" onChange={handleUpload} />
        <Button onClick={() => fileRef.current?.click()} disabled={uploading}>
          {uploading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Upload className="mr-2 h-4 w-4" />
          )}
          {uploading ? t("media.uploading") : t("media.upload_file")}
        </Button>
      </PageHeader>

      <PageOverview feature="media" />

      {quotaBytes > 0 && <StorageBar used={usedBytes} quota={quotaBytes} />}

      {files.length === 0 ? (
        <EmptyState
          icon={ImageIcon}
          title={t("media.no_files")}
          description={t("media.empty_desc")}
          action={
            <Button onClick={() => fileRef.current?.click()} disabled={uploading}>
              <Upload className="mr-2 h-4 w-4" /> {t("media.upload_file")}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {files.map((f) => (
            <MediaCard key={f.id} file={f} onDelete={() => setDeleteTarget(f)} />
          ))}
        </div>
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("media.delete_confirm")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("media.delete_desc", { name: deleteTarget?.filename ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>{t("common.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
