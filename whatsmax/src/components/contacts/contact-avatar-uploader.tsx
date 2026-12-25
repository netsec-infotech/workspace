"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Camera, Loader2, Trash2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useTranslation } from "react-i18next"

const MAX_AVATAR_BYTES = 2 * 1024 * 1024
const ACCEPT = "image/jpeg,image/png,image/webp,image/gif"

/**
 * Contact avatar upload / removal (click or drag-and-drop).
 * Ports AvatarUploader in Pages/Contacts/Show.jsx:15-124 →
 * POST / DELETE /api/app/contacts/[uuid]/avatar.
 */
export function ContactAvatarUploader({
  uuid,
  name,
  initials,
  avatarUrl,
  synced,
}: {
  uuid: string
  name: string
  initials: string
  avatarUrl: string | null
  /** The avatar is an external profile picture synced from a channel. */
  synced: boolean
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const fileInput = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(avatarUrl)
  const [isSynced, setIsSynced] = useState(synced)
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  async function uploadFile(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith("image/")) {
      toast.error(t("contacts_page.avatar_err_type"))
      return
    }
    if (file.size > MAX_AVATAR_BYTES) {
      toast.error(t("contacts_page.avatar_err_size"))
      return
    }
    const previous = preview
    setPreview(URL.createObjectURL(file))
    setUploading(true)

    const formData = new FormData()
    formData.append("avatar", file)
    const res = await fetch(`/api/app/contacts/${uuid}/avatar`, { method: "POST", body: formData })
    setUploading(false)
    if (fileInput.current) fileInput.current.value = ""

    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      setPreview(previous)
      toast.error(body?.message || t("contacts_page.avatar_toast_upload_failed"))
      return
    }
    if (body?.avatar_url) setPreview(body.avatar_url)
    setIsSynced(false)
    toast.success(t("contacts_page.avatar_toast_updated"))
    router.refresh()
  }

  async function removeAvatar() {
    if (!window.confirm(t("contacts_page.avatar_confirm_remove"))) return
    setUploading(true)
    const res = await fetch(`/api/app/contacts/${uuid}/avatar`, { method: "DELETE" })
    setUploading(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || t("contacts_page.avatar_toast_remove_failed"))
      return
    }
    setPreview(null)
    setIsSynced(false)
    toast.success(t("contacts_page.avatar_toast_removed"))
    router.refresh()
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        aria-label={t("contacts_page.avatar_upload")}
        className={cn(
          "group relative rounded-full transition",
          dragOver && "ring-primary/60 ring-4"
        )}
        onClick={() => fileInput.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          void uploadFile(e.dataTransfer.files?.[0])
        }}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt={name || t("contacts_page.contact_alt")}
            className="h-24 w-24 rounded-full border-2 object-cover"
          />
        ) : (
          <div className="bg-muted text-muted-foreground flex h-24 w-24 items-center justify-center rounded-full border-2 text-2xl font-bold">
            {initials}
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
          <Camera className="h-6 w-6 text-white" />
        </div>
        {uploading && (
          <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50">
            <Loader2 className="h-5 w-5 animate-spin text-white" />
          </div>
        )}
      </button>

      <input
        ref={fileInput}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => void uploadFile(e.target.files?.[0])}
      />

      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={uploading}
          onClick={() => fileInput.current?.click()}
        >
          <Upload className="mr-1.5 h-3.5 w-3.5" /> {t("contacts_page.avatar_upload")}
        </Button>
        {preview && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-destructive"
            disabled={uploading}
            onClick={removeAvatar}
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> {t("common.remove")}
          </Button>
        )}
      </div>
      <p className="text-muted-foreground text-center text-xs">
        {t("contacts_page.avatar_hint")} · {t("contacts_page.avatar_drop_hint")}
      </p>
      {isSynced && preview && (
        <p className="text-center text-xs text-blue-600 dark:text-blue-400">
          {t("contacts_page.avatar_synced")}
        </p>
      )}
    </div>
  )
}
