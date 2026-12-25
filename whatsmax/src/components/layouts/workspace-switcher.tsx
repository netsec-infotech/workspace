"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, ChevronDown, Layers, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { switchWorkspace } from "./switch-workspace"
import { useTranslation } from "react-i18next"

export interface ShellWorkspace {
  id: number
  name: string
}

/**
 * Topbar workspace (tenant) switcher — port of Components/Topbar.jsx:238-285:
 * shows the current workspace name, lists every accessible workspace, switches
 * in place and links to "Manage workspaces".
 */
export function WorkspaceSwitcher({
  current,
  workspaces,
}: {
  current: ShellWorkspace | null
  workspaces: ShellWorkspace[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [switching, setSwitching] = useState(false)

  async function handleSwitch(id: number) {
    if (id === current?.id || switching) return
    setSwitching(true)
    const result = await switchWorkspace(id)
    setSwitching(false)
    if (!result.ok) {
      toast.error(result.message || t("workspaces.switch_failed"))
      return
    }
    toast.success(t("workspaces.switched"))
    // Laravel redirects to the dashboard: the page being viewed may show a
    // record that does not exist in the new workspace.
    router.push("/app")
    router.refresh()
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground hover:text-foreground gap-1.5 px-2"
          aria-label={t("topbar.workspace")}
          disabled={switching}
        >
          {switching ? <Loader2 className="size-4 animate-spin" /> : <Layers className="size-4" />}
          <span className="hidden max-w-[140px] truncate sm:inline">
            {current?.name ?? t("topbar.no_workspace")}
          </span>
          <ChevronDown className="size-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {workspaces.length === 0 ? (
          <DropdownMenuItem asChild>
            <Link href="/app/workspaces" className="text-primary">
              {t("topbar.create_workspace")}
            </Link>
          </DropdownMenuItem>
        ) : (
          workspaces.map((w) => (
            <DropdownMenuItem
              key={w.id}
              onClick={() => handleSwitch(w.id)}
              className={w.id === current?.id ? "bg-primary/5 font-medium" : undefined}
            >
              <span className="flex-1 truncate">{w.name}</span>
              {w.id === current?.id && <Check className="size-4" />}
            </DropdownMenuItem>
          ))
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/app/workspaces">{t("topbar.manage_workspaces")}</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
