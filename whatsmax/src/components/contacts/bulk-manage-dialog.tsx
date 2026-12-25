"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Layers, Loader2, Minus, Plus, Tag } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { ChipPicker, TagPicker, toggleInSet } from "./chip-picker"
import { useTranslation } from "react-i18next"

/**
 * Add / remove tags or static segments on the selected contacts.
 * Ports BulkManageModal in Pages/Contacts/Index.jsx:85-188 →
 * POST /api/app/contacts/bulk-tags | bulk-segments.
 */
export function BulkManageDialog({
  mode,
  uuids,
  tags,
  segments,
  onClose,
  onDone,
}: {
  /** Mount the dialog only while a mode is active so its state resets per use. */
  mode: "tags" | "segments"
  uuids: string[]
  tags: { id: number; name: string }[]
  segments: { id: number; name: string }[]
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useTranslation()
  const [action, setAction] = useState<"add" | "remove">("add")
  const [tagNames, setTagNames] = useState<Set<string>>(new Set())
  const [segmentIds, setSegmentIds] = useState<Set<number>>(new Set())
  const [processing, setProcessing] = useState(false)

  const isTags = mode === "tags"
  const nothingPicked = isTags ? tagNames.size === 0 : segmentIds.size === 0

  async function submit() {
    setProcessing(true)
    const res = await fetch(`/api/app/contacts/${isTags ? "bulk-tags" : "bulk-segments"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        uuids,
        action,
        ...(isTags ? { tag_names: [...tagNames] } : { segment_ids: [...segmentIds] }),
      }),
    })
    setProcessing(false)
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(body?.message || t("contacts_page.bulk_toast_failed"))
      return
    }
    toast.success(body?.message || t("contacts_page.bulk_toast_updated"))
    onDone()
  }

  return (
    <Dialog open onOpenChange={(v) => !v && !processing && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isTags ? <Tag className="h-5 w-5" /> : <Layers className="h-5 w-5" />}
            {isTags
              ? t("contacts_page.bulk_tags_title", { count: uuids.length })
              : t("contacts_page.bulk_segments_title", { count: uuids.length })}
          </DialogTitle>
          <DialogDescription>
            {isTags ? t("contacts_page.bulk_tags_desc") : t("contacts_page.bulk_segments_desc")}
          </DialogDescription>
        </DialogHeader>

        <div className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1" role="radiogroup">
          {(
            [
              ["add", "contacts_page.bulk_action_add", Plus],
              ["remove", "contacts_page.bulk_action_remove", Minus],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={action === value}
              onClick={() => setAction(value)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                action === value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5" /> {t(label)}
            </button>
          ))}
        </div>

        {isTags ? (
          <TagPicker
            tags={tags}
            selected={tagNames}
            onChange={setTagNames}
            allowCreate={action === "add"}
            emptyText={t("contacts_page.bulk_no_tags")}
          />
        ) : (
          <ChipPicker
            options={segments.map((s) => ({ key: s.id, label: s.name }))}
            selected={segmentIds}
            onToggle={(id) => setSegmentIds((prev) => toggleInSet(prev, id))}
            emptyText={t("contacts_page.bulk_no_segments")}
          />
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={processing}>
            {t("common.cancel")}
          </Button>
          <Button type="button" onClick={submit} disabled={processing || nothingPicked}>
            {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("contacts_page.bulk_apply", { count: uuids.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
