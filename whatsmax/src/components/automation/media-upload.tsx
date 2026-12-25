"use client"

import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Loader2, Upload, X } from "lucide-react"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

/**
 * Media URL field with an inline upload to the workspace media library — the
 * Next.js counterpart of resources/js/Components/MediaUpload.jsx. The stored
 * value is always the public URL, so the automation engine can pass it straight
 * to the channel driver as a `link`.
 */
export function MediaUpload({
  value,
  onChange,
  accept,
  placeholder = "https://example.com/file.jpg",
}: {
  value: string
  onChange: (url: string) => void
  accept?: string
  placeholder?: string
}) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  async function upload(file: File) {
    setUploading(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await fetch("/api/app/media", { method: "POST", body: form })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(body?.message || t("ui.upload_failed_retry"))
        return
      }
      onChange(String(body.url ?? ""))
      toast.success(t("ui.file_uploaded"))
    } catch {
      toast.error(t("ui.upload_failed_retry"))
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ""
    }
  }

  const isImage = /\.(png|jpe?g|gif|webp)(\?|$)/i.test(value)

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="text-xs"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          title={t("ui.upload")}
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Upload className="h-4 w-4" />
          )}
        </Button>
        {value !== "" && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title={t("ui.date_clear")}
            onClick={() => onChange("")}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void upload(file)
        }}
      />
      {isImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={value}
          alt=""
          className="max-h-24 rounded-lg border object-contain"
          onError={(e) => {
            e.currentTarget.style.display = "none"
          }}
        />
      )}
    </div>
  )
}
