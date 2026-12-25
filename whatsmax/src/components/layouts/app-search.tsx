"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import {
  Bell,
  BookOpen,
  Bot,
  CalendarDays,
  Columns3,
  CreditCard,
  Database,
  FileText,
  Image,
  Inbox,
  Key,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Radio,
  Receipt,
  Search,
  Settings,
  Share2,
  ShoppingBag,
  User,
  Users,
  Webhook,
  Zap,
  type LucideIcon,
} from "lucide-react"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"

/**
 * Client quick-search (⌘K / Ctrl+K) — the app-side counterpart of the admin
 * palette, debounced against GET /api/app/search.
 */

interface SearchResult {
  type: "page" | "contact" | "conversation" | "campaign"
  label: string
  sub?: string
  href: string
  icon: string
}

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Inbox,
  Users,
  User,
  Layers,
  Radio,
  Zap,
  Bot,
  Database,
  MessageSquare,
  Share2,
  CalendarDays,
  ShoppingBag,
  Receipt,
  Package,
  MapPin,
  Columns3,
  Mail,
  LifeBuoy,
  CreditCard,
  Key,
  Webhook,
  BookOpen,
  Image,
  Settings,
  FileText,
  Bell,
}

const GROUP_LABEL: Record<SearchResult["type"], string> = {
  page: "ui.search_group_pages",
  contact: "ui.search_group_contacts",
  conversation: "ui.search_group_conversations",
  campaign: "ui.search_group_campaigns",
}

const GROUP_ORDER: SearchResult["type"][] = ["page", "contact", "conversation", "campaign"]

export function AppSearch() {
  const { t } = useTranslation()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [])

  // Debounced search. All setState runs inside the timer callback (never
  // synchronously in the effect body) to satisfy react-hooks/set-state-in-effect.
  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      const clear = setTimeout(() => {
        setResults([])
        setLoading(false)
      }, 0)
      return () => clearTimeout(clear)
    }
    const timer = setTimeout(async () => {
      setLoading(true)
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      try {
        const res = await fetch(`/api/app/search?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
        })
        if (res.ok) {
          const json = (await res.json()) as { results: SearchResult[] }
          setResults(json.results ?? [])
        }
      } catch {
        /* aborted or network error — leave prior results */
      } finally {
        setLoading(false)
      }
    }, 220)
    return () => clearTimeout(timer)
  }, [query])

  const go = useCallback(
    (href: string) => {
      setOpen(false)
      setQuery("")
      router.push(href)
    },
    [router]
  )

  const grouped = GROUP_ORDER.map((type) => ({
    type,
    items: results.filter((r) => r.type === type),
  })).filter((g) => g.items.length > 0)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="bg-background text-muted-foreground hover:bg-accent inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm"
      >
        <Search className="h-4 w-4" />
        <span className="hidden sm:inline">{t("ui.search_short")}</span>
        <kbd className="bg-muted ml-2 hidden rounded border px-1.5 text-[10px] font-medium sm:inline">
          ⌘K
        </kbd>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="overflow-hidden p-0" showCloseButton={false}>
          <DialogTitle className="sr-only">{t("ui.search")}</DialogTitle>
          <Command
            shouldFilter={false}
            className="[&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium"
          >
            <CommandInput
              placeholder={t("ui.app_search_placeholder")}
              value={query}
              onValueChange={setQuery}
            />
            <CommandList>
              {query.trim().length < 2 ? (
                <CommandEmpty>{t("ui.type_to_search")}</CommandEmpty>
              ) : loading && results.length === 0 ? (
                <CommandEmpty>{t("ui.searching")}</CommandEmpty>
              ) : results.length === 0 ? (
                <CommandEmpty>{t("ui.no_results")}</CommandEmpty>
              ) : (
                grouped.map((group) => (
                  <CommandGroup key={group.type} heading={t(GROUP_LABEL[group.type])}>
                    {group.items.map((item, i) => {
                      const Icon = ICONS[item.icon] ?? Search
                      return (
                        <CommandItem
                          key={`${item.type}-${i}-${item.href}`}
                          value={`${item.type}-${i}-${item.label}`}
                          onSelect={() => go(item.href)}
                        >
                          <Icon className="text-muted-foreground mr-2 h-4 w-4" />
                          <span className="flex-1 truncate">{item.label}</span>
                          {item.sub ? (
                            <span className="text-muted-foreground ml-2 truncate text-xs">
                              {item.sub}
                            </span>
                          ) : null}
                        </CommandItem>
                      )
                    })}
                  </CommandGroup>
                ))
              )}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  )
}
