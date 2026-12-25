"use client"

import { useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Check, Copy, Webhook } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** Small icon button that copies `text` to the clipboard with brief feedback. */
export function CopyButton({ text, label }: { text: string; label?: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="h-8 w-8 shrink-0"
      title={label ?? t("inbox.copy")}
      onClick={() => {
        navigator.clipboard.writeText(text)
        setCopied(true)
        toast.success(t("inbox.copied"))
        setTimeout(() => setCopied(false), 2000)
      }}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  )
}

/** Connection status pill with a colored dot. */
export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation()
  const map: Record<string, { label: string; dot: string; cls: string }> = {
    active: {
      label: t("common.active"),
      dot: "bg-emerald-500",
      cls: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
    },
    inactive: {
      label: t("common.inactive"),
      dot: "bg-muted-foreground",
      cls: "text-muted-foreground",
    },
    error: {
      label: t("inbox.status_error"),
      dot: "bg-red-500",
      cls: "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300",
    },
  }
  const info = map[status] ?? map.inactive
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-medium", info.cls)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", info.dot)} />
      {info.label}
    </Badge>
  )
}

/** Labeled, copyable code field — used for webhook URLs and verify tokens. */
export function CodeField({
  label,
  value,
  icon: Icon = Webhook,
}: {
  label: string
  value: string
  icon?: React.ComponentType<{ className?: string }>
}) {
  return (
    <div className="bg-muted/50 space-y-1.5 rounded-lg border p-3">
      <p className="text-muted-foreground flex items-center gap-1.5 text-[10px] font-semibold tracking-wider uppercase">
        <Icon className="h-3 w-3" /> {label}
      </p>
      <div className="flex items-center gap-2">
        <code className="text-muted-foreground min-w-0 flex-1 font-mono text-xs break-all">
          {value}
        </code>
        <CopyButton text={value} />
      </div>
    </div>
  )
}
