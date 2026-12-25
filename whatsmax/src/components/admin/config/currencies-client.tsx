"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Plus, Coins, Loader2, Pencil, Trash2, Star, MoreHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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

export interface CurrencyRow {
  code: string
  symbol: string
  decimals: number
  exchange_rate: number
  is_default: boolean
  enabled: boolean
}

type FormState = {
  code: string
  symbol: string
  decimals: number
  exchange_rate: number
  is_default: boolean
  enabled: boolean
}

const emptyForm: FormState = {
  code: "",
  symbol: "",
  decimals: 2,
  exchange_rate: 1,
  is_default: false,
  enabled: true,
}

export function CurrenciesClient({ currencies }: { currencies: CurrencyRow[] }) {
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<CurrencyRow | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<CurrencyRow | null>(null)

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setDialogOpen(true)
  }
  function openEdit(row: CurrencyRow) {
    setEditing(row)
    setForm({ ...row })
    setDialogOpen(true)
  }

  async function save() {
    setSaving(true)
    const url = editing ? `/api/admin/currencies/${editing.code}` : "/api/admin/currencies"
    const payload = editing
      ? {
          symbol: form.symbol,
          decimals: form.decimals,
          exchange_rate: form.exchange_rate,
          is_default: form.is_default,
          enabled: form.enabled,
        }
      : { ...form }
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    setSaving(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not save currency.")
      return
    }
    toast.success(editing ? "Currency updated." : "Currency added.")
    setDialogOpen(false)
    router.refresh()
  }

  async function setDefault(row: CurrencyRow) {
    const res = await fetch(`/api/admin/currencies/${row.code}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_default: true }),
    })
    if (res.ok) {
      toast.success(`${row.code} is now the default currency.`)
      router.refresh()
    } else {
      toast.error("Could not set default.")
    }
  }

  async function toggleEnabled(row: CurrencyRow, enabled: boolean) {
    const res = await fetch(`/api/admin/currencies/${row.code}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    })
    if (res.ok) router.refresh()
    else toast.error("Could not update currency.")
  }

  async function remove() {
    if (!deleteTarget) return
    const res = await fetch(`/api/admin/currencies/${deleteTarget.code}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Currency removed.")
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || "Could not delete currency.")
    }
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Currencies" description="Manage the currencies and exchange rates used for billing.">
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> Add currency
        </Button>
      </PageHeader>

      <PageOverview feature="admin-currencies" />

      {currencies.length === 0 ? (
        <EmptyState
          icon={Coins}
          title="No currencies configured"
          description="Add a currency to use it for pricing and billing."
          action={
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" /> Add currency
            </Button>
          }
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Symbol</TableHead>
                <TableHead>Decimals</TableHead>
                <TableHead>Exchange rate</TableHead>
                <TableHead>Enabled</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {currencies.map((row) => (
                <TableRow key={row.code}>
                  <TableCell>
                    <div className="flex items-center gap-2 font-medium">
                      {row.code}
                      {row.is_default && <Badge variant="default">Default</Badge>}
                    </div>
                  </TableCell>
                  <TableCell>{row.symbol}</TableCell>
                  <TableCell>{row.decimals}</TableCell>
                  <TableCell className="font-mono text-sm">{row.exchange_rate}</TableCell>
                  <TableCell>
                    <Switch
                      checked={row.enabled}
                      onCheckedChange={(v) => toggleEnabled(row, v)}
                      aria-label="Toggle enabled"
                    />
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openEdit(row)}>
                          <Pencil className="mr-2 h-4 w-4" /> Edit
                        </DropdownMenuItem>
                        {!row.is_default && (
                          <DropdownMenuItem onClick={() => setDefault(row)}>
                            <Star className="mr-2 h-4 w-4" /> Set as default
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          className="text-destructive"
                          disabled={row.is_default}
                          onClick={() => setDeleteTarget(row)}
                        >
                          <Trash2 className="mr-2 h-4 w-4" /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit currency" : "Add currency"}</DialogTitle>
            <DialogDescription>Exchange rate is relative to the default currency.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Code</Label>
                <Input
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                  placeholder="USD"
                  disabled={!!editing}
                />
              </div>
              <div className="space-y-2">
                <Label>Symbol</Label>
                <Input
                  value={form.symbol}
                  onChange={(e) => setForm((f) => ({ ...f, symbol: e.target.value }))}
                  placeholder="$"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Decimals</Label>
                <Input
                  type="number"
                  min={0}
                  max={6}
                  value={form.decimals}
                  onChange={(e) => setForm((f) => ({ ...f, decimals: Number(e.target.value) || 0 }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Exchange rate</Label>
                <Input
                  type="number"
                  step="0.00000001"
                  min={0}
                  value={form.exchange_rate}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, exchange_rate: Number(e.target.value) || 0 }))
                  }
                />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="cur-enabled">Enabled</Label>
              <Switch
                id="cur-enabled"
                checked={form.enabled}
                onCheckedChange={(v) => setForm((f) => ({ ...f, enabled: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="cur-default">Set as default</Label>
              <Switch
                id="cur-default"
                checked={form.is_default}
                onCheckedChange={(v) => setForm((f) => ({ ...f, is_default: v }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={save}
              disabled={saving || !form.symbol.trim() || (!editing && !form.code.trim())}
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete currency?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.code} will be removed and can no longer be used for billing.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
