"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import {
  Building2,
  CreditCard,
  FileText,
  Languages,
  LayoutDashboard,
  LifeBuoy,
  Package,
  Receipt,
  Search,
  Settings,
  Ticket,
  User,
  Users,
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
 * Admin global quick-search (Cmd+K / Ctrl+K). Mirrors AdminSearchController:
 * navigation pages + clients/users/plans/subscriptions, debounced against
 * GET /api/admin/search.
 */

interface SearchResult {
  type: "page" | "client" | "user" | "plan" | "subscription"
  label: string
  sub?: string
  href: string
  icon: string
}

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Building2,
  Users,
  User,
  CreditCard,
  Package,
  Settings,
  FileText,
  Languages,
  LifeBuoy,
  Ticket,
  Receipt,
}

const GROUP_LABEL: Record<SearchResult["type"], string> = {
  page: "admin.search_group_pages",
  client: "admin.clients",
  user: "admin.search_group_users",
  plan: "admin.plans",
  subscription: "admin.nav.subscriptions",
}

const GROUP_ORDER: SearchResult["type"][] = ["page", "client", "user", "plan", "subscription"]

export function GlobalSearch() {
  const { t } = useTranslation()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  // Toggle with Cmd/Ctrl+K.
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
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(q)}`, {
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
        className="inline-flex items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent"
      >
        <Search className="h-4 w-4" />
        <span className="hidden sm:inline">{t("admin.search")}…</span>
        <kbd className="ml-2 hidden rounded border bg-muted px-1.5 text-[10px] font-medium sm:inline">
          ⌘K
        </kbd>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="overflow-hidden p-0" showCloseButton={false}>
          <DialogTitle className="sr-only">{t("admin.search")}</DialogTitle>
          <Command shouldFilter={false} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground">
            <CommandInput
              placeholder={t("admin.search_placeholder")}
              value={query}
              onValueChange={setQuery}
            />
            <CommandList>
          {query.trim().length < 2 ? (
            <CommandEmpty>{t("admin.search_min_chars")}</CommandEmpty>
          ) : loading && results.length === 0 ? (
            <CommandEmpty>{t("admin.searching")}</CommandEmpty>
          ) : results.length === 0 ? (
            <CommandEmpty>{t("admin.no_results")}</CommandEmpty>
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
                      <Icon className="mr-2 h-4 w-4 text-muted-foreground" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.sub ? (
                        <span className="ml-2 truncate text-xs text-muted-foreground">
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
