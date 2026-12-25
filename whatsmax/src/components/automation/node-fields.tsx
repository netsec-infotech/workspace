"use client"

import { createContext, useContext } from "react"
import { useTranslation } from "react-i18next"
import { AlertTriangle, Plus, Trash2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { MediaUpload } from "./media-upload"
import {
  CHANNELS,
  CONDITION_FIELDS,
  CONDITION_OPERATORS,
  MEDIA_TYPES,
  UPDATE_FIELDS,
  resolveNodeType,
} from "./node-defs"

/**
 * Per-node configuration fields — the port of the FIELD_COMPONENTS map in
 * resources/js/Pages/Automation/Builder.jsx. Each component edits the node's
 * `config` object, whose keys are exactly what the matching executor in
 * modules/automation/services/node-executors.ts reads.
 */

export interface BuilderResources {
  templates: { name: string; language: string; status: string; components: unknown }[]
  campaigns: { id: number; name: string }[]
  chatbots: { id: number; name: string }[]
  subflows: { uuid: string; name: string; status: string }[]
  agents: { id: number; name: string | null }[]
  stores: { id: number; platform: string; name: string | null }[]
  integrations: { google: boolean }
}

export const EMPTY_RESOURCES: BuilderResources = {
  templates: [],
  campaigns: [],
  chatbots: [],
  subflows: [],
  agents: [],
  stores: [],
  integrations: { google: false },
}

const ResourcesContext = createContext<BuilderResources>(EMPTY_RESOURCES)

export function ResourcesProvider({
  value,
  children,
}: {
  value: BuilderResources
  children: React.ReactNode
}) {
  return <ResourcesContext.Provider value={value}>{children}</ResourcesContext.Provider>
}

export function useResources(): BuilderResources {
  return useContext(ResourcesContext)
}

type Data = Record<string, unknown>
type Setter = (key: string, value: unknown) => void

interface FieldProps {
  d: Data
  set: Setter
}

/** Sentinel for "no selection" — Radix Select forbids an empty string value. */
const NONE = "__none__"

const str = (v: unknown, fallback = "") => (v == null || v === "" ? fallback : String(v))

/** Token examples passed to the `{{token}}` placeholders (same as Builder.jsx). */
const CONTACT_NAME_TOKEN = "{{contact.name}}"

/* ─── Layout helpers ─────────────────────────────────────────── */

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold">{label}</Label>
      {hint && <p className="text-muted-foreground text-[11px] leading-snug">{hint}</p>}
      {children}
    </div>
  )
}

function Row({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-2">{children}</div>
}

function CheckField({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: unknown
  onChange: (v: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs">
      <Checkbox checked={Boolean(checked)} onCheckedChange={(v) => onChange(v === true)} />
      {label}
    </label>
  )
}

function Note({
  tone = "info",
  children,
}: {
  tone?: "info" | "warn" | "hint"
  children: React.ReactNode
}) {
  const cls =
    tone === "warn"
      ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-900/20 dark:text-amber-300"
      : tone === "hint"
        ? "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-900 dark:bg-orange-900/20 dark:text-orange-300"
        : "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-900/20 dark:text-blue-300"
  return (
    <div className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px] ${cls}`}>
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{children}</span>
    </div>
  )
}

function Muted({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground text-xs">{children}</p>
}

function Pick({
  value,
  onChange,
  placeholder,
  options,
  emptyLabel,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  options: { value: string; label: string }[]
  /** When set, adds a leading "clear" option carrying an empty value. */
  emptyLabel?: string
}) {
  return (
    <Select
      value={value === "" ? NONE : value}
      onValueChange={(v) => onChange(v === NONE ? "" : v)}
    >
      <SelectTrigger className="text-xs">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {emptyLabel && <SelectItem value={NONE}>{emptyLabel}</SelectItem>}
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Resolve a `{ value, labelKey }` option list into `{ value, label }` for Pick. */
function useOptions(
  t: (key: string) => string,
  list: { value: string; labelKey: string }[]
): { value: string; label: string }[] {
  return list.map((o) => ({ value: o.value, label: t(o.labelKey) }))
}

/** Channel picker + the Messenger/Instagram "existing thread only" caveat. */
function ChannelSelect({ d, set, imageOnlyHint = false }: FieldProps & { imageOnlyHint?: boolean }) {
  const { t } = useTranslation()
  const ch = str(d.channel, "whatsapp")
  return (
    <>
      <Field label={t("automation.field_channel")}>
        <Pick value={ch} onChange={(v) => set("channel", v || "whatsapp")} options={CHANNELS} />
      </Field>
      {(ch === "messenger" || ch === "instagram") && (
        <Note>
          {imageOnlyHint
            ? t("automation.channel_meta_image_hint")
            : t("automation.channel_meta_hint")}
        </Note>
      )}
      {/* Telegram shares the "thread must exist" rule but not the image-only one. */}
      {ch === "telegram" && <Note>{t("automation.channel_telegram_hint")}</Note>}
    </>
  )
}

function GoogleWarning() {
  const { t } = useTranslation()
  const r = useResources()
  if (r.integrations.google) return null
  return <Note tone="warn">{t("automation.google_not_configured")}</Note>
}

/* ─── SEND ───────────────────────────────────────────────────── */

function WhatsAppFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <>
      <Field label={t("automation.field_message_body_required")}>
        <Textarea
          rows={4}
          value={str(d.body)}
          onChange={(e) => set("body", e.target.value)}
          placeholder={t("automation.placeholder_whatsapp_body", { token: CONTACT_NAME_TOKEN })}
        />
      </Field>
      <ChannelSelect d={d} set={set} />
    </>
  )
}

function SmsFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <Field label={t("automation.field_message_body_required")}>
      <Textarea
        rows={4}
        value={str(d.body)}
        onChange={(e) => set("body", e.target.value)}
        placeholder={t("automation.placeholder_sms_body", { token: CONTACT_NAME_TOKEN })}
      />
    </Field>
  )
}

function EmailFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <>
      <Field label={t("automation.field_subject_required")}>
        <Input
          value={str(d.subject)}
          onChange={(e) => set("subject", e.target.value)}
          placeholder={t("automation.placeholder_email_subject")}
        />
      </Field>
      <Field label={t("automation.field_from_name_optional")}>
        <Input
          value={str(d.from_name)}
          onChange={(e) => set("from_name", e.target.value)}
          placeholder={t("automation.placeholder_from_name")}
        />
      </Field>
      <Field label={t("automation.field_body_required")}>
        <Textarea
          rows={6}
          value={str(d.body)}
          onChange={(e) => set("body", e.target.value)}
          placeholder={t("automation.placeholder_email_body", { token: CONTACT_NAME_TOKEN })}
        />
      </Field>
    </>
  )
}

function templateBodyText(components: unknown): string {
  const list = Array.isArray(components) ? components : []
  const body = list.find(
    (c) => String((c as Record<string, unknown>)?.type ?? "").toUpperCase() === "BODY"
  ) as Record<string, unknown> | undefined
  return String(body?.text ?? "")
}

/** Highest {{n}} placeholder in the template body — how many variables to collect. */
function templateBodyVarCount(components: unknown): number {
  const matches = templateBodyText(components).match(/\{\{\s*(\d+)\s*\}\}/g) ?? []
  return matches.reduce((max, m) => Math.max(max, parseInt(m.replace(/\D/g, ""), 10) || 0), 0)
}

function TemplateFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const { templates } = useResources()
  const tpl =
    templates.find((x) => x.name === d.template_name && x.language === d.language) ??
    templates.find((x) => x.name === d.template_name)
  const varCount = tpl ? templateBodyVarCount(tpl.components) : 0
  const vars = Array.isArray(d.variables)
    ? (d.variables as unknown[]).map((v) => String(v ?? ""))
    : typeof d.variables === "string" && d.variables !== ""
      ? d.variables.split("\n")
      : []

  const onPick = (val: string) => {
    const [name, language] = val.split("||")
    set("template_name", name)
    set("language", language || "en")
    set("variables", []) // reset so positional indices match the new body
  }
  const setVar = (i: number, val: string) => {
    const next = Array.from({ length: varCount }, (_, idx) => vars[idx] ?? "")
    next[i] = val
    set("variables", next)
  }

  return (
    <>
      <Field label={t("automation.field_template_required")}>
        {templates.length ? (
          <Pick
            value={tpl ? `${tpl.name}||${tpl.language}` : ""}
            onChange={onPick}
            placeholder={t("automation.select_template")}
            options={templates.map((x) => ({
              value: `${x.name}||${x.language}`,
              label: `${x.name} (${x.language})${x.status !== "APPROVED" ? ` · ${x.status}` : ""}`,
            }))}
          />
        ) : (
          <Input
            value={str(d.template_name)}
            onChange={(e) => set("template_name", e.target.value)}
            placeholder="my_template_name"
          />
        )}
      </Field>

      {templates.length === 0 && (
        <Field label={t("automation.field_language")}>
          <Input
            value={str(d.language, "en")}
            onChange={(e) => set("language", e.target.value)}
            placeholder="en"
          />
        </Field>
      )}

      {tpl && tpl.status !== "APPROVED" && (
        <Note tone="warn">
          {t("automation.template_not_approved", { status: tpl.status.toLowerCase() })}
        </Note>
      )}

      {tpl && templateBodyText(tpl.components) !== "" && (
        <Field label={t("automation.template_preview")}>
          <div className="bg-muted text-muted-foreground whitespace-pre-wrap rounded-lg border px-2.5 py-2 text-xs">
            {templateBodyText(tpl.components)}
          </div>
        </Field>
      )}

      {varCount > 0 &&
        Array.from({ length: varCount }).map((_, i) => (
          <Field key={i} label={t("automation.template_var_n", { n: i + 1 })}>
            <Input
              value={vars[i] ?? ""}
              onChange={(e) => setVar(i, e.target.value)}
              placeholder={t("automation.template_var_placeholder", { n: i + 1 })}
            />
          </Field>
        ))}

      {!tpl && templates.length === 0 && (
        <Field label={t("automation.field_template_vars_optional")}>
          <Textarea
            rows={3}
            value={typeof d.variables === "string" ? d.variables : ""}
            onChange={(e) => set("variables", e.target.value)}
            placeholder={t("automation.placeholder_template_vars")}
          />
        </Field>
      )}
    </>
  )
}

function mediaAccept(type: unknown): string {
  switch (String(type ?? "image")) {
    case "video":
      return "video/*"
    case "audio":
      return "audio/*"
    case "document":
      return ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
    default:
      return "image/*"
  }
}

function MediaFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const mediaTypes = useOptions(t, MEDIA_TYPES)
  const type = str(d.media_type, "image")
  return (
    <>
      <Field label={t("automation.field_media_type")}>
        <Pick value={type} onChange={(v) => set("media_type", v || "image")} options={mediaTypes} />
      </Field>
      <Field label={t("automation.field_media_required")}>
        <MediaUpload
          value={str(d.link)}
          onChange={(url) => set("link", url)}
          accept={mediaAccept(type)}
        />
      </Field>
      {type !== "audio" && (
        <Field label={t("automation.field_caption_optional")}>
          <Textarea
            rows={2}
            value={str(d.caption)}
            onChange={(e) => set("caption", e.target.value)}
            placeholder={t("automation.placeholder_caption")}
          />
        </Field>
      )}
      {type === "document" && (
        <Field label={t("automation.field_filename_optional")}>
          <Input
            value={str(d.filename)}
            onChange={(e) => set("filename", e.target.value)}
            placeholder="invoice.pdf"
          />
        </Field>
      )}
      <ChannelSelect d={d} set={set} imageOnlyHint />
    </>
  )
}

interface SeqStep {
  kind?: string
  body?: string
  media_type?: string
  link?: string
  caption?: string
}

function SequenceFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const mediaTypes = useOptions(t, MEDIA_TYPES)
  const steps: SeqStep[] = Array.isArray(d.steps) ? (d.steps as SeqStep[]) : []
  const update = (i: number, patch: Partial<SeqStep>) =>
    set(
      "steps",
      steps.map((s, idx) => (idx === i ? { ...s, ...patch } : s))
    )
  const add = (kind: "text" | "media") =>
    set("steps", [
      ...steps,
      kind === "media" ? { kind: "media", media_type: "image", link: "", caption: "" } : { kind: "text", body: "" },
    ])
  const remove = (i: number) =>
    set(
      "steps",
      steps.filter((_, idx) => idx !== i)
    )

  return (
    <>
      <Muted>{t("automation.sequence_hint")}</Muted>
      {steps.map((s, i) => (
        <div key={i} className="space-y-2 rounded-lg border p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground text-[11px] font-bold">
              {t("automation.step_n", { n: i + 1 })}
            </span>
            <div className="flex items-center gap-1.5">
              <Pick
                value={s.kind === "media" ? "media" : "text"}
                onChange={(v) => update(i, { kind: v })}
                options={[
                  { value: "text", label: t("automation.step_text") },
                  { value: "media", label: t("automation.step_media") },
                ]}
              />
              <button
                type="button"
                onClick={() => remove(i)}
                className="text-red-700 dark:text-red-400 transition hover:text-red-700 dark:hover:text-red-400"
                title={t("automation.remove_step")}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {s.kind === "media" ? (
            <>
              <Pick
                value={s.media_type ?? "image"}
                onChange={(v) => update(i, { media_type: v })}
                options={mediaTypes}
              />
              <MediaUpload
                value={s.link ?? ""}
                onChange={(url) => update(i, { link: url })}
                accept={mediaAccept(s.media_type)}
              />
              <Input
                value={s.caption ?? ""}
                onChange={(e) => update(i, { caption: e.target.value })}
                placeholder={t("automation.placeholder_caption")}
              />
            </>
          ) : (
            <Textarea
              rows={2}
              value={s.body ?? ""}
              onChange={(e) => update(i, { body: e.target.value })}
              placeholder={t("automation.placeholder_whatsapp_body", { token: CONTACT_NAME_TOKEN })}
            />
          )}
        </div>
      ))}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => add("text")}
          className="text-muted-foreground hover:bg-muted flex flex-1 items-center justify-center gap-1 rounded-lg border border-dashed py-1.5 text-[11px] font-semibold transition"
        >
          <Plus className="h-3 w-3" /> {t("automation.step_text")}
        </button>
        <button
          type="button"
          onClick={() => add("media")}
          className="text-muted-foreground hover:bg-muted flex flex-1 items-center justify-center gap-1 rounded-lg border border-dashed py-1.5 text-[11px] font-semibold transition"
        >
          <Plus className="h-3 w-3" /> {t("automation.step_media")}
        </button>
      </div>
    </>
  )
}

function QuickRepliesFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const buttons = Array.isArray(d.buttons) ? (d.buttons as unknown[]).map((b) => String(b ?? "")) : []
  const setBtn = (i: number, val: string) => {
    const next = [0, 1, 2].map((idx) => buttons[idx] ?? "")
    next[i] = val
    set("buttons", next)
  }
  return (
    <>
      <Field label={t("automation.field_message_body_required")}>
        <Textarea
          rows={3}
          value={str(d.body)}
          onChange={(e) => set("body", e.target.value)}
          placeholder={t("automation.placeholder_quick_replies_body")}
        />
      </Field>
      {[0, 1, 2].map((i) => (
        <Field key={i} label={`${t("automation.field_button_n", { n: i + 1 })}${i === 0 ? " *" : ""}`}>
          <Input
            maxLength={20}
            value={buttons[i] ?? ""}
            onChange={(e) => setBtn(i, e.target.value)}
            placeholder={
              i === 0
                ? t("automation.placeholder_button_required")
                : t("automation.placeholder_button_optional")
            }
          />
        </Field>
      ))}
    </>
  )
}

function ListMessageFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <>
      <Field label={t("automation.field_message_body_required")}>
        <Textarea
          rows={3}
          value={str(d.body)}
          onChange={(e) => set("body", e.target.value)}
          placeholder={t("automation.placeholder_list_body")}
        />
      </Field>
      <Field label={t("automation.field_list_button")}>
        <Input
          maxLength={20}
          value={str(d.button_label)}
          onChange={(e) => set("button_label", e.target.value)}
          placeholder={t("automation.placeholder_list_button")}
        />
      </Field>
      <Field label={t("automation.field_section_title_optional")}>
        <Input
          maxLength={24}
          value={str(d.section_title)}
          onChange={(e) => set("section_title", e.target.value)}
          placeholder={t("automation.placeholder_section_title")}
        />
      </Field>
      <Field label={t("automation.field_list_rows_required")} hint={t("automation.placeholder_list_rows")}>
        <Textarea
          rows={4}
          value={str(d.rows)}
          onChange={(e) => set("rows", e.target.value)}
          placeholder={t("automation.placeholder_list_rows_example")}
        />
      </Field>
    </>
  )
}

/* ─── LISTEN ─────────────────────────────────────────────────── */

function AskQuestionFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const variable = str(d.variable, "answer")
  return (
    <>
      <Field label={t("automation.field_question_required")}>
        <Textarea
          rows={3}
          value={str(d.question)}
          onChange={(e) => set("question", e.target.value)}
          placeholder={t("automation.placeholder_question")}
        />
      </Field>
      <Field label={t("automation.field_save_to_var_required")}>
        <Input
          value={str(d.variable, "answer")}
          onChange={(e) => set("variable", e.target.value)}
          placeholder="answer"
        />
      </Field>
      <ChannelSelect d={d} set={set} />
      <Note tone="hint">
        {t("automation.ask_question_hint", { var: `{{context.${variable}}}` })}
      </Note>
    </>
  )
}

/* ─── LOGIC ──────────────────────────────────────────────────── */

function WaitFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <Row>
      <Field label={t("automation.field_amount_required")}>
        <Input
          type="number"
          min={1}
          value={str(d.amount)}
          onChange={(e) => set("amount", e.target.value)}
          placeholder="1"
        />
      </Field>
      <Field label={t("automation.field_unit")}>
        <Pick
          value={str(d.unit, "minutes")}
          onChange={(v) => set("unit", v || "minutes")}
          options={[
            { value: "minutes", label: t("automation.unit_minutes") },
            { value: "hours", label: t("automation.unit_hours") },
            { value: "days", label: t("automation.unit_days") },
          ]}
        />
      </Field>
    </Row>
  )
}

function ConditionFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const fields = useOptions(t, CONDITION_FIELDS)
  const operators = useOptions(t, CONDITION_OPERATORS)
  const operator = str(d.operator, "equals")
  const noValue = operator === "exists" || operator === "not_exists"
  return (
    <>
      <Field label={t("automation.field_check_field_required")}>
        <Pick
          value={str(d.field)}
          onChange={(v) => set("field", v)}
          placeholder={t("automation.select_field")}
          options={fields}
        />
      </Field>
      <Field label={t("automation.field_operator")}>
        <Pick
          value={operator}
          onChange={(v) => set("operator", v || "equals")}
          options={operators}
        />
      </Field>
      {!noValue && (
        <Field label={t("automation.field_value_required")}>
          <Input
            value={str(d.value)}
            onChange={(e) => set("value", e.target.value)}
            placeholder={t("automation.placeholder_compare_value")}
          />
        </Field>
      )}
      <div className="rounded-lg border border-green-200 bg-green-50 px-2.5 py-2 text-[11px] text-green-800 dark:border-green-900 dark:bg-green-900/20 dark:text-green-300">
        <strong>✓ {t("common.yes")}</strong> — {t("automation.condition_yes_hint")}
        <br />
        <strong>✗ {t("common.no")}</strong> — {t("automation.condition_no_hint")}
      </div>
    </>
  )
}

function WebhookFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <>
      <Field label={t("automation.field_url_required")}>
        <Input
          value={str(d.url)}
          onChange={(e) => set("url", e.target.value)}
          placeholder="https://example.com/webhook"
        />
      </Field>
      <Field label={t("automation.field_method")}>
        <Pick
          value={str(d.method, "POST")}
          onChange={(v) => set("method", v || "POST")}
          options={["POST", "GET", "PUT", "PATCH", "DELETE"].map((m) => ({ value: m, label: m }))}
        />
      </Field>
      <Field label={t("automation.field_headers_json_optional")}>
        <Textarea
          rows={3}
          className="font-mono text-xs"
          value={str(d.headers)}
          onChange={(e) => set("headers", e.target.value)}
          placeholder={'{"Authorization": "Bearer ..."}'}
        />
      </Field>
      <Field label={t("automation.field_payload_json_optional")}>
        <Textarea
          rows={4}
          className="font-mono text-xs"
          value={str(d.payload)}
          onChange={(e) => set("payload", e.target.value)}
          placeholder={'{"phone": "{{contact.phone}}"}'}
        />
      </Field>
    </>
  )
}

function SubflowFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const { subflows } = useResources()
  const pick = (uuid: string) => {
    set("automation_uuid", uuid)
    set("subflow_name", subflows.find((s) => s.uuid === uuid)?.name ?? "")
  }
  return (
    <Field label={t("automation.field_subflow_required")}>
      {subflows.length ? (
        <Pick
          value={str(d.automation_uuid)}
          onChange={pick}
          placeholder={t("automation.select_subflow")}
          options={subflows.map((s) => ({
            value: s.uuid,
            label: `${s.name}${s.status !== "active" ? ` (${s.status})` : ""}`,
          }))}
        />
      ) : (
        <Muted>{t("automation.no_subflows")}</Muted>
      )}
    </Field>
  )
}

/* ─── AI ─────────────────────────────────────────────────────── */

function AIReplyFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const { chatbots } = useResources()
  return (
    <>
      <Field label={t("automation.field_chatbot_optional")}>
        <Pick
          value={str(d.chatbot_id)}
          onChange={(v) => set("chatbot_id", v)}
          placeholder={t("automation.ai_use_prompt")}
          emptyLabel={t("automation.ai_use_prompt")}
          options={chatbots.map((c) => ({ value: String(c.id), label: c.name }))}
        />
      </Field>
      <Field
        label={
          d.chatbot_id
            ? t("automation.field_prompt_optional")
            : t("automation.field_prompt_instructions_required")
        }
      >
        <Textarea
          rows={5}
          value={str(d.prompt)}
          onChange={(e) => set("prompt", e.target.value)}
          placeholder={t("automation.placeholder_ai_prompt")}
        />
      </Field>
      <ChannelSelect d={d} set={set} />
    </>
  )
}

function RunChatbotFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const { chatbots } = useResources()
  return (
    <>
      <Field label={t("automation.field_chatbot_required")}>
        {chatbots.length ? (
          <Pick
            value={str(d.chatbot_id)}
            onChange={(v) => set("chatbot_id", v)}
            placeholder={t("automation.select_chatbot")}
            options={chatbots.map((c) => ({ value: String(c.id), label: c.name }))}
          />
        ) : (
          <Muted>{t("automation.no_chatbots")}</Muted>
        )}
      </Field>
      <Field label={t("automation.field_prompt_optional")} hint={t("automation.chatbot_prompt_hint")}>
        <Textarea
          rows={3}
          value={str(d.prompt)}
          onChange={(e) => set("prompt", e.target.value)}
          placeholder={t("automation.placeholder_chatbot_prompt")}
        />
      </Field>
      <ChannelSelect d={d} set={set} />
    </>
  )
}

/* ─── CONTACT ────────────────────────────────────────────────── */

function TagFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <Field label={t("automation.field_tag_name_required")}>
      <Input
        value={str(d.tag)}
        onChange={(e) => set("tag", e.target.value)}
        placeholder={t("automation.placeholder_tag_name")}
      />
    </Field>
  )
}

function UpdateContactFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const fields = useOptions(t, UPDATE_FIELDS)
  return (
    <>
      <Field label={t("automation.field_field_to_update_required")}>
        <Pick
          value={str(d.field)}
          onChange={(v) => set("field", v)}
          placeholder={t("automation.select_field")}
          options={fields}
        />
      </Field>
      <Field label={t("automation.field_new_value_required")}>
        <Input
          value={str(d.value)}
          onChange={(e) => set("value", e.target.value)}
          placeholder={t("automation.placeholder_new_value", { token: "{{context.answer}}" })}
        />
      </Field>
    </>
  )
}

function AssignAgentFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const { agents } = useResources()
  const pick = (id: string) => {
    set("user_id", id === "" ? null : Number(id))
    set("agent_name", agents.find((a) => String(a.id) === id)?.name ?? "")
  }
  return (
    <Field label={t("automation.field_assign_to")} hint={t("automation.assign_hint")}>
      <Pick
        value={d.user_id != null ? String(d.user_id) : ""}
        onChange={pick}
        placeholder={t("automation.assign_unassigned")}
        emptyLabel={t("automation.assign_unassigned")}
        options={agents.map((a) => ({
          value: String(a.id),
          label: a.name ?? t("automation.agent_ref", { id: a.id }),
        }))}
      />
    </Field>
  )
}

function CampaignFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const { campaigns } = useResources()
  return (
    <Field label={t("automation.field_campaign_required")}>
      {campaigns.length ? (
        <Pick
          value={str(d.campaign_id)}
          onChange={(v) => set("campaign_id", v)}
          placeholder={t("automation.select_campaign")}
          options={campaigns.map((c) => ({ value: String(c.id), label: c.name }))}
        />
      ) : (
        <Input
          type="number"
          value={str(d.campaign_id)}
          onChange={(e) => set("campaign_id", e.target.value)}
          placeholder="123"
        />
      )}
    </Field>
  )
}

/* ─── ENGAGE ─────────────────────────────────────────────────── */

function CtaButtonFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <>
      <Field label={t("automation.field_message_body_required")}>
        <Textarea
          rows={3}
          value={str(d.body)}
          onChange={(e) => set("body", e.target.value)}
          placeholder={t("automation.placeholder_cta_body")}
        />
      </Field>
      <Field label={t("automation.field_button_text_required")}>
        <Input
          maxLength={20}
          value={str(d.display_text)}
          onChange={(e) => set("display_text", e.target.value)}
          placeholder={t("automation.placeholder_button_text")}
        />
      </Field>
      <Field label={t("automation.field_url_required")}>
        <Input
          value={str(d.url)}
          onChange={(e) => set("url", e.target.value)}
          placeholder="https://example.com"
        />
      </Field>
    </>
  )
}

function LocationFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <>
      <Row>
        <Field label={t("automation.field_latitude_required")}>
          <Input
            value={str(d.latitude)}
            onChange={(e) => set("latitude", e.target.value)}
            placeholder="37.4220"
          />
        </Field>
        <Field label={t("automation.field_longitude_required")}>
          <Input
            value={str(d.longitude)}
            onChange={(e) => set("longitude", e.target.value)}
            placeholder="-122.0841"
          />
        </Field>
      </Row>
      <Field label={t("automation.field_place_name_optional")}>
        <Input
          value={str(d.name)}
          onChange={(e) => set("name", e.target.value)}
          placeholder={t("automation.placeholder_place_name")}
        />
      </Field>
      <Field label={t("automation.field_address_optional")}>
        <Input
          value={str(d.address)}
          onChange={(e) => set("address", e.target.value)}
          placeholder={t("automation.placeholder_address")}
        />
      </Field>
    </>
  )
}

function PollFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <>
      <Field label={t("automation.field_question_required")}>
        <Textarea
          rows={2}
          value={str(d.question)}
          onChange={(e) => set("question", e.target.value)}
          placeholder={t("automation.placeholder_poll_question")}
        />
      </Field>
      <Field label={t("automation.field_poll_options_required")} hint={t("automation.placeholder_poll_options")}>
        <Textarea
          rows={4}
          value={str(d.options)}
          onChange={(e) => set("options", e.target.value)}
          placeholder={t("automation.placeholder_poll_options_example")}
        />
      </Field>
      <Muted>{t("automation.poll_hint")}</Muted>
    </>
  )
}

function AppointmentFields({ d, set, meet }: FieldProps & { meet: boolean }) {
  const { t } = useTranslation()
  return (
    <>
      <GoogleWarning />
      <Field label={t("automation.field_summary_required")}>
        <Input
          value={str(d.summary)}
          onChange={(e) => set("summary", e.target.value)}
          placeholder={
            meet
              ? t("automation.placeholder_meeting_summary")
              : t("automation.placeholder_appointment_summary")
          }
        />
      </Field>
      <Field label={t("automation.field_start_required")}>
        <Input
          value={str(d.start)}
          onChange={(e) => set("start", e.target.value)}
          placeholder={t("automation.placeholder_start")}
        />
      </Field>
      <Row>
        <Field label={t("automation.field_duration_min")}>
          <Input
            type="number"
            min={1}
            value={str(d.duration_minutes)}
            onChange={(e) => set("duration_minutes", e.target.value)}
            placeholder="30"
          />
        </Field>
        <Field label={t("automation.field_timezone_optional")}>
          <Input
            value={str(d.timezone)}
            onChange={(e) => set("timezone", e.target.value)}
            placeholder="UTC"
          />
        </Field>
      </Row>
      {!meet && (
        <>
          <Field label={t("automation.field_description_optional")}>
            <Textarea
              rows={2}
              value={str(d.description)}
              onChange={(e) => set("description", e.target.value)}
              placeholder={t("automation.placeholder_event_description")}
            />
          </Field>
          <Field label={t("automation.field_calendar_id_optional")}>
            <Input
              value={str(d.calendar_id)}
              onChange={(e) => set("calendar_id", e.target.value)}
              placeholder="primary"
            />
          </Field>
        </>
      )}
      <CheckField
        label={meet ? t("automation.field_send_link") : t("automation.field_send_confirmation")}
        checked={meet ? (d.send_link ?? true) : d.send_confirmation}
        onChange={(v) => set(meet ? "send_link" : "send_confirmation", v)}
      />
      {meet && <ChannelSelect d={d} set={set} />}
    </>
  )
}

function WhatsappFormFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <>
      <Field label={t("automation.field_flow_id_required")}>
        <Input
          value={str(d.flow_id)}
          onChange={(e) => set("flow_id", e.target.value)}
          placeholder="1234567890"
        />
      </Field>
      <Field label={t("automation.field_message_body_required")}>
        <Textarea
          rows={3}
          value={str(d.body)}
          onChange={(e) => set("body", e.target.value)}
          placeholder={t("automation.placeholder_form_body")}
        />
      </Field>
      <Field label={t("automation.field_flow_cta")}>
        <Input
          maxLength={20}
          value={str(d.flow_cta)}
          onChange={(e) => set("flow_cta", e.target.value)}
          placeholder={t("automation.placeholder_flow_cta")}
        />
      </Field>
      <Field label={t("automation.field_flow_screen_optional")}>
        <Input
          value={str(d.screen)}
          onChange={(e) => set("screen", e.target.value)}
          placeholder="WELCOME_SCREEN"
        />
      </Field>
    </>
  )
}

/* ─── COMMERCE ───────────────────────────────────────────────── */

function WhatsappCatalogFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <>
      <Field label={t("automation.field_message_body_required")}>
        <Textarea
          rows={3}
          value={str(d.body)}
          onChange={(e) => set("body", e.target.value)}
          placeholder={t("automation.placeholder_catalog_body")}
        />
      </Field>
      <Field label={t("automation.field_thumbnail_product_optional")}>
        <Input
          value={str(d.thumbnail_product_retailer_id)}
          onChange={(e) => set("thumbnail_product_retailer_id", e.target.value)}
          placeholder="SKU_123"
        />
      </Field>
    </>
  )
}

function ProductFields({ d, set, platform }: FieldProps & { platform: string }) {
  const { t } = useTranslation()
  const { stores } = useResources()
  const platformStores = stores.filter((s) => s.platform === platform)
  return (
    <>
      <Field label={t("automation.field_store_required")}>
        {platformStores.length ? (
          <Pick
            value={str(d.store_id)}
            onChange={(v) => set("store_id", v)}
            placeholder={t("automation.select_store")}
            options={platformStores.map((s) => ({
              value: String(s.id),
              label: s.name || s.platform,
            }))}
          />
        ) : (
          <Muted>{t("automation.no_stores", { platform })}</Muted>
        )}
      </Field>
      <Field label={t("automation.field_product_id_required")} hint={t("automation.placeholder_product_id")}>
        <Input
          value={str(d.product_id)}
          onChange={(e) => set("product_id", e.target.value)}
          placeholder="1042"
        />
      </Field>
      <Field label={t("automation.field_intro_text_optional")}>
        <Textarea
          rows={2}
          value={str(d.body)}
          onChange={(e) => set("body", e.target.value)}
          placeholder={t("automation.placeholder_product_intro")}
        />
      </Field>
    </>
  )
}

/* ─── INTEGRATIONS ───────────────────────────────────────────── */

function GoogleSheetsFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const mode = str(d.mode, "append")
  return (
    <>
      <GoogleWarning />
      <Field label={t("automation.field_sheets_mode")}>
        <Pick
          value={mode}
          onChange={(v) => set("mode", v || "append")}
          options={[
            { value: "append", label: t("automation.sheets_append") },
            { value: "read", label: t("automation.sheets_read") },
          ]}
        />
      </Field>
      <Field label={t("automation.field_spreadsheet_id_required")}>
        <Input
          value={str(d.spreadsheet_id)}
          onChange={(e) => set("spreadsheet_id", e.target.value)}
          placeholder="1AbC...xyz"
        />
      </Field>
      <Field label={t("automation.field_range_required")}>
        <Input
          value={str(d.range)}
          onChange={(e) => set("range", e.target.value)}
          placeholder="Sheet1!A:D"
        />
      </Field>
      {mode === "append" ? (
        <Field label={t("automation.field_row_values_required")} hint={t("automation.placeholder_row_values")}>
          <Textarea
            rows={4}
            value={str(d.values)}
            onChange={(e) => set("values", e.target.value)}
            placeholder={"{{contact.name}}\n{{contact.phone}}\n{{context.order_number}}"}
          />
        </Field>
      ) : (
        <Field label={t("automation.field_result_var")} hint={t("automation.result_var_hint_rows")}>
          <Input
            value={str(d.result_var)}
            onChange={(e) => set("result_var", e.target.value)}
            placeholder="sheet"
          />
        </Field>
      )}
    </>
  )
}

function GoogleDocsFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  return (
    <>
      <GoogleWarning />
      <Field label={t("automation.field_template_doc_id_required")}>
        <Input
          value={str(d.template_doc_id)}
          onChange={(e) => set("template_doc_id", e.target.value)}
          placeholder="1AbC...xyz"
        />
      </Field>
      <Field label={t("automation.field_doc_title")}>
        <Input
          value={str(d.title)}
          onChange={(e) => set("title", e.target.value)}
          placeholder={t("automation.placeholder_doc_title", { token: CONTACT_NAME_TOKEN })}
        />
      </Field>
      <Field label={t("automation.field_replacements_optional")} hint={t("automation.placeholder_replacements")}>
        <Textarea
          rows={4}
          value={str(d.replacements)}
          onChange={(e) => set("replacements", e.target.value)}
          placeholder={"{{name}}={{contact.name}}\n{{total}}={{context.order_total}}"}
        />
      </Field>
      <CheckField
        label={t("automation.field_send_doc_link")}
        checked={d.send_link}
        onChange={(v) => set("send_link", v)}
      />
    </>
  )
}

function GoogleFormsFields({ d, set }: FieldProps) {
  const { t } = useTranslation()
  const mode = str(d.mode, "send_link")
  return (
    <>
      <GoogleWarning />
      <Field label={t("automation.field_forms_mode")}>
        <Pick
          value={mode}
          onChange={(v) => set("mode", v || "send_link")}
          options={[
            { value: "send_link", label: t("automation.forms_send_link") },
            { value: "read_response", label: t("automation.forms_read_response") },
          ]}
        />
      </Field>
      <Field label={t("automation.field_form_id_required")}>
        <Input
          value={str(d.form_id)}
          onChange={(e) => set("form_id", e.target.value)}
          placeholder="1AbC...xyz"
        />
      </Field>
      {mode === "send_link" ? (
        <>
          <Field label={t("automation.field_message_body_optional")}>
            <Textarea
              rows={2}
              value={str(d.body)}
              onChange={(e) => set("body", e.target.value)}
              placeholder={t("automation.placeholder_form_intro")}
            />
          </Field>
          <CheckField
            label={t("automation.field_send_form_link")}
            checked={d.send_link ?? true}
            onChange={(v) => set("send_link", v)}
          />
        </>
      ) : (
        <Field label={t("automation.field_result_var")} hint={t("automation.result_var_hint_answers")}>
          <Input
            value={str(d.result_var)}
            onChange={(e) => set("result_var", e.target.value)}
            placeholder="form"
          />
        </Field>
      )}
    </>
  )
}

function EndFields() {
  const { t } = useTranslation()
  return <Muted>{t("automation.end_node_hint")}</Muted>
}

/* ─── Dispatch ───────────────────────────────────────────────── */

export function NodeFields({ type, d, set }: { type: string; d: Data; set: Setter }) {
  switch (resolveNodeType(type)) {
    case "send_whatsapp":
      return <WhatsAppFields d={d} set={set} />
    case "send_sms":
      return <SmsFields d={d} set={set} />
    case "send_email":
      return <EmailFields d={d} set={set} />
    case "send_template":
      return <TemplateFields d={d} set={set} />
    case "send_media":
      return <MediaFields d={d} set={set} />
    case "send_sequence":
      return <SequenceFields d={d} set={set} />
    case "quick_replies":
      return <QuickRepliesFields d={d} set={set} />
    case "list_message":
      return <ListMessageFields d={d} set={set} />
    case "ask_question":
      return <AskQuestionFields d={d} set={set} />
    case "wait":
      return <WaitFields d={d} set={set} />
    case "condition":
      return <ConditionFields d={d} set={set} />
    case "webhook":
      return <WebhookFields d={d} set={set} />
    case "run_subflow":
      return <SubflowFields d={d} set={set} />
    case "ai_reply":
      return <AIReplyFields d={d} set={set} />
    case "run_chatbot":
      return <RunChatbotFields d={d} set={set} />
    case "add_tag":
    case "remove_tag":
      return <TagFields d={d} set={set} />
    case "update_contact":
      return <UpdateContactFields d={d} set={set} />
    case "assign_agent":
      return <AssignAgentFields d={d} set={set} />
    case "add_to_campaign":
      return <CampaignFields d={d} set={set} />
    case "cta_button":
      return <CtaButtonFields d={d} set={set} />
    case "send_location":
      return <LocationFields d={d} set={set} />
    case "send_poll":
      return <PollFields d={d} set={set} />
    case "book_appointment":
      return <AppointmentFields d={d} set={set} meet={false} />
    case "google_meet":
      return <AppointmentFields d={d} set={set} meet />
    case "whatsapp_form":
      return <WhatsappFormFields d={d} set={set} />
    case "whatsapp_catalog":
      return <WhatsappCatalogFields d={d} set={set} />
    case "woocommerce_product":
      return <ProductFields d={d} set={set} platform="woocommerce" />
    case "shopify_product":
      return <ProductFields d={d} set={set} platform="shopify" />
    case "google_sheets":
      return <GoogleSheetsFields d={d} set={set} />
    case "google_docs":
      return <GoogleDocsFields d={d} set={set} />
    case "google_forms":
      return <GoogleFormsFields d={d} set={set} />
    case "end":
      return <EndFields />
    default:
      return null
  }
}
