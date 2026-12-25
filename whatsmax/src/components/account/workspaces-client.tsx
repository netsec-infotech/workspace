"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Check, Loader2, Plus, Layers } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import { switchWorkspace, updateSessionWorkspace } from "@/components/layouts/switch-workspace"

export interface WorkspaceRow {
  id: number
  name: string
  role: string
  is_owner: boolean
  is_active: boolean
  created_at: string
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "?"
  )
}

function WorkspacesInner({
  workspaces,
  activeId,
}: {
  workspaces: WorkspaceRow[]
  activeId: number | null
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [name, setName] = useState("")
  const [creating, setCreating] = useState(false)
  const [switching, setSwitching] = useState<number | null>(null)

  async function handleSwitch(workspaceId: number) {
    setSwitching(workspaceId)
    // Authorises server-side, then updates the session JWT (WorkspaceController@switch).
    const result = await switchWorkspace(workspaceId)
    setSwitching(null)
    if (!result.ok) {
      toast.error(result.message || t("workspaces.switch_failed"))
      return
    }
    toast.success(t("workspaces.switched"))
    router.push("/app")
    router.refresh()
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setCreating(true)
    const res = await fetch("/api/app/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() }),
    })
    setCreating(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || t("workspaces.create_failed"))
      return
    }
    // WorkspaceController@store auto-switches to the new workspace and lands on
    // the dashboard.
    const workspace = await res.json().catch(() => null)
    if (workspace?.id) await updateSessionWorkspace(Number(workspace.id))
    toast.success(t("workspaces.created"))
    setName("")
    router.push("/app")
    router.refresh()
  }

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader
        title={t("workspaces.title")}
        description={t("workspaces.subtitle")}
      />

      <PageOverview feature="workspaces" />

      {workspaces.length === 0 ? (
        <EmptyState
          icon={Layers}
          title={t("workspaces.none_yet")}
          description={t("workspaces.create_first")}
        />
      ) : (
        <ul className="space-y-2">
          {workspaces.map((w) => {
            const isActive = activeId != null ? w.id === activeId : w.is_active
            const isSwitching = switching === w.id
            return (
              <li
                key={w.id}
                className={`flex items-center justify-between rounded-xl border px-4 py-3 ${
                  isActive ? "border-brand bg-primary/5" : "bg-card"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="bg-muted text-muted-foreground flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-semibold">
                    {initials(w.name)}
                  </div>
                  <div>
                    <p className="text-sm font-medium">{w.name}</p>
                    <p className="text-muted-foreground text-xs">
                      {w.is_owner ? t("workspaces.owner") : t("workspaces.member")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {isActive && (
                    <Badge variant="secondary">
                      <Check className="mr-1 h-3 w-3" /> {t("common.active")}
                    </Badge>
                  )}
                  <Button
                    variant={isActive ? "outline" : "default"}
                    size="sm"
                    disabled={isActive || isSwitching}
                    onClick={() => !isActive && handleSwitch(w.id)}
                  >
                    {isSwitching && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {isActive ? t("workspaces.current") : t("workspaces.switch")}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="text-sm">{t("workspaces.create_new")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="flex items-end gap-3">
            <div className="flex-1 space-y-1">
              <label className="text-sm font-medium">{t("workspaces.name_label")}</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("workspaces.name_placeholder")}
              />
            </div>
            <Button type="submit" disabled={creating || !name.trim()} className="shrink-0">
              {creating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Plus className="mr-2 h-4 w-4" />
              )}
              {t("workspaces.create_workspace")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

export function WorkspacesClient(props: {
  workspaces: WorkspaceRow[]
  activeId: number | null
}) {
  return <WorkspacesInner {...props} />
}
