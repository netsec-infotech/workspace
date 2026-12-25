"use client"

import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { ScoringPayload } from "./pipeline-types"

/** Label keys per scoring rule — ScoringModal.jsx resolves leads.rule_<rule>. */
const RULE_LABEL_KEYS: Record<string, string> = {
  has_phone: "leads.rule_has_phone",
  rating: "leads.rule_rating",
  review_volume: "leads.rule_review_volume",
  has_website: "leads.rule_has_website",
}

/**
 * Tunes the qualification formula. Weights are shown as sliders with a live total
 * so a tenant can see the shape of their formula; the backend rescales anyway, so
 * a total other than 100 is a hint, not an error.
 */
export function ScoringModal({
  open,
  scoring,
  onClose,
  onSaved,
}: {
  open: boolean
  scoring: ScoringPayload
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const [weights, setWeights] = useState<Record<string, number>>({ ...scoring.weights })
  const [thresholds, setThresholds] = useState({ ...scoring.thresholds })
  const [busy, setBusy] = useState(false)

  const total = scoring.rules.reduce((sum, r) => sum + Number(weights[r] ?? 0), 0)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await fetch("/api/app/leads/pipeline/scoring", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weights, thresholds }),
    })
    setBusy(false)
    if (res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.success(b?.message || t("leads.scoring_saved"))
      onSaved()
      onClose()
    } else {
      const b = await res.json().catch(() => ({}))
      const firstError = b?.errors ? Object.values(b.errors)[0] : null
      toast.error(
        (Array.isArray(firstError) ? firstError[0] : firstError) ||
          b?.message ||
          t("leads.scoring_save_failed")
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{t("leads.scoring_title")}</DialogTitle>
            <DialogDescription>
              {t("leads.scoring_subtitle")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {scoring.rules.map((rule) => (
              <div key={rule}>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={`weight-${rule}`}>
                    {RULE_LABEL_KEYS[rule] ? t(RULE_LABEL_KEYS[rule]) : rule}
                  </Label>
                  <span className="text-muted-foreground text-xs font-medium tabular-nums">
                    {weights[rule] ?? 0}
                  </span>
                </div>
                <Slider
                  id={`weight-${rule}`}
                  className="mt-2"
                  min={0}
                  max={100}
                  step={1}
                  value={[weights[rule] ?? 0]}
                  onValueChange={([v]) => setWeights((w) => ({ ...w, [rule]: v }))}
                />
              </div>
            ))}

            <p className="text-muted-foreground text-xs">
              {total === 100
                ? t("leads.weights_total_ok")
                : t("leads.weights_total_rescaled", { total })}
            </p>

            <div className="grid grid-cols-2 gap-4 border-t pt-4">
              <div className="space-y-2">
                <Label htmlFor="threshold-hot">{t("leads.threshold_hot")}</Label>
                <Input
                  id="threshold-hot"
                  type="number"
                  min={1}
                  max={100}
                  value={thresholds.hot}
                  onChange={(e) =>
                    setThresholds((prev) => ({ ...prev, hot: Number(e.target.value) }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="threshold-warm">{t("leads.threshold_warm")}</Label>
                <Input
                  id="threshold-warm"
                  type="number"
                  min={0}
                  max={100}
                  value={thresholds.warm}
                  onChange={(e) =>
                    setThresholds((prev) => ({ ...prev, warm: Number(e.target.value) }))
                  }
                />
              </div>
            </div>
            <p className="text-muted-foreground text-xs">
              {t("leads.thresholds_hint")}
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={busy}>
              {t("leads.save_and_rescore")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
