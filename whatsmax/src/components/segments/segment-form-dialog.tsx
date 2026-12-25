"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Plus, Trash2 } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import { useTranslation } from "react-i18next"

const FIELDS = [
  "phone_e164",
  "email",
  "first_name",
  "last_name",
  "country",
  "language",
  "source",
  "opt_in_whatsapp",
  "opt_in_sms",
  "opt_in_email",
  "created_at",
  "last_seen_at",
] as const

const OPERATORS: { value: string; label: string }[] = [
  { value: "=", label: "contacts_page.seg_op_eq" },
  { value: "!=", label: "contacts_page.seg_op_neq" },
  { value: "like", label: "contacts_page.seg_op_contains" },
  { value: "not_like", label: "contacts_page.seg_op_not_contains" },
  { value: "<", label: "contacts_page.seg_op_lt" },
  { value: ">", label: "contacts_page.seg_op_gt" },
  { value: "<=", label: "contacts_page.seg_op_lte" },
  { value: ">=", label: "contacts_page.seg_op_gte" },
  { value: "is_null", label: "contacts_page.seg_op_is_empty" },
  { value: "is_not_null", label: "contacts_page.seg_op_is_not_empty" },
]

interface Condition {
  field: string
  operator: string
  value: string
}

const BOOL_FIELDS = new Set(["opt_in_whatsapp", "opt_in_sms", "opt_in_email"])
const DATE_FIELDS = new Set(["created_at", "last_seen_at"])

/** Operators that make sense for the field type (the API rejects the rest with a 422). */
function operatorsFor(field: string) {
  if (BOOL_FIELDS.has(field)) return OPERATORS.filter((o) => ["=", "!="].includes(o.value))
  if (DATE_FIELDS.has(field)) return OPERATORS.filter((o) => !["like", "not_like"].includes(o.value))
  return OPERATORS
}

export interface SegmentLike {
  id: number
  name: string
  type: string
  rules_json: { combinator?: "AND" | "OR"; conditions?: Condition[] } | null
}

export function SegmentFormDialog({
  open,
  onOpenChange,
  segment,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  segment?: SegmentLike | null
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const editing = Boolean(segment)
  const [loading, setLoading] = useState(false)
  const [name, setName] = useState("")
  const [type, setType] = useState<"static" | "dynamic">("static")
  const [combinator, setCombinator] = useState<"AND" | "OR">("AND")
  const [conditions, setConditions] = useState<Condition[]>([])

  // Re-seed the form whenever the dialog opens for a (different) segment —
  // "adjust state when a prop changes" during render, no effect needed.
  const seedKey = open ? String(segment?.id ?? "new") : null
  const [prevSeedKey, setPrevSeedKey] = useState<string | null>(null)
  if (seedKey !== prevSeedKey) {
    setPrevSeedKey(seedKey)
    if (seedKey) {
      setName(segment?.name ?? "")
      setType((segment?.type as "static" | "dynamic") ?? "static")
      setCombinator(segment?.rules_json?.combinator ?? "AND")
      setConditions(
        segment?.rules_json?.conditions?.map((c) => ({
          field: c.field,
          operator: c.operator,
          value: String(c.value ?? ""),
        })) ?? []
      )
    }
  }

  function addCondition() {
    setConditions((c) => [...c, { field: "first_name", operator: "like", value: "" }])
  }
  function updateCondition(i: number, patch: Partial<Condition>) {
    setConditions((c) => c.map((cond, idx) => (idx === i ? { ...cond, ...patch } : cond)))
  }
  function removeCondition(i: number) {
    setConditions((c) => c.filter((_, idx) => idx !== i))
  }

  async function save() {
    if (!name.trim()) {
      toast.error(t("contacts_page.seg_name_required"))
      return
    }
    setLoading(true)
    const body = {
      name: name.trim(),
      type,
      rules_json:
        type === "dynamic"
          ? {
              combinator,
              conditions: conditions.map((c) => ({
                field: c.field,
                operator: c.operator,
                value: ["is_null", "is_not_null"].includes(c.operator) ? null : c.value,
              })),
            }
          : null,
    }
    const url = editing ? `/api/app/segments/${segment!.id}` : "/api/app/segments"
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    setLoading(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("contacts_page.seg_toast_save_failed"))
      return
    }
    toast.success(editing ? t("contacts_page.seg_toast_updated") : t("contacts_page.seg_toast_created"))
    onOpenChange(false)
    router.refresh()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? t("contacts_page.seg_edit") : t("contacts_page.seg_new")}</DialogTitle>
          <DialogDescription>
            {t("contacts_page.seg_dialog_desc")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{t("common.name")}</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("contacts_page.seg_name_placeholder")} />
          </div>

          <div className="space-y-2">
            <Label>{t("contacts_page.seg_col_type")}</Label>
            <Select value={type} onValueChange={(v) => setType(v as "static" | "dynamic")} disabled={editing}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="static">{t("contacts_page.seg_type_static_desc")}</SelectItem>
                <SelectItem value="dynamic">{t("contacts_page.seg_type_dynamic_desc")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {type === "dynamic" && (
            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center gap-2">
                <span className="text-sm">{t("contacts_page.seg_match")}</span>
                <Select value={combinator} onValueChange={(v) => setCombinator(v as "AND" | "OR")}>
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AND">{t("contacts_page.seg_all")}</SelectItem>
                    <SelectItem value="OR">{t("contacts_page.seg_any")}</SelectItem>
                  </SelectContent>
                </Select>
                <span className="text-sm">{t("contacts_page.seg_of_conditions")}</span>
              </div>

              {conditions.map((c, i) => {
                const noValue = ["is_null", "is_not_null"].includes(c.operator)
                return (
                  <div key={i} className="flex items-center gap-2">
                    <Select
                      value={c.field}
                      onValueChange={(v) => {
                        const allowed = operatorsFor(v).map((o) => o.value)
                        updateCondition(i, {
                          field: v,
                          operator: allowed.includes(c.operator) ? c.operator : allowed[0],
                          value: BOOL_FIELDS.has(v) ? "true" : DATE_FIELDS.has(v) ? "" : c.value,
                        })
                      }}
                    >
                      <SelectTrigger className="w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FIELDS.map((f) => (
                          <SelectItem key={f} value={f}>
                            {f}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={c.operator} onValueChange={(v) => updateCondition(i, { operator: v })}>
                      <SelectTrigger className="w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {operatorsFor(c.field).map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {t(o.label)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {BOOL_FIELDS.has(c.field) && !noValue ? (
                      <Select value={c.value === "false" ? "false" : "true"} onValueChange={(v) => updateCondition(i, { value: v })}>
                        <SelectTrigger className="flex-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="true">{t("common.yes")}</SelectItem>
                          <SelectItem value="false">{t("common.no")}</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        className="flex-1"
                        type={DATE_FIELDS.has(c.field) && !noValue ? "date" : "text"}
                        placeholder={t("contacts_page.seg_rule_value")}
                        disabled={noValue}
                        value={noValue ? "" : c.value}
                        onChange={(e) => updateCondition(i, { value: e.target.value })}
                      />
                    )}
                    <Button variant="ghost" size="icon" onClick={() => removeCondition(i)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )
              })}

              <Button variant="outline" size="sm" onClick={addCondition}>
                <Plus className="mr-2 h-4 w-4" /> {t("contacts_page.seg_add_condition_btn")}
              </Button>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button onClick={save} disabled={loading}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {editing ? t("contacts_page.save_changes") : t("contacts_page.seg_create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
