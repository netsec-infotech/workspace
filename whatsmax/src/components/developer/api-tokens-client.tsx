"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Key, Plus, Trash2, Copy, Check, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import {
  TOKEN_ABILITIES,
  type TokenAbility,
} from "@/modules/developer/constants"

export interface TokenRow {
  id: number
  name: string
  abilities: string[]
  last_used_at: string | null
  expires_at: string | null
  created_at: string
}

interface CreatedToken {
  id: number
  name: string
  abilities: string[]
  token: string
  expires_at: string | null
}

function isExpired(iso: string | null): boolean {
  return !!iso && new Date(iso).getTime() < Date.now()
}

function AbilityBadge({ ability }: { ability: string }) {
  return (
    <Badge variant="secondary" className="font-mono text-xs">
      {ability}
    </Badge>
  )
}

export function ApiTokensClient({
  tokens,
  baseUrl,
}: {
  tokens: TokenRow[]
  baseUrl: string
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [createOpen, setCreateOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState("")
  const [selected, setSelected] = useState<TokenAbility[]>([])
  const [fullAccess, setFullAccess] = useState(true)
  const [expiresAt, setExpiresAt] = useState("")
  const [created, setCreated] = useState<CreatedToken | null>(null)
  const [copied, setCopied] = useState(false)
  const [revokeTarget, setRevokeTarget] = useState<TokenRow | null>(null)

  function toggleAbility(a: TokenAbility) {
    setSelected((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]))
  }

  function resetForm() {
    setName("")
    setSelected([])
    setFullAccess(true)
    setExpiresAt("")
  }

  async function submit() {
    setSaving(true)
    const abilities = fullAccess ? [] : selected
    const res = await fetch("/api/app/api-tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Expiry is a calendar day in the UI; it expires at the end of that day.
      body: JSON.stringify({
        name,
        abilities,
        expires_at: expiresAt ? `${expiresAt}T23:59:59` : undefined,
      }),
    })
    setSaving(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      const firstError = b?.errors ? Object.values(b.errors as Record<string, string[]>).flat()[0] : null
      toast.error(firstError || b?.message || t("api.create_token_failed"))
      return
    }
    const token: CreatedToken = await res.json()
    setCreateOpen(false)
    resetForm()
    setCreated(token)
    router.refresh()
  }

  async function revoke() {
    if (!revokeTarget) return
    const res = await fetch(`/api/app/api-tokens/${revokeTarget.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("api.token_revoked"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("api.revoke_failed"))
    }
    setRevokeTarget(null)
  }

  function copyToken() {
    if (!created) return
    navigator.clipboard.writeText(created.token)
    setCopied(true)
    toast.success(t("api.token_copied"))
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("api.tokens_title")}
        description={t("api.tokens_subtitle")}
      >
        <Button
          onClick={() => {
            resetForm()
            setCreateOpen(true)
          }}
        >
          <Plus className="mr-2 h-4 w-4" /> {t("api.create_token")}
        </Button>
      </PageHeader>

      <PageOverview feature="api-tokens" />

      <div className="bg-muted/40 flex flex-col gap-2 rounded-lg border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
        <span className="text-muted-foreground">
          {t("api.base_url")}: <code className="text-foreground font-mono">{baseUrl}</code>
        </span>
        <a href="/app/api-docs" className="text-brand text-xs hover:underline">
          {t("api.view_docs")} →
        </a>
      </div>

      {tokens.length === 0 ? (
        <EmptyState
          icon={Key}
          title={t("api.no_tokens")}
          description={t("api.no_tokens_description")}
          action={
            <Button
              onClick={() => {
                resetForm()
                setCreateOpen(true)
              }}
            >
              <Plus className="mr-2 h-4 w-4" /> {t("api.create_token")}
            </Button>
          }
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("api.col_name")}</TableHead>
                <TableHead>{t("api.col_scopes")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("api.col_last_used")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("api.col_expires")}</TableHead>
                <TableHead className="hidden lg:table-cell">{t("api.col_created")}</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {tokens.map((tk) => (
                <TableRow key={tk.id}>
                  <TableCell className="font-medium">{tk.name}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {tk.abilities.slice(0, 3).map((a) => (
                        <AbilityBadge key={a} ability={a} />
                      ))}
                      {tk.abilities.length > 3 && (
                        <span className="text-muted-foreground text-xs">
                          +{tk.abilities.length - 3}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden text-sm md:table-cell">
                    {tk.last_used_at ? format(new Date(tk.last_used_at), "MMM d, yyyy") : t("api.never")}
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden text-sm md:table-cell">
                    {tk.expires_at ? (
                      <span className={isExpired(tk.expires_at) ? "text-destructive" : undefined}>
                        {format(new Date(tk.expires_at), "MMM d, yyyy")}
                        {isExpired(tk.expires_at) && ` (${t("api.expired")})`}
                      </span>
                    ) : (
                      t("api.never")
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden text-sm lg:table-cell">
                    {format(new Date(tk.created_at), "MMM d, yyyy")}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive h-8 w-8"
                      onClick={() => setRevokeTarget(tk)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("api.create_token")}</DialogTitle>
            <DialogDescription>
              {t("api.create_token_description")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t("api.token_name_label")}</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("api.token_name_placeholder")}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("api.permissions_label")}</Label>
              <label className="flex cursor-pointer items-center gap-2">
                <Checkbox
                  checked={fullAccess}
                  onCheckedChange={(v) => setFullAccess(Boolean(v))}
                />
                <span className="text-sm font-medium">{t("api.full_access")}</span>
              </label>
              {!fullAccess && (
                <div className="divide-y rounded-lg border">
                  {TOKEN_ABILITIES.map((a) => (
                    <label
                      key={a}
                      className="hover:bg-muted/50 flex cursor-pointer items-center gap-3 px-3 py-2.5"
                    >
                      <Checkbox
                        checked={selected.includes(a)}
                        onCheckedChange={() => toggleAbility(a)}
                      />
                      <div className="min-w-0 flex-1">
                        <code className="text-brand text-xs">{a}</code>
                        <p className="text-muted-foreground mt-0.5 text-xs">
                          {t(`api.scope_${a.replace(":", "_")}`)}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="token-expires">{t("api.expires_at_label")}</Label>
              <Input
                id="token-expires"
                type="date"
                value={expiresAt}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
              <p className="text-muted-foreground text-xs">{t("api.expires_hint")}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={submit} disabled={saving || !name.trim()}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("api.create_token")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reveal-once dialog */}
      <Dialog open={!!created} onOpenChange={(v) => !v && setCreated(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("api.token_created")}</DialogTitle>
            <DialogDescription className="text-amber-700 dark:text-amber-400">
              {t("api.copy_token_warning")}
            </DialogDescription>
          </DialogHeader>
          <div className="bg-muted flex items-center gap-2 rounded-lg p-3">
            <code className="flex-1 break-all font-mono text-xs">{created?.token}</code>
            <Button variant="outline" size="icon" className="shrink-0" onClick={copyToken}>
              {copied ? (
                <Check className="h-4 w-4 text-green-700 dark:text-green-400" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
          </div>
          {created?.expires_at && (
            <p className="text-muted-foreground text-xs">
              {t("api.expires_on", { date: format(new Date(created.expires_at), "MMM d, yyyy") })}
            </p>
          )}
          {created && created.abilities.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-muted-foreground text-xs">{t("api.scopes_label")}</p>
              <div className="flex flex-wrap gap-1">
                {created.abilities.map((a) => (
                  <AbilityBadge key={a} ability={a} />
                ))}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setCreated(null)}>{t("ui.done")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!revokeTarget} onOpenChange={(v) => !v && setRevokeTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("api.revoke_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("api.revoke_description", { name: revokeTarget?.name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={revoke}>{t("api.revoke")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
