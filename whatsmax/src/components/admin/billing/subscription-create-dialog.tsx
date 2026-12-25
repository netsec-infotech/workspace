"use client"

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Loader2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/**
 * Manually create a subscription (gateway "manual"). Ports SubscriptionController::store,
 * with the debounced user picker backed by /api/admin/subscriptions/user-search.
 */

interface PlanOption {
  id: number
  name: string
}
interface UserHit {
  id: number
  name: string
  email: string
}

export function SubscriptionCreateDialog({
  plans,
  open,
  onOpenChange,
  onCreated,
}: {
  plans: PlanOption[]
  open: boolean
  onOpenChange: (v: boolean) => void
  onCreated?: () => void
}) {
  const [userQuery, setUserQuery] = useState("")
  const [userHits, setUserHits] = useState<UserHit[]>([])
  const [selectedUser, setSelectedUser] = useState<UserHit | null>(null)
  const [planId, setPlanId] = useState<string>("")
  const [billingCycle, setBillingCycle] = useState<"month" | "year">("month")
  const [status, setStatus] = useState<"active" | "trialing">("active")
  const [trialEndsAt, setTrialEndsAt] = useState("")
  const [saving, setSaving] = useState(false)
  const [searching, setSearching] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  // Reset the form as the dialog closes — an event handler instead of an effect,
  // so no setState runs synchronously in an effect body.
  const reset = () => {
    setUserQuery("")
    setUserHits([])
    setSelectedUser(null)
    setPlanId("")
    setBillingCycle("month")
    setStatus("active")
    setTrialEndsAt("")
  }
  const handleOpenChange = (v: boolean) => {
    if (!v) reset()
    onOpenChange(v)
  }

  // Debounced user search. All setState runs inside the timer callback (never
  // synchronously in the effect body) to satisfy react-hooks/set-state-in-effect.
  useEffect(() => {
    const q = userQuery.trim()
    if (selectedUser || q.length < 2) {
      const clear = setTimeout(() => setUserHits([]), 0)
      return () => clearTimeout(clear)
    }
    const timer = setTimeout(async () => {
      setSearching(true)
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      try {
        const res = await fetch(
          `/api/admin/subscriptions/user-search?q=${encodeURIComponent(q)}`,
          { signal: ctrl.signal }
        )
        if (res.ok) {
          const j = (await res.json()) as { users: UserHit[] }
          setUserHits(j.users ?? [])
        }
      } catch {
        /* aborted */
      } finally {
        setSearching(false)
      }
    }, 220)
    return () => clearTimeout(timer)
  }, [userQuery, selectedUser])

  const submit = async () => {
    if (!selectedUser) return toast.error("Select a user.")
    if (!planId) return toast.error("Select a plan.")
    if (status === "trialing" && !trialEndsAt) return toast.error("Set a trial end date.")

    setSaving(true)
    try {
      const res = await fetch("/api/admin/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: selectedUser.id,
          plan_id: Number(planId),
          billing_cycle: billingCycle,
          status,
          trial_ends_at: status === "trialing" ? trialEndsAt : null,
        }),
      })
      const j = (await res.json().catch(() => ({}))) as { message?: string }
      if (!res.ok) throw new Error(j.message ?? "Failed to create subscription.")
      toast.success("Subscription created.")
      onCreated?.()
      handleOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create subscription.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create subscription</DialogTitle>
          <DialogDescription>
            Manually grant a plan (gateway &ldquo;manual&rdquo;) — for comped or offline-paid
            customers. This ends any subscription currently granting the user access.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1">
            <Label>User</Label>
            {selectedUser ? (
              <div className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                <span>
                  {selectedUser.name}{" "}
                  <span className="text-muted-foreground">({selectedUser.email})</span>
                </span>
                <Button variant="ghost" size="sm" onClick={() => setSelectedUser(null)}>
                  Change
                </Button>
              </div>
            ) : (
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  placeholder="Search by name or email…"
                  className="pl-8"
                />
                {searching && (
                  <Loader2 className="absolute right-2 top-2.5 h-4 w-4 animate-spin text-muted-foreground" />
                )}
                {userHits.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full rounded-md border bg-popover shadow-md">
                    {userHits.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          setSelectedUser(u)
                          setUserHits([])
                        }}
                        className="block w-full px-3 py-2 text-left text-sm hover:bg-accent"
                      >
                        {u.name} <span className="text-muted-foreground">({u.email})</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>Plan</Label>
              <Select value={planId} onValueChange={setPlanId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select plan" />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Billing cycle</Label>
              <Select value={billingCycle} onValueChange={(v) => setBillingCycle(v as "month" | "year")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="month">Monthly</SelectItem>
                  <SelectItem value="year">Yearly</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as "active" | "trialing")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="trialing">Trialing</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {status === "trialing" && (
              <div className="space-y-1">
                <Label>Trial ends</Label>
                <Input
                  type="date"
                  value={trialEndsAt}
                  onChange={(e) => setTrialEndsAt(e.target.value)}
                />
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
