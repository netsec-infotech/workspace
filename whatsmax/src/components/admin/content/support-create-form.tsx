"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowLeft, Check, ChevronsUpDown, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent } from "@/components/ui/card"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { PageHeader } from "@/components/page-header"
import { cn } from "@/lib/utils"

export interface CustomerOption {
  id: number
  name: string
  email: string
}

const PRIORITIES = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
]

/**
 * Open a ticket on behalf of a customer — port of Pages/Admin/Support/Create.jsx.
 * Picking a customer locks name/email to their account (the API re-reads them
 * from the database); leaving it empty lets staff log a ticket for a walk-in.
 */
export function SupportCreateForm({ customers }: { customers: CustomerOption[] }) {
  const router = useRouter()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [customerId, setCustomerId] = useState<number | null>(null)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [subject, setSubject] = useState("")
  const [message, setMessage] = useState("")
  const [priority, setPriority] = useState("normal")
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const selected = useMemo(() => customers.find((c) => c.id === customerId) ?? null, [customers, customerId])

  function pickCustomer(id: number | null) {
    setCustomerId(id)
    const c = customers.find((x) => x.id === id)
    if (c) {
      setName(c.name)
      setEmail(c.email)
    }
    setPickerOpen(false)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      const res = await fetch("/api/admin/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: customerId, name, email, subject, message, priority }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        const fieldErrors = (body?.errors ?? {}) as Record<string, string[]>
        setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [k, v[0]])))
        toast.error(body?.message || "Could not create the ticket.")
        return
      }
      toast.success("Ticket created.")
      router.push(body.redirect || `/admin/support/${body.id}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="New support ticket" description="Open a ticket on behalf of a customer.">
        <Button variant="outline" asChild>
          <Link href="/admin/support">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to tickets
          </Link>
        </Button>
      </PageHeader>

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={submit} className="max-w-2xl space-y-5">
            <div className="space-y-2">
              <Label>Customer</Label>
              <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={pickerOpen}
                    className="w-full justify-between font-normal"
                  >
                    {selected ? (
                      <span className="truncate">
                        {selected.name} <span className="text-muted-foreground">({selected.email})</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">No linked customer (walk-in)</span>
                    )}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search customers by name or email…" />
                    <CommandList>
                      <CommandEmpty>No customer found.</CommandEmpty>
                      <CommandGroup>
                        <CommandItem value="__none" onSelect={() => pickCustomer(null)}>
                          <Check className={cn("mr-2 h-4 w-4", customerId === null ? "opacity-100" : "opacity-0")} />
                          No linked customer
                        </CommandItem>
                        {customers.map((c) => (
                          <CommandItem
                            key={c.id}
                            value={`${c.name} ${c.email}`}
                            onSelect={() => pickCustomer(c.id)}
                          >
                            <Check className={cn("mr-2 h-4 w-4", customerId === c.id ? "opacity-100" : "opacity-0")} />
                            <span className="truncate">
                              {c.name} <span className="text-muted-foreground">({c.email})</span>
                            </span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <p className="text-muted-foreground text-xs">
                Linking a customer fills their name and email and shows the ticket in their account.
              </p>
              {errors.user_id && <p className="text-destructive text-xs">{errors.user_id}</p>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ticket-name">Name</Label>
                <Input
                  id="ticket-name"
                  value={name}
                  maxLength={255}
                  required
                  readOnly={Boolean(selected)}
                  onChange={(e) => setName(e.target.value)}
                />
                {errors.name && <p className="text-destructive text-xs">{errors.name}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="ticket-email">Email</Label>
                <Input
                  id="ticket-email"
                  type="email"
                  value={email}
                  maxLength={255}
                  required
                  readOnly={Boolean(selected)}
                  onChange={(e) => setEmail(e.target.value)}
                />
                {errors.email && <p className="text-destructive text-xs">{errors.email}</p>}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
              <div className="space-y-2">
                <Label htmlFor="ticket-subject">Subject</Label>
                <Input
                  id="ticket-subject"
                  value={subject}
                  maxLength={255}
                  required
                  onChange={(e) => setSubject(e.target.value)}
                />
                {errors.subject && <p className="text-destructive text-xs">{errors.subject}</p>}
              </div>
              <div className="space-y-2">
                <Label>Priority</Label>
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ticket-message">Message</Label>
              <Textarea
                id="ticket-message"
                rows={8}
                value={message}
                maxLength={10000}
                required
                onChange={(e) => setMessage(e.target.value)}
              />
              {errors.message && <p className="text-destructive text-xs">{errors.message}</p>}
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" asChild>
                <Link href="/admin/support">Cancel</Link>
              </Button>
              <Button type="submit" disabled={saving || !name || !email || !subject || !message}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create ticket
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
