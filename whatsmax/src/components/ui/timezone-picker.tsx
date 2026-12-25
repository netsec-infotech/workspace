"use client"

import { useMemo, useState } from "react"
import { Check, ChevronDown, Clock } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { allTimezones, timezoneOffsetLabel } from "@/lib/format-tz"
import { cn } from "@/lib/utils"

/**
 * Searchable picker over the full IANA timezone list (`Intl.supportedValuesOf`)
 * — port of Laravel's Components/TimezonePicker.jsx. A stored value that the
 * runtime does not list (e.g. a legacy alias) is still shown and selectable.
 */
export function TimezonePicker({
  value,
  onChange,
  className,
  disabled,
}: {
  value: string | null | undefined
  onChange: (timezone: string) => void
  className?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)

  const zones = useMemo(() => {
    const all = allTimezones()
    return value && !all.includes(value) ? [value, ...all] : all
  }, [value])

  const label = value
    ? `${value.replace(/_/g, " ")} (${timezoneOffsetLabel(value)})`
    : "Select timezone…"

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn("w-full justify-between font-normal", className)}
        >
          <span className="flex min-w-0 items-center gap-2">
            <Clock className="text-muted-foreground size-4 shrink-0" />
            <span className="truncate">{label}</span>
          </span>
          <ChevronDown className="text-muted-foreground size-4 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-72 p-0" align="start">
        <Command
          filter={(itemValue, search) => {
            const q = search.toLowerCase().trim()
            if (!q) return 1
            const v = itemValue.toLowerCase()
            return v.includes(q) || v.includes(q.replace(/\s+/g, "_")) ? 1 : 0
          }}
        >
          <CommandInput placeholder="Search timezone…" />
          <CommandList>
            <CommandEmpty>No timezone found.</CommandEmpty>
            <CommandGroup>
              {zones.map((tz) => (
                <CommandItem
                  key={tz}
                  value={`${tz} ${tz.replace(/_/g, " ")}`}
                  onSelect={() => {
                    onChange(tz)
                    setOpen(false)
                  }}
                >
                  <Check
                    className={cn("size-4", value === tz ? "opacity-100" : "opacity-0")}
                  />
                  <span className="flex-1 truncate">{tz.replace(/_/g, " ")}</span>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {timezoneOffsetLabel(tz)}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
