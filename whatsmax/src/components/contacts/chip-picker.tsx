"use client"

import { useState } from "react"
import { Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useTranslation } from "react-i18next"

export interface ChipOption<K extends string | number> {
  key: K
  label: string
}

/** Toggle-able pill list — ports ChipPicker in Contacts/ImportCsvModal.jsx. */
export function ChipPicker<K extends string | number>({
  options,
  selected,
  onToggle,
  emptyText,
  className,
  disabled,
}: {
  options: ChipOption<K>[]
  selected: ReadonlySet<K>
  onToggle: (key: K) => void
  emptyText?: string
  className?: string
  disabled?: boolean
}) {
  if (options.length === 0) {
    return emptyText ? <p className="text-muted-foreground text-xs">{emptyText}</p> : null
  }
  return (
    <div className={cn("flex max-h-32 flex-wrap gap-2 overflow-y-auto", className)}>
      {options.map(({ key, label }) => {
        const checked = selected.has(key)
        return (
          <button
            key={String(key)}
            type="button"
            disabled={disabled}
            aria-pressed={checked}
            onClick={() => onToggle(key)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50",
              checked
                ? "border-primary bg-primary/10 text-primary"
                : "text-muted-foreground hover:border-primary/60"
            )}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

/** Immutable Set toggle helper for the pickers. */
export function toggleInSet<K>(set: ReadonlySet<K>, key: K): Set<K> {
  const next = new Set(set)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  return next
}

/**
 * Tag picker: the workspace's tags as chips plus a "new tag" input. Freshly
 * typed names show up as (selected) chips and are created server-side.
 */
export function TagPicker({
  tags,
  selected,
  onChange,
  allowCreate = true,
  emptyText,
  disabled,
}: {
  tags: { name: string }[]
  selected: ReadonlySet<string>
  onChange: (next: Set<string>) => void
  allowCreate?: boolean
  emptyText?: string
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const [newTag, setNewTag] = useState("")

  function addNewTag() {
    const name = newTag.trim().slice(0, 64)
    if (!name) return
    onChange(new Set([...selected, name]))
    setNewTag("")
  }

  // Workspace tags plus freshly typed names not saved yet.
  const names = [...new Set([...tags.map((t) => t.name), ...selected])]

  return (
    <div className="space-y-2">
      {allowCreate && (
        <div className="flex gap-2">
          <Input
            value={newTag}
            maxLength={64}
            disabled={disabled}
            onChange={(e) => setNewTag(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                addNewTag()
              }
            }}
            placeholder={t("contacts_page.bulk_new_tag_placeholder")}
            className="h-8"
            aria-label={t("contacts_page.bulk_new_tag_placeholder")}
          />
          <Button type="button" size="sm" variant="outline" onClick={addNewTag} disabled={disabled}>
            <Plus className="mr-1 h-3.5 w-3.5" /> {t("contacts_page.bulk_action_add")}
          </Button>
        </div>
      )}
      <ChipPicker
        options={names.map((name) => ({ key: name, label: name }))}
        selected={selected}
        onToggle={(name) => onChange(toggleInSet(selected, name))}
        emptyText={emptyText ?? t("contacts_page.bulk_no_tags")}
        disabled={disabled}
      />
    </div>
  )
}
